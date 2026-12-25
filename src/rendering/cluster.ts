import { displays, family, type Face, type Shape } from './cabinLayout'
import { atlasHeight, keycaps, type Legend } from './keycaps'
import { gauges, illumination } from './gauges'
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
  private texture
  private map = document.createElement('canvas')
  private mat
  private keys
  private next = -Infinity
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
    glass(radio, 571, 2, 451, family(shape) ? 142 : 252)
    if (climate) glass(climate, 571, 154, 451, 100)
    this.keys = keycaps(panels, legends, shape === 'sedan')
    const mesh = panels.mesh('dash', scene, mat)
    mesh.parent = frame
    mesh.position.y = raised
  }
  refresh() {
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
    gauges(g, car, parked)
    if (family(car.spec.shape)) {
      radioDisplay(g, car.spec.shape, track)
      this.texture.update()
      return
    }
    g.fillStyle = '#0a1928'
    g.fillRect(571, 0, 453, 256)
    const map = this.map.getContext('2d')!
    drawMap(map, car, run, roam, undefined, undefined, undefined, this.radarZoom.update(car.groundSpeed, t))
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

function radioDisplay(g: CanvasRenderingContext2D, shape: Shape, track: string) {
  const plus = shape === 'volf',
    van = shape === 'verto'
  const text = plus ? '#b4caff' : van ? '#a2edcf' : '#1c301b'
  g.fillStyle = plus ? '#142254' : van ? '#092627' : '#b9cb8e'
  g.fillRect(568, 0, 456, 256)
  g.fillStyle = text
  g.font = 'bold 31px monospace'
  g.fillText(track ? 'CD     STEREO' : 'FM1      STEREO', 795, 37)
  g.font = 'bold 57px monospace'
  g.fillText(track ? track.toUpperCase() : '88.7  LIORA', 795, 113, 411)
  g.fillStyle = plus ? '#290c10' : '#092627'
  g.fillRect(568, 150, 456, 106)
  g.fillStyle = plus ? '#ff563a' : text
  g.font = 'bold 57px monospace'
  g.fillText('21.0  AUTO  21.0', 795, 225, 413)
}
