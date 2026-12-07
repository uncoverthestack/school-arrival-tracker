import { after } from 'next/server'
import { getAdminSession } from '@/lib/session'
import { claimBreakAnnouncement } from '@/lib/repo/schoolBreaks'
import { getContactableParentsBySchool } from '@/lib/repo/parents'
import { announceBreak } from '@/lib/announceBreak'

export async function POST(_request, { params }) {
  const session = await getAdminSession()
  if (!session.schoolId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  // Claim before sending. The claim is a conditional UPDATE, so if two clicks (or two
  // admins) race, exactly one wins and the other gets null — parents are never texted
  // twice. The cost of that guarantee: a send that fails outright cannot be retried,
  // which is the trade the school asked for by requiring once-only.
  const claimed = await claimBreakAnnouncement(id, session.schoolId)
  if (!claimed) {
    return Response.json(
      { error: 'That break has already been announced, or no longer exists. Announcements are sent once only.' },
      { status: 409 }
    )
  }

  const parents = await getContactableParentsBySchool(session.schoolId)
  after(() => announceBreak({
    parents,
    schoolName: session.schoolName,
    breakName: claimed.name,
    startsOn: claimed.startsOn,
    endsOn: claimed.endsOn,
  }))

  return Response.json({ notifying: parents.length, notifiedAt: claimed.notifiedAt })
}
