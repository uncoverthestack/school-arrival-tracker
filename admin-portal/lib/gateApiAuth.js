import { getSchoolByApiKeyFull } from './repo/schools'

// For the mobile gate app's /api/gate/* routes: the school comes from the
// x-api-key it was configured with, and only an active school may check in.
export async function schoolFromApiKey(request) {
  const school = await getSchoolByApiKeyFull(request.headers.get('x-api-key'))
  if (!school || school.status !== 'active') return null
  return school
}
