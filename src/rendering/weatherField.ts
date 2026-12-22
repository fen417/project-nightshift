import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { Scene } from '@babylonjs/core/scene'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import { areaOf, ground, random, roads } from '../../shared/roads'
import { edge } from '../../shared/curbs'
import { shelter } from '../../shared/shelter'
import { lightLibrary } from './groundLight'
import { roadSurfaceTag } from './roadSurface'
import { roofLibrary } from './roofMap'

// Budgets are GPU allocations, not just a change in indexCount. Seeds are deterministic
// so revisiting a preset or scrubbing a replay never causes a new particle constellation.
export const rainBudget = [2100, 3800, 6200, 8600] as const
export type WeatherSite = { x: number; y: number; z: number; kind: number; reach: number }
export function weatherSites(): WeatherSite[] {
  const out: WeatherSite[] = []
  const place = (ri: number, s: number, lane: number, height: number, kind: number, reach: number) => {
    const p = roads[ri].at(s, lane)
    if (shelter(p.x, p.z) > 0.16) return
    out.push({ x: p.x, y: ground(p.x, p.z) + height, z: p.z, kind, reach })
  }
  // These grate centres use the very same service pitch and quantized slot formula as
  // the asphalt, not estimates from a district bounding box. Only occasional vents steam.
  for (const [ri, age, cell, side] of [
    [0, 32, 3, -1],
    [0, 32, 16, 1],
    [1, 24, 5, 1],
    [4, 206, 5, -1],
    [5, 153, 3, 1],
    [8, 220, 3, -1],
    [14, 48, 39, -1],
    [17, 224, 48, 1],
  ]) {
    const pitch = 24 + (age / 255) * 9,
      bank = side === 1 ? 1 : 0
    const phase = (((cell % 17) * 11 + age * 7 + bank * 13) % 37) / 37
    const s = cell * pitch + pitch * (0.22 + 0.56 * phase) - bank * 8
    if (s > roads[ri].length - 20 || roadSurfaceTag(ri, areaOf(ri, s) !== 2) < 128) continue
    // Geometry widens/narrows the outer third at bays. Convert nominal road UV to
    // its actual lateral position rather than leaving steam floating beside the gutter.
    const w = roads[ri].halfWidth,
      inner = (side * w * 2) / 3,
      lateral = inner + (edge(ri, s, side) - inner) * (1 - 0.31 / (w / 3))
    place(ri, s, lateral, 0.06, 0, 55)
  }
  // Valleys and the waterline accumulate vapour at night. Banks stay behind the
  // kerb and below the horizon instead of placing a uniform fog card in the camera.
  for (const [ri, s, side] of [
    [14, 1050, -1],
    [14, 1533, -1],
    [10, 190, -1],
    [4, 138, 1],
    [15, 340, -1],
    [15, 1644, 1],
    [18, 292, -1],
    [19, 230, 1],
    [20, 330, -1],
    [21, 630, 1],
  ]) {
    for (let j = 0; j < 3; j++)
      place(ri, s + j * 31, side * (roads[ri].halfWidth + 14 + 6 * j), 1.5 + 0.3 * j, 1, 210)
  }
  // The promenade's twin lamps are 5.72 m high and occur on these very 24 m stations.
  for (const s of [888, 1104, 1464, 1632, 1776]) place(14, s, -(roads[14].halfWidth + 1.16), 5.3, 2, 28)
  for (const [ri, s] of [
    [15, 224],
    [15, 671],
    [18, 220],
    [3, 158],
    [13, 124],
    [19, 330],
  ])
    place(ri, s, roads[ri].halfWidth + 1.8, 0.15, 3, 35)
  // Actual service-vessel vent tubes, not the existing tall main-chimney plume.
  for (const x of [230, -193])
    for (const side of [-1, 1])
      out.push({
        x: x - side * 41,
        z: -1328,
        y: ground(x, -1319) + (side === 1 ? 60 : 71),
        kind: 4,
        reach: 245,
      })
  return out
}
export const fieldVertex =
  `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 viewProjection,view;
uniform vec3 eye;
uniform vec4 weather;
varying vec2 st;
varying vec4 ink;
varying float flavor;
` +
  roofLibrary +
  lightLibrary +
  `
void main(){
 float t=weather.x,wet=weather.y,fog=weather.z,rain=weather.w,k=color.w;
 float seed=color.x,phase=color.y,age=fract(t*(k<.5?.28:k<1.5?.054:k<2.5?.41:k<3.5?.30:.083)+phase);
 vec3 p=position;
 vec2 ext=vec2(1.);
 float strength=0.;
 vec3 tone=vec3(.48,.52,.57);
 if(k<.5 || k>3.5){
   float tall=step(3.5,k),h=mix(2.5,13.,tall);
   p.y+=age*h;
   p.xz+=(vec2(.65,-.31)*age*age*h+vec2(sin(t*.71+seed*35.),cos(t*.46+seed*27.))*(.04+.26*age)*(1.+tall));
   ext=vec2(.36+.89*age,.45+.67*age)*mix(1.,4.6,tall);
   strength=(.085+.13*wet+.06*fog)*smoothstep(0.,.18,age)*(1.-smoothstep(.49,1.,age));
 }else if(k<1.5){
   p.xz+=vec2((seed-.5)*19.,(color.z-.5)*14.)+vec2(4.3,-2.1)*sin(6.283*(age+seed*.2));
   p.y+=(seed-.5)*1.3;
   ext=vec2(12.+5.*seed,1.35+2.6*color.z);
   strength=(.038+.165*fog+.064*wet)*(1.-smoothstep(110.,205.,distance(p,eye)));
   tone=vec3(.30,.40,.47);
 }else if(k<2.5){
   p.xz+=vec2(sin(t*2.1+phase*41.)+sin(t*.83+seed*12.),cos(t*1.71+seed*57.))*.68;
   p.y+=sin(t*3.7+phase*29.)*.41;
   ext=vec2(.028+.015*seed,.014+.013*seed);
   strength=(1.-smoothstep(.015,.31,rain))*.78;
   tone=vec3(.94,.77,.48);
 }else{
   p.xz+=vec2((age-.5)*7.,(seed-.5)*6.+.6*sin(t*.8+phase*30.));
   p.y+=.17+sin(age*3.142)*(.67+.65*seed);
   ext=vec2(.076,.024+.038*abs(sin(t*3.+seed*33.)));
   tone=mix(vec3(.35,.29,.16),vec3(.49,.31,.13),seed);
   strength=(1.-wet*.86)*smoothstep(0.,.1,age)*(1.-smoothstep(.7,1.,age))*.82;
 }
 float d=distance(p,eye),reach=k<.5?55.:k<1.5?210.:k<2.5?28.:k<3.5?35.:245.;
 strength*=1.-smoothstep(reach*.73,reach,d);
 if(k<3.5)strength*=1.-cover(p.xz).x;
 if(k<1.5 || k>3.5)strength*=smoothstep(1.,6.,d);
 vec3 light=irradiance(p).rgb;
 vec3 right=vec3(view[0].x,view[1].x,view[2].x);
 vec3 up=vec3(view[0].y,view[1].y,view[2].y);
 st=uv*2.-1.;flavor=k;
 p+=right*st.x*ext.x+up*st.y*ext.y;
 ink=vec4(tone*(.33+light*.84),strength);
 gl_Position=strength>.001?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.);
}
`
export const fieldFragment = `
precision highp float;
varying vec2 st;
varying vec4 ink;
varying float flavor;
void main(){
 float r=dot(st,st);
 float w=max(0.,1.-r);
 float shape=w*w;
 if(flavor<1.5 || flavor>3.5)shape*=.75+.25*sin(4.*st.x+st.y)*cos(st.x-4.*st.y);
 gl_FragColor=vec4(ink.rgb,shape*ink.a);
}
`
const counts = [
  [0, 0, 0, 0, 0],
  [4, 2, 0, 0, 3],
  [6, 4, 4, 2, 6],
  [9, 5, 7, 4, 10],
]
export class LocalWeather {
  private values = new Vector4()
  private field?: Mesh
  private shader?: ShaderMaterial
  private sites?: WeatherSite[]
  private tier = -1
  constructor(
    private scene: Scene,
    private roof: RawTexture,
    private illumination: RawTexture,
  ) {}
  private drop() {
    if (this.field) this.field.dispose()
    if (this.shader) this.shader.dispose()
    this.field = undefined
    this.shader = undefined
    this.tier = -1
  }
  private build(q: number) {
    this.drop()
    const mesh = (this.field = new Mesh('weather wisps', this.scene)),
      rng = random(83924)
    const pos: number[] = [],
      cols: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (const p of this.sites!)
      for (let i = 0; i < counts[q][p.kind]; i++) {
        const k = pos.length / 3,
          c = [rng(), (i + rng() * 0.31) / counts[q][p.kind], rng(), p.kind]
        for (let j = 0; j < 4; j++) {
          pos.push(p.x, p.y, p.z)
          cols.push(...c)
        }
        uv.push(0, 0, 1, 0, 1, 1, 0, 1)
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3)
      }
    const data = new VertexData()
    Object.assign(data, { positions: pos, colors: cols, uvs: uv, indices: idx })
    data.applyToMesh(mesh)
    const mat = (this.shader = new ShaderMaterial(
      'localized weather',
      this.scene,
      { vertexSource: fieldVertex, fragmentSource: fieldFragment },
      {
        attributes: ['position', 'color', 'uv'],
        uniforms: ['view', 'viewProjection', 'eye', 'weather'],
        samplers: ['overhangs', 'groundLight'],
        needAlphaBlending: true,
      },
    ))
    mat.backFaceCulling = false
    mat.disableDepthWrite = true
    mat.setTexture('overhangs', this.roof)
    mat.setTexture('groundLight', this.illumination)
    mesh.material = mat
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    mesh.alphaIndex = 1
    this.tier = q
  }
  update(eye: Vector3, t: number, rain: number, wet: number, fog: number, q: number, outdoor: boolean) {
    if (q === 0) {
      if (this.field) this.drop()
      return
    }
    if (!outdoor) {
      this.field?.setEnabled(false)
      return
    }
    this.sites ??= weatherSites()
    if (
      !this.sites.some(
        (p) => counts[q][p.kind] > 0 && (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < (p.reach + 16) ** 2,
      )
    ) {
      this.field?.setEnabled(false)
      return
    }
    if (q !== this.tier) this.build(q)
    this.field!.setEnabled(true)
    this.shader!.setVector3('eye', eye)
    this.shader!.setVector4('weather', this.values.set(t, wet, fog, rain))
  }
}
