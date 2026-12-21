import '@babylonjs/core/Meshes/instancedMesh'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { Plane } from '@babylonjs/core/Maths/math.plane'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import { Effect } from '@babylonjs/core/Materials/effect'
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import { FxaaPostProcess } from '@babylonjs/core/PostProcesses/fxaaPostProcess'
import '@babylonjs/core/Rendering/renderingManager'
import { city, vehicle, vert, sky, asphalt } from './shaders'
import { buildCity, cityAtlas, addLights, sign } from './city'
import { CarView } from './car'
import { Batch } from './geometry'
import { dimensions } from '../../shared/catalog'
import type { Car } from '../../shared/physics'
import { green } from '../../shared/traffic'
import { angle, clamp, distance, ground, offset, junctions, roads } from '../../shared/roads'
import type { Weather } from '../../shared/weather'
import type { Run } from '../../shared/race'
import { settings } from '../settings'
Effect.ShadersStore['nightFragmentShader'] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec4 options;
float rnd(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00583))));}
float drops(vec2 p,float size,float t){
 p.x+=p.y*.165;
 vec2 q=p*vec2(138.,8.)*size;
 q.y+=t*size*(3.+rnd(vec2(floor(q.x),21.))*2.);
 vec2 f=fract(q);
 return step(.71,rnd(floor(q)))*max(0.,1.-abs(f.x-.5)*18.)*max(0.,1.-abs(f.y-.5)*3.);
}
void main(){
 vec2 p=vUV-.5;
 vec3 base=texture2D(textureSampler,vUV).rgb;
 vec3 blur=vec3(0.);
 for(int i=0;i<10;i++){
 float f=float(i)+.5;
 vec2 d=vec2(cos(f*2.4),sin(f*2.4))*.002*f;
 vec3 l=texture2D(textureSampler,vUV+d).rgb;
 blur+=max(l-.46,vec3(0.));
 }
 base+=blur*options.z*.14;
 base*=1.09-.74*dot(p,p);
 base=base*(1.18+.16*base)/(1.+.38*base);
 base+=options.y*(drops(p,1.,options.x)*.18+drops(p,1.9,options.x)*.14);
 base.r+=options.w*dot(p,p)*.76;
 base+=.013*(rnd(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(base,1.);
}`
export const cameraNames = ['Погоня', 'Салон', 'Капот', 'Бампер']
export class View {
  engine: Engine
  scene: Scene
  camera: FreeCamera
  mirror: MirrorTexture
  vehicles: CarView[] = []
  city
  road
  glow
  dome
  stream
  gate
  finish
  cameraIndex = 0
  orbit = -0.83
  zoom = 6
  look = false
  private arrows
  private atlas
  private signals
  private post
  private time = 0
  private heading = 0
  private height = 0
  private average = 16
  private adapt = 0
  private scale = 1
  private speedFov = 0
  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, {
      antialias: true,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    })
    const scene = (this.scene = new Scene(this.engine))
    scene.skipPointerMovePicking = true
    scene.autoClear = false
    this.camera = new FreeCamera('driver', new Vector3(0, 2, -7), scene)
    this.camera.minZ = 0.045
    this.camera.maxZ = 2300
    this.dome = this.material(sky)
    this.city = this.material(city)
    this.road = this.material(asphalt)
    this.glow = this.material(city, true)
    const atlas = (this.atlas = cityAtlas(scene))
    this.city.setTexture('atlas', atlas)
    this.glow.setTexture('atlas', atlas)
    addLights(this.glow)
    this.stream = buildCity(scene, this.city, this.road, this.glow, this.dome)
    this.mirror = new MirrorTexture('wet asphalt', { width: 640, height: 360 }, scene, false)
    this.road.setTexture('reflection', this.mirror)
    this.signals = junctions.flatMap((p, j) =>
      [false, true].flatMap((main) => {
        const road = j === 4 ? roads[main ? 1 : 2] : roads[main ? 0 : (j % 2) + 1]
        const anchor = road.at(road.nearest(p).s)
        const pole = new Batch()
        for (const s of [-1, 1]) {
          const q = offset(anchor, 9.9 * s, -14 * s)
          pole.box([q.x, ground(q.x, q.z) + 3, q.z], 0.14, 6, 0.14, 0x5a6576)
          const r = offset(anchor, 6 * s, -14 * s)
          pole.box(
            [(q.x + r.x) / 2, ground(q.x, q.z) + 6, (q.z + r.z) / 2],
            4.36,
            0.16,
            0.16,
            0x536880,
            0,
            q.yaw,
          )
          pole.box([r.x, ground(q.x, q.z) + 5.41, r.z], 0.74, 1.45, 0.51, 0x091322, 0, q.yaw)
        }
        pole.mesh('traffic signal', scene, this.city)
        return [false, true].map((on) => {
          const light = new Batch()
          for (const s of [-1, 1]) {
            const q = offset(anchor, 6 * s, -14 * s - 0.29 * s)
            light.box(
              [q.x, ground(q.x, q.z) + (on ? 5.13 : 5.68), q.z],
              0.42,
              0.39,
              0.12,
              on ? 0x3bff86 : 0xff1204,
              2,
              q.yaw,
            )
          }
          return { j, main, on, mesh: light.mesh('lamp', scene, this.city) }
        })
      }),
    )
    const chevron = new Batch()
    for (const side of [-1, 1])
      chevron.quad([0, 0, 0.76], [side * 1.03, 0, -0.12], [side * 1.03, 0, -0.76], [0, 0, 0.09], 0x1abbb7, 2)
    const arrow = chevron.mesh('route', scene, this.city)
    this.arrows = [arrow, ...Array.from({ length: 7 }, (_, i) => arrow.createInstance('direction' + i))]
    const gate = new Batch(),
      finish = new Batch()
    for (const side of [-1, 1]) {
      for (const m of [gate, finish]) {
        m.box([side * 9.53, 3.03, 0], 0.21, 6.05, 0.22, 0x00efdb, 2)
        m.box([side * 9.53, 0.74, 0], 0.87, 1.47, 0.57, 0x112036)
        for (let i = 0; i < 3; i++)
          m.box([side * 9.53, 0.38 + i * 0.37, -0.31], 0.89, 0.19, 0.14, 0x18ffe5, 2)
      }
      gate.beam([side * 0.94, 5.94, 0], [0, 5.24, 0], 0.133, 0x01ffe1, 2)
    }
    gate.box([0, 6.07, 0], 19.2, 0.054, 0.09, 0x00f4e4, 2)
    sign(finish, { x: 0, z: 0, yaw: 0 }, 5.9, 18.9, 15, 2.04)
    this.gate = gate.mesh('checkpoint', scene, this.city)
    this.finish = finish.mesh('finish', scene, this.city)
    this.post = new PostProcess('Lens', 'night', ['options'], [], 1, this.camera, 2)
    new FxaaPostProcess('AA', 1, this.camera)
    this.quality()
    window.addEventListener('resize', this.resize)
  }
  private flare() {
    const m = this.material(city, true)
    addLights(m)
    m.setTexture('atlas', this.atlas)
    return m
  }
  private material(fragment: string, alpha = false) {
    const m = new ShaderMaterial(
      'Liora',
      this.scene,
      { vertexSource: fragment === vehicle ? '#define VEHICLE\n' + vert : vert, fragmentSource: fragment },
      {
        attributes: ['position', 'uv', 'normal', 'color'],
        uniforms: [
          'world',
          'worldViewProjection',
          'viewProjection',
          'spray',
          'eye',
          'time',
          'climate',
          'driver',
          'cars',
          'signals',
          'mirrors',
          'trim',
          'damage',
        ],
        samplers: fragment === city ? ['atlas'] : fragment === asphalt ? ['reflection'] : [],
        needAlphaBlending: alpha,
      },
    )
    m.backFaceCulling = false
    return m
  }
  resize = () => this.engine.resize()
  quality() {
    const q = settings.quality
    this.scale = [1.5, 1.18, 1, 0.83][q]
    this.engine.setHardwareScalingLevel(this.scale)
    this.scene.customRenderTargets = q ? [this.mirror] : []
    this.mirror.resize({ width: [4, 384, 640, 960][q], height: [4, 216, 360, 540][q] })
    this.road.setFloat('mirrors', q ? 1 : 0)
  }
  use(cars: Car[]) {
    this.vehicles.forEach((v) => v.dispose())
    this.vehicles = cars.map(
      (c, i) =>
        new CarView(
          this.scene,
          c.build,
          this.material(vehicle),
          this.city,
          !i,
          this.flare(),
          !i ? this.material(city) : undefined,
        ),
    )
    this.mirror.renderList = this.scene.meshes.filter(
      (m) =>
        m.material !== this.road &&
        m.material !== this.glow &&
        !m.name.startsWith('direction') &&
        m.name !== 'route' &&
        m.name !== 'plume' &&
        m.name !== 'terrain' &&
        m.name !== 'rim' &&
        m.name !== 'dash' &&
        m.name !== 'steering',
    )
    this.snap(cars[0])
  }
  snap(car: Car) {
    this.heading = car.yaw
    this.height = car.y
  }
  render(dt: number, cars: Car[], w: Weather, run?: Run, garage = false, cityTime = 0) {
    const c = cars[0],
      cam = this.camera,
      idx = garage ? 4 : this.cameraIndex
    this.time += dt
    for (const l of this.signals)
      l.mesh.setEnabled(l.on === (run || garage ? true : green(l.j, cityTime, l.main)))
    const vel = Math.abs(c.speed),
      t = this.time,
      grade = settings.quality
    const desired = c.yaw + (this.look ? Math.PI : 0)
    this.heading += angle(desired - this.heading) * (1 - Math.exp(-dt * (this.look ? 19 : 8.6)))
    this.height += (c.y - this.height) * (1 - Math.exp(-dt * 16))
    this.speedFov += (vel * 0.003 - c.accel * 0.001 - this.speedFov) * (1 - Math.exp(-dt * 5))
    const dir = idx === 4 ? this.orbit : idx === 0 ? this.heading : desired
    const anchor = { x: c.x, z: c.z, yaw: dir }
    const [sx, sz] = dimensions[c.spec.shape]
    const aspect = innerWidth / innerHeight
    const portrait = aspect < 0.9
    const pos = offset(
      anchor,
      idx === 1 ? -0.405 * sx : 0,
      [
        -6.67 - settings.offset - (portrait ? 1.3 : 0),
        -0.234 * sz,
        1.03 * sz,
        2.39 * sz,
        -this.zoom * (portrait ? Math.max(1, 0.99 / aspect) : aspect < 1.5 ? 1.18 : 1),
      ][idx],
    )
    const high = [
      2.71 + settings.offset * 0.21,
      (c.spec.shape === 'suv' ? 1.28 : 1.062) - c.build.height * 0.027,
      1.19,
      0.49,
      1.98,
    ][idx]
    const look = offset(
      anchor,
      idx === 4 && !portrait ? -1.33 : idx === 1 ? -0.405 * sx : 0,
      [10, 13, 20, 26, 0][idx],
    )
    const target =
      [0.84, -0.11, 0.47, 1.15, portrait ? 0.64 : 0.7][idx] +
      (idx === 0 ? ground(look.x, look.z) - ground(c.x, c.z) : idx < 4 ? -c.pitch * 10 : 0)

    cam.position.set(
      pos.x,
      (idx === 0 ? this.height : c.y) + high + c.impact * Math.sin(t * 109) * 0.085,
      pos.z,
    )
    cam.setTarget(
      new Vector3(look.x, c.y + target - (garage && portrait ? (0.25 * this.zoom) / aspect : 0), look.z),
    )
    cam.fov = idx === 4 ? 0.88 : (settings.fov * Math.PI) / 180 + this.speedFov + (idx === 1 ? 0.07 : 0)
    this.stream(c, [163, 213, 277, 348][grade])
    const plane = (this.mirror.mirrorPlane = new Plane(0, 1, 0, -ground(c.x, c.z)))
    plane.normal.x = (ground(c.x - 1, c.z) - ground(c.x + 1, c.z)) * 0.5
    plane.normal.z = (ground(c.x, c.z - 1) - ground(c.x, c.z + 1)) * 0.5
    plane.d -= plane.normal.x * c.x + plane.normal.z * c.z
    plane.normalize()
    const climate = new Vector4(w.wet, w.rain, w.fog, w.cloud),
      driver = new Vector4(c.x, c.z, Math.sin(c.yaw), Math.cos(c.yaw))
    const shadows: number[] = []
    this.vehicles.forEach((v, i) => {
      const other = cars[i],
        d = distance(c, other)
      if (!other.body.isEnabled()) {
        v.root.setEnabled(false)
        return
      }
      v.root.setEnabled(d < 152)
      if (d < 152) v.update(other, !i && idx === 1, t, d, w.wet)
      if (!i && idx === 1) v.instruments?.update(c, t, run)
      if (d < 75 && shadows.length < 32)
        shadows.push(other.x, other.z, Math.sin(other.yaw), Math.cos(other.yaw))
    })
    while (shadows.length < 32) shadows.push(-5000, 0, 0, 1)
    for (const m of [
      this.dome,
      this.city,
      this.road,
      this.glow,
      ...this.vehicles.flatMap((v) => [v.mat, v.fx]),
    ]) {
      m.setVector3('eye', cam.position)
      m.setVector4('climate', climate)
      m.setVector4('driver', driver)
      m.setFloat('time', t)
    }
    this.road.setArray4('cars', shadows)
    this.road.setVector3(
      'trim',
      [Vector3.Zero(), new Vector3(0, 0.79, 1), new Vector3(1, 0.04, 0.46), new Vector3(0.43, 1, 0.03)][
        c.build.neon
      ],
    )
    this.post.onApply = (e) => e.setFloat4('options', t, w.rain, grade ? 0.66 : 0, c.impact)
    this.arrows.forEach((a, i) => {
      const s = run ? Math.floor(run.progress / 11) * 11 + 11 * (i + 1) : 0
      a.setEnabled(!!run && s < run.event.length && settings.guide)
      if (!run || !a.isEnabled()) return
      const p = run.route.at(s + run.event.start)
      const q = offset(p, 0, 1)
      a.position.set(p.x, ground(p.x, p.z) + 0.099, p.z)
      a.rotation.set(ground(p.x, p.z) - ground(q.x, q.z), p.yaw, 0)
    })
    const finish = run && run.gate === run.gates.length - 1
    this.gate.setEnabled(!!run && !finish)
    this.finish.setEnabled(!!finish)
    if (run) {
      const p = run.route.at(run.event.start + run.next),
        mesh = finish ? this.finish : this.gate
      mesh.position.set(p.x, ground(p.x, p.z), p.z)
      mesh.rotation.y = p.yaw
    }
    this.scene.render()
    this.average += (dt * 1000 - this.average) * 0.03
    if (settings.adaptive && t - this.adapt > 2) {
      this.adapt = t
      const k = this.average > 21 ? 0.13 : this.average < 15 ? -0.06 : 0
      const value = clamp(this.scale + k, [1.5, 1.18, 1, 0.83][grade], 1.92)
      if (this.scale !== value) this.engine.setHardwareScalingLevel((this.scale = value))
    }
  }
  dispose() {
    window.removeEventListener('resize', this.resize)
    this.scene.dispose()
    this.engine.dispose()
  }
}
