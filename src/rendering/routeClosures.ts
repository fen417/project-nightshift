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
        // Split the perimeter into a dark plinth, anchor recesses and
        // retroreflective tabs, keeping every point on the shared shell.
        const rim = (h: number, k: number, lo: number, hi: number, col: number, light = 0) => {
          const v = (x: number, y: number) => closureVertex(g, left + x * w, y, z)
          b.quad(v(lo, h), v(hi, h), v(hi, k), v(lo, k), col, light)
        }
        rim(-0.1, 0.111, 0, 1, 0x323c46)
        for (const u of [0, 0.5]) {
          rim(0.111, 0.19, u, u + 0.064, 0x697781)
          rim(0.111, 0.19, u + 0.064, u + 0.149, 0x12171f)
          rim(0.111, 0.19, u + 0.149, u + 0.5, 0x445365)
        }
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
        rim(1.31, 1.365, 0, 1, 0x566573)
        rim(1.365, 1.44, 0, 1, 0x293544)
        rim(1.44, 1.52, 0, 0.048, 0x637078)
        rim(1.44, 1.52, 0.048, 0.162, 0xffe6b2, 2)
        rim(1.44, 1.52, 0.162, 0.838, 0x9f6221)
        rim(1.44, 1.52, 0.838, 0.952, 0xffe6b2, 2)
        rim(1.44, 1.52, 0.952, 1, 0x637078)
        rim(1.52, closureHeight, 0, 1, 0x435266)
      }
    }
  }
  const mesh = b.mesh('race-route-closures', scene, material, 'static')
  mesh.freezeWorldMatrix()
  return mesh
}
