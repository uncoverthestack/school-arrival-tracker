import { and, eq, lte, gte, desc, isNull } from 'drizzle-orm'
import { db } from '../db'
import { schoolBreaks } from '../schema'

export async function getBreaksBySchool(schoolId) {
  return db.select().from(schoolBreaks)
    .where(eq(schoolBreaks.schoolId, schoolId))
    .orderBy(desc(schoolBreaks.startsOn))
}

export async function createSchoolBreak({ schoolId, name, startsOn, endsOn, notifiedAt = null }) {
  const [row] = await db.insert(schoolBreaks)
    .values({ schoolId, name, startsOn, endsOn, notifiedAt }).returning()
  return row
}

/**
 * Claims the single announcement for a break: marks it notified only if it has not
 * been already, and returns the row if this caller won the claim, or null if the
 * announcement was already sent (or the break belongs to another school).
 *
 * The `notifiedAt is null` condition is what makes "once per break" real — enforcing
 * it in the UI alone would let a double-click, a refresh or a second admin text the
 * whole school twice. Claim first, then send.
 */
export async function claimBreakAnnouncement(id, schoolId) {
  const [row] = await db.update(schoolBreaks)
    .set({ notifiedAt: new Date() })
    .where(and(
      eq(schoolBreaks.id, id),
      eq(schoolBreaks.schoolId, schoolId),
      isNull(schoolBreaks.notifiedAt),
    ))
    .returning()
  return row ?? null
}

export async function deleteSchoolBreak(id, schoolId) {
  // Scoped by schoolId so one school cannot delete another's break by guessing an id.
  const [row] = await db.delete(schoolBreaks)
    .where(and(eq(schoolBreaks.id, id), eq(schoolBreaks.schoolId, schoolId)))
    .returning()
  return row ?? null
}

/**
 * The break covering `date` (YYYY-MM-DD) for this school, or null. Both bounds are
 * inclusive, so a break ending 2027-01-05 still suppresses alerts on the 5th and the
 * school resumes on the 6th.
 */
export async function getActiveBreak(schoolId, date) {
  const [row] = await db.select().from(schoolBreaks)
    .where(and(
      eq(schoolBreaks.schoolId, schoolId),
      lte(schoolBreaks.startsOn, date),
      gte(schoolBreaks.endsOn, date),
    ))
    .limit(1)
  return row ?? null
}
