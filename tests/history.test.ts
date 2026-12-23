import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { patchNotes } from '../src/ui/patchNotes'

test('history starts with this build and covers every earlier package version once', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(patchNotes[0].version, version)
  const versions = patchNotes.map((entry) => entry.version)
  const previous = Array.from({ length: 22 }, (_, i) => `0.${i + 1}.0`).concat('0.16.1', '0.18.1', '0.22.1', '0.22.2', '0.23.0', '0.23.1', '0.23.2', '0.23.4')
  for (const historical of previous) assert.ok(versions.includes(historical), historical)
  assert.equal(new Set(versions).size, versions.length)
  assert.deepEqual(
    versions,
    [...versions].sort((a, b) => b.localeCompare(a, 'en', { numeric: true })),
  )
  const lines = patchNotes.flatMap((entry) => entry.changes)
  assert.equal(new Set(lines).size, lines.length)
  for (const note of patchNotes) {
    assert.match(note.version, /^\d+\.\d+\.\d+$/)
    assert.ok(note.title.trim() && note.changes.length)
    for (const text of [note.title, ...note.changes]) assert.ok(text.trim() && !/[<>]/.test(text))
  }
})
