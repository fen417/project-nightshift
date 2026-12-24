import test from 'node:test'
import assert from 'node:assert/strict'
import { dedicatedEndpoint, endpointPolicy } from '../src/multiplayer/endpoints'

test('Yandex defaults to no unapproved external connections, including public ICE', () => {
  const p = endpointPolicy({ MODE: 'yandex' })
  assert.equal(p.serverEnabled, false)
  assert.equal(p.peerEnabled, false)
  assert.deepEqual(p.peerOptions.config, { iceServers: [] })
  assert.throws(() => dedicatedEndpoint('wss://unknown.invalid', p, true), /не настроен/)
  assert.equal(endpointPolicy({ VITE_YANDEX_GAMES: '1' }).yandex, true)
})

test('approved Yandex WSS address is exact, secure and independent of page host', () => {
  const p = endpointPolicy({ MODE: 'yandex', VITE_NIGHTSHIFT_SERVER: 'wss://race.example.net/game' })
  assert.equal(p.serverEnabled, true)
  assert.equal(p.peerEnabled, false)
  assert.equal(dedicatedEndpoint('wss://race.example.net/game', p, true), 'wss://race.example.net/game')
  for (const raw of [
    'ws://race.example.net/game',
    'wss://other.example.net/game',
    'wss://race.example.net/path',
    'wss://x:secret@race.example.net/game',
    'wss://race.example.net/game#bad',
    '',
  ])
    assert.throws(() => dedicatedEndpoint(raw, p, true))
  for (const raw of ['ws://example.net', 'https://race.example.net', 'wss://u:p@race.example.net'])
    assert.equal(endpointPolicy({ MODE: 'yandex', VITE_NIGHTSHIFT_SERVER: raw }).serverEnabled, false)
})

test('explicit custom signal and STUN hosts do not enable default cloud ICE; public requires opt-in', () => {
  const p = endpointPolicy({
    MODE: 'yandex',
    VITE_NIGHTSHIFT_PEER_SIGNAL: 'wss://signal.example.net/service',
    VITE_NIGHTSHIFT_STUN_URLS: 'stun:ice.example.net:3478,https://arbitrary.example.net',
  })
  assert.equal(p.peerEnabled, true)
  assert.equal(p.serverEnabled, false)
  assert.equal(p.peerOptions.host, 'signal.example.net')
  assert.equal(p.peerOptions.port, 443)
  assert.equal(p.peerOptions.path, '/service')
  assert.deepEqual(p.peerOptions.config, { iceServers: [{ urls: 'stun:ice.example.net:3478' }] })
  assert.equal(
    endpointPolicy({ MODE: 'yandex', VITE_NIGHTSHIFT_PEER_SIGNAL: 'ws://signal.example.net' }).peerEnabled,
    false,
  )
  assert.equal(
    endpointPolicy({ MODE: 'yandex', VITE_NIGHTSHIFT_PEER_SIGNAL: 'wss://signal.example.net?key=x' })
      .peerEnabled,
    false,
  )
  assert.equal(endpointPolicy({ MODE: 'yandex', VITE_NIGHTSHIFT_PEER_PUBLIC: '1' }).peerEnabled, true)
})

test('ordinary Pages/dev still have manual WSS and local HTTP server; HTTPS rejects mixed WS', () => {
  const p = endpointPolicy()
  assert.equal(p.yandex, false)
  assert.ok(p.serverEnabled && p.peerEnabled)
  assert.equal(p.peerOptions.host, undefined)
  assert.equal(p.peerOptions.config, undefined)
  assert.equal(dedicatedEndpoint('ws://127.0.0.1:2567', p, false), 'ws://127.0.0.1:2567/')
  assert.equal(dedicatedEndpoint('wss://host.example.net', p, true), 'wss://host.example.net/')
  assert.throws(() => dedicatedEndpoint('ws://host.example.net', p, true), /wss/)
})
