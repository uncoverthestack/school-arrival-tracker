import { getActiveSchools } from '@/lib/repo/schools'
import { getStudentsBySchool, updateStudent } from '@/lib/repo/students'
import { getArrivalRecordsBySchoolAndDate } from '@/lib/repo/arrivals'
import { createWatchlistEntry } from '@/lib/repo/watchlist'
import { notifyParentAbsent } from '@/lib/notify'
import { getActiveBreak } from '@/lib/repo/schoolBreaks'

function nowInLagos() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos', hour: 'numeric', minute: 'numeric', hour12: false
  }).formatToParts(new Date())
  const hour = Number(parts.find(p => p.type === 'hour').value)
  const minute = Number(parts.find(p => p.type === 'minute').value)
  return { hour, minute, totalMinutes: hour * 60 + minute }
}

export async function GET(request) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const today = new Date().toISOString().split('T')[0]
  const { totalMinutes: nowMinutes } = nowInLagos()

  const schools = await getActiveSchools()

  const alerted = []

  const skipped = []

  for (const school of schools) {
    const cutoffMinutes = school.arrivalCutoffHour * 60 + school.arrivalCutoffMinute
    if (nowMinutes < cutoffMinutes) continue // this school's cutoff hasn't passed yet today

    const cutoffLabel = `${String(school.arrivalCutoffHour).padStart(2, '0')}:${String(school.arrivalCutoffMinute).padStart(2, '0')}`

    // Nobody is expected at the gate during a school break, so "has not arrived"
    // is not news — it would fire for every pupil, every morning of the holidays.
    const onBreak = await getActiveBreak(school.id, today)
    if (onBreak) {
      skipped.push({ school: school.name, break: onBreak.name, resumes: onBreak.endsOn })
      continue
    }

    const [allStudents, arrivalsToday] = await Promise.all([
      getStudentsBySchool(school.id, { signPhotos: false }),
      getArrivalRecordsBySchoolAndDate(school.id, today),
    ])

    const students = allStudents.filter(s => !s.usesBus)
    const arrivedIds = new Set(arrivalsToday.filter(a => a.type === 'arrival').map(a => a.studentId))

    for (const s of students) {
      if (arrivedIds.has(s.id)) continue
      if (s.lastLateAlertDate === today) continue
      if (!s.parent?.phone) continue

      try {
        await notifyParentAbsent(s.parent.phone, s.name, cutoffLabel, school.name)
        await updateStudent(s.id, school.id, { lastLateAlertDate: today })
        await createWatchlistEntry({ schoolId: school.id, studentId: s.id, reason: 'not_arrived', date: today })
        alerted.push({ school: school.name, student: s.name })
      } catch (err) {
        console.error(`late-arrival alert failed for ${s.name} (${school.name}):`, err.message)
      }
    }
  }

  return Response.json({ alerted, skipped })
}
