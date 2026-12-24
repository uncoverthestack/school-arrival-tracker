import { redirect } from 'next/navigation'
import { getAdminSession } from '@/lib/session'
import { getSchoolById } from '@/lib/repo/schools'
import { GateScanner } from './GateScanner'

// The kiosk records arrivals and texts parents, so it needs the same admin
// login as the dashboard. Its server actions re-check the session on every call.
export default async function GatePage() {
  const session = await getAdminSession()
  if (!session.schoolId) redirect('/login?next=/gate')

  const school = await getSchoolById(session.schoolId)
  if (!school || school.status !== 'active') redirect('/login?next=/gate')

  return <GateScanner />
}
