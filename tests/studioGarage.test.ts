import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stock, models, parts, type Upgrade } from '../shared/catalog'
import { aeroKits, compareParts, installCost, newLayer, MAX_VINYL_LAYERS } from '../shared/garageStudio'
import { Career } from '../src/career'
import { decodeProfile, parseSave, exportSave } from '../src/profiles/codec'
import { saveKey, Vault } from '../src/profiles/vault'
import { Garage } from '../src/ui/garage'
import { decodeShell } from '../src/rendering/glb'
import { kitTrim, studioParts } from '../src/rendering/studioTrim'
import { events, rivalCount } from '../shared/race'
import { networkVersion } from '../shared/network'

test('legacy stock + modified appearance migrate untouched; design books bounded and never become owned cars/parts', () => {
  const raw = new Career().p
  raw.cars[0].paint = '#c0ffea'
  raw.cars[0].vinyl = 3
  raw.cars[0].mods.gearbox = 2
  assert.deepEqual(decodeProfile(raw)?.cars, raw.cars)
  const c = decodeProfile({
    ...raw,
    designs: {
      0: [
        {
          paint: '<script>',
          aero: 5,
          mods: { engine: 9 },
          layers: Array(18).fill({ color: 'bad', slide: 999 }),
        },
        7,
        null,
        {},
        {},
      ],
      2: [{}],
    },
    cars: [{ ...raw.cars[0], aero: 5 }],
  })!
  assert.equal(c.cars[0].aero, undefined)
  assert.equal(c.designs?.[0]?.[0]?.aero, undefined)
  assert.equal(c.cars.length, 1)
  assert.equal(c.designs?.[2], undefined)
  assert.equal(c.designs?.[0]?.length, 3)
  assert.equal(c.designs?.[0]?.[0]?.layers?.length, MAX_VINYL_LAYERS)
  assert.equal(c.designs?.[0]?.[0]?.layers?.[0].slide, 0)
  assert.equal(c.designs?.[0]?.[1], null)
  assert.equal(c.designs?.[0]?.[0]?.paint, stock(0).paint)
  assert.equal(c.cars[0].mods.engine, 0)
  assert.equal(networkVersion, 18)
})
test('drafts, affordability, sorting, three independent look slots; no accidental free purchases or stat resets', () => {
  const c = new Career(),
    g = new Garage(c)
  g.act('tab', 'style')
  const start = c.p.credits
  assert.equal(g.act('aero', '2'), false)
  assert.ok(g.act('aero', '1'))
  assert.ok(g.act('addlayer', ''))
  assert.ok(g.act('addlayer', ''))
  assert.equal(g.price, 1010)
  assert.ok(g.act('savedesign', ''))
  assert.equal(c.p.credits, start)
  assert.equal(c.build.layers, undefined)
  assert.ok(g.act('revert', ''))
  assert.ok(g.act('loaddesign', ''))
  assert.equal(g.price, 1010)
  assert.ok(g.act('apply', ''))
  assert.equal(c.p.credits, start - 1010)
  g.act('layer', '1')
  g.act('layeredit', 'down')
  assert.equal(g.price, 0)
  assert.ok(g.changed)
  g.act('apply', '')
  assert.ok(g.act('layeredit', 'color'))
  g.act('designslot', '1')
  g.act('savedesign', '')
  assert.equal(g.price, 180)
  c.p.credits = 10
  assert.equal(g.act('apply', ''), false)
  assert.equal(c.p.credits, 10)
  const loaded = parseSave(exportSave(c.p))!
  assert.deepEqual(loaded.cars, c.p.cars)
  assert.deepEqual(loaded.designs, c.p.designs)
  const g2 = new Garage(new Career(loaded))
  g2.act('tab', 'style')
  g2.act('designslot', '1')
  g2.act('loaddesign', '')
  assert.equal(g2.price, 180)
  for (let i=2;i<MAX_VINYL_LAYERS;i++) assert.ok(g2.act('addlayer', ''))
  assert.equal(g2.act('addlayer', ''), false)
  c.p.cars.push(stock(8))
  c.p.car = 8
  const second = new Garage(c)
  second.act('tab', 'style')
  assert.equal(second.act('loaddesign', ''), false)
  for (const upgrade of Object.keys(parts) as Upgrade[]) {
    assert.ok(compareParts(c.build, upgrade).length)
    const previous = structuredClone(c.build)
    compareParts(c.build, upgrade)
    assert.deepEqual(c.build, previous)
  }
})
test('district unlocks use actual duel results, layered designs never bypass crew entitlement', () => {
  const c = new Career(),
    g = new Garage(c)
  g.act('tab', 'style')
  for (let n = 0; n < 4; n++) {
    const candidates = events.map((e, i) => ({ e, i })).filter((o) => o.e.area === n && rivalCount(o.e))
    const win = candidates[0].i,
      other = events.findIndex((e, i) => i !== win && e.area === n)
    c.p.wins.push(win, other)
    Object.assign(c.p, {
      crowns: Array.from({ length: n + 1 }, (_, area) => ({ area, after: (area + 1) * 2, best: 91 })),
    })
    assert.ok(g.act('aero', String(n + 2)), aeroKits[n + 2].name)
    assert.equal(g.price, aeroKits[n + 2].price)
    c.p.credits = 9999
    assert.ok(g.act('apply', ''))
    assert.equal(c.p.credits, 9999 - aeroKits[n + 2].price)
  }
  const bs = stock()
  assert.equal(installCost(bs, structuredClone(bs)), 0)
})
test('actual GLBs receive distinct crew hardware + conforming independently movable two-sided layer geometry on ten shell shapes', async () => {
  for (const [id, m] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + m.shape + '.glb', import.meta.url))
    const shell = await decodeShell(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      m.shape,
    )
    const car = stock(id)
    assert.deepEqual(studioParts(shell, car), [])
    let prev = ''
    for (let k = 1; k <= 5; k++) {
      car.aero = k
      const parts = kitTrim(car)
      const sig = parts.map((p) => p.name).join(',')
      assert.ok(
        parts.length && parts.every((p) => p.indices.length >= 12 && p.positions.every(Number.isFinite)),
      )
      assert.notEqual(sig, prev)
      prev = sig
    }
    delete car.aero
    car.layers = [newLayer(0), newLayer(1), newLayer(2)]
    const layers = studioParts(shell, car)
    assert.equal(layers.length, 3, m.name)
    for (const layer of layers) {
      assert.ok(layer.indices.length >= 12 && layer.positions.length / 3 < 65535, m.name)
      const x = layer.positions.filter((_, i) => i % 3 === 0)
      assert.ok(Math.min(...x) < -0.75 && Math.max(...x) > 0.75, m.name)
    }
    car.layers[0].placement = { ...car.layers[0].placement!, u: .4, angle: -30 }
    const moved = studioParts(shell, car)
    assert.notDeepEqual(moved[0].positions, layers[0].positions)
    assert.deepEqual(moved[1].positions, layers[1].positions)
    car.layers[1].motif = 3
    assert.notDeepEqual(studioParts(shell, car)[1].positions, moved[1].positions)
  }
})

test('same vehicle in separate pilot slots never inherits the other pilot’s look, entitlement, drafts or bill', () => {
  const store = new Map<string, string>(),
    disk = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
    }
  const v = new Vault(disk),
    a = new Career().p
  // A legacy legitimate district capture in A; B has never competed.
  const duel = events.findIndex((e) => e.area === 0 && rivalCount(e)),
    other = events.findIndex((e, id) => id !== duel && e.area === 0)
  a.wins = [duel, other]
  a.name = 'Alpha'
  const beta = new Career().p
  beta.name = 'Beta'
  disk.setItem(saveKey(0), JSON.stringify({ ...a, crowns: undefined }))
  disk.setItem(saveKey(1), JSON.stringify(beta))
  v.load(0)
  let g = new Garage(new Career(v.profile))
  g.act('tab', 'style')
  assert.ok(g.act('aero', '2'))
  g.act('addlayer', '')
  g.act('savedesign', '')
  g.act('apply', '')
  assert.ok(v.flush())
  assert.ok(v.select(1))
  g = new Garage(new Career(v.profile))
  g.act('tab', 'style')
  assert.equal(g.act('loaddesign', ''), false)
  assert.equal(g.act('aero', '2'), false)
  assert.deepEqual(v.profile.cars[0], stock(0))
  assert.equal(v.profile.credits, beta.credits)
  assert.ok(v.select(0))
  assert.equal(v.profile.name, 'Alpha')
  assert.equal(v.profile.cars[0].aero, 2)
  assert.ok(v.profile.designs?.[0]?.[0])
  assert.equal(v.profile.credits, a.credits - 1130)
})

test('browsing the ten dealership cars describes each stock character without buying it or changing the active driver car', () => {
  const c = new Career(),
    g = new Garage(c)
  const active = c.p.car,
    money = c.p.credits
  const notes = new Set<string>()
  for (let i = 0; i < models.length; i++) {
    const panel = g.panel()
    const note = panel.match(/class="fine factory-note"[^>]*><b>[^<]+<\/b> ([^<]+)<\/p>/)?.[1]
    assert.ok(note && note.length > 40)
    notes.add(note)
    g.act('browse', '1')
  }
  assert.equal(notes.size, models.length)
  assert.equal(c.p.car, active)
  assert.equal(c.p.credits, money)
})
