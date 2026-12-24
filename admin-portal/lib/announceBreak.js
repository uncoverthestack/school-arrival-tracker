import { notifyParentSchoolBreak } from '@/lib/notify'

// One SMS per parent, so a whole school is a real cost and a real burst. Send a few
// at a time rather than firing hundreds of concurrent requests at the provider.
const SEND_CONCURRENCY = 5

export async function announceBreak({ parents, schoolName, breakName, startsOn, endsOn }) {
  let sent = 0, failed = 0
  for (let i = 0; i < parents.length; i += SEND_CONCURRENCY) {
    const batch = parents.slice(i, i + SEND_CONCURRENCY)
    await Promise.all(batch.map(async (parent) => {
      try {
        await notifyParentSchoolBreak(parent.phone, { schoolName, breakName, startsOn, endsOn })
        sent++
      } catch (err) {
        // One bad number must not stop the announcement reaching everyone else.
        failed++
        console.error(`Break notice failed for parent ${parent.id}:`, err.message)
      }
    }))
  }
  console.log(`Break notice "${breakName}" (${schoolName}): ${sent} sent, ${failed} failed`)
}
