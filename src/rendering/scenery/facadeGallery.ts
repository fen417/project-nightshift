import type { Front } from '../frontage'
import type { Bay, RetailParcel } from './lumenRetailDesign'

// Palette changes are driven by the address's street, not random brighter
// signs. Every opaque reveal belongs to the existing shell/fittings batches.
export type Gallery = 'exchange' | 'theatre' | 'terrace' | 'mirage'
export function galleryStreet(p: RetailParcel): Exclude<Gallery, 'mirage'> | undefined {
  const { row, side } = p
  if ((row === 1 && side === 'north') || (row === 2 && side === 'south')) return 'exchange'
  if ((row === 5 && side === 'south') || (row === 6 && side === 'north')) return 'theatre'
  if ((row === 4 && side === 'south') || (row === 5 && side === 'north')) return 'terrace'
}
const palettes = {
  exchange: { jamb: 0xa39b8a, metal: 0x565b58, sill: 0x6c706d, wall: 0x857866, lit: 0xffdfa8 },
  theatre: { jamb: 0x966654, metal: 0x916449, sill: 0x654940, wall: 0x775652, lit: 0xffbd86 },
  terrace: { jamb: 0x888e82, metal: 0x485d5a, sill: 0x6b786a, wall: 0x6e8379, lit: 0xe6deb7 },
  mirage: { jamb: 0xc4ab92, metal: 0x82745c, sill: 0x916b5a, wall: 0xae9176, lit: 0xffd39a },
}
export const galleryLight = (g: Gallery) => palettes[g].lit
// The visible front and its single horizontal return are enough for a recessed
// sill/rail; invisible box back, bottom and ends do not consume Low geometry.
function ledge(
  a: Front,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  top = true,
) {
  a.panel(x, y - h / 2, z, w, h, color)
  const plane = top ? y : y - h
  a.b.quad(
    a.at(x - w / 2, plane, z),
    a.at(x + w / 2, plane, z),
    a.at(x + w / 2, plane, z + d),
    a.at(x - w / 2, plane, z + d),
    color,
  )
}
function mullion(a: Front, x: number, lo: number, hi: number, z: number, w: number, color: number) {
  a.panel(x, (lo + hi) / 2, z, w, hi - lo, color, 11)
  const u = x + w * 0.5
  a.b.quad(a.at(u, lo, z), a.at(u, lo, z + 0.115), a.at(u, hi, z + 0.115), a.at(u, hi, z), color, 11)
}

/** An open display with a solid sill, broad angled reveals and a recessed
 * pane frame. Do not put an opaque "glass" plane across the opening:
 * the real room remains visible from the moving car, not just straight on. */
export function galleryReveal(
  a: Front,
  g: Gallery,
  x: number,
  w: number,
  y: number,
  h: number,
  z: number,
  key: number,
) {
  const p = palettes[g],
    half = w / 2,
    reveal = Math.min(0.31, w * 0.075),
    recess = 0.36
  const top = y + h
  for (const side of [-1, 1]) {
    const at = (u: number, v: number, d: number) => a.at(x + side * (half - u), v, z + d)
    a.b.quad(at(0, y, 0), at(0, top, 0), at(reveal, top, recess), at(reveal, y, recess), p.jamb)
    a.b.quad(
      at(reveal, y, recess),
      at(reveal, top, recess),
      at(reveal + 0.08, top, recess),
      at(reveal + 0.08, y, recess),
      p.metal,
      11,
    )
  }
  ledge(a, x, y, z - 0.07, w, 0.16, 0.48, p.sill)
  a.b.quad(
    a.at(x - half, top, z),
    a.at(x + half, top, z),
    a.at(x + half - reveal, top - 0.16, z + recess),
    a.at(x - half + reveal, top - 0.16, z + recess),
    p.sill,
  )
  a.panel(x, top - 0.195, z + recess, w - reveal * 2, 0.07, p.metal, 11)
  // An upper transom in smoked glass. Only the upper strip, NOT the display opening.
  const rail = top - 0.46
  a.panel(
    x,
    rail + 0.11,
    z + recess + 0.025,
    w - reveal * 2 - 0.1,
    0.44,
    g === 'terrace' ? 0x657b72 : 0x8b765e,
    20,
  )
  a.panel(x, rail - 0.12, z + recess, w - reveal * 2, 0.085, p.metal, 11)
  const n = g === 'exchange' ? Math.max(2, Math.min(4, Math.round(w / 2.7))) : g === 'theatre' ? 2 : 3
  for (let i = 1; i < n; i++) {
    const u = x - half + reveal + ((w - 2 * reveal) * i) / n
    mullion(a, u, y, rail - 0.12, z + recess, 0.08, p.metal)
  }
  // Lighting is a small recessed strip, not a glowing window-sized quad.
  if (key % 4 !== 0) a.panel(x, top - 0.1, z + 0.19, w - reveal * 2 - 0.18, 0.045, p.lit, 2)
}

/** Glazing beads and sill edge belong to the existing recessed gallery.
 * Actual extrusion remains within the open original frame; the room is
 * never covered by a new opaque plane. Only optional detail recipes call it. */
export function galleryProfiles(
  a: Front, g: Gallery, x: number, w: number, y: number, h: number, z: number, tier: 1 | 2,
) {
  const p=palettes[g], reveal=Math.min(.31,w*.075), half=w*.5, top=y+h, recess=.36
  const l=x-half+reveal+.044,r=x+half-reveal-.044, rail=top-.46
  if(r-l<.62)return
  if(tier===1){
    // Two-stage limestone/metal sill, anchored in the stock sill's return.
    a.box(x,y+.019,z+.102,r-l+.085,.045,.17,p.sill)
    a.box(x,top-.188,z+recess-.043,r-l,.053,.105,p.metal,11)
    for(const q of [l,r])a.box(q,(y+rail-.12)*.5,z+recess-.028,.045,rail-.12-y,.085,p.metal,11)
  }else{
    // High adds recessed gaskets on the REAL mullions, not invented extra
    // mullion spacing. Ground-floor displays retain their interior sightline.
    const n=g==='exchange'?Math.max(2,Math.min(4,Math.round(w/2.7))):g==='theatre'?2:3
    for(let i=1;i<n;i++){
      const q=x-half+reveal+(w-2*reveal)*i/n
      a.box(q,(y+rail-.12)*.5,z+recess-.026,.034,rail-.12-y,.067,p.metal,11)
    }
    a.box(x,rail-.124,z+recess-.026,r-l,.039,.069,p.metal,11)
  }
}

/** Far-stage interior architecture. Broad, real planes provide parallax in
 * Low. High adds merchandise via the shared streamed shopFittings layers. */
export function galleryRoom(
  a: Front,
  g: Gallery,
  x: number,
  w: number,
  height: number,
  back: number,
  key: number,
  use?: Bay['t']['use'],
) {
  const p = palettes[g]
  const roomTone = use ? (g === 'exchange' ? 0xb2a084 : g === 'theatre' ? 0xb98e6c : 0xa8a58a) : p.wall
  a.panel(x, height * 0.5, back, w, height, roomTone)
  const shadow = g === 'exchange' ? 0x465457 : g === 'theatre' ? 0x573a36 : 0x435a53
  for (const side of [-1, 1]) {
    const u = x + side * w * 0.48
    a.b.quad(a.at(u, 0.05, 0.48), a.at(u, 0.05, back), a.at(u, height, back), a.at(u, height, 0.48), shadow)
  }
  a.b.quad(
    a.at(x - w / 2, height, 0.4),
    a.at(x + w / 2, height, 0.4),
    a.at(x + w / 2, height, back),
    a.at(x - w / 2, height, back),
    0x7c7466,
  )
  // Not a fake glowing image: the closed rear wall has variable backlit
  // panel or shelves, in front of it are deep reveals/real merchandise.
  const n = Math.max(2, Math.min(4, Math.round(w / 2.6)))
  for (let j = 0; j < n; j++) {
    const u = x + w * ((j + 0.5) / n - 0.5),
      ww = w / n - 0.16
    const active = (key + j * 3) % 5 !== 0
    // Tenant rear wall: amber wall wash, wood joinery and fully opaque dark
    // alcoves. The front is OPEN, so these depths remain visible edge-on.
    if (use) {
      const cafe = ['coffee', 'trattoria', 'noodles', 'bakery'].includes(use)
      const shopWood = cafe ? 0x775741 : g === 'terrace' ? 0x696c56 : 0x6a655a
      const cap = height * (cafe ? 0.79 : 0.84)
      a.panel(u, height * 0.52, back - 0.043, ww, height * 0.86, shopWood)
      a.panel(
        u,
        height * 0.59,
        back - 0.061,
        ww - 0.13,
        height * 0.43,
        active ? roomTone : shadow,
        active ? 20 : 0,
      )
      ledge(a, u, height * 0.33, back - 0.29, ww, 0.12, 0.28, shopWood)
      a.panel(u, cap, back - 0.24, ww, 0.095, p.sill)
      if (active) a.panel(u, cap - 0.065, back - 0.225, ww * 0.82, 0.052, p.lit, 2)
      // Fine menus, shelves and merchandise already stream through the
      // existing shopFittings recipe; don't duplicate them in Low.
      if (cafe && j === 0) a.panel(u, height * 0.6, back - 0.075, ww * 0.34, 0.38, 0x54463c)
      continue
    }
    a.panel(u, height * 0.54, back - 0.07, ww, height * 0.64, shadow)
    a.panel(
      u,
      height * 0.54 + 0.05,
      back - 0.102,
      ww - 0.12,
      height * 0.64 - 0.16,
      active ? p.wall : 0x4b4b45,
      active ? 20 : 0,
    )
    ledge(a, u, height * 0.18, back - 0.25, ww, 0.1, 0.25, p.sill)
  }
  // One rear fascia light visible *under* the soffit. Avoid adding analytic
  // fixtures for each window; the baked light map carries the diffuse spill.
  if (key % 3 !== 1) a.panel(x, height - 0.14, back - 0.18, w * 0.74, 0.065, p.lit, 2)
}

export function recessedEntry(a: Front, bay: Bay, g: Gallery) {
  const p = palettes[g],
    w = bay.w,
    cx = w * 0.35,
    width = w * 0.246
  for (const side of [-1, 1]) {
    const x = cx + side * width * 0.5
    a.b.quad(a.at(x, 0.02, 0.04), a.at(x, 0.02, 0.62), a.at(x, 3.38, 0.62), a.at(x, 3.38, 0.04), p.jamb)
    mullion(a, x, 0, 3.38, 0.06, 0.09, p.metal)
  }
  ledge(a, cx, 3.585, -0.01, width + 0.15, 0.21, 0.64, p.jamb, false)
  ledge(a, cx, 0.113, -0.015, width, 0.113, 0.65, p.sill)
  // Two tall shaded sidelights accent the entrance without an extra source.
  for (const side of [-1, 1]) a.panel(cx + side * width * 0.42, 2.02, 0.56, 0.095, 1.62, p.lit, 2)
}

/** Inset shop-front projecting cornice for the colder financial/terrace
 * street. The long side faces actually taper, with a metal-lined underside. */
export function galleryCanopy(a: Front, b: Bay, g: Gallery) {
  const p = palettes[g],
    w = b.w * 0.61,
    cx = -b.w * 0.13,
    depth = g === 'exchange' ? 0.93 : 1.15
  const l = cx - w / 2,
    r = cx + w / 2
  a.b.quad(a.at(l, 3.54, -depth), a.at(r, 3.54, -depth), a.at(r, 3.72, 0.14), a.at(l, 3.72, 0.14), p.jamb)
  a.b.quad(a.at(l, 3.38, -depth), a.at(r, 3.38, -depth), a.at(r, 3.57, 0.14), a.at(l, 3.57, 0.14), p.sill)
  for (const x of [l, r])
    a.b.quad(
      a.at(x, 3.38, -depth),
      a.at(x, 3.54, -depth),
      a.at(x, 3.72, 0.14),
      a.at(x, 3.57, 0.14),
      p.metal,
      11,
    )
  a.panel(cx, 3.46, -depth, w, 0.16, p.metal, 11)
  // Glass-strip-sized highlights read from down the street, wall to wall.
  for (const u of [-0.3, 0.3]) {
    a.box(cx + w * u, 3.405, -0.61, Math.min(1.29, w * 0.2), 0.041, 0.09, p.lit, 2)
    a.b.beam(a.at(cx + w * u, 3.34, -depth + 0.06), a.at(cx + w * u, 2.71, 0.09), 0.038, p.metal, 11)
  }
}
