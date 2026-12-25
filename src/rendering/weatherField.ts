import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { Scene } from '@babylonjs/core/scene'
import { Vector4, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { areaOf, crossing, ground, offset, random, roads } from '../../shared/roads'
import { edge, facilityAt, yardAt } from '../../shared/curbs'
import { shelter } from '../../shared/shelter'
import { lightLibrary } from './groundLight'
import { roadSurfaceTag } from './roadSurface'
import { roofLibrary } from './roofMap'
import { roadLayer } from './geometry'
import { FootprintGrid } from './spatialVisibility'
import { uploadLiveIndices, writeQuadIndices } from './liveIndices'

// Budgets are GPU allocations, not just a change in indexCount. Seeds are deterministic
// so revisiting a preset or scrubbing a replay never causes a new particle constellation.
export const rainBudget = [2100, 3800, 6200, 8600] as const
export type WeatherSite = {
  x: number
  y: number
  z: number
  kind: number
  reach: number
  /** Only loose objects have a preferred direction of travel. */
  heading?: number
  debris?: 'leaf' | 'paper' | 'silt'
}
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
    [0, 32, 48, -1],
    [0, 32, 72, 1],
    [2, 106, 6, -1],
    [2, 106, 12, 1],
    [4, 206, 21, -1],
    [5, 153, 16, 1],
    [6, 174, 3, -1],
    [9, 164, 5, 1],
    [10, 89, 8, -1],
    [10, 89, 23, 1],
    [10, 89, 40, -1],
    [11, 184, 8, -1],
    [12, 224, 11, -1],
    [13, 77, 5, 1],
    [14, 48, 61, 1],
    [14, 48, 82, -1],
    [16, 18, 19, 1],
    [16, 18, 154, -1],
    [17, 224, 16, -1],
    [17, 224, 70, 1],
    [17, 224, 91, -1],
    [20, 192, 5, 1],
    [20, 192, 15, -1],
  ]) {
    const pitch = 24 + (age / 255) * 9,
      bank = side === 1 ? 1 : 0
    const phase = (((cell % 17) * 11 + age * 7 + bank * 13) % 37) / 37
    const s = cell * pitch + pitch * (0.22 + 0.56 * phase) - bank * 8
    if (
      s > roads[ri].length - 20 ||
      roadSurfaceTag(ri, areaOf(ri, s) !== 2) < 128 ||
      crossing(roads[ri].at(s), 1) ||
      (ri === 0 && s > 1643 && s < 1794)
    )
      continue
    // Geometry widens/narrows the outer third at bays. Convert nominal road UV to
    // its actual lateral position rather than leaving steam floating beside the gutter.
    const w = roads[ri].halfWidth,
      inner = (side * w * 2) / 3,
      lateral = inner + (edge(ri, s, side) - inner) * (1 - 0.31 / (w / 3))
    place(ri, s, lateral, roadLayer(ri) + 0.012, 0, 55)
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
    [15, 2250, 1],
    [15, 3390, -1],
    [7, 110, 1],
    [8, 81, -1],
    [16, 1024, 1],
    [16, 3390, -1],
    [17, 804, 1],
  ]) {
    for (let j = 0; j < 3; j++)
      place(ri, s + j * 31, side * (roads[ri].halfWidth + 14 + 6 * j), 1.5 + 0.3 * j, 1, 210)
  }
  // The promenade's twin lamps are 5.72 m high and occur on these very 24 m stations.
  // Match one of the two lanterns rather than swarming the centre of the pole.
  for (const [ri, s, side] of [
    [14, 888, -1],
    [14, 1104, -1],
    [14, 1464, -1],
    [14, 1632, -1],
    [14, 1776, -1],
    [5, 160, -1],
    [5, 320, 1],
    [6, 96, -1],
    [11, 64, -1],
    [11, 256, 1],
  ]) {
    const promenade = ri === 14
    const pole = roads[ri].at(s, side * (roads[ri].halfWidth + (promenade ? 1.16 : 0.51)))
    if (crossing(roads[ri].at(s), 4) || yardAt(ri, s, side, 37) || facilityAt(ri, s, side, 37)) continue
    const bulb = offset(pole, 0, promenade ? 1.07 : 0.944)
    if (shelter(bulb.x, bulb.z) <= 0.16)
      out.push({
        x: bulb.x,
        y: ground(pole.x, pole.z) + (promenade ? 5.35 : 4.93),
        z: bulb.z,
        kind: 2,
        reach: 28,
      })
  }
  // Airborne litter is anchored to a specific verge. Travel is along the road
  // tangent so a rising gust cannot knock a card into a shop window or a wall.
  for (const [ri, s, side] of [
    [15, 224, 1],
    [15, 671, 1],
    [18, 220, 1],
    [3, 158, 1],
    [13, 124, 1],
    [19, 330, 1],
    [3, 608, -1],
    [7, 110, 1],
    [10, 980, -1],
    [15, 2860, -1],
    [15, 3640, 1],
    [18, 770, -1],
    [0, 138, -1],
    [1, 203, -1],
    [5, 323, 1],
    [6, 68, 1],
    [9, 135, -1],
    [11, 308, 1],
    [14, 1023, 1],
    [4, 578, -1],
    [8, 113, -1],
    [12, 241, 1],
    [16, 1072, 1],
    [17, 775, -1],
    [20, 362, 1],
    [21, 483, -1],
    [21, 846, 1],
  ]) {
    const road = roads[ri],
      p = road.at(s, edge(ri, s, side) - side * 0.68)
    if (crossing(p, 2) || shelter(p.x, p.z) > 0.16 || yardAt(ri, s, side, 34) || facilityAt(ri, s, side, 34))
      continue
    const debris = [4, 8, 12, 16, 17, 20, 21].includes(ri)
      ? 'silt'
      : [0, 1, 5, 6, 9, 11, 14].includes(ri)
        ? 'paper'
        : 'leaf'
    out.push({
      x: p.x,
      y: ground(p.x, p.z) + roadLayer(ri) + 0.036,
      z: p.z,
      kind: 3,
      reach: 35,
      heading: p.yaw,
      debris,
    })
  }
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
uniform vec3 eye,rainSky;
uniform vec4 weather, driver;
varying vec2 st;
varying vec4 ink;
varying float flavor;
varying vec2 eddy;
` +
  roofLibrary +
  lightLibrary +
  `
void main(){
 float t=weather.x,wet=weather.y,fog=weather.z,rain=weather.w,k=color.w;
 float seed=color.x,phase=color.y,age=fract(t*(k<.5?.28:k<1.5?.054:k<2.5?.41:k<3.5?.30:.083)+phase);
 float reach=k<.5?55.:k<1.5?210.:k<2.5?28.:k<3.5?35.:245.;
 vec2 relative=position.xz-eye.xz;
 st=uv*2.-1.;flavor=k;
 eddy=vec2(seed*43.+phase,age);
 if(dot(relative,relative)>(reach+22.)*(reach+22.)){
   ink=vec4(0.);
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 vec3 p=position;
 vec2 ext=vec2(1.);
 float strength=0.;
 float turn=0.;
 vec3 tone=vec3(.48,.52,.57);
 if(k<.5 || k>3.5){
   float tall=step(3.5,k),h=mix(2.22,17.,tall), jet=sin(t*1.27+position.x*.26);
   float lift=age*(1.32-.32*age);
   p.y+=h*lift;
   vec2 gust=vec2(1.56,-.55)*sin(.43*t+.71*sin(.09*t))+.39*sin(.79*t);
   vec2 curl=vec2(sin(t*.71+seed*35.),cos(t*.46+seed*27.));
   p.xz+=h*(vec2(.61,-.28)+gust*.116)*age*age+curl*(.04+.27*age)*(1.+tall);
   ext=vec2(.245+.91*lift,.28+.8*lift)*mix(1.,4.6,tall);
   turn=.42*sin(t*.61+seed*21.)*age;
   strength=(.14+.14*wet+.055*fog)*smoothstep(.0,.076,age)*(1.-smoothstep(.32,1.,age))*(.81+.19*jet);
   tone=mix(vec3(.65,.68,.71),vec3(.63,.55,.52),tall);
 }else if(k<1.5){
   p.xz+=vec2((seed-.5)*19.,(color.z-.5)*14.)+vec2(4.3,-2.1)*sin(6.283*(age+seed*.2));
   p.y+=(seed-.5)*1.3;
   ext=vec2(12.+5.*seed,1.35+2.6*color.z);
   strength=(.035+.145*fog+.052*wet)*(1.-smoothstep(110.,205.,distance(p,eye)));
   strength*=smoothstep(6.,19.,distance(p,eye));
   tone=vec3(.22,.25,.28)+rainSky*.95;
   eddy.y=t*.032+phase;
 }else if(k<2.5){
   float orbit=t*(1.75+seed*1.6)+phase*41.;
   p.xz+=vec2(sin(orbit),cos(orbit))*(.51+.42*seed)+.117*vec2(cos(t*6.4),sin(orbit*2.13));
   p.y+=sin(t*3.7+phase*29.)*.41;
   ext=vec2(.019+.011*seed,.009+.011*seed);
   strength=(1.-smoothstep(.015,.31,rain))*(.53+.24*sin(t*6.1+phase*29.));
   turn=sin(orbit*1.64);
   tone=vec3(.97,.76,.46);
 }else{
   float material=floor(color.z/8.);
   float heading=mod(color.z,8.);
   vec2 tangent=vec2(sin(heading),cos(heading));
   vec2 across=vec2(tangent.y,-tangent.x);
   float wake=(1.-smoothstep(2.,13.,length(driver.xy-p.xz)))*driver.z;
   float gust=smoothstep(.06,.97,.5+.5*sin(t*.93+position.z*.45));
   float drift=(.16+.84*gust)+.76*wake;
   float flutter=t*(4.9+seed*3.1)+phase*28.;
   float loft=sin(age*3.14159);
   p.xz+=tangent*((age-.5)*4.+(seed-.5)*1.38)*drift+across*(.28*sin(flutter*.37)*drift);
   p.y+=.067+loft*(.26+.62*seed+.1*sin(flutter))*drift;
   turn=flutter*.63+atan(tangent.y,tangent.x);
   strength=(1.-smoothstep(.12,.84,wet))*smoothstep(0.,.19,age)*(1.-smoothstep(.67,1.,age))*.88;
   if(material<.5){
     ext=vec2(.071,.012+.031*abs(sin(flutter)));
     tone=mix(vec3(.38,.33,.17),vec3(.67,.39,.22),seed);
   }else if(material<1.5){
     ext=vec2(.094,.018+.043*abs(sin(flutter)));
     tone=vec3(.69,.66,.59);
     flavor=5.;
   }else{
     ext=vec2(.59,.19+.12*loft)*(1.+age);
     turn*=.025;
     strength*=.15*min(1.,drift);
     tone=vec3(.69,.46,.31);
     flavor=6.;
   }
 }
 float d=distance(p,eye);
 strength*=1.-smoothstep(reach*.73,reach,d);
 if(k<3.5)strength*=1.-cover(p.xz).x;
 if(k<1.5 || k>3.5)strength*=smoothstep(1.,6.,d);
 vec3 light=irradiance(p).rgb;
 vec3 right=vec3(view[0].x,view[1].x,view[2].x);
 vec3 up=vec3(view[0].y,view[1].y,view[2].y);
 vec2 corner=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*(st*ext);
 p+=right*corner.x+up*corner.y;
 ink=vec4(tone*(.43+light*.72),strength);
 gl_Position=strength>.001?viewProjection*vec4(p,1.):vec4(2.,2.,2.,1.);
}
`
export const fieldFragment = `
precision highp float;
varying vec2 st;
varying vec4 ink;
varying float flavor;
varying vec2 eddy;
void main(){
 float r=dot(st,st);
 float w=max(0.,1.-r);
 float shape=w*w;
 vec3 tone=ink.rgb;
 if(flavor<1.5 || (flavor>3.5&&flavor<4.5)||flavor>5.5){
   vec2 flow=st*vec2(5.3,3.8)+vec2(eddy.x+eddy.y*3.2,eddy.x*.72-eddy.y*5.);
   float swirl=sin(flow.x+cos(flow.y))*cos(flow.y+.72*sin(flow.x));
   float fold=sin(dot(flow,vec2(1.47,-2.1))+1.83*swirl);
   shape*=.78+.32*swirl+.12*fold;
   tone*=.97+.16*swirl;
 }else if(flavor>4.5){
   shape=(1.-smoothstep(.77,1.,abs(st.x)))*(1.-smoothstep(.71,1.,abs(st.y+.14*st.x)));
   tone*=.86+.15*smoothstep(-.23,.16,st.x+st.y);
 }else if(flavor>2.5){
   shape=1.-smoothstep(.45,.89,abs(st.x)+abs(st.y)*.83);
   tone*=.82+.22*smoothstep(-.1,.05,st.y);
 }
 gl_FragColor=vec4(tone,shape*ink.a);
}
`
const counts = [
  [0, 0, 0, 0, 0],
  [4, 2, 0, 0, 3],
  [6, 4, 4, 2, 6],
  [9, 5, 7, 4, 10],
]
interface ParticleSpan {
  first: number
  end: number
}
export class LocalWeather {
  private values = new Vector4()
  private driver = new Vector4()
  private sky = new Vector3(.1,.12,.15)
  private field?: Mesh
  private shader?: ShaderMaterial
  private grid?: FootprintGrid<ParticleSpan>
  private cell?: readonly ParticleSpan[]
  private indices?: Uint16Array
  private selectedIndices = 0
  private tier = -1
  constructor(
    private scene: Scene,
    private roof: RawTexture,
    private illumination: RawTexture,
  ) {}
  surfaces(roof: RawTexture, illumination: RawTexture) {
    this.roof = roof
    this.illumination = illumination
    this.shader?.setTexture('groundLight', illumination).setTexture('overhangs', roof)
  }
  private drop() {
    if (this.field) this.field.dispose()
    if (this.shader) this.shader.dispose()
    this.field = undefined
    this.shader = undefined
    this.indices = undefined
    this.grid = undefined
    this.cell = undefined
    this.selectedIndices = 0
    this.tier = -1
  }
  private build(q: number) {
    this.drop()
    const mesh = (this.field = new Mesh('weather wisps', this.scene))
    const sites = weatherSites(),
      grid = (this.grid = new FootprintGrid<ParticleSpan>(96))
    const n = sites.reduce((sum, p) => sum + counts[q][p.kind], 0)
    const pos = new Float32Array(12 * n),
      cols = new Float32Array(16 * n),
      uv = new Float32Array(8 * n),
      idx = (this.indices = new Uint16Array(6 * n))
    const corners = [0, 0, 1, 0, 1, 1, 0, 1]
    let quad = 0
    for (const [id, p] of sites.entries()) {
      const total = counts[q][p.kind]
      if (!total) continue
      const rng = random(83924 + id * 1013)
      const reach = p.reach + 22
      grid.insert({ first: quad, end: quad + total }, p.x - reach, p.z - reach, p.x + reach, p.z + reach)
      for (let i = 0; i < total; i++, quad++) {
        const seed = rng(),
          phase = (i + rng() * 0.31) / total
        const parameter =
          p.kind === 3
            ? ((p.heading! + 2 * Math.PI) % (2 * Math.PI)) +
              (p.debris === 'paper' ? 8 : p.debris === 'silt' ? 16 : 0)
            : rng()
        for (let j = quad * 4; j < quad * 4 + 4; j++) {
          pos[3 * j] = p.x
          pos[3 * j + 1] = p.y
          pos[3 * j + 2] = p.z
          cols[4 * j] = seed
          cols[4 * j + 1] = phase
          cols[4 * j + 2] = parameter
          cols[4 * j + 3] = p.kind
        }
        uv.set(corners, quad * 8)
      }
    }
    const data = new VertexData()
    Object.assign(data, { positions: pos, colors: cols, uvs: uv, indices: idx })
    data.applyToMesh(mesh, true)
    const mat = (this.shader = new ShaderMaterial(
      'localized weather',
      this.scene,
      { vertexSource: fieldVertex, fragmentSource: fieldFragment },
      {
        attributes: ['position', 'color', 'uv'],
        uniforms: ['view', 'viewProjection', 'eye', 'weather', 'driver', 'rainSky'],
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
  /** Only the index list changes on crossing a spatial cell. All site positions
   * and wind phases keep the same immutable coordinates during a drive. */
  private select(eye: Vector3) {
    const cell = this.grid!.at(eye.x, eye.z)
    if (cell !== this.cell) {
      this.cell = cell
      const indices = this.indices!,
        mesh = this.field!
      let n = 0
      for (const { first, end } of cell)
        for (let i = first; i < end; i++) {
          writeQuadIndices(indices, i, n)
          n += 6
        }
      uploadLiveIndices(mesh, indices, n)
      this.selectedIndices = n
    }
    // Context restoration can recreate the global submesh from the capacity
    // array; retain the selected count even without another cell crossing.
    this.field!.subMeshes[0].indexCount = this.selectedIndices
    return this.selectedIndices > 0
  }
  update(
    eye: Vector3,
    t: number,
    rain: number,
    wet: number,
    fog: number,
    q: number,
    outdoor: boolean,
    car?: { x: number; z: number; speed: number },
    ambient = this.sky,
  ) {
    if (this.field && q !== this.tier) this.drop()
    if (q === 0) {
      return
    }
    if (!outdoor) {
      this.field?.setEnabled(false)
      return
    }
    if (q !== this.tier) this.build(q)
    const active = this.select(eye)
    this.field!.setEnabled(active)
    if (!active) return
    this.shader!.setVector3('eye', eye)
    this.shader!.setVector3('rainSky', ambient)
    this.shader!.setVector4('weather', this.values.set(t, wet, fog, rain))
    this.shader!.setVector4(
      'driver',
      this.driver.set(car?.x ?? eye.x, car?.z ?? eye.z, Math.min(1, Math.abs(car?.speed ?? 0) / 32), 0),
    )
  }
}
