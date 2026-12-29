// Existing PeerJS codes stay at eight characters. Server codes have a ninth,
// leading S, so a shared #join link never needs to carry a server URL.
export const roomPattern = /^[A-HJ-NP-Z2-9]{8}$/
export const serverPattern = /^S[A-HJ-NP-Z2-9]{8}$/
export function inviteCode(raw: string) {
  const code = raw.trim().replace(/^.*#join=/i, '').replace(/[\s-]/g, '').toUpperCase()
  return roomPattern.test(code) || serverPattern.test(code) ? code : ''
}
export function roomCode(raw: string) {
  const code = inviteCode(raw)
  return roomPattern.test(code) ? code : ''
}
