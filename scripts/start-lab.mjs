// Local QA only; production code has no timers or telemetry from this lab.
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { writeFile } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import { getMessageBytes } from '@colyseus/core'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
export const checkout = process.env.NS_CHECKOUT || fileURLToPath(new URL('../', import.meta.url))
export const moduleFromCheckout = (p) => import(pathToFileURL(resolve(checkout, p)).href)
const { RaceHost } = await moduleFromCheckout('shared/host.ts')
const { venues } = await moduleFromCheckout('shared/network.ts')
export const event = Number(process.env.NS_EVENT || 0)
assert.ok(venues.includes(event), 'venue must be in the active multiplayer playlist')
export const players = Number(process.env.NS_PLAYERS || 4),
  bots = Number(process.env.NS_BOTS ?? 2)
assert.ok(
  Number.isInteger(players) &&
    players >= 1 &&
    Number.isInteger(bots) &&
    bots >= 0 &&
    players + bots >= 2 &&
    players + bots <= 6,
)
export function stats(values) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y)
  const q = (p) => +a[Math.max(0, Math.ceil(a.length * p) - 1)].toFixed(3)
  return a.length ? { n: a.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) } : null
}
export async function until(f, ms = 10000) {
  const end = Date.now() + ms
  while (!f()) {
    if (Date.now() > end) throw Error('Timeout: ' + f)
    await sleep(15)
  }
}
export async function lab() {
  const probe = createServer()
  await new Promise((ok, no) => probe.once('error', no).listen(0, '127.0.0.1', ok))
  const port = probe.address().port
  await new Promise((ok) => probe.close(ok))
  process.env.HOST = '127.0.0.1'
  process.env.PORT = String(port)
  delete process.env.DATABASE_URL
  const tick = [],
    packets = [],
    unique = new WeakSet(),
    advance = RaceHost.prototype.advance,
    raw = getMessageBytes.raw
  let atZero = performance.now(),
    frames = 0
  RaceHost.prototype.advance = function (dt) {
    if (!this.game) return advance.call(this, dt)
    const active = !this.loading && this.game.time <= 15
    if (!tick.length) atZero = performance.now()
    const begin = performance.now(),
      clock = this.game.time
    const result = advance.call(this, dt)
    if (active) tick.push([begin - atZero, clock, dt * 1000, performance.now() - begin])
    return result
  }
  getMessageBytes.raw = function (code, type, value, ...more) {
    if (type !== 'frame' || !value || value.loading || value.clock > 15)
      return raw.call(this, code, type, value, ...more)
    const at = performance.now(),
      bytes = raw.call(this, code, type, value, ...more)
    packets.push([value.clock, bytes.length, performance.now() - at])
    if (!unique.has(value)) {
      unique.add(value)
      frames++
    }
    return bytes
  }
  const { server } = await moduleFromCheckout('server/index.ts')
  return {
    url: 'ws://127.0.0.1:' + port,
    report: () => ({
      clock: 'race seconds; tick rows: relative ms, race seconds, scheduling interval ms, host work ms',
      tickMs: stats(tick.map((x) => x[3])),
      intervalMs: stats(tick.map((x) => x[2])),
      lateIntervalsOver60Ms: tick.filter((x) => x[2] > 60).length,
      activeSnapshots: frames,
      frameEncodes: packets.length,
      encodedBytesPerMessage: stats(packets.map((x) => x[1])),
      encodeCpuMs: +packets.reduce((n, x) => n + x[2], 0).toFixed(3),
    }),
    trace: tick,
    async close() {
      try {
        await server.gracefullyShutdown(false)
      } finally {
        RaceHost.prototype.advance = advance
        getMessageBytes.raw = raw
      }
    },
  }
}
export async function output(result, trace) {
  console.log('RESULT ' + JSON.stringify(result))
  if (process.env.NS_TRACE) await writeFile(process.env.NS_TRACE, JSON.stringify({ result, trace }) + '\n')
}
