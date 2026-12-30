import { displays, family, type Face, type Shape } from './cabinLayout'
import { atlasHeight, keycaps, type Legend } from './keycaps'
import { gauges, illumination } from './gauges'
import { oriaNavigation } from './oriaDisplays'
import { IonMonitor } from './ionDisplays'
import { kaddyDisplays } from './kaddyDisplays'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Batch } from './geometry'
import type { Car } from '../../shared/physics'
import type { Run } from '../../shared/race'
import type { Roam } from '../world/roam'
import { drawMap } from '../ui/hud'
import { RadarZoom, dashRadarRange } from '../ui/radarZoom'
import { clock } from '../ui/icons'
export class Instruments {
  readonly panels
  private texture
  private map = document.createElement('canvas')
  private mat
  private keys
  private next = -Infinity
  private ion?: IonMonitor
  private radarZoom = new RadarZoom(dashRadarRange)
  constructor(frame: TransformNode, mat: ShaderMaterial, raised: number, shape: Shape, legends: Legend[]) {
    const scene = frame.getScene()
    this.texture = new DynamicTexture('dashboard', { width: 1024, height: atlasHeight }, scene, false)
    this.map.height = this.map.width = 256
    this.mat = mat
    mat.setTexture('atlas', this.texture)
    const panels = new Batch()
    const glass = (f: Face, left: number, top: number, width: number, height: number) => {
      const pt = (sx: number, sy: number): [number, number, number] => [
        f.x + sx * f.w * 0.5 * Math.cos(f.yaw ?? 0),
        f.y + sy * f.h * 0.5,
        f.z - sx * f.w * 0.5 * Math.sin(f.yaw ?? 0),
      ]
      panels.quad(
        pt(-1, -1),
        pt(1, -1),
        pt(1, 1),
        pt(-1, 1),
        0xffffff,
        7,
        width / 1024,
        height / atlasHeight,
        left / 1024,
        1 - (top + height) / atlasHeight,
      )
    }
    const { cluster, radio, climate } = displays(shape)
    glass(cluster, 1, 1, 566, 254)
    const plus = shape === 'volf'
    glass(radio, 571, 2, 451, plus ? 186 : family(shape) && shape !== 'kaddy' ? 142 : 252)
    if (climate) glass(climate, 571, plus ? 194 : 154, 451, plus ? 60 : 100)
    if (shape === 'sport') this.ion = new IonMonitor()
    this.keys = keycaps(panels, legends, shape === 'sedan', !!this.ion)
    const mesh = this.panels = panels.mesh('dash', scene, mat)
    mesh.parent = frame
    mesh.position.y = raised
  }
  refresh() {
    this.ion?.reset()
    this.next = -Infinity
    this.radarZoom = new RadarZoom(dashRadarRange)
  }
  update(car: Car, t: number, run?: Run, track = '', parked = false, roam?: Roam) {
    if (t < this.next) return
    this.next = t + 0.065
    const g = this.texture.getContext() as CanvasRenderingContext2D
    g.fillStyle = '#020812'
    g.fillRect(0, 0, 1024, 256)
    g.textAlign = 'center'
    this.keys(g, parked ? 'P' : car.gear < 0 ? 'R' : car.gear === 0 ? 'N' : 'D', t)
    if (car.spec.shape === 'kaddy') {
      kaddyDisplays(g, car, parked, t, track)
      this.texture.update()
      return
    }
    gauges(g, car, parked)
    if (car.spec.shape === 'volf') {
      if (!parked)
        drawMap(
          this.map.getContext('2d')!,
          car,
          run,
          roam,
          undefined,
          undefined,
          undefined,
          this.radarZoom.update(car.groundSpeed, t),
        )
      navigation(g, track, parked ? undefined : this.map)
      this.texture.update()
      return
    }
    if (family(car.spec.shape)) {
      radioDisplay(g, car.spec.shape, track)
      this.texture.update()
      return
    }
    if (this.ion) {
      if (!parked)
        drawMap(this.map.getContext('2d')!, car, run, roam, undefined, undefined, undefined,
          this.radarZoom.update(car.groundSpeed, t))
      this.ion.draw(g, car, t, track, parked ? undefined : this.map)
      this.texture.update()
      return
    }
    const velis = car.spec.shape === 'gt'
    g.fillStyle = velis ? '#130f21' : '#0a1928'
    g.fillRect(571, 0, 453, 256)
    const map = this.map.getContext('2d')!
    // The wide LX screen displays half the height of the square map.
    const range = this.radarZoom.update(car.groundSpeed, t)
    const diameter = car.spec.shape === 'sedan' ? (parked ? 1830 : range * 1.48) : range
    drawMap(map, car, run, roam, undefined, undefined, undefined, diameter)
    if (car.spec.shape === 'sedan') {
      oriaNavigation(g, this.map, track, parked)
      this.texture.update()
      return
    }
    if (velis) {
      // Keep the car at 65% of the screen height and the guide in front
      // of the driver, clear of the right glove. Reuse the radar canvas.
      g.drawImage(this.map, 0, 67, 256, 153, 568, 0, 456, 256)
      g.fillStyle = '#ac73ff17'
      g.fillRect(568, 0, 456, 256)
      g.fillStyle = '#110e21e0'
      g.fillRect(568, 0, 456, 41)
      g.font = 'bold 22px Arial'
      g.fillStyle = '#dfc9ff'
      g.fillText((track || 'LIORA').toUpperCase(), 733, 28, 295)
      g.fillStyle = '#fff2dc'
      g.font = 'bold 22px monospace'
      g.fillText(clock(run?.time ?? t), 950, 28, 136)
      this.texture.update()
      return
    }
    g.drawImage(this.map, 568, 0)
    g.fillStyle = illumination[car.spec.shape]
    g.font = 'italic 900 29px Arial'
    g.fillText('LIORA', 916, 73)
    g.fillStyle = '#e0edf8'
    g.font = 'bold 26px monospace'
    g.fillText(clock(run?.time ?? t), 916, 121)
    g.fillStyle = '#88b9c6'
    g.font = 'bold 21px Arial'
    g.fillText((track || car.spec.name).toUpperCase(), 916, 188, 188)
    this.texture.update()
  }
  dispose() {
    this.texture.dispose()
    this.mat.dispose()
  }
}

// Split the existing dashboard atlas between the double-DIN screen and
// the temperature strip. Keep the navigation square after UV scaling.
function navigation(g: CanvasRenderingContext2D, track: string, map?: HTMLCanvasElement) {
  g.fillStyle = '#122554'
  g.fillRect(568, 0, 456, 190)
  g.fillStyle = '#233e7d'
  g.fillRect(570, 2, 452, 35)
  g.fillStyle = '#ccddff'
  g.font = 'bold 23px Arial'
  g.fillText(map ? 'NAV' : 'FM 1', 623, 28)
  g.fillText('LIORA', 796, 28)
  g.fillText(track ? 'CD' : 'RDS', 961, 28)
  const x = map ? 906 : 796
  if (map) {
    g.drawImage(map, 573, 39, 219, 148)
    g.fillStyle = '#7291cb'
    g.fillRect(794, 41, 2, 146)
  } else {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a = 796 + s * 188
        g.fillStyle = '#273f7a'
        g.fillRect(a - 29, 44 + 48 * i, 58, 40)
        g.fillStyle = '#a7bce3'
        g.font = 'bold 25px monospace'
        g.fillText(String(i + (s < 0 ? 1 : 4)), a, 72 + 48 * i)
      }
    }
  }
  g.font = 'bold 23px Arial'
  g.fillStyle = '#96b5ed'
  g.fillText(track ? 'AUDIO CD' : 'STEREO', x, 74)
  g.fillStyle = '#eef5ff'
  g.font = 'bold 42px Arial'
  g.fillText(track ? track.toUpperCase() : '88.7', x, 123, map ? 192 : 278)
  g.font = 'bold 22px Arial'
  g.fillText(track ? 'PLAY' : 'MHz', x, 161)
  g.fillStyle = '#300c16'
  g.fillRect(568, 190, 456, 66)
  g.font = 'bold 42px monospace'
  g.fillStyle = '#ff6556'
  g.fillText('21.0', 631, 237)
  g.fillText('21.0', 963, 237)
  g.font = 'bold 31px Arial'
  g.fillText('AUTO', 796, 234)
  for (const i of [-1, 1]) {
    g.fillStyle = '#13151c'
    g.fillRect(793 + i * 95, 190, 9, 66)
  }
}
function radioDisplay(g: CanvasRenderingContext2D, shape: Shape, track: string) {
  const van = shape === 'verto'
  if (van) {
    g.fillStyle = '#09201f'
    g.fillRect(568, 0, 456, 256)
    g.fillStyle = '#a7ebd7'
    g.font = 'bold 25px monospace'
    g.fillText(track ? 'DISC      STEREO   RPT' : 'FM 1        ST      RDS', 796, 36)
    g.fillRect(593, 51, 405, 2)
    g.font = 'bold 50px monospace'
    g.fillText(track ? track.toUpperCase() : '88.7   LIORA', 796, 110, 409)
    g.fillStyle = '#0f2427'
    g.fillRect(568, 150, 456, 106)
    g.fillStyle = '#ace7dc'
    g.font = 'bold 46px monospace'
    g.fillText('21.0', 649, 219)
    g.fillText('21.0', 943, 219)
    g.font = 'bold 21px Arial'
    g.fillText('AUTO', 796, 192)
    for (let j = 0; j < 6; j++) {
      g.fillStyle = j < 3 ? '#ace7dc' : '#284340'
      g.fillRect(747 + 17 * j, 231, 12, -(8 + j * 4))
    }
    return
  }
  const text = '#1c301b'
  g.fillStyle = '#b9cb8e'
  g.fillRect(568, 0, 456, 256)
  g.fillStyle = text
  g.font = 'bold 31px monospace'
  g.fillText(track ? 'CD     STEREO' : 'FM1      STEREO', 795, 37)
  g.font = 'bold 57px monospace'
  g.fillText(track ? track.toUpperCase() : '88.7  LIORA', 795, 113, 411)
  g.fillStyle = '#092627'
  g.fillRect(568, 150, 456, 106)
  g.fillStyle = text
  g.font = 'bold 57px monospace'
  g.fillText('21.0  AUTO  21.0', 795, 225, 413)
}
