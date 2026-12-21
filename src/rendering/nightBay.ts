import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { random } from '../../shared/roads'

// Original backlot panorama. The walls, varnish and glass address this same cylinder.
// One mip chain serves as both the skyline and a roughness-filtered reflection source.
export function nightBay(scene: Scene) {
  const width = 4096,
    height = 1024
  const texture = new DynamicTexture('Liora / south quay', { width, height }, scene, true)
  texture.wrapU = Texture.WRAP_ADDRESSMODE
  const g = texture.getContext() as CanvasRenderingContext2D
  const rand = random(812)
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const radial = g.createRadialGradient(x, y, 0, x, y, r)
    radial.addColorStop(0, color)
    radial.addColorStop(0.27, color + '66')
    radial.addColorStop(1, color + '00')
    g.globalAlpha = alpha
    g.fillStyle = radial
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
    g.globalAlpha = 1
  }
  const lamp = (x: number, y: number, w: number, h: number, color: string, power = 1) => {
    g.shadowColor = color
    g.shadowBlur = 18 * power
    rect(x, y, w, h, color)
    g.shadowBlur = 0
    if (power > 1) rect(x + w * 0.2, y + h * 0.23, w * 0.6, h * 0.54, '#f3fcff')
  }
  const palette = ['#6d9aff', '#fd6c9a', '#39cdff', '#a787ff', '#ffc269', '#488bff', '#e65ef5']
  const sky = g.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#04081a')
  sky.addColorStop(0.73, '#18264a')
  sky.addColorStop(1, '#3e4e73')
  g.fillStyle = sky
  g.fillRect(0, 0, width, height)
  for (let layer = 0; layer < 3; layer++) {
    let x = -15
    while (x < width) {
      const w = Math.floor((54 + rand() * 132) * (1 + layer * 0.39))
      const y = Math.floor(rand() * 432 + layer * 191 - 42)
      const c = palette[Math.floor(rand() * palette.length)]
      rect(x, y, w, height - y, ['#172033', '#101b31', '#0a1020'][layer])
      rect(x + 5, y - 14, w * 0.56, 15, '#111925')
      rect(x + w * 0.28, y - 51, 3, 48, '#182239')
      if (rand() > 0.39) lamp(x + w * 0.28 - 1, y - 51, 4, 3, '#fd314a')
      if (rand() > 0.52) lamp(x, y + 2, w, 2, c)
      const dx = 10 + 6 * layer,
        dy = 15 + 8 * layer
      for (let j = y + 15; j < height - 67; j += dy) {
        rect(x, j - 3, w, 2, '#101527')
        for (let k = x + 7; k < x + w - dx; k += dx) {
          const q = rand()
          rect(
            k,
            j,
            dx * 0.68,
            dy * 0.35,
            q < 0.72
              ? '#172033'
              : q < 0.87
                ? '#293d63'
                : q < 0.953
                  ? '#495984'
                  : q < 0.987
                    ? '#a0c2e3'
                    : '#ffd49f',
          )
          if (q > 0.922) rect(k, j + 2, dx * 0.68, 2, '#8fb9f4')
        }
      }
      if (layer === 2) {
        const span = w * (0.21 + rand() * 0.18)
        rect(x + w - span, y, span, height - y, '#0b1526')
        for (let k = x + w - span; k < x + w; k += 9) rect(k, y, 4, height - y, '#111d32')
        if (rand() > 0.44) {
          lamp(x + w - span, y, 4, 885 - y, c)
          lamp(x + w - 9, y, 2, 885 - y, c)
        }
        // Storefront signs, louvres and glazing set back from the quay.
        const floor = 806 + rand() * 73
        rect(x, floor, w, 980 - floor, '#0b1322')
        rect(x - 5, floor, w + 10, 16, '#212b42')
        const word = ['LIORA', '07', 'NORTH', 'SHIFT', '24', 'APEX', 'PORT', 'LUMEN'][Math.floor(rand() * 8)]
        g.font = 'italic 900 29px Arial'
        g.fillStyle = c
        g.shadowBlur = 18
        g.shadowColor = c
        g.fillText(word, x + 12, floor - 11, w * 0.79)
        g.shadowBlur = 0
        lamp(x, floor + 17, w - 4, 3, c, 1.25)
        for (let k = x + 8; k < x + w - 21; k += 26) {
          rect(k, floor + 32, 21, 918 - floor, '#15213d')
          rect(k, floor + 37, 4, 892 - floor, '#243452')
          if (rand() > 0.79) lamp(k, floor + 42, 17, 4, c)
        }
        glow(x + w * 0.55, floor + 25, 150, c, 0.22)
      }
      x += w + 2
    }
  }
  // Dark seawall, street lamps and distant headlamps at the foot of the skyline.
  rect(0, 949, width, 75, '#10172b')
  for (let x = 0; x < width; x += 86) {
    rect(x, 935, 4, 65, '#050917')
    rect(x, 940, 78, 9, '#1c2436')
    if (rand() > 0.38) {
      const c = rand() > 0.51 ? '#fd635c' : '#b1d8ff'
      const y = 948 + rand() * 23
      for (const s of [9, 46]) lamp(x + s, y, 8, 4, c, 1.4)
      glow(x + 27, y, 42, c, 0.43)
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = i * 229 + 15,
      y = 700 + rand() * 154,
      c = palette[i % palette.length]
    rect(x, y, 6, height - y, '#050917')
    rect(x - 37, y, 45, 6, '#060f21')
    lamp(x - 35, y + 4, 26, 6, '#c4d8ff', 1.6)
    glow(x - 23, y + 8, 83, '#73adff', 0.63)
    glow(x + 67, 885, 178, c, 0.24)
    if (i % 2) {
      rect(x + 35, 671, 36, 193, '#111834')
      lamp(x + 35, 671, 3, 193, c)
      lamp(x + 71, 671, 3, 193, c)
      g.font = 'bold 22px Arial'
      g.fillStyle = c
      g.shadowColor = c
      g.shadowBlur = 8
      ;[...'LIORA'].forEach((a, j) => g.fillText(a, x + 46, 709 + j * 30))
      g.shadowBlur = 0
    }
  }
  for (const y of [743, 757, 763, 818]) {
    g.strokeStyle = '#060b19'
    g.lineWidth = 2.5
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= width; x += 512) g.quadraticCurveTo(x + 256, y + 73, x + 512, y)
    g.stroke()
  }
  rect(0, 988, width, 36, '#080c17')
  rect(0, 991, width, 3, '#30415a')
  // Blend the final columns into the repeating start of the waterfront.
  const seam = g.getImageData(0, 0, 64, height),
    stripe = g.getImageData(width - 64, 0, 64, height)
  for (let x = 0; x < 64; x++) {
    for (let y = 0; y < height; y++)
      for (let c = 0; c < 3; c++) {
        const k = (y * 64 + x) * 4 + c
        stripe.data[k] = stripe.data[k] * (1 - x / 63) + seam.data[(y * 64 + 63 - x) * 4 + c] * (x / 63)
      }
  }
  g.putImageData(stripe, width - 64, 0)
  texture.update()
  return texture
}

export const bayLight = `
uniform sampler2D district;
vec3 quay(vec3 p,vec3 r,float bias){
 // Ray intersection rather than a camera-facing billboard. Mirror passes
 // therefore pick up the same light sources as the three-quarter view.
 vec2 axis=normalize(r.xz+vec2(.000001));
 float d=dot(p.xz,axis);
 float t=sqrt(max(.001,17.*17.-dot(p.xz,p.xz)+d*d))-d;
 vec2 q=p.xz+axis*t;
 float h=p.y+t*r.y/max(.001,length(r.xz));
 vec2 uv=vec2(.5-atan(q.y,q.x)*.318309886,clamp(h/12.5,.001,.999));
 vec3 c=texture2D(district,uv,bias).rgb;
 c=c*(.66+.85*c+c*c);
 return mix(c,vec3(.034,.052,.09),1.-smoothstep(-3.,1.,h));
}
`
