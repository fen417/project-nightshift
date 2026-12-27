// Shared by the lightweight menu and the lazy WebRTC transport.
export const roomPattern = /^[A-HJ-NP-Z2-9]{8}$/
export function roomCode(raw: string) {
  const code = raw.trim().replace(/^.*#join=/i, '').replace(/[\s-]/g, '').toUpperCase()
  return roomPattern.test(code) ? code : ''
}
