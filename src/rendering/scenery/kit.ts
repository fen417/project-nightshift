import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { GroundLight } from '../groundLight'
import { Batch, type Point } from '../geometry'
import { Front } from '../frontage'
import { offset } from '../../../shared/roads'
import { sign } from '../cityAtlas'
import type { Print } from '../prints'

import type { DetailRecipe } from '../detailStream'
export interface Landscape {
  /** Register small optional detail in world coordinates. Low never invokes build(). */
  detail: (recipe: DetailRecipe) => void
  scene: Scene
  city: ShaderMaterial
  lights: ShaderMaterial
  light: GroundLight
  /** Landscape cells require unshared, permanent ground, granite or conifer quads. */
  far: (batch: Batch, name: string, glow?: boolean, reach?: number, landscape?: boolean) => void
}
export const circle = Math.PI * 2
export const steel = 0x2e3846,
  night = 0x141d2b,
  rail = 0x768595,
  brass = 0xe99544
export function visible(b: Batch) {
  for (let i = 3; i < b.col.length; i += 4) b.col[i] += 32
  return b
}
export function base(b: Batch, x: number, z: number, yaw = 0, y?: number) {
  return new Front(b, { x, z, yaw }, y)
}
export function plaque(a: Front, x: number, y: number, z: number, w: number, h: number, id: Print) {
  sign(a.b, offset(a.p, x, z), a.y + y, w, id, h)
}
export function lathe(
  a: Front,
  x: number,
  z: number,
  lo: number,
  hi: number,
  bottom: number,
  top: number,
  col: number,
  k = 0,
  n = 16,
) {
  const v = (j: number, r: number, y: number) =>
    a.at(x + Math.cos((j * circle) / n) * r, y, z + Math.sin((j * circle) / n) * r)
  for (let j = 0; j < n; j++)
    a.b.quad(
      v(j, bottom, lo),
      v(j + 1, bottom, lo),
      v(j + 1, top, hi),
      v(j, top, hi),
      col,
      k,
      (circle * bottom) / n,
      hi - lo,
    )
}
// Build a circular cross section in the plane normal to the pipe.
export function duct(b: Batch, from: Point, to: Point, r: number, ink: number, segments = 10, k = 0) {
  const x = to[0] - from[0],
    y = to[1] - from[1],
    z = to[2] - from[2]
  const len = Math.hypot(x, y, z) || 1,
    flat = Math.hypot(x, z)
  const u: Point = flat ? [z / flat, 0, -x / flat] : [1, 0, 0]
  const v: Point = [(y * u[2]) / len, (z * u[0] - x * u[2]) / len, (-y * u[0]) / len]
  const ring = (p: Point, j: number): Point => {
    const s = Math.sin((j * circle) / segments) * r,
      c = Math.cos((j * circle) / segments) * r
    return [p[0] + u[0] * s + v[0] * c, p[1] + u[1] * s + v[1] * c, p[2] + u[2] * s + v[2] * c]
  }
  for (let j = 0; j < segments; j++)
    b.quad(ring(from, j), ring(from, j + 1), ring(to, j + 1), ring(to, j), ink, k)
}
export function bulb(b: Batch, p: Point, r: number, color: number, k = 4) {
  for (const i of [0, 1]) {
    const q = (x: number, y: number): Point => [p[0] + (i ? 0 : x), p[1] + y, p[2] + (i ? x : 0)]
    b.quad(q(-r, -r), q(r, -r), q(r, r), q(-r, r), color, k)
  }
}
export function towerLight(a: Front, glow: Batch, x: number, h: number, z: number) {
  a.box(x, h, z, 0.58, 0.85, 0.58, 0xff2823, 18)
  bulb(glow, a.at(x, h, z), 4.3, 0xff2c17, 26)
}
