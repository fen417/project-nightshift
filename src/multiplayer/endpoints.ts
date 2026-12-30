// The hosted edition never lets a player turn the game into an arbitrary
// network client. Deployment owners configure the exact approved addresses.
// Use the hosted game server only for the normal production build. Yandex
// requires an explicit endpoint, and local development should stay local.
const productionServer = 'wss://project-nightshift-production-256c0446.up.railway.app'
type Env = {
  MODE?: string
  VITE_YANDEX_GAMES?: string
  VITE_NIGHTSHIFT_SERVER?: string
  VITE_NIGHTSHIFT_PEER_SIGNAL?: string
  VITE_NIGHTSHIFT_PEER_PUBLIC?: string
  VITE_NIGHTSHIFT_STUN_URLS?: string
}
export const serverUnavailable = 'Сетевой сервер не настроен для этой версии. Одиночная игра доступна.'
export const peerUnavailable = 'WebRTC не настроен для этой версии. Одиночная игра доступна.'

function url(raw: unknown, protocols: readonly string[]) {
  if (typeof raw !== 'string' || !raw.trim()) return
  try {
    const u = new URL(raw.trim())
    if (!protocols.includes(u.protocol) || !u.hostname || u.username || u.password || u.hash) return
    return u
  } catch {
    return
  }
}
export function endpointPolicy(env: Env = {}) {
  const yandex = env.MODE === 'yandex' || env.VITE_YANDEX_GAMES === '1'
  const fallback = !yandex && env.MODE === 'production' ? productionServer : ''
  const configured = url(env.VITE_NIGHTSHIFT_SERVER ?? fallback, yandex ? ['wss:'] : ['ws:', 'wss:'])
  const signal = url(env.VITE_NIGHTSHIFT_PEER_SIGNAL, ['https:', 'wss:'])
  const publicPeer = env.VITE_NIGHTSHIFT_PEER_PUBLIC === '1'
  // The stock PeerJS library's public ICE defaults require separate awareness
  // and approval. A configured self-hosted signaller must not silently enable
  // those additional hosts in the hosted build.
  const stun = (env.VITE_NIGHTSHIFT_STUN_URLS || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^stuns?:[a-z0-9.-]+(?::\d{1,5})?$/i.test(s))
  const signalOptions =
    signal && !signal.search
      ? {
          host: signal.hostname,
          port: Number(signal.port || 443),
          path: signal.pathname,
        }
      : undefined
  return {
    yandex,
    server: configured?.href ?? '',
    serverEnabled: !yandex || !!configured,
    peerEnabled: !yandex || publicPeer || !!signalOptions,
    peerOptions: {
      secure: true as const,
      debug: 0,
      referrerPolicy: 'no-referrer' as const,
      ...signalOptions,
      ...(yandex && !publicPeer
        ? { config: { iceServers: stun.map((urls) => ({ urls })) } }
        : stun.length
          ? { config: { iceServers: stun.map((urls) => ({ urls })) } }
          : {}),
    },
  }
}
export const endpoints = endpointPolicy(import.meta.env ?? {})

export function dedicatedEndpoint(
  raw: string,
  policy = endpoints,
  httpsPage = globalThis.location?.protocol === 'https:',
) {
  const u = url(raw, ['ws:', 'wss:'])
  if (policy.yandex) {
    if (!policy.serverEnabled) throw Error(serverUnavailable)
    if (!u || u.href !== policy.server) throw Error('Используйте настроенный сервер этой версии игры.')
    return policy.server
  }
  if (!u) throw Error('Введите адрес сервера ws:// или wss:// без логина и пароля.')
  if (httpsPage && u.protocol !== 'wss:') throw Error('Для HTTPS-игры нужен защищённый адрес wss://.')
  return u.href
}
export const rtcAvailable = () => typeof globalThis.RTCPeerConnection === 'function'
