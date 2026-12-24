import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Dispatcher, RadioTakeSelector, radioClip } from '../src/audio/dispatch'
import type { Dispatch, Pursuit } from '../shared/police/pursuit'
import clips from '../assets/sounds/pursuit-radio.json'
import { roads } from '../shared/roads'

test('new radio sprite includes city, model and color coverage with separated clips', () => {
  assert.equal(Object.keys(clips).length, 291)
  assert.equal(roads.length, 54)
  for (let i = 0; i < roads.length; ++i) assert.ok(radioClip('north.street.' + i))
  for (const voice of ['north', 'vector']) {
    for (let i = 0; i < 10; ++i) assert.ok(radioClip(voice + '.model.' + i))
    for (let i = 0; i < 18; ++i) assert.ok(radioClip(voice + '.color.' + i))
  }
  let end = -1
  for (const [offset, length, text] of Object.values(clips).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    assert.ok(Number(offset) - end >= 0.2)
    assert.ok(Number(length) > 0.32 && Number(length) < 5)
    assert.ok(String(text).trim().length > 0)
    end = Number(offset) + Number(length)
  }
  assert.ok(end < 667 && end > 660)
})

test('each phrase deck cycles all takes and avoids repeat at cycle boundary', () => {
  const groups = new Map<string, string[]>()
  for (const id of Object.keys(clips)) {
    const key = id.slice(0, id.lastIndexOf('.'))
    if (/(model|color|street)$/.test(key)) continue
    groups.set(key, [...(groups.get(key) ?? []), id])
  }
  for (const rand of [() => 0, () => 0.9999, Math.random]) {
    const selector = new RadioTakeSelector(rand)
    for (const [group, keys] of groups) {
      assert.ok(keys.length >= 2)
      let previous = ''
      for (let cycle = 0; cycle < 6; ++cycle) {
        const seen = new Set<string>()
        for (let i = 0; i < keys.length; ++i) {
          const id = selector.next(group)
          assert.notEqual(id, previous)
          assert.ok(keys.includes(id))
          seen.add(id)
          previous = id
        }
        assert.equal(seen.size, keys.length)
      }
    }
  }
})

test('all pursuit events select valid clips for both responding crews', () => {
  const events: Dispatch[] = [
    'speed',
    'crash',
    'damage',
    'identify',
    'dispatch',
    'level',
    'spotted',
    'search',
    'evade',
    'bust',
    'disabled',
    'collapse',
    'reckless',
    'mess',
    'contact',
    'block',
    'breach',
    'spikes',
    'flat',
    'slow',
  ]
  for (const event of events)
    for (const rand of [() => 0.1, () => 0.9]) {
      const dispatch = new Dispatcher(rand)
      const fake = {
        now: 100,
        active: true,
        observed: true,
        signals: [event],
        level: 3,
        street: 0,
        arrest: 1,
        warning: true,
        unitCount: 2,
        nearestDistance: 10,
        player: { speed: 20, build: { id: 0, paint: '#ffffff' } },
      } as unknown as Pursuit
      dispatch.update(fake)
      let line = dispatch.next()
      assert.ok(line, event)
      while (line) {
        for (const id of line.ids) assert.ok(radioClip(id), id)
        assert.ok(line.text.length > 0)
        line = dispatch.next()
      }
    }
})
