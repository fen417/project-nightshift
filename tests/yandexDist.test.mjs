import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, truncateSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspectYandexDist } from '../scripts/check-yandex-dist.mjs'

function withDist(callback) {
  const dir = mkdtempSync(join(tmpdir(), 'nightshift-dist-'))
  try {
    return callback(dir)
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
}
test('Yandex archive checker counts unpacked bytes and requires root index', () =>
  withDist((dir) => {
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'assets', 'game.js'), 'abc')
    assert.throws(() => inspectYandexDist(dir), /Missing root index/)
    writeFileSync(join(dir, 'index.html'), '<html>')
    assert.deepEqual(inspectYandexDist(dir), { files: 2, bytes: 9, limit: 100000000, remaining: 99999991 })
    truncateSync(join(dir, 'assets', 'game.js'), 100_000_001)
    assert.throws(() => inspectYandexDist(dir), /exceeds 100 MB/)
  }))
test('Yandex archive checker rejects spaces, Cyrillic paths and symlinks', () =>
  withDist((dir) => {
    writeFileSync(join(dir, 'index.html'), '<html>')
    for (const name of ['bad name.js', 'город.js']) {
      writeFileSync(join(dir, name), 'x')
      assert.throws(() => inspectYandexDist(dir), /Non-ASCII or whitespace/)
      rmSync(join(dir, name))
    }
    if (process.platform !== 'win32') {
      symlinkSync(join(dir, 'index.html'), join(dir, 'alias.html'))
      assert.throws(() => inspectYandexDist(dir), /Symlink/)
    }
  }))
