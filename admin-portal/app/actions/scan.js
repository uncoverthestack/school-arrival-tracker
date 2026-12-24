'use server'

import { getAdminSession } from '@/lib/session'
import { getSchoolById } from '@/lib/repo/schools'
import { getFaceDescriptorsForSchool, lookupStudentForSchool, scanCardForSchool } from '@/lib/gate'

// Server actions are public POST endpoints, so the school must come from
// something the browser can't forge: the signed admin session cookie set at
// login. The school must also still be active — a suspended or unpaid school's
// session stops working at the gate immediately, not when the cookie expires.
async function resolveSchool() {
  const session = await getAdminSession()
  if (!session.schoolId) return null
  const school = await getSchoolById(session.schoolId)
  if (!school || school.status !== 'active') return null
  return school
}

export async function getFaceDescriptors() {
  return getFaceDescriptorsForSchool(await resolveSchool())
}

export async function lookupStudent(code) {
  return lookupStudentForSchool(await resolveSchool(), code)
}

export async function scanCard(cardId, type) {
  return scanCardForSchool(await resolveSchool(), cardId, type)
}
