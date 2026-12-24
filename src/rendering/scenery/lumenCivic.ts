// Two open, purpose-built blocks break the street wall. Everything is batched by
// block; their silhouette, glass lobby and garden arcade survive on Low.
import { sailsBeacon } from './streetLandmarks'
import { lumenBlocks } from '../../../shared/lumen'
import { ground } from '../../../shared/roads'
import { Batch } from '../geometry'
import { Front } from '../frontage'
import type { Landscape } from './kit'

export function lumenCivic(ctx: Partial<Pick<Landscape, 'far'>>) {
  if (!ctx.far) return
  for (const [row, col] of [
    [5, 3],
    [6, 0],
  ]) {
    const b = lumenBlocks.find((b) => b.row === row && b.col === col)!
    const mesh = new Batch(),
      x = (b.x0 + b.x1) / 2,
      z = (b.z0 + b.z1) / 2
    const a = new Front(mesh, { x, z, yaw: 0 }, ground(x, z) + 0.202)
    const w = b.x1 - b.x0,
      d = b.z1 - b.z0
    // Extent stops at the lot; exposed faces continue below ground / terrain.
    a.box(0, -0.65, 0, w, 1.29, d, row === 5 ? 0x927b6b : 0x566249, 10)
    if (row === 5) {
      sailsBeacon(a)
      // House of Sails: low concert hall, fan-fold copper canopy, glass foyer,
      // backstage fly tower. A generous square to its south frames the lobby.
      a.box(0, 7.8, 5, 57, 15.6, 20, 0xa18261, 23)
      a.box(12, 14, 9, 17, 28, 10.8, 0x59606a, 12)
      a.box(0, 5.2, -8, 55, 10.4, 6.5, 0x426377, 22)
      for (let i = 0; i < 6; i++) {
        const l = -31 + i * 10.3,
          r = l + 10.3,
          top = 13.2 + Math.min(i, 5 - i) * 1.5
        mesh.quad(
          a.at(l, top, -14),
          a.at(r, top + 3, -14),
          a.at(r, 18.6, 14),
          a.at(l, 15.6, 14),
          0x8e795f,
          11,
        )
        mesh.quad(
          a.at(r, top + 3, -14),
          a.at(r, top, -14),
          a.at(r, 15.6, 14),
          a.at(r, 18.6, 14),
          0x42596a,
          22,
        )
        a.box(l + 0.45, 5.8, -11.7, 0.65, 11.6, 0.86, 0xb39c7b)
        mesh.beam(a.at(l, top, -14), a.at(r, top + 3, -14), 0.15, 0xe4be8b)
      }
      for (const sign of [-1, 1])
        for (let i = 0; i < 3; i++) {
          a.box(sign * (14 + i * 5), 0.28, -d / 2 + 8, 3.4, 0.56, 1, 0xa9957e)
          a.box(sign * (14 + i * 5), 0.57, -d / 2 + 8, 3.6, 0.13, 1.14, 0x4a4143)
        }
    } else {
      // Garden crescent: covered promenade, service pavilion and two rows of
      // stylised clipped trees. The east frontage retains its apartment doors.
      const gx = -w * 0.18
      a.box(gx, 0.013, 0, 8, 0.02, d - 0.3, 0xb8a28a, 10)
      for (let i = 0; i < 7; i++) {
        const p = (i - 3) * 8
        for (const sign of [-1, 1]) {
          const xx = gx + sign * 4.22
          a.box(xx, 2.37, p, 0.37, 4.74, 0.37, 0x918069)
          a.box(xx, 4.72, p, 0.48, 0.29, 8.38, 0x6c7467)
          const tree = xx + sign * 9
          a.box(tree, 1.5, p, 0.49, 3.0, 0.47, 0x665143)
          a.box(tree, 3.85, p, 3.6, 2.62, 3.87, 0x465d50)
          a.box(tree, 5.36, p, 2.67, 1.18, 2.82, 0x516b55)
        }
        a.box(gx, 4.8, p, 9.23, 0.28, 0.56, 0x847b60)
      }
      a.box(w * 0.09, 1.65, -d * 0.29, 7.1, 3.3, 5.6, 0x8a7662, 23)
      a.box(w * 0.09, 3.48, -d * 0.29, 8.68, 0.36, 6.77, 0x56666b)
    }
    ctx.far(mesh, row === 5 ? 'Люмен · Дом парусов' : 'Люмен · Южные сады', false, 470)
  }
}
