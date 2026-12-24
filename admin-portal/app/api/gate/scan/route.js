import { scanCardForSchool } from '@/lib/gate'
import { schoolFromApiKey } from '@/lib/gateApiAuth'
import { checkLimit, scanLimiter } from '@/lib/ratelimit'

export async function POST(request) {
  const school = await schoolFromApiKey(request)
  if (!school) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { allowed } = await checkLimit(scanLimiter, school.id, request)
  if (!allowed) {
    return Response.json({ error: 'Too many scans. Slow down.' }, { status: 429 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { cardId, type = 'arrival' } = body ?? {}

  const result = await scanCardForSchool(school, cardId, type)

  if (result.error === 'not_found') {
    return Response.json(result, { status: 404 })
  }
  if (result.error === 'invalid_input') {
    return Response.json(result, { status: 400 })
  }

  return Response.json(result)
}
