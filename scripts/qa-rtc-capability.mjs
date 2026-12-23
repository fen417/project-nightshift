// Probe the pinned browser PeerJS, not a DataConnection test double. Reports
// creation capability only; without a connected ICE path this is not a race.
import { chromium } from 'playwright-core'
import { WebSocketServer } from 'ws'
import { once } from 'node:events'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
const http = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html' })
  res.end('<title>Local RTC capabilities</title>')
})
http.listen(0, '127.0.0.1')
await once(http, 'listening')
const signal = new WebSocketServer({ server: http })
signal.on('connection', (s) => s.send(JSON.stringify({ type: 'OPEN' })))
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
try {
  const p = await browser.newPage()
  await p.goto('http://127.0.0.1:' + http.address().port + '/probe')
  await p.addScriptTag({ path: 'node_modules/peerjs/dist/peerjs.js' })
  const result = await p.evaluate(async (port) => {
    const peer = new window.Peer('nightshift-local-probe', {
      host: '127.0.0.1',
      port,
      secure: false,
      config: { iceServers: [] },
    })
    await new Promise((ok, no) => {
      peer.on('open', ok)
      peer.on('error', no)
    })
    const c = peer.connect('nightshift-other', { reliable: true, serialization: 'json' })
    const ctrl = c.dataChannel
    const fast = c.peerConnection.createDataChannel('nightshift.fresh.v6', {
      id: 10,
      negotiated: true,
      ordered: false,
      maxRetransmits: 0,
    })
    const props = (d) => ({
      label: d.label,
      ordered: d.ordered,
      retries: d.maxRetransmits,
      negotiated: d.negotiated,
      id: d.id,
      state: d.readyState,
    })
    const result = {
      peerConnection: c.peerConnection instanceof RTCPeerConnection,
      control: props(ctrl),
      fresh: props(fast),
    }
    fast.close()
    peer.destroy()
    return result
  }, signal.address().port)
  assert.equal(result.peerConnection, true)
  assert.equal(result.control.ordered, true)
  assert.equal(result.control.retries, null)
  assert.equal(result.fresh.ordered, false)
  assert.equal(result.fresh.retries, 0)
  assert.equal(result.fresh.negotiated, true)
  console.log(
    'PeerJS 1.5.5 / actual Chromium RTCDataChannel creation, not ICE delivery',
    JSON.stringify(result),
  )
} finally {
  await browser.close()
  signal.close()
  http.close()
}
