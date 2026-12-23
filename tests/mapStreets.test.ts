import assert from 'node:assert/strict'
import test from 'node:test'
import { roads, connections, junctions } from '../shared/roads'
import { drawStreets } from '../src/ui/mapStreets'

test('street strokes open each real centreline separately, with a continuous asphalt layer above all casings', () => {
  const initial = globalThis.Path2D
  class Pen {
    starts: number[][] = []
    segments = 0
    loops = 0
    moveTo(x: number, z: number) {
      this.starts.push([x, z])
    }
    lineTo() {
      this.segments++
    }
    closePath() {
      this.loops++
    }
  }
  const widths = new Set(roads.map((r, i) => (i ? r.halfWidth : -r.halfWidth)))
  globalThis.Path2D = Pen as unknown as typeof Path2D
  try {
    for (const zoom of [undefined, 0.14, 0.75]) {
      const drawn: { ink: string; path: Pen; width: number }[] = []
      const g = {
        strokeStyle: '',
        lineWidth: 0,
        stroke(p: Pen) {
          drawn.push({ ink: this.strokeStyle, path: p, width: this.lineWidth })
        },
      }
      drawStreets(g as unknown as CanvasRenderingContext2D, zoom)
      const n = widths.size,
        layers = zoom ? 3 : 2
      assert.equal(drawn.length, n * layers)
      const base = drawn.slice(0, n)
      assert.deepEqual(
        base
          .flatMap((v) => v.path.starts)
          .map(String)
          .sort(),
        roads.map((r) => String([r.samples[0].x, r.samples[0].z])).sort(),
      )
      assert.equal(
        base.reduce((a, b) => a + b.path.segments, 0),
        roads.reduce((a, r) => a + r.samples.length - 1, 0),
      )
      assert.equal(
        base.reduce((a, b) => a + b.path.loops, 0),
        roads.filter((r) => r.loop).length,
      )
      for (let layer = 0; layer < layers; layer++) {
        const part = drawn.slice(layer * n, (layer + 1) * n)
        assert.equal(
          new Set(part.map((b) => b.ink)).size,
          zoom && layer ? 2 : 1,
          'only the atlas ring has a different road class',
        )
        if (layer)
          for (let i = 0; i < n; i++) {
            assert.equal(part[i].path, base[i].path)
            assert.ok(part[i].width < drawn[(layer - 1) * n + i].width)
          }
      }
    }
    for (const [i, links] of connections.entries())
      for (const c of links)
        assert.ok(c.road.nearest(junctions[i]).d < 0.02, 'paint must not mask a disconnected graph')
  } finally {
    if (initial) globalThis.Path2D = initial
    else Reflect.deleteProperty(globalThis, 'Path2D')
  }
})
