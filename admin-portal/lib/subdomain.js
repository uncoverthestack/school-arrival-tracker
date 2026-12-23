// The school subdomain in a Host header (e.g. "greenfield" in
// greenfield.childmap.org), or null for the apex domain, www, localhost and
// Vercel preview URLs.
export function getSubdomain(host) {
  const hostname = String(host ?? '').split(':')[0]
  if (hostname === 'localhost' || hostname === '127.0.0.1') return null
  if (hostname.endsWith('.vercel.app')) return null
  const parts = hostname.split('.')
  if (parts.length < 3) return null
  if (parts[0] === 'www') return null
  return parts[0]
}
