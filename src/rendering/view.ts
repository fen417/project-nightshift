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
import { liveryAtlas } from './livery'
import { RearView, rearGlass } from './rearView'
import { Workshop } from './workshop'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import { dimensions } from '../../shared/catalog'
import type { Car } from '../../shared/physics'
import { green } from '../../shared/traffic'
import type { Guidance } from '../../shared/roadGraph'
import { angle, clamp, distance, ground, offset, connections, type Pose } from '../../shared/roads'
import type { Weather } from '../../shared/weather'
import type { Run } from '../../shared/race'
import { settings } from '../settings'
Effect.ShadersStore['nightFragmentShader'] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec4 options;
${rearGlass}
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
 if(rearRatio>.1)base=rearGlass(vUV,base);
 base+=.013*(rnd(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(base,1.);
}`
export { cameraNames } from './cameraRig'
import { CameraRig } from './cameraRig'
export class View {
  engine: Engine
  scene: Scene
  camera: FreeCamera
  mirror: MirrorTexture
  private rear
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
  zoom = 7.38
  elevation = 1.72
  private garage = false
  inspectMode = false
  private focus?: number[]
  private exterior
  private workshop?: Workshop
  look = false
  private arrows
  private atlas
  private markings
  private signals
  private post
  private time = 0
  private rig = new CameraRig()
  private average = 16
  private adapt = 0
  private scale = 1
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
    this.markings = liveryAtlas(scene)
    this.city.setTexture('atlas', atlas)
    this.glow.setTexture('atlas', atlas)
    addLights(this.glow)
    this.stream = buildCity(scene, this.city, this.road, this.glow, this.dome)
    this.mirror = new MirrorTexture('wet asphalt', { width: 640, height: 360 }, scene, false)
    this.road.setTexture('reflection', this.mirror)
    this.signals = connections.flatMap((streets, j) =>
      streets.flatMap(({ road, s: at, primary: main }) => {
        const anchor = road.at(at)
        const approaches = [-1, 1].filter((dir) => road.loop || (dir > 0 ? at > 1 : at < road.length - 1))
        const shoulder = road.halfWidth + 0.22
        const pole = new Batch()
        for (const s of approaches) {
          const q = offset(anchor, shoulder * s, -15 * s)
          pole.box([q.x, ground(q.x, q.z) + 3, q.z], 0.14, 6, 0.14, 0x5a6576)
          const r = offset(anchor, (shoulder - 4.1) * s, -15 * s)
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
          for (const s of approaches) {
            const q = offset(anchor, (shoulder - 4.1) * s, -15.29 * s)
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
          return { j, main, on, anchor, mesh: light.mesh('lamp', scene, this.city) }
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
    this.exterior = scene.meshes.slice()
    this.camera.onProjectionMatrixChangedObservable.add((cam) => {
      if (!this.garage || this.inspectMode) return
      // Move the optical centre to the display area left free by the garage controls.
      const m = cam.getProjectionMatrix()
      const portrait = innerWidth <= 660
      m.setRowFromFloats(
        2,
        portrait ? 0 : Math.max(0.32, 335 / innerWidth),
        portrait ? 0.5 : -0.02,
        m.m[10],
        m.m[11],
      )
    })
    this.rear = new RearView(scene)
    this.rear.texture.onBeforeRenderObservable.add(() => this.road.setFloat('mirrors', 0))
    this.rear.texture.onAfterRenderObservable.add(() =>
      this.road.setFloat('mirrors', settings.quality ? 1 : 0),
    )
    this.post = new PostProcess('Lens', 'night', ['options', 'rearRatio'], ['backView'], 1, this.camera, 2)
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
          'finish',
          'sticker',
          'tint',
          'indoor',
        ],
        samplers:
          fragment === city
            ? ['atlas']
            : fragment === asphalt
              ? ['reflection']
              : fragment === vehicle
                ? ['livery']
                : [],
        needAlphaBlending: alpha,
      },
    )
    m.backFaceCulling = false
    return m
  }
  inspect(enabled: boolean) {
    if (this.inspectMode === enabled) return
    this.inspectMode = enabled
    this.camera.getProjectionMatrix(true)
  }
  inspectAngle(key?: string) {
    if (!key) {
      this.focus = undefined
      return
    }
    if (['front', 'hood', 'roof'].includes(key))
      this.focus = [-2.48, key === 'roof' ? 3.46 : key === 'hood' ? 2.41 : 1.37, 7.18]
    else if (
      ['side', 'vinyl', 'sticker', 'skirts', 'body', 'height', 'compound', 'rims', 'tint'].includes(key)
    )
      this.focus = [-1.53, 1.08, 7.78]
    else if (['rear', 'wing'].includes(key)) this.focus = [-0.73, 1.54, 7.31]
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
  use(cars: Car[], garage = false) {
    if (this.garage !== garage) {
      this.garage = garage
      if (garage) this.workshop ??= new Workshop(this.scene, this.mirror)
      this.workshop?.visible(garage)
      this.exterior.forEach((mesh) => mesh.setEnabled(!garage))
      this.camera.getProjectionMatrix(true)
    }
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
          !i || cars.length <= 4
            ? (body, glass) => {
                this.mirror.renderList?.push(body, glass)
                if (i) this.rear.texture.renderList?.push(body, glass)
              }
            : undefined,
          !i || cars.length <= 4 ? this.material(vehicle, true) : undefined,
          !i ? this.material(city) : undefined,
        ),
    )
    this.vehicles.forEach((car, i) => {
      for (const m of [car.mat, car.pane])
        if (m) {
          m.setFloat('indoor', +garage)
          m.setFloat('finish', cars[i].build.finish)
          m.setFloat('sticker', cars[i].build.sticker)
          m.setFloat('tint', cars[i].build.tint)
          m.setTexture('livery', this.markings)
        }
      if (car.pane) car.pane.forceDepthWrite = true
    })
    this.mirror.renderList = this.scene.meshes.filter(
      (m) =>
        m.material !== this.road &&
        m.material !== this.workshop?.floor &&
        (garage || m.material !== this.workshop?.walls) &&
        (!garage || !this.exterior.includes(m)) &&
        m.material !== this.glow &&
        !m.name.startsWith('direction') &&
        m.name !== 'route' &&
        m.name !== 'plume' &&
        m.name !== 'terrain' &&
        m.name !== 'rim' &&
        m.name !== 'dash' &&
        m.name !== 'steering',
    )
    this.rear.setCars(this.vehicles[0].root)
    this.snap(cars[0])
  }
  project(p: Pose, height: number) {
    const v = new Vector3(p.x, ground(p.x, p.z) + height, p.z)
    const screen = Vector3.TransformCoordinates(v, this.scene.getTransformMatrix())
    if (screen.z < 0 || screen.z >= 1 || Math.abs(screen.x) > 0.93 || Math.abs(screen.y) > 0.52) return
    return { x: 50 + 50 * screen.x, y: 50 - 50 * screen.y }
  }
  snap(car: Car) {
    this.rig.snap(car)
  }
  render(dt: number, cars: Car[], w: Weather, run?: Run, garage = false, cityTime = 0, guide?: Guidance) {
    const c = cars[0],
      cam = this.camera,
      idx = garage ? 4 : this.cameraIndex
    this.time += dt
    if (garage && this.focus) {
      const k = 1 - Math.exp(-7.5 * dt)
      this.orbit += angle(this.focus[0] - this.orbit) * k
      this.elevation += (this.focus[1] - this.elevation) * k
      this.zoom += (this.focus[2] - this.zoom) * k
    }
    if (!garage)
      for (const l of this.signals)
        l.mesh.setEnabled(
          distance(c, l.anchor) < 148 && l.on === (run || garage ? true : green(l.j, cityTime, l.main)),
        )
    const t = this.time,
      grade = settings.quality,
      aspect = innerWidth / innerHeight
    const [sx, sz] = dimensions[c.spec.shape]
    this.rig.position(cam, c, idx, this.look, dt, t, this)
    if (!garage) this.stream(c, [163, 213, 277, 348][grade])
    const plane = (this.mirror.mirrorPlane = new Plane(0, 1, 0, -ground(c.x, c.z)))
    plane.normal.x = (ground(c.x - 1, c.z) - ground(c.x + 1, c.z)) * 0.5
    plane.normal.z = (ground(c.x, c.z - 1) - ground(c.x, c.z + 1)) * 0.5
    plane.d -= plane.normal.x * c.x + plane.normal.z * c.z
    if (garage) plane.normal.set(0, 1, 0)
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
      if (d < 152) v.update(other, !i && idx === 1 && !this.look, t, d, w.wet)
      if (!i && idx === 1 && !this.look) v.instruments?.update(c, t, run)
      if (d < 75 && shadows.length < 32)
        shadows.push(other.x, other.z, Math.sin(other.yaw), Math.cos(other.yaw))
    })
    while (shadows.length < 32) shadows.push(-5000, 0, 0, 1)
    for (const m of [
      this.dome,
      this.city,
      this.road,
      this.glow,
      ...this.vehicles.flatMap((v) => (v.pane ? [v.mat, v.fx, v.pane] : [v.mat, v.fx])),
    ]) {
      m.setVector3('eye', cam.position)
      m.setVector4('climate', climate)
      m.setVector4('driver', driver)
      m.setFloat('time', t)
    }
    this.road.setArray4('cars', shadows)
    const trim = [
      Vector3.Zero(),
      new Vector3(0, 0.79, 1),
      new Vector3(1, 0.04, 0.46),
      new Vector3(0.43, 1, 0.03),
    ][c.build.neon]
    this.road.setVector3('trim', trim)
    if (garage && this.workshop) {
      const { walls, floor } = this.workshop
      walls.setVector3('eye', cam.position)
      floor.setVector3('eye', cam.position)
      floor.setVector3('trim', trim)
      floor.setFloat('mirrors', grade ? 1 : 0)
      floor.setVector2('stretch', new Vector2(sx, sz))
    }
    const rear = idx === 1 && !this.look && grade > 0 && aspect > 1.13
    this.rear.update(c, rear)
    this.post.onApply = (e) => {
      e.setFloat4('options', t, garage ? 0 : w.rain, grade ? (garage ? 0.42 : 0.66) : 0, c.impact)
      e.setFloat('rearRatio', rear ? aspect : 0)
      if (rear) e.setTexture('backView', this.rear.texture)
    }
    this.arrows.forEach((a, i) => {
      const road = run?.route ?? guide?.path
      const progress = run?.progress ?? guide?.progress ?? 0
      const len = run?.event.length ?? guide?.path.length ?? 0
      const s = Math.floor(progress / 11) * 11 + 11 * (i + 1)
      a.setEnabled(!!road && s < len && settings.guide)
      if (!road || !a.isEnabled()) return
      const p = road.at(s + (run?.event.start ?? 0))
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
    this.engine._drawCalls.fetchNewFrame()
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
