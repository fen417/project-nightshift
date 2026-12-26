import type { Scene } from '@babylonjs/core/scene'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch, pt, type Point } from './geometry'
import { vert } from './shaders'
import { workWalls, workFloor } from './workshopShaders'
import { nightBay } from './nightBay'
import { random, type Pose } from '../../shared/roads'

const ink = 0x0c131c,
  steel = 0x38495d,
  aluminium = 0x8793a1,
  teal = 0x15cdc4,
  ice = 0xb5eaff,
  red = 0xc83722
const signAtlas = (scene: Scene) => {
  const t = new DynamicTexture('Bay 07 graphics', { width: 2048, height: 1024 }, scene, true)
  const g = t.getContext() as CanvasRenderingContext2D
  g.textBaseline = 'middle'
  g.fillStyle = '#101923'
  g.fillRect(0, 0, 2048, 1024)
  for (let i = 0; i < 36; i++) {
    g.fillStyle = i % 2 ? '#142331' : '#172938'
    g.fillRect(0, 14 * i, 2048, 13)
  }
  g.save()
  g.translate(8, 6)
  g.transform(1, 0, -0.265, 1, 0, 0)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = ['#216179', '#1fb5b3', '#49fbe0'][i]
    g.fillRect(244 + i * 100, 90, 72, 275)
  }
  g.fillStyle = '#ddeff5'
  g.font = '900 278px "Exo 2 Variable",Arial'
  g.fillText('NIGHT', 563, 235, 781)
  g.fillStyle = '#43e8d7'
  g.fillText('SHIFT', 1340, 235, 736)
  g.restore()
  g.font = 'bold 42px "IBM Plex Mono",monospace'
  g.fillStyle = '#92b5c6'
  g.fillText('L I O R A     /     M O T O R    W O R K S', 475, 431)
  g.fillStyle = '#ffc56d'
  g.fillText('0 7', 1725, 431)
  // Technical poster, stencil number and equipment safety labels share one texture.
  g.fillStyle = '#154b5b'
  g.fillRect(0, 512, 1024, 512)
  g.strokeStyle = '#276274'
  g.lineWidth = 2
  for (let i = 0; i < 40; i++) {
    g.beginPath()
    g.moveTo(i * 32, 512)
    g.lineTo(i * 32, 1024)
    g.moveTo(0, 512 + i * 32)
    g.lineTo(1024, 512 + i * 32)
    g.stroke()
  }
  g.strokeStyle = '#9cddd8'
  g.fillStyle = '#c6eeec'
  g.lineWidth = 4
  for (let i = 0; i < 5; i++) {
    const x = 151 + 143 * i,
      y = 826 - 25 * i
    g.strokeRect(x, y, 96, 53)
    g.strokeRect(x + 36, y + 53, 26, 74)
    g.beginPath()
    g.arc(x + 49, y + 138, 24, 0, Math.PI * 2)
    g.stroke()
  }
  g.font = 'bold 38px monospace'
  g.fillText('TECHNICAL FILE  //  L-5', 50, 580)
  g.fillText('NS • 26', 792, 964)
  g.fillStyle = '#b4c9cf'
  g.font = '900 420px "Exo 2 Variable",Arial'
  g.fillText('07', 1047, 785, 452)
  g.fillStyle = '#efaa42'
  g.fillRect(1536, 512, 512, 256)
  g.fillStyle = '#1d2225'
  g.font = '900 92px Arial'
  g.fillText('⚠   LIFT', 1570, 644, 432)
  g.fillStyle = '#ef5944'
  g.fillRect(1536, 768, 512, 256)
  g.fillStyle = '#fff3e0'
  g.fillText('FIRE  ↓', 1572, 905, 444)
  t.update()
  return t
}
export function workshopGeometry() {
  const batch = new Batch()
  const rng = random(389)
  const box = (
    p: Pose,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    k = 0,
  ) => batch.box(pt(p, y, x, z), w, h, d, color, k, p.yaw)
  const sign = (
    p: Pose,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    u = 0,
    v = 0.5,
    a = 1,
    b = 0.5,
  ) =>
    batch.quad(
      pt(p, y - h / 2, x - w / 2, z),
      pt(p, y - h / 2, x + w / 2, z),
      pt(p, y + h / 2, x + w / 2, z),
      pt(p, y + h / 2, x - w / 2, z),
      0xffffff,
      3,
      a - 0.004,
      b - 0.004,
      u + 0.002,
      v + 0.002,
    )
  const origin = { x: 0, z: 0, yaw: 0 }
  batch.box([0, 6.9, 0], 22.4, 0.24, 22.4, 0x111922)
  // Roof trusses, pipes, linear strip lights and suspended cables.
  for (let i = -3; i <= 3; i++) {
    const a = i * 3.31
    for (const y of [5.18, 6.55]) batch.box([0, y, a], 21, 0.13, 0.17, steel)
    for (let j = -5; j < 5; j++) {
      batch.beam([j * 2, 5.21, a], [j * 2 + 1, 6.55, a], 0.055, steel)
      batch.beam([j * 2 + 1, 6.55, a], [j * 2 + 2, 5.21, a], 0.055, steel)
    }
    if (Math.abs(i) > 1) continue
    for (const x of [-4.56, -1.82, 1.82, 4.56]) {
      for (const s of [-1, 1]) {
        batch.box([x, 5.58, a + 1.23 * s], 0.029, 2, 0.029, ink)
        batch.box([x, 4.72, a + 1.21 * s], 0.57, 0.1, 0.17, steel)
        batch.box([x + 0.113 * s, 4.594, a], 0.118, 0.057, 2.85, ice, 2)
      }
      batch.box([x, 4.67, a], 0.53, 0.094, 3.01, 0x232f39)
    }
  }
  for (const s of [-1, 1])
    for (const x of [2.68, 2.97, 3.2, 7.2, 7.45])
      batch.box([x * s, 5.38, 0], 0.098, 0.1, 21, x === 3.2 ? red : steel)
  // The perimeter carries four different elevations. Z is positive towards the outside of a wall.
  for (let i = 0; i < 4; i++) {
    const yaw = Math.PI * 0.5 * i
    const wall = { x: 10 * Math.sin(yaw), z: 10 * Math.cos(yaw), yaw }
    const put = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, k = 0) =>
      box(wall, x, y, z, w, h, d, c, k)
    put(0, 3.45, 0, 20.2, 7, 0.22, 0x364352, 1)
    put(0, 0.67, -0.14, 20, 1.34, 0.11, 0x141f2b)
    put(0, 0.12, -0.23, 20, 0.24, 0.15, ink)
    put(0, 1.31, -0.21, 20, 0.043, 0.037, teal)
    for (let j = -3; j < 3; j++) {
      const x = j * 3.3 + 1.65
      put(x, 4.87, -0.18, 3.12, 1.63, 0.12, 0x44677d, 4)
      for (let l = 0; l <= 4; l++) put(x - 1.52 + l * 0.76, 4.87, -0.25, 0.051, 1.68, 0.095, ink)
      for (let l = 0; l <= 2; l++) put(x, 4.07 + l * 0.8, -0.25, 3.1, 0.046, 0.095, ink)
      put(x, 3.55, -0.31, 2.79, 0.06, 0.17, ice, 2)
      put(x, 3.62, -0.3, 2.88, 0.1, 0.23, steel)
    }
    for (let j = -3; j <= 3; j++) {
      put(j * 3.3, 3.45, -0.21, 0.22, 6.9, 0.31, ink)
      put(j * 3.3, 3.45, -0.37, 0.29, 6.9, 0.078, steel)
      put(j * 3.3, 0.66, -0.38, 0.33, 1.32, 0.12, 0x394858)
      for (let k = 0; k < 4; k++) put(j * 3.3, 0.21 + 0.27 * k, -0.45, 0.31, 0.105, 0.036, 0xca7916)
    }
    const shutter = (cx: number) => {
      put(cx, 1.96, -0.49, 6.6, 3.92, 0.15, ink)
      for (let j = 0; j < 21; j++) {
        put(cx, 0.11 + 0.174 * j, -0.57, 6.23, 0.16, 0.142, j === 8 ? 0x1f626b : 0x52616e, 1)
        put(cx, 0.06 + 0.174 * j, -0.646, 6.23, 0.021, 0.034, 0x74828f)
      }
      for (const s of [-1, 1]) {
        put(cx + s * 3.18, 1.88, -0.61, 0.22, 3.76, 0.22, steel)
        put(cx + s * 3.18, 2.06, -0.728, 0.073, 3.37, 0.026, i === 1 ? 0xff873b : teal, 2)
      }
      put(cx, 3.83, -0.67, 6.64, 0.33, 0.42, steel)
      put(cx, 3.64, -0.72, 6.43, 0.05, 0.24, ice, 2)
      sign(wall, cx, 2.1, -0.67, 1.99, 1.95, 0.5, 0, 0.25, 0.5)
    }
    if (i === 1 || i === 2) shutter(i === 1 ? 0 : -3.3)
    // Steel tool chests, handles, perforated tool walls and service bottles.
    const bench = (cx: number, orange: boolean) => {
      put(cx, 1.57, -0.49, 3.06, 1.13, 0.13, 0x263745, 5)
      put(cx, 2.17, -0.64, 3.08, 0.12, 0.46, ink)
      put(cx, 2.09, -0.7, 3.01, 0.063, 0.13, ice, 2)
      put(cx, 0.99, -0.89, 3.11, 0.11, 0.94, 0x6b7273)
      for (let j = 0; j < 3; j++) {
        const a = cx + (j - 1) * 1.01
        put(a, 0.49, -0.85, 0.99, 0.88, 0.81, ink)
        for (let k = 0; k < 5; k++) {
          put(a, 0.179 + k * 0.16, -1.268, 0.946, 0.143, 0.05, orange ? 0xdc4428 : 0x27556a)
          put(a, 0.22 + k * 0.16, -1.307, 0.838, 0.022, 0.04, aluminium)
        }
        for (let k = 0; k < 6; k++) {
          const u = a - 0.413 + 0.157 * k
          if (rng() > 0.22) {
            const len = 0.21 + rng() * 0.28
            put(u, 1.93 - len / 2, -0.59, 0.021, len, 0.07, aluminium)
            put(u, 1.87, -0.61, 0.065, 0.135, 0.061, j === 0 ? teal : red)
          }
          if (rng() > 0.5) {
            const h = 0.134 + rng() * 0.21
            put(u, 1.045 + h / 2, -0.94, 0.105, h, 0.128, [0x1564a3, 0xe37422, 0xca2522, 0x8b9699][k % 4])
            put(u, 1.058 + h, -0.94, 0.07, 0.031, 0.059, ink)
          }
        }
      }
    }
    if (i === 0 || i === 3 || i === 2) bench(1.65, i === 3)
    if (i === 0 || i === 3) bench(-1.65, false)
    if (i === 0 || i === 1) bench(4.95, true)
    if (i === 1 || i === 2) sign(wall, 4.95, 2.88, -0.52, 2.4, 1.16, 0, 0, 0.5, 0.5)
    if (i === 3 || i === 0) sign(wall, -1.65, 2.89, -0.52, 2.63, 1.22, 0, 0, 0.5, 0.5)
    if (i === 2 || i === 3) {
      const cx = i === 2 ? 4.95 : -4.95
      for (const y of [0.23, 1.09, 1.95, 2.81]) {
        put(cx, y, -0.89, 2.89, 0.093, 0.73, steel)
        if (y === 2.81) continue
        for (let k = 0; k < 8; k++) {
          const u = cx - 1.18 + k * 0.331
          for (let j = 0; j < 18; j++) {
            const wheel = (a: number): Point =>
              pt(wall, y + 0.415 + 0.318 * Math.cos(a), u, -0.86 + 0.318 * Math.sin(a))
            const a = (j * Math.PI) / 9,
              b = a + Math.PI / 9,
              p = wheel(a),
              q = wheel(b)
            batch.beam(p, q, 0.143, j % 2 ? 0x12151a : 0x181c21)
          }
        }
      }
      for (const s of [-1, 1]) put(cx + 1.42 * s, 1.52, -1.1, 0.084, 3.03, 0.084, 0x236b83)
    }
    for (const s of [-1, 1]) {
      put(s * 7.8, 0.88, -0.87, 0.2, 0.8, 0.21, red)
      put(s * 7.8, 1.31, -0.87, 0.105, 0.124, 0.115, ink)
      sign(wall, s * 7.8, 1.77, -0.86, 0.56, 0.28, 0.75, 0, 0.25, 0.25)
    }
  }
  // Chamfered wall with the workshop lettering and a recessed luminous perimeter.
  const brand = { x: -7.53, z: 7.53, yaw: -Math.PI / 4 }
  box(brand, 0, 3.22, 0, 7.43, 6.67, 0.55, ink)
  for (let j = -27; j <= 27; j++) box(brand, j * 0.13, 2.35, -0.33, 0.073, 4.72, 0.12, 0x353c4b)
  box(brand, 0, 3.02, -0.45, 6.98, 1.87, 0.12, ink)
  sign(brand, 0, 3.02, -0.522, 6.87, 1.75)
  for (const s of [-1, 1]) {
    box(brand, s * 3.48, 2.37, -0.52, 0.082, 4.51, 0.08, teal, 2)
    box(brand, 0, 3.01 + s * 0.948, -0.52, 6.98, 0.027, 0.05, 0x54898d)
  }
  for (let k = 0; k < 5; k++) {
    box(brand, k * 1.29 - 2.58, 0.67, -0.91, 1.24, 1.34, 0.85, 0x26333e)
    for (let l = 0; l < 5; l++)
      box(brand, k * 1.29 - 2.58, 0.24 + l * 0.224, -1.34, 1.1, 0.029, 0.047, aluminium)
  }
  box(brand, 0, 1.376, -0.91, 6.56, 0.094, 1.05, ink)
  box(brand, 0, 1.38, -1.448, 6.39, 0.034, 0.046, teal, 2)
  // Keep both service posts beyond the full 8.3 m inspection orbit.
  for (const z of [-3.68, 3.68]) {
    const p = { ...origin, x: 8.32, z }
    box(p, 0, 0.08, 0, 1.32, 0.16, 0.88, ink)
    box(p, 0, 1.94, 0, 0.52, 3.88, 0.48, 0x25425d)
    box(p, 0, 1.91, -0.256, 0.32, 3.64, 0.053, ink)
    box(p, 0, 2.02, -0.29, 0.091, 3.11, 0.036, 0xff8951, 2)
    box(p, 0, 0.44, 0, 0.77, 0.41, 0.72, 0xc87a24)
    sign(p, 0, 1.49, -0.34, 0.458, 0.23, 0.75, 0.25, 0.25, 0.25)
    for (const s of [-1, 1])
      batch.beam(pt(p, 0.22, 0, 0), pt(p, 0.17, s * 1.13, -Math.sign(z) * 1.72), 0.112, 0xefa032)
  }
  return batch
}

export class Workshop {
  walls
  floor
  district
  private lit = true
  private enabled = false
  constructor(scene: Scene, reflection: MirrorTexture) {
    const material = (source: string) =>
      new ShaderMaterial(
        'Workshop',
        scene,
        { vertexSource: vert, fragmentSource: source },
        {
          attributes: ['position', 'uv', 'normal', 'color'],
          uniforms: ['world', 'worldViewProjection', 'projection', 'eye', 'trim', 'stretch', 'mirrors', 'night', 'driver', 'beamMount', 'streetLook'],
          samplers: source === workWalls ? ['atlas', 'district'] : ['reflection'],
        },
      )
    this.walls = material(workWalls)
    this.floor = material(workFloor)
    this.walls.backFaceCulling = this.floor.backFaceCulling = false
    this.walls.setTexture('atlas', signAtlas(scene))
    this.district = nightBay(scene)
    this.walls.setTexture('district', this.district)
    this.floor.setTexture('reflection', reflection)
    const room = workshopGeometry().mesh('hangar', scene, this.walls)
    const ring = new Batch()
    const at = (i: number, y: number): Point => [
      17 * Math.cos((i * Math.PI) / 64),
      y,
      17 * Math.sin((i * Math.PI) / 64),
    ]
    for (let i = 0; i < 128; i++)
      ring.quad(at(i, -0.5), at(i + 1, -0.5), at(i + 1, 29), at(i, 29), 0xffffff, 6)
    ring.quad([-18, 29, -18], [18, 29, -18], [18, 29, 18], [-18, 29, 18], 0xffffff, 6)
    const quay = ring.mesh('night quay', scene, this.walls)
    const concrete = new Batch()
    concrete.quad([-18, 0, -18], [18, 0, -18], [18, 0, 18], [-18, 0, 18], 0xffffff)
    const floor = concrete.mesh('epoxy', scene, this.floor)
    this.visible = (active: boolean) => {
      this.enabled = active
      room.setEnabled(active && !this.lit)
      quay.setEnabled(active && this.lit)
      floor.setEnabled(active)
      this.floor.setFloat('night', +this.lit)
    }
  }
  visible
  setNight(value: boolean) {
    if (value === this.lit) return
    this.lit = value
    this.visible(this.enabled)
  }
}
