import type { Scene } from '@babylonjs/core/scene'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'

import { plateText } from '../../shared/catalog'

// Pack four registration numbers into the strip already reserved for one
// plate. Traffic shares a factory slot. No extra sampler or per-car texture.
export function plates(tex: DynamicTexture, values: string[]) {
  const g = tex.getContext() as CanvasRenderingContext2D
  for (let slot = 0; slot < 4; slot++) {
    const value = plateText(values[slot])
    g.save()
    g.translate((slot % 2) * 512, Math.floor(slot / 2) * 128)
    g.scale(0.5, 0.5)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // Stamped dark registration plate.
    g.fillStyle = '#090f18'
    g.fillRect(0, 0, 1024, 256)
    g.strokeStyle = '#95b6c6'
    g.lineWidth = 6
    g.strokeRect(16, 10, 992, 236)
    g.fillStyle = '#e0edf0'
    g.font = '600 172px "IBM Plex Mono",monospace'
    g.fillText(value || 'NS - 07', 512, 146, 792)
    g.font = '900 33px Arial'
    g.fillStyle = '#64e4de'
    g.fillText('L  I  O  R  A', 512, 40)
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#667884'
      g.beginPath()
      g.arc(i ? 960 : 64, 128, 14, 0, Math.PI * 2)
      g.fill()
    }

    g.restore()
  }
}
export function liveryAtlas(scene: Scene) {
  const tex = new DynamicTexture('Liora numbers and liveries', { width: 1024, height: 1024 }, scene, true)
  const g = tex.getContext() as CanvasRenderingContext2D
  tex.hasAlpha = true
  tex.anisotropicFilteringLevel = 4
  g.clearRect(0, 0, 1024, 1024)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  plates(tex, [])
  // Independent brand marks for the door cut vinyl.
  g.save()
  g.translate(512, 381)
  g.transform(1, 0, -0.21, 1, 0, 0)
  g.fillStyle = '#f6f8fb'
  g.shadowColor = '#020711'
  g.shadowBlur = 8
  g.font = '900 174px "Exo 2 Variable",Arial'
  g.fillText('NIGHTSHIFT', 0, -24, 904)
  g.fillStyle = '#2befcd'
  g.fillRect(-451, 55, 902, 12)
  g.font = 'bold 37px "IBM Plex Mono",monospace'
  g.fillText('L I O R A   / /   M O T O R   W O R K S', 0, 98, 914)
  g.restore()
  g.save()
  g.translate(512, 643)
  g.transform(1, 0, -0.183, 1, 0, 0)
  g.fillStyle = '#ecfffd'
  g.fillRect(-203, -121, 406, 237)
  g.fillStyle = '#0c111c'
  g.fillRect(-198, -119, 396, 49)
  g.fillStyle = '#ffffee'
  g.font = 'bold 33px Arial'
  g.fillText('L I O R A    C U P', 0, -95)
  g.fillStyle = '#12171b'
  g.font = '900 199px "Exo 2 Variable",Arial'
  g.fillText('07', 2, 15, 337)
  for (const s of [-1, 1]) {
    g.fillStyle = '#db2e24'
    g.fillRect(s * 225 - (s < 0 ? 217 : 0), -33, 217, 28)
    g.fillStyle = '#fff'
    g.fillRect(s * 225 - (s < 0 ? 124 : 0), 7, 124, 17)
  }
  g.restore()
  g.save()
  g.translate(512, 892)
  g.fillStyle = '#ee3f22'
  g.beginPath()
  g.arc(0, 0, 115, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 6; i++) g.clearRect(-134, i * 15 + 18, 271, i * 1.7 + 1)
  for (const s of [-1, 1]) {
    g.strokeStyle = '#f4ebe1'
    g.lineWidth = 8
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(137 * s, 46 + i * 16)
      g.bezierCurveTo(324 * s, 46 + i * 16, 287 * s, -80 + i * 16, 472 * s, -69 + i * 16)
      g.stroke()
    }
  }
  g.restore()
  tex.update()
  return tex
}
