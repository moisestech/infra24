export function sslForMode(mode) {
  if (mode !== 'hosted') return false
  return { rejectUnauthorized: true }
}
