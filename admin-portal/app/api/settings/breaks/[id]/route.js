import { getAdminSession } from '@/lib/session'
import { deleteSchoolBreak } from '@/lib/repo/schoolBreaks'

export async function DELETE(_request, { params }) {
  const session = await getAdminSession()
  if (!session.schoolId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const removed = await deleteSchoolBreak(id, session.schoolId)
  if (!removed) return Response.json({ error: 'Break not found' }, { status: 404 })
  return Response.json({ success: true })
}
