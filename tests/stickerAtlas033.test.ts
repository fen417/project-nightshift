import { test } from 'node:test'
import assert from 'node:assert/strict'
import { options } from '../shared/customization'
import { stickerCount, stickerUvRect } from '../shared/stickerAtlas'
import { vinylMotifs } from '../shared/vinylShapes'
import { extraDecalCount } from '../src/rendering/livery'
test('append-only sticker catalogue uses independent non-overlapping atlas cells', () => {
  assert.equal(stickerCount, 37)
  assert.equal(options.sticker.length - 1, stickerCount)
  assert.equal(stickerCount, 4 + extraDecalCount)
  assert.deepEqual(options.sticker.slice(1, 17), [
    'Нет',
    'Мастерская',
    'Лиора 07',
    'Закат',
    'After Hours',
    'Redline',
    'Liora Drift',
    'Neon Crew',
    'Midnight Circuit',
    'Night Run',
    'Harbour Works',
    'Ghost Run',
    'Touge Club',
    'Boost Lab',
    'Vega Racing',
    'Nocturne',
  ])
  assert.equal(options.sticker.at(-1), '1С')
  assert.deepEqual(stickerUvRect(36), [0, 0.0078125, 0.25, 0.0546875])
  assert.equal(stickerUvRect(0), undefined)
  assert.equal(stickerUvRect(stickerCount), undefined)
  assert.equal(stickerUvRect(1.5), undefined)
  assert.deepEqual(stickerUvRect(1), [0, 0.75, 1, 0.125])
  const cells = Array.from({ length: stickerCount - 1 }, (_, i) => stickerUvRect(i + 1)!)
  for (const [i, [x, y, w, h]] of cells.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + w <= 1 && y + h <= 0.875)
    for (const [a, b, c, d] of cells.slice(i + 1))
      assert.ok(x + w <= a || a + c <= x || y + h <= b || b + d <= y, 'overlap at ' + i)
  }
  assert.equal(vinylMotifs.length, 44)
})
