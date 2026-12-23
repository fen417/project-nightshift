import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import {
  closureDepth,
  closureHeight,
  closureShell,
  closureVertex,
  sectionCount,
  type RouteClosure,
} from '../../shared/routeClosures'
import { Batch } from './geometry'

const shell = 0x182333
// Paint *into* each face instead of floating decals millimetres above it.
// This also works on a 16-bit depth buffer with the cockpit's very near clip.
export function routeClosureMesh(plan: readonly RouteClosure[], scene: Scene, material: Material) {
  if (!plan.length) return
  const b = new Batch()
  for (const g of plan) {
    closureShell(g, (p, q, r, s, face) => {
      if (face !== 0 && face !== 2) b.quad(p, q, r, s, shell)
    })
    const n = sectionCount(g),
      w = (g.right - g.left) / n
    for (const side of [-1, 1]) {
      const z = (side * closureDepth) / 2
      for (let i = 0; i < n; i++) {
        const left = g.left + w * i,
          right = left + w,
          c = (left + right) / 2
        const band = (
          h0: number,
          h1: number,
          l0: number,
          r0: number,
          l1: number,
          r1: number,
          color = shell,
        ) => {
          const v = (x: number, y: number) => closureVertex(g, x, y, z)
          b.quad(v(l0, h0), v(r0, h0), v(r1, h1), v(l1, h1), color, color === shell ? 0 : 2)
        }
        const fill = (h0: number, h1: number, color = shell) => band(h0, h1, left, right, left, right, color)
        fill(-0.1, 0.19)
        fill(0.19, 0.26, 0xf7a52a)
        fill(0.26, 0.34)
        // Make the dark substrate and luminous strokes share exact vertices.
        // No coplanar backdrop; the visual surface stays on the collider.
        if (g.turn) {
          const stripe = (
            lo: number,
            hi: number,
            a: number,
            d: number,
            b0: number,
            e: number,
            color: number,
          ) => {
            const [l0, r0] = [a, d].sort((x, y) => x - y),
              [l1, r1] = [b0, e].sort((x, y) => x - y)
            band(lo, hi, left, l0, left, l1)
            band(lo, hi, l0, r0, l1, r1, color)
            band(lo, hi, r0, right, r1, right)
          }
          const a = c - 0.73 * g.turn,
            m = c + 0.16 * g.turn,
            t = c + 0.76 * g.turn
          stripe(0.34, 0.82, a, m, m, t, 0xffcc4b)
          stripe(0.82, 1.31, m, t, a, m, 0xffe18a)
        } else {
          // No unambiguous legal left/right direction. Two converging hatch
          // bands form a balanced warning, not an arrow for the wrong road.
          const boundary = (d: number) => [
            left,
            c - d - 0.19,
            c - d + 0.19,
            c + d - 0.19,
            c + d + 0.19,
            right,
          ]
          const paint = (h: number, k: number, a: number[], d: number[]) => {
            for (let j = 0; j < 5; j++) band(h, k, a[j], a[j + 1], d[j], d[j + 1], j % 2 ? 0xffc34a : shell)
          }
          const wide = boundary(0.7),
            mid = boundary(0.19)
          paint(0.34, 0.825, wide, mid)
          paint(0.825, 1.31, mid, wide)
        }
        fill(1.31, closureHeight - 0.12)
        fill(closureHeight - 0.12, closureHeight - 0.04, 0xffcf54)
        fill(closureHeight - 0.04, closureHeight)
      }
    }
  }
  const mesh = b.mesh('race-route-closures', scene, material, 'static')
  mesh.freezeWorldMatrix()
  return mesh
}
