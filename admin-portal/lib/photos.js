import { supabase } from './supabase'

// Student photos live in a PRIVATE Supabase bucket. The database keeps a stable
// reference (the object's public-style URL, so older rows stay valid), and every
// read swaps it for a short-lived signed URL. A leaked link stops working after
// SIGNED_URL_TTL instead of exposing a child's photo forever.
const BUCKET = 'student-photos'
const SIGNED_URL_TTL = 60 * 60 * 4 // 4 hours — outlasts a gate shift's page refreshes

function supabaseHost() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host
  } catch {
    return null
  }
}

// Returns the object path inside our bucket for a stored, public-style or signed
// URL — or null for anything else (e.g. an external link from a CSV import).
export function photoPath(url) {
  if (!url) return null
  let parsed
  try {
    parsed = new URL(String(url))
  } catch {
    return null
  }
  if (parsed.host !== supabaseHost()) return null
  const m = parsed.pathname.match(new RegExp(`^/storage/v1/object/(?:public|sign)/${BUCKET}/(.+)$`))
  return m ? decodeURIComponent(m[1]) : null
}

// What to store in the database: a signed URL coming back from the browser (the
// edit form round-trips whatever it was shown) is reduced to the stable form, so
// an expiring token never gets saved.
export function normalizePhotoUrl(url) {
  if (!url) return url ?? null
  const path = photoPath(url)
  if (!path) return url
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export async function signPhotoUrls(rows, key = 'photoUrl') {
  if (!rows?.length) return rows
  const paths = [...new Set(rows.map(r => photoPath(r?.[key])).filter(Boolean))]
  if (!paths.length) return rows

  const signed = new Map()
  try {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_TTL)
    for (const d of data ?? []) {
      if (d.signedUrl) signed.set(d.path, d.signedUrl)
    }
  } catch (err) {
    console.error('signPhotoUrls failed', err)
  }

  // Unsigned (missing object, storage error) becomes null so the UI shows its
  // placeholder rather than a broken link to the private bucket.
  return rows.map(r => {
    const path = photoPath(r?.[key])
    return path ? { ...r, [key]: signed.get(path) ?? null } : r
  })
}

export async function signPhotoUrl(row, key = 'photoUrl') {
  if (!row) return row
  const [out] = await signPhotoUrls([row], key)
  return out
}

export async function signedUrlForPath(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_TTL)
  if (error) throw error
  return data.signedUrl
}
