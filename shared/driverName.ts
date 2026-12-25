// Use the same inert display-name alphabet for local saves and network peers.
// The 18-character limit matches maxlength in the profile UI, including
// Unicode surrogate pairs. Never use a name as the authoritative seat ID.
export function driverName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const clean = value.trim().replace(/[^\p{L}\p{N} _-]/gu, '')
    .slice(0, 18).replace(/[\uD800-\uDBFF]$/, '').trim()
  return /[\p{L}\p{N}]/u.test(clean) ? clean : ''
}
