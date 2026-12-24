// No-render local capability probe, not a PeerJS/game or FPS result.
// No STUN/TURN servers, microphone, camera, public IP logging or media tracks.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { once } from 'node:events'
const h = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end('<!doctype html><title>local RTC check</title>')
})
h.listen(0, '127.0.0.1')
await once(h, 'listening')
const framed = process.argv.includes('--iframe')
const parent = framed
  ? createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html')
      res.end(
        '<!doctype html><iframe sandbox="allow-scripts allow-same-origin" src="http://127.0.0.1:' +
          h.address().port +
          '/probe"></iframe>',
      )
    })
  : undefined
if (parent) {
  parent.listen(0, '127.0.0.1')
  await once(parent, 'listening')
}
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--mute-audio', '--allow-loopback-in-peer-connection', '--disable-dev-shm-usage'],
  })
  const p = await browser.newPage()
  await p.goto('http://127.0.0.1:' + (parent ?? h).address().port)
  const target = framed ? await (await p.locator('iframe').elementHandle()).contentFrame() : p
  const result = await target.evaluate(async () => {
    const a = new RTCPeerConnection({ iceServers: [] }),
      b = new RTCPeerConnection({ iceServers: [] })
    const candidates = [[], []],
      errors = []
    const pending = [[], []]
    for (const [i, local, remote] of [
      [0, a, b],
      [1, b, a],
    ])
      local.onicecandidate = async ({ candidate }) => {
        if (!candidate) return
        candidates[i].push(candidate.type)
        if (!remote.remoteDescription) {
          pending[i].push(candidate)
          return
        }
        try {
          await remote.addIceCandidate(candidate)
        } catch (e) {
          errors.push(String(e))
        }
      }
    const ch = a.createDataChannel('local-check')
    b.ondatachannel = ({ channel }) => {
      channel.onopen = () => channel.send('test')
    }
    let received = false
    ch.onmessage = () => {
      received = true
    }
    await a.setLocalDescription(await a.createOffer())
    await b.setRemoteDescription(a.localDescription)
    await b.setLocalDescription(await b.createAnswer())
    await a.setRemoteDescription(b.localDescription)
    for (const [i, remote] of [
      [0, b],
      [1, a],
    ])
      for (const c of pending[i]) await remote.addIceCandidate(c)
    for (let i = 0; i < 90 && !received; i++) await new Promise((r) => setTimeout(r, 100))
    const res = {
      received,
      candidates,
      states: [a.iceConnectionState, b.iceConnectionState],
      errors,
      ...(window !== window.top ? { secure: isSecureContext, embedded: true } : {}),
    }
    a.close()
    b.close()
    return res
  })
  console.log(JSON.stringify(result))
  if (!result.received) process.exitCode = 2
} finally {
  await browser?.close()
  parent?.close()
  h.close()
}
