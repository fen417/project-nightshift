import { trafficLodBand, type VehiclePose } from './vehiclePose'
import { raceMeshReady } from './raceMesh'
import { vehicleGrade, type GraphicsRecipe } from '../graphicsProfile'
import { DriveFinish } from './driveFinish'
import { shelter } from '../../shared/shelter'
import { settings } from '../settings'
import { cabinMirror } from './cabinShell'
import { Driver, gripHasPaddles, handwheelAngle } from './driver'
import { Windscreen } from './windscreen'
import { trafficIndicator } from '../../shared/traffic'
import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { WheelSet, tireWidth } from './wheels'
import { aftermarketFace, aftermarketRim, rimEdge, brakeRadius } from './rimDesign'
import { steeringPose } from './cabinLayout'
import { allowRoadCabin, cabin, roadCabin } from './interior'
import { KaddyDoors } from './kaddyDoors'
import { Instruments } from './cluster'
import { Batch, type Point } from './geometry'
import type { Car } from '../../shared/physics'
import { wheelSites } from '../../shared/physics'
import { dimensions, models, wheelRadius, type Build } from '../../shared/catalog'
import { clamp } from '../../shared/roads'
import { neonLight } from '../../shared/customization'
import { hasNeonKit } from './neonKit'
import { trafficShell } from './trafficShell'
import { PrintSheet } from './printArt'
import { loadAsset, buildExterior, trafficExterior } from './modelLibrary'
import { immutableVehicleMesh } from './vehicleGeometryCache'
import { equipment } from './policeAppearance'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
const black = 0x080c15,
  metal = 0x566173
// Reserve the upper bits of the vehicle material code for screen-door fades.
function level(batch: Batch, lod: number) {
  for (let i = 3; i < batch.col.length; i += 4) batch.col[i] += lod * 32
}
function wheel(b: Build, side: number, policeTier?: number) {
  const spec = policeTier === undefined ? undefined : equipment(policeTier)
  const custom = spec ? undefined : aftermarketRim(b.rims)
  const sora = !spec && models[b.id].shape === 'coupe'
  const oria = !spec && models[b.id].shape === 'sedan'
  const ion = !spec && models[b.id].shape === 'sport'
  const velis = !spec && models[b.id].shape === 'gt'
  const m = new Batch(),
    rim = spec?.rim ?? custom?.paint ?? [sora ? 0x21272f : 0xb2b6c7, 0xffb465, 0x3b4053][b.rims] ?? 0xb2b6c7
  const v = (x: number, r: number, a: number): Point => [side * x, r * Math.sin(a), r * Math.cos(a)]
  const tire = tireWidth(b)
  const ring = (r: number, h: number, t: number, k: number, c: number, mode: number) => {
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        d = a + Math.PI / 16
      m.quad(v(h, r, a), v(h, r, d), v(k, t, d), v(k, t, a), c, mode)
    }
  }
  ring(0.34, -tire, 0.34, tire, 0x0c0f16, 0)
  ring(0.34, tire, 0.317, tire + 0.02, 0x171a23, 0)
  const cap = !spec && b.rims === 0 && models[b.id].shape === 'yarix'
  const van = !spec && b.rims === 0 && (models[b.id].shape === 'verto' || models[b.id].shape === 'kaddy')
  const edge = custom || cap || van || sora || velis || ion || oria ? rimEdge(b) : .25
  const lip = tire + .021
  ring(0.317, tire + 0.02, edge + .015, tire + 0.02, 0x10121b, 0)
  ring(edge + .015, tire + 0.02, edge, tire + 0.024, rim, 8)
  ring(edge, tire + 0.024, edge, 0.078, black, 0)
  ring(edge, 0.079, 0, 0.079, 0x2a3038, 0)
  ring(custom || sora || velis || ion || oria ? brakeRadius(b) : .19, 0.09, 0, 0.09, 0x4d535a, 0.25)
  ring(0.067, tire + 0.024, 0, tire + 0.024, metal, 8)
  if (custom) {
    aftermarketFace(m,b,lip,edge,'proxy',side)
    ring(.034,lip+.003,.029,lip+.007,custom.machined,16)
    ring(.029,lip+.007,0,lip+.007,0x303944,0)
    const studs=['yarix','hatch'].includes(models[b.id].shape)?4:5
    for(let i=0;i<studs;i++){
      const a=i*2*Math.PI/studs
      m.box(v(lip+.003,.047,a),.009,.013,.013,custom.machined,16)
    }
    return m
  }
  if (velis && b.rims !== 2) {
    ring(edge, lip + 0.003, edge - 0.009, lip + 0.004, b.rims === 1 ? 0xffdda2 : metal, 16)
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.5 + i / 5), tip = a + (b.rims === 1 ? 0.128 : i % 2 ? 0.147 : -0.147)
      m.quad(v(0.102, 0.054, a - 0.237), v(0.102, 0.054, a + 0.237),
        v(lip, edge, tip + 0.048), v(lip, edge, tip - 0.048), rim, 16)
    }
    return m
  }
  if (sora || velis || ion || oria) {
    // A matching spoke silhouette on opponents as the GLB streams in.
    const count = b.rims === 1 ? 10 : 5
    ring(edge, lip + 0.003, edge - 0.008, lip + 0.005, b.rims === 2 ? 0x697787 : 0xbfc2c7, 16)
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (0.5 + 2 * i / count)
      if (b.rims === 1) {
        m.quad(v(0.1, 0.05, a - 0.21), v(0.1, 0.05, a + 0.21),
          v(lip, edge, a + 0.24), v(lip, edge, a + 0.12), rim, 16)
        continue
      }
      if (oria) {
        const fork = edge * (b.rims === 2 ? 0.61 : 0.43)
        m.quad(v(0.1, 0.05, a - 0.33), v(0.1, 0.05, a + 0.33),
          v(lip - 0.014, fork, a + 0.19), v(lip - 0.014, fork, a - 0.19), rim, 16)
        for (const s of [-1, 1])
          m.quad(v(lip - 0.014, fork, a), v(lip - 0.014, fork, a + s * 0.19),
            v(lip, edge, a + s * 0.35), v(lip, edge, a + s * 0.24), rim, 16)
        continue
      }
      for (const s of [-1, 1]) {
        const spread = b.rims === 2 ? (ion ? 0.218 : 0.15) : ion ? 0.162 : 0.085
        m.quad(v(0.1, 0.05, a), v(0.1, 0.05, a + s * 0.36),
          v(lip, edge, a + s * spread * 1.5), v(lip, edge, a + s * spread * 0.5), rim, 16)
      }
    }
    return m
  }
  if (cap) {
    // Pressed OEM city hubcap, with open peripheral slots rather than a fake
    // low-poly generic sports wheel. Matches the taller stock rubber.
    ring(.065,lip+.014,.103,lip+.016,rim,8)
    ring(edge-.04,lip+.009,edge-.003,lip+.004,rim,8)
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4, half=.23
      const p=(r:number, angle:number, x:number)=>v(x,r,a+angle)
      m.quad(p(.103,-half,lip+.016),p(.103,half,lip+.016),
        p(edge-.039,half,lip+.009),p(edge-.039,-half,lip+.009),rim,8)
    }
    return m
  }
  if (van) {
    // Same aperture and wide cast spokes as the road and garage meshes.
    for (let j = 0; j < 5; j++) {
      const angle = j * 2 * Math.PI / 5
      for (const s of [-1, 1]) {
        m.quad(v(lip, .057, angle), v(lip, .057, angle + s * .59),
          v(lip + .004, edge, angle + s * .215), v(lip + .004, edge, angle), rim, 8)
      }
    }
    return m
  }
  const count = spec?.spokes ?? [
    ({ yarix: 12, volf: 5 } as Record<string, number>)[models[b.id].shape] ?? 6,
    9,
    5,
  ][b.rims]
  for (let i = 0; i < count; i++)
    for (const s of [-1, 1]) {
      const a = (i * 2 * Math.PI) / count
      m.quad(
        v(tire + 0.021, 0.04, a),
        v(tire + 0.024, 0.04, a + s * 0.36),
        v(tire + 0.024, 0.25, a + s * 0.21),
        v(tire + 0.024, 0.25, a + s * 0.11),
        rim,
        b.rims === 0 ? 8 : 1,
      )
    }
  if(spec){
    // Machined hub cap and lug nuts for service vehicles (geometry only).
    const hub=tire+.028
    ring(.091,hub,.073,hub+.014,0x4b5461,8)
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5
      const q=v(hub+.012,.052,a)
      m.box(q,.032,.018,.018,0x9da9b6,8)
    }
    if(policeTier===2)ring(.237,tire+.026,.224,tire+.029,0x798695,8)
  }
  return m
}
export class CarView {
  driver?: Driver
  cabinMirror?: Mesh
  instruments?: Instruments
  screen?: Windscreen
  root: TransformNode
  frame: TransformNode
  glass
  private exterior?: ReturnType<typeof buildExterior>
  readonly slidingDoors?: KaddyDoors
  get printTargets() {
    const shell = this.exterior
    return shell && this.prints ? [shell.body, shell.glass] : []
  }
  shadowBody() {
    return this.exterior?.body.isEnabled() && (this.policeTier===undefined||this.policeExteriorReady) ? this.exterior.body : this.body
  }
  private detailRequest = 0
  detailState: 'waiting' | 'ready' | 'proxy' = 'proxy'
  private requested = false
  // A decoded GLB is not necessarily draw-ready: KHR_parallel_shader_compile
  // may still be finishing its mesh effect. Never hide the police proxy until
  // both material variants can actually be drawn.
  private policeExteriorReady = false
  private exteriorGrade = -1
  private fade = new Vector4()
  private signals = new Vector4()
  private damage = new Vector4()
  private readonly sceneryCar: boolean
  private surfaceHistory = new DriveFinish()
  private residue = new Vector4()
  private spray = new Vector4()
  private axleFrame = new Vector4()
  private neonTrim?: Vector3
  private body
  readonly prints?: PrintSheet
  private plate
  inside: Mesh | undefined
  private roadInterior?: Mesh
  private roadCabinActive = false
  steer
  wheels
  private rolling?: WheelSet
  mat
  detail
  low
  constructor(
    scene: Scene,
    b: Build,
    mat: ShaderMaterial,
    signs: ShaderMaterial,
    hero: boolean,
    public fx: ShaderMaterial,
    onDetail: ((body: Mesh, glass: Mesh) => void) | undefined,
    public pane?: ShaderMaterial,
    display?: ShaderMaterial,
    driving = false,
    private readonly policeTier?: number,
    private readonly compactOpponent = false,
  ) {
    // Only ordinary ambient cars may use the earlier compact-LOD band.
    // A racer gets onDetail at construction; police keep their own profile.
    this.sceneryCar = !hero && !onDetail && policeTier === undefined
    this.root = new TransformNode('car', scene)
    this.frame = new TransformNode('sprung mass', scene)
    this.frame.parent = this.root
    this.detail = new TransformNode('details', scene)
    this.detail.parent = this.frame
    this.mat = mat
    if (b.graphics?.length)
      this.prints = new PrintSheet(scene, b, hero ? (settings.quality > 0 ? 2048 : 1024) : 512)
    if (hasNeonKit(b) && policeTier === undefined) {
      this.neonTrim = Vector3.Zero()
      neonLight(b.neon, 0, this.neonTrim)
      this.mat.setVector3('trim', this.neonTrim)
    }
    const [w, l] = dimensions[models[b.id].shape]
    this.root.scaling.set(w, 1, l)
    // Each car owns its print texture. For geometry only the presence of
    // panel UVs matters, so nearby cars can still share identical shells.
    const style = JSON.stringify({ ...b, graphics: !!b.graphics?.length })
    let shell: ReturnType<typeof trafficShell> | undefined
    const m = () => shell ??= trafficShell(b)
    const mesh = (key: string, name: string, material: ShaderMaterial, make: () => Batch) =>
      immutableVehicleMesh(scene, key, name, material, make)
    const showroom = hero && !driving && models[b.id].shape === 'kaddy'
    const ranges = showroom ? [] as number[] : undefined
    const room = hero ? cabin(b, ranges) : undefined
    if (hero) this.screen = new Windscreen(scene, this.detail, models[b.id].shape)
    if (display)
      this.instruments = new Instruments(
        this.detail,
        display,
        room?.raised ?? 0,
        models[b.id].shape,
        room?.inside.legends ?? [],
      )
    mesh('plume:'+b.id, 'plume', fx, () => m().effects).parent = this.detail
    const body = (this.body = mesh('panels:'+style, 'panels', mat, () => {
      const body = m().body
      body.smoothPanels()
      level(body, 2)
      return body
    }))
    body.parent = this.detail
    // Start compiling the shared vehicle shader while building the traffic meshes.
    if (hero) mat.isReady(body)
    this.glass = mesh('windows:'+style, 'windows', mat, () => {
      const glass = m().glass
      level(glass, 2)
      return glass
    })
    this.glass.parent = this.detail
    // Ordinary scenery interiors were permanently disabled in 0.34.0.
    // Don't allocate a Mesh/buffers for something never submitted. Racer and
    // police simple cabins remain exactly as before.
    if (room || onDetail) {
      this.inside = room ? room.inside.mesh('dash', scene, mat)
        : mesh('traffic-cabin:'+b.id, 'dash', mat, () => m().inside)
      this.inside.parent = this.detail
      if (ranges) {
        this.slidingDoors = new KaddyDoors(!!b.body)
        this.slidingDoors.bind(this.inside, ranges)
      }
    }
    if (room && driving) {
      this.roadInterior = roadCabin(b).mesh('dash', scene, mat)
      this.roadInterior.parent = this.detail
      this.roadInterior.setEnabled(false)
    }
    const plate = (this.plate = mesh('plate:'+b.id, 'plate', signs, () => m().labels))
    plate.parent = this.detail
    this.steer = room ? room.wheelIn.mesh('steering', scene, mat) : new TransformNode('steering', scene)
    if (room) {
      this.cabinMirror = cabinMirror(models[b.id].shape).mesh('interior mirror', scene, mat)
      this.cabinMirror.parent = this.detail
      const shaft = new TransformNode('steering shaft', scene)
      const mount = steeringPose(models[b.id].shape)
      // Undo chassis stretch before tilting and turning the wheel.
      const rack = new TransformNode('steering mount', scene)
      rack.parent = this.detail
      rack.position.set(mount.x, mount.y, mount.z)
      rack.scaling.set(1 / w, 1, 1 / l)
      shaft.parent = rack
      shaft.rotation.x = mount.angle
      this.steer.parent = shaft
      if (driving && models[b.id].shape !== 'kaddy')
        this.driver = new Driver(shaft, this.steer, mat, gripHasPaddles(models[b.id].shape))
    } else this.steer.parent = this.detail
    this.steer.setEnabled(hero)
    // Don't rotate wheels inside a non-uniformly scaled chassis. Only
    // the mounting points and tyre widths depend on the body dimensions.
    const axles = new TransformNode('axles', scene)
    axles.parent = this.root
    axles.scaling.set(1 / w, 1, 1 / l)
    if (hero) this.rolling = new WheelSet(scene, axles, b, mat, w, l)
    this.wheels = hero
      ? []
      : wheelSites.map(([x, z]) => {
          // Left/right winding and all exact rim/brake/tire choices remain
          // distinct. Front/rear of the same side and identical traffic
          // wheel recipes share immutable GPU/CPU buffers.
          const key = JSON.stringify([b.id,b.rims,b.compound,b.mods.tires,b.mods.brakes,!!b.body,Math.sign(x),policeTier??null])
          const tire = mesh('rim:'+key, 'rim', mat, () => wheel(b, Math.sign(x), policeTier))
          tire.parent = axles
          const radius = wheelRadius(models[b.id].shape)
          tire.position.set(x * w, radius, z * l)
          tire.scaling.set(w, radius / 0.34, radius / 0.34)
          return tire
        })
    this.low = mesh('distant car:'+style, 'distant car', mat, () => {
      const proxy = trafficShell(b, true).body
      const r = wheelRadius(models[b.id].shape)
      for (const [x, z] of wheelSites) {
        // Even at the far cut, keep a dark arch and a round rim visible.
        const side = Math.sign(x)
        const lip = Math.max(0.97 + (b.body ? 0.042 : 0), Math.abs(x) + tireWidth(b) + 0.016)
        const at = (i: number, d: number, width: number): Point => {
          const a = (i * Math.PI) / 4
          return [side * width, r + d * Math.cos(a), z + (d * Math.sin(a)) / l]
        }
        for (let i = 0; i < 8; i++) {
          proxy.quad(
            at(i, r, lip),
            at(i + 1, r, lip),
            at(i + 1, r * 0.62, lip + 0.002),
            at(i, r * 0.62, lip + 0.002),
            black,
          )
          if (i >= 2 && i < 6)
            proxy.quad(at(i, r, lip), at(i + 1, r, lip), at(i + 1, r, 0.699), at(i, r, 0.699), black)
          if (i % 2 === 0)
            proxy.quad(
              at(i, r * 0.62, lip + 0.002),
              at(i + 1, r * 0.62, lip + 0.002),
              at(i + 2, r * 0.62, lip + 0.002),
              at(0, 0, lip + 0.003),
              metal,
              8,
            )
        }
      }
      level(proxy, 3)
      return proxy
    })
    this.low.parent = this.frame
    if (onDetail) this.requestDetail(b, onDetail)
  }
  /** Only a normal, sufficiently distant chase camera can use the compact
   * rounded trim. Full geometry is already resident before camera switches. */
  setRoadCabin(chase: boolean, distance: number, height: number, fov: number) {
    if (!this.roadInterior) return
    const next = allowRoadCabin(chase, distance, height, fov, this.roadCabinActive)
    if (next === this.roadCabinActive) return
    this.roadCabinActive = next
    this.inside?.setEnabled(!next)
    this.steer.setEnabled(!next)
    this.roadInterior.setEnabled(next)
  }
  requestDetail(b: Build, onDetail: (body: Mesh, glass: Mesh) => void) {
    if (this.requested) return
    this.requested = true
    this.detailState = 'waiting'
    this.policeExteriorReady = false
    this.exteriorGrade = -1
    const ticket = ++this.detailRequest
    const style = structuredClone(b)
    const current = () => !this.root.isDisposed() && ticket === this.detailRequest
    const prepare = async () => {
      const scene = this.root.getScene()
      if (!this.pane && !this.compactOpponent) {
        const prepared = await trafficExterior(style, scene, this.mat, vehicleGrade(settings), current, () => {
          if (!current()) return
          this.releaseDetail()
          this.requestDetail(style, onDetail)
        })
        if (prepared || !current()) return prepared
      }
      const asset = await loadAsset(b.id)
      if (this.compactOpponent) await raceMeshReady
      if (!current()) return
      return buildExterior(asset, style, scene, this.mat, vehicleGrade(settings), this.compactOpponent, !!this.pane, this.slidingDoors)
    }
    void prepare()
      .then((high) => {
        if (!high) return
        if (!current()) {
          high.body.dispose()
          high.glass.dispose()
          return
        }
        this.exterior = high
        high.body.parent = high.glass.parent = this.detail
        high.body.setEnabled(false)
        high.glass.setEnabled(false)
        if (this.pane) high.glass.material = this.pane
        onDetail(high.body, high.glass)
        this.detailState = 'ready'
      })
      .catch((e) => {
        if (ticket !== this.detailRequest) return
        this.detailState = 'proxy'
        console.warn('Using built-in vehicle LOD', e)
      })
  }
  releaseDetail() {
    this.requested = false
    this.detailState = 'proxy'
    this.policeExteriorReady = false
    this.exteriorGrade = -1
    this.detailRequest++
    if (!this.exterior) return
    this.exterior.body.dispose()
    this.exterior.glass.dispose()
    this.exterior = undefined
  }
  update(
    c: Car,
    interior: boolean,
    t: number,
    d: number,
    wet: number,
    trails: boolean,
    pose: VehiclePose = c,
    coverage = 1,
    wetSpray = true,
    graphics?:GraphicsRecipe, outside=false, dt=0, precipitation=0,
  ) {
    // Road/floor and physical diffuser sample the same car preset and clock.
    if (this.neonTrim) neonLight(c.build.neon, t, this.neonTrim)
    const grade = vehicleGrade(settings)
    const nearFx=outside && grade>=2 && d<42
    const film=!!(nearFx && graphics?.coachworkFilm)
    const mechanical=!!(nearFx && graphics?.mechanicalFx)
    const h=this.surfaceHistory
    const blend=clamp((42-d)/12)
    let filmWater=0
    if(film || mechanical){
      const rain=precipitation>0 ? precipitation*(1-shelter(c.x,c.z)) : 0
      const kinematic=c.body.isKinematic()
      h.step(dt,c.resetSerial,c.speed,c.rpm,c.braking,c.tires[0].fx+c.tires[1].fx,c.tires[2].fx+c.tires[3].fx,c.spec.kg,
             c.slip,wet,rain,Math.max(c.water[2],c.water[3]),kinematic || (c.loads[0]+c.loads[1]+c.loads[2]+c.loads[3])>1,kinematic)
      // The first beads appear on contact with real precipitation, even on
      // a just-spawned/towed vehicle; the slower persistent film still dries
      // and builds through DriveFinish. No rain baseline in shelter or dry air.
      filmWater=grade>=2 && (graphics?.base ?? 0)>=2
        ? Math.max(h.water,grade===3 && graphics?.base===3 ? .64*rain : .36*rain)
        : h.water
    }
    // Negative channels keep the legacy Low preview or disable new High/Ultra effects.
    this.residue.set(film?filmWater:-1,film?h.soil*blend:0,mechanical?h.front*blend:-1,mechanical?h.rear*blend:-1)
    if(mechanical){
      this.axleFrame.set(pose.x,pose.z,Math.sin(pose.yaw),Math.cos(pose.yaw))
      this.mat.setVector4('axleFrame',this.axleFrame)
    }
    this.mat.setVector4('roadResidue',this.residue)
    this.pane?.setVector4('roadResidue',this.residue)
    this.fx.setVector4(
      'spray',
      this.spray.set(
        +c.braking,
        (trails ? 0.18 : 1) *
          clamp(c.groundSpeed / 28) *
          ((wetSpray ? 0.23 * wet + 0.27 * Math.max(c.water[2], c.water[3]) : 0) + 0.32 * c.slip * (wetSpray ? 1 : 1 - wet)),
        c.nitroLevel,
        mechanical && (graphics?.particles ?? 0)>1 ? h.exhaust*blend : 0,
      ),
    )
    this.root.position.set(pose.x, pose.y, pose.z)
    this.root.rotation.y = pose.yaw
    this.frame.rotation.set(pose.pitch, 0, pose.roll)
    this.frame.position.y = -c.build.height * 0.027
    const lightRacer = this.compactOpponent && grade === 0 && outside
    const [farStart, farEnd] = trafficLodBand(grade, (this.sceneryCar && outside) || lightRacer)
    const detailed = d < farEnd
    this.detail.setEnabled(detailed)
    this.low.setEnabled(d > farStart)
    this.exterior?.setGrade(grade)
    if(this.policeTier!==undefined && this.exterior && d<35){
      if(this.exteriorGrade!==grade){this.exteriorGrade=grade;this.policeExteriorReady=false}
      if(!this.policeExteriorReady){
        // Newly-created dynamic meshes enter CityMeshCandidates on an async
        // Babylon event. Warm them *enabled with zero GLB coverage* so their
        // registration and effect compile complete before we fade the proxy.
        const h=this.exterior
        h.body.setEnabled(true);h.glass.setEnabled(!interior)
        const candidates=this.root.getScene().getActiveMeshCandidates()
        const present=(mesh:Mesh)=>{const i=candidates.data.indexOf(mesh);return i>=0&&i<candidates.length}
        this.policeExteriorReady=present(h.body)&&(interior||present(h.glass))&&h.body.isReady(true)&&(interior||h.glass.isReady(true))
      }
    }
    const warming=this.policeTier!==undefined && !!this.exterior && d<35 && !this.policeExteriorReady
    // Keep the tuned shell in close battles. At Low a rival 20 m ahead
    // covers only a few dozen pixels, so fade into the existing mid LOD.
    const near = this.exterior && (this.policeTier===undefined||this.policeExteriorReady)
      ? (lightRacer ? clamp((20 - d) / 5) : clamp((35 - d) / 8)) : 0
    this.fade.set(near, clamp((d - farStart) / (farEnd - farStart)) * coverage, grade, 0)
    this.mat.setVector4('detailBlend', this.fade)
    this.pane?.setVector4('detailBlend', this.fade)
    this.glass.setEnabled(near < 1 && !interior)
    this.body.setEnabled(near < 1)
    if (this.exterior) {
      this.exterior.body.setEnabled(near > 0 || warming)
      this.exterior.glass.setEnabled((near > 0 || warming) && !interior)
    }
    this.plate.setEnabled(near < 0.5 && d < (farStart + farEnd) * .5)
    this.rolling?.update(c, detailed, grade, pose)
    this.wheels.forEach((w, i) => {
      w.setEnabled(detailed)
      if (!detailed) return
      w.position.y = wheelRadius(c.spec.shape) + pose.wheels[i]
      w.rotation.set(pose.tires[i].rotation, pose.tires[i].steer, 0)
    })
    this.steer.rotation.z = handwheelAngle(pose.steering)
    const blink = Math.sin(t * 9) > 0
    const indication = c.turnSignal?.lit ?? (blink
      ? (trafficIndicator(c) ?? (Math.abs(c.steering) > 0.16 ? Math.sign(c.steering) : 0))
      : 0)
    this.mat.setVector4(
      'signals',
      this.signals.set(+c.braking, +(c.gear < 0), +(indication < 0), +(indication > 0)),
    )
    this.mat.setVector4('damage', this.damage.set(...c.build.wear))
  }
  windshield(dt: number, t: number, velocity: number, rain: number, inside: boolean, on: boolean) {
    return this.screen!.update(dt, t, velocity, rain, inside, on, this.exterior?.glass, this.pane!)
  }
  dispose() {
    this.root.dispose()
    this.prints?.texture.dispose()
    this.screen?.dispose()
    this.instruments?.dispose()
    this.fx.dispose()
    this.mat.dispose()
    this.pane?.dispose()
  }
}
