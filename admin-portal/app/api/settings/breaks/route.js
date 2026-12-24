import { after } from 'next/server'
import { getAdminSession } from '@/lib/session'
import { getBreaksBySchool, createSchoolBreak } from '@/lib/repo/schoolBreaks'
import { getContactableParentsBySchool } from '@/lib/repo/parents'
import { announceBreak } from '@/lib/announceBreak'

const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function GET() {
  const session = await getAdminSession()
  if (!session.schoolId) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  return Response.json({ breaks: await getBreaksBySchool(session.schoolId) })
}

export async function POST(request) {
  const session = await getAdminSession()
  if (!session.schoolId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  let body
  try { body = await request.json() } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const name = String(body.name ?? '').trim().slice(0, 60)
  const startsOn = String(body.startsOn ?? '').trim()
  const endsOn = String(body.endsOn ?? '').trim()

  if (!name) return Response.json({ error: 'Give the break a name, e.g. Christmas Break' }, { status: 400 })
  if (!DATE.test(startsOn) || !DATE.test(endsOn)) {
    return Response.json({ error: 'Dates must be in YYYY-MM-DD format' }, { status: 400 })
  }
  // String comparison is correct for YYYY-MM-DD and avoids parsing into a timezone.
  if (endsOn < startsOn) {
    return Response.json({ error: 'The resume date cannot be before the start date' }, { status: 400 })
  }

  // Announcing at creation stamps notifiedAt immediately, so the break counts as
  // already announced and the "Notify parents" button cannot send it a second time.
  const announceNow = body.notifyParents === true
  const created = await createSchoolBreak({
    schoolId: session.schoolId, name, startsOn, endsOn,
    notifiedAt: announceNow ? new Date() : null,
  })

  let notifying = 0
  if (announceNow) {
    const parents = await getContactableParentsBySchool(session.schoolId)
    notifying = parents.length
    // after() so the admin's request returns immediately — a few hundred sends must
    // not hold the response open, and the serverless instance would otherwise freeze
    // mid-send once it replied.
    after(() => announceBreak({
      parents, schoolName: session.schoolName, breakName: name, startsOn, endsOn,
    }))
  }

  return Response.json({ break: created, notifying }, { status: 201 })
}
