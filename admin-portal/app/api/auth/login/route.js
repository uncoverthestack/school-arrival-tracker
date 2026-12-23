import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { getAdminSession } from '@/lib/session'
import { checkLimit, loginLimiter } from '@/lib/ratelimit'
import { getSchoolByAdminEmail, getSchoolBySubdomain } from '@/lib/repo/schools'
import { getSubdomain } from '@/lib/subdomain'

// Local dev only — lets any teammate log into a fixed seeded test school
// without needing a subdomain or a `?key=` URL param. Never active in a
// real deployment: Vercel always sets NODE_ENV=production, including previews.
const DEV_TEST_SUBDOMAIN = 'devtest'

export async function POST(request) {
  const { allowed } = await checkLimit(loginLimiter, null, request)
  if (!allowed) {
    return Response.json({ error: 'Too many login attempts. Try again in 15 minutes.' }, { status: 429 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 })
  }

  const { email, password } = body
  if (!email || !password) {
    return Response.json({ error: 'Email and password are required' }, { status: 400 })
  }

  // On a school's own subdomain the Host header picks the school; on the apex
  // domain adminEmail (unique across schools) does. Either way this only selects
  // which record to check — the password comparison below decides access.
  const subdomain = getSubdomain(request.headers.get('host'))
  let school = subdomain ? await getSchoolBySubdomain(subdomain) : null
  if (!school) {
    school = await getSchoolByAdminEmail(email.trim().toLowerCase())
    if (!school && process.env.NODE_ENV !== 'production') {
      school = await getSchoolBySubdomain(DEV_TEST_SUBDOMAIN)
    }
  }

  if (!school || school.adminEmail !== email.trim().toLowerCase()) {
    return Response.json({ error: 'Invalid email or password' }, { status: 401 })
  }

  if (school.status === 'pending') {
    return Response.json(
      { error: 'Your account is awaiting payment approval. Please contact DataOcelot Schools to proceed.' },
      { status: 403 }
    )
  }

  if (school.status === 'payment_due') {
    return Response.json(
      { error: 'Your subscription has expired. Please make payment to restore access.' },
      { status: 403 }
    )
  }

  if (school.status === 'suspended') {
    return Response.json(
      { error: 'Your account has been suspended. Please contact support to restore access.' },
      { status: 403 }
    )
  }

  if (school.status === 'archived') {
    return Response.json({ error: 'This account no longer exists.' }, { status: 403 })
  }

  const valid = await bcrypt.compare(password, school.adminPasswordHash)
  if (!valid) {
    return Response.json({ error: 'Invalid email or password' }, { status: 401 })
  }

  const session = await getAdminSession()
  session.schoolId = school.id
  session.schoolName = school.name
  session.schoolType = school.schoolType ?? 'primary'
  await session.save()

  // Older builds left the school's raw API key in a "school-key" cookie; remove it.
  const cookieStore = await cookies()
  if (cookieStore.get('school-key')) cookieStore.delete('school-key')

  return Response.json({ success: true, school: school.name })
}
