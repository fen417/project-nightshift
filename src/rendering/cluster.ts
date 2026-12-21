import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Batch } from './geometry'
import type { Car } from '../../shared/physics'
import type { Run } from '../../shared/race'
import { drawMap } from '../ui/hud'
import { clock } from '../ui/icons'
export class Instruments {
  private texture
  private map = document.createElement('canvas')
  private mat
  private next = 0
  constructor(frame: TransformNode, mat: ShaderMaterial, raised = 0) {
    const scene = frame.getScene()
    this.texture = new DynamicTexture('dashboard', { width: 1024, height: 256 }, scene, false)
    this.map.height = this.map.width = 256
    this.mat = mat
    mat.setTexture('atlas', this.texture)
    const displays = new Batch()
    displays.quad(
      [-0.633, 0.777, 0.356],
      [-0.179, 0.777, 0.356],
      [-0.179, 0.924, 0.356],
      [-0.633, 0.924, 0.356],
      0xffffff,
      7,
      0.555,
      1,
    )
    displays.quad(
      [-0.092, 0.701, 0.369],
      [0.173, 0.701, 0.369],
      [0.173, 0.87, 0.369],
      [-0.092, 0.87, 0.369],
      0xffffff,
      7,
      0.445,
      1,
      0.555,
    )
    const mesh = displays.mesh('dash', scene, mat)
    mesh.parent = frame
    mesh.position.y = raised
  }
  refresh() {
    this.next = -Infinity
  }
  update(car: Car, t: number, run?: Run) {
    if (t < this.next) return
    this.next = t + 0.065
    const g = this.texture.getContext() as CanvasRenderingContext2D
    g.fillStyle = '#020812'
    g.fillRect(0, 0, 1024, 256)
    g.textAlign = 'center'
    g.fillStyle = '#adfbff'
    g.font = 'italic 900 92px Arial'
    g.fillText(String(Math.round(Math.abs(car.speed) * 3.6)), 246, 163)
    g.fillStyle = '#12b8bc'
    g.fillText(car.gear < 0 ? 'R' : String(car.gear), 392, 163)
    g.font = 'bold 24px Arial'
    g.fillText('KM/H', 245, 198)
    g.fillText('GEAR', 393, 198)
    g.fillText(Math.round(car.rpm) + ' RPM', 288, 58)
    for (let i = 0; i < 26; i++) {
      g.fillStyle = car.rpm / 289 > i ? (i > 20 ? '#ff2e20' : '#1dd8ca') : '#102532'
      g.fillRect(i * 20 + 30, 178 - Math.sin((Math.PI * i) / 25) * 167, 16, 21)
    }
    g.fillStyle = '#0a1928'
    g.fillRect(571, 0, 453, 256)
    const map = this.map.getContext('2d')!
    drawMap(map, undefined, run?.event.start, run?.event.length, run?.route)
    map.beginPath()
    map.arc(128 + ((car.x - 266) * 256) / 785, 128 - ((car.z - 20) * 256) / 785, 6, 0, 7)
    map.fillStyle = '#ff7b27'
    map.fill()
    g.drawImage(this.map, 568, 0)
    g.fillStyle = '#4fcbd4'
    g.font = 'italic 900 29px Arial'
    g.fillText('LIORA', 916, 73)
    g.fillStyle = '#e0edf8'
    g.font = 'bold 26px monospace'
    g.fillText(clock(run?.time ?? t), 916, 121)
    g.fillStyle = '#88b9c6'
    g.font = 'bold 21px Arial'
    g.fillText(car.spec.name.toUpperCase(), 916, 188)
    this.texture.update()
  }
  dispose() {
    this.texture.dispose()
    this.mat.dispose()
  }
}
