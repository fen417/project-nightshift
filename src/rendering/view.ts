import { hasFittedPanels } from './refinedVehicleAsset'
import { FacadeResources } from './scenery/facadeResources'
import { TerrainResources } from './scenery/terrainResources'
import type { Session } from '../../shared/session'
import { routeClosureMesh } from './routeClosures'
import { nextPaint, warmGrid, type WarmStage } from '../multiplayer/gridWarmup'
import { ResponseView, RaceFurnitureView, responseFinish } from './pursuitView'
import type { Pursuit } from '../../shared/police/pursuit'
import type { RacePolice } from '../../shared/police/racePolice'
import { policeUnit } from '../../shared/police/unit'
import { detailBudget, policeVisualBuild, trafficDetailScore } from './policeAppearance'
import { Effect } from '@babylonjs/core/Materials/effect'
import { TyreTrails } from './tyreTrails'
import { Rain } from './rain'
import { roofMap, roofTextureSize } from './roofMap'
import { localWet, shelter, tunnelDepth } from '../../shared/shelter'
import '@babylonjs/core/Meshes/instancedMesh'
import '@babylonjs/core/Engines/Extensions/engine.query'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { valueNoise } from './valueNoise'
import { SceneMaterial } from './sceneMaterial'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { velocityShutter } from './streetOptics'
import { Lens } from './lens'
import type { PhotoCamera } from './photoCamera'
import { dryAsphalt, liteStreet, liteVehicle, effectiveGraphics } from '../graphicsProfile'
import { displayScale, entryIntel, firstRunTier, AdaptiveScaleClock, surfaceWarmupMs, StreetWarmupTimeout, StreetProgramWarmup } from './renderBudget'
import { LocalCarShadow } from './localCarShadow'
import { worldBudgets } from './detailStream'
import '@babylonjs/core/Rendering/renderingManager'
import { city, vehicle, vert, sky, asphalt } from './shaders'
import { buildCity, addLights } from './city'
import { signAtlas } from './scenery/trafficSigns'
import { cityAtlas, sign } from './cityAtlas'
import { setFoliageTier } from './scenery/foliageAtlas'
import { Atmosphere } from './atmosphere'
import { SurfaceResources } from './surfaceResources'
import { HarbourWater } from './harbourWater'
import { OpaqueOrder } from './opaqueOrder'
import { streetDepth } from './streetDepth'
import { ReflectionSet } from './reflectionSet'
import { CaptureVisibility, scheduleCapture } from './captureVisibility'
import { GroundLight, atlasSize } from './groundLight'
import { SurfaceMoisture } from './surfaceMoisture'
import { StreetField, bounceField, reflectionField } from './bounceLight'
import { HeadlightShadow } from './headlightShadow'
import { DirectLightResources } from './directLightResources'
import { dragStrip } from './dragStrip'
import { CityStage } from './cityStage'
import { gateTransform, raceStarts } from './raceStarts'
import type { Roam } from '../world/roam'
import { CarView } from './car'
import { VehicleMotion, vehicleCoverage } from './vehiclePose'
import { Batch } from './geometry'
import { liveryAtlas, plates } from './livery'
import { RearView } from './rearView'
import { Workshop } from './workshop'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import { dimensions } from '../../shared/catalog'
import { neonRails } from './neonKit'
import { neonLight } from '../../shared/customization'
import type { Car } from '../../shared/physics'
import { green } from '../../shared/traffic'
import type { Guidance } from '../../shared/roadGraph'
import { angle, clamp, distance, ground, offset, type Pose } from '../../shared/roads'
import type { Weather } from '../../shared/weather'
import { type Run, type CourseGate, gateRadius } from '../../shared/race'
import { settings } from '../settings'
export { cameraNames } from './cameraRig'
import { CabinInspection, CameraRig } from './cameraRig'
export class View {
  engine: Engine
  renderCpuMs = 0
  renderGpuMs?: number
  private gpuToken?: ReturnType<Engine['startTimeQuery']>
  private nextQuery = 0
  get temporalMode() { return this.lens.temporalMode }
  get captureRejects() {
    return this.frontSet.rejected + this.rearSet.rejected
  }
  scene: Scene
  camera: FreeCamera
  mirror: MirrorTexture
  private course?: Pick<Session, 'routeClosures' | 'routeClosuresActive' | 'raceScenery'>
  private courseMesh?: ReturnType<typeof routeClosureMesh>
  private response?: ResponseView
  private raceFurniture?: RaceFurnitureView
  private bounce: StreetField
  private districtField: StreetField
  private beamShadow?: HeadlightShadow
  private beamWidth = 0
  private localShadow?: LocalCarShadow
  private rear
  vehicles: CarView[] = []
  private followed = 0
  private racers = 1
  private motion: VehicleMotion[] = []
  city
  private lowLandscape?: ShaderMaterial
  private compactBlocks: (enable: boolean) => void
  road
  private dryRoad = false
  roadMatchesWeather(weather: Weather) {
    return this.dryRoad === dryAsphalt(this.gfx, weather)
  }
  glow
  dome
  stream
  private strip
  gate
  private lastGate?: CourseGate
  finish
  radio = ''
  cameraIndex = 0
  orbit = -2.36
  zoom = 7.38
  elevation = 1.32
  private garage = false
  inspectMode = false
  garageHeight = .55
  private garageOffset = .17
  garageOverlay?: () => void
  frameGarage(top: number, height: number) {
    this.garageHeight = Math.max(.12, height / innerHeight)
    this.garageOffset = 1 - (2*top+.904*height)/innerHeight
    this.camera.getProjectionMatrix(true)
  }
  night = true
  inspection?: CabinInspection
  doorsOpen = false
  private focus?: number[]
  private exterior
  private workshop?: Workshop
  private closeTraffic = new Set<number>()
  look = false
  private markers
  private arrows
  private atlas
  private skyLight = new Atmosphere()
  private cloudPlate?: Texture
  private cloudFailed = false
  private facadeResources = new FacadeResources()
  private terrainResources = new TerrainResources()
  private bayCoat?: Texture
  private bayFailed = false
  private areaPractical = Vector4.Zero()
  private tailActivity = Vector4.Zero()
  private streetLook = Vector4.Zero()
  private beamMount = Vector4.Zero()
  private peerPose = [Vector4.Zero(),Vector4.Zero()]
  private peerMount = [Vector4.Zero(),Vector4.Zero()]
  private surfaceMaps: SurfaceResources
  private water: HarbourWater
  private clipMirror = Vector4.Zero()
  private captureVisibility = new CaptureVisibility()
  private frontSet: ReflectionSet
  private rearSet: ReflectionSet
  private renderEye = Vector3.Zero()
  private moisture = new SurfaceMoisture()
  private climate = new Vector4()
  private driverPose = new Vector4()
  private unlit = Vector4.Zero()
  private shadows = new Array<number>(32).fill(0)
  private neon = Vector3.Zero()
  private neonFit = Vector4.Zero()
  private neonModel = -1
  private neonSkirt = -1
  private neonAero?: number
  private groundLight
  private directLight: DirectLightResources
  private cover
  private bakedLight: GroundLight
  private lamps
  private registrationKey = ''
  private markings
  private signalMask = new Vector4(0, 0, 0, 0)
  private priorEffectMode = Effect.PersistentMode
  private trails
  private rain
  private lens
  private photo?: PhotoCamera
  private time = 0
  get clock() {
    return this.time
  }
  cutTo(car: Car, weather: Weather) {
    this.trails.reset()
    this.snap(car)
    this.vehicles[0].screen?.seek(weather.rain * (1 - shelter(car.x, car.z)), car.speed)
    this.vehicles[0].instruments?.refresh()
    this.rear.texture.resetRefreshCounter()
  }
  endReplay(timestamp: number) {
    this.time = timestamp
    this.trails.reset()
  }
  readonly cityStage = new CityStage()
  private rig = new CameraRig()
  private adaptiveScale = new AdaptiveScaleClock()
  private resetLowFrameClock = () => this.adaptiveScale.reset(this.time)
  private gfx = effectiveGraphics(settings)
  private qualityRecipe = JSON.stringify(this.gfx)
  private _qualityRevision = 0
  get qualityRevision() { return this._qualityRevision }
  private streetMaterials = new Set<ShaderMaterial>()
  private vehicleMaterials = new Set<ShaderMaterial>()
  private noiseField?: ReturnType<typeof valueNoise>
  private scale = 1
  private order = new OpaqueOrder()
  private baseScale = 1
  private readonly entryGpu: boolean
  get paceOnlineFrames() { return this.entryGpu && this.gfx.base === 0 }
  constructor(canvas: HTMLCanvasElement) {
    // All 3D geometry goes into the Lens camera target (its samples/FXAA are
    // selected separately). Default-framebuffer MSAA only multisampled the final
    // full-screen copy. The last pass always writes alpha 1, including Photo.
    this.engine = new Engine(canvas, false, {
      antialias: false,
      alpha: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    })
    this.entryGpu = entryIntel(this.engine.getGlInfo().renderer)
    try {
      const stored = JSON.parse(localStorage.getItem('nightshift.settings') || '{}')
      if (!Number.isInteger(stored.quality))
        settings.quality = firstRunTier(
          this.engine.getGlInfo().renderer,
          this.engine.getCaps().maxTextureSize,
          settings.quality,
        )
    } catch {
      /* A private/blocked profile retains the explicit in-memory preset. */
    }
    // All material variations come from a fixed shader set. Keep programs alive
    // for the lifetime of the single engine so a rapid restart cannot delete a
    // program still being linked by KHR_parallel_shader_compile.
    Effect.PersistentMode = true
    const scene = (this.scene = new Scene(this.engine))
    scene.skipPointerMovePicking = true
    scene.autoClear = false
    scene.setRenderingOrder(0, this.order.compare)
    this.camera = new FreeCamera('driver', new Vector3(0, 2, -7), scene)
    // A cockpit bank followed by a high shot must not leave the old up
    // vector cached when roll returns to zero and yaw keeps changing.
    this.camera.updateUpVectorFromRotation = true
    this.camera.minZ = 0.045
    this.camera.maxZ = 4300
    this.dome = this.material(sky)
    this.city = this.material(city)
    this.road = this.material(asphalt)
    this.glow = this.material(city, true)
    const atlas = (this.atlas = cityAtlas(scene))
    this.markings = liveryAtlas(scene)
    this.city.setTexture('atlas', atlas).setTexture('trafficInk', signAtlas(scene))
    this.glow.setTexture('atlas', atlas)
    addLights(this.glow)
    this.gfx = effectiveGraphics(settings)
    const limit = this.engine.getCaps().maxTextureSize
    const light = (this.bakedLight = new GroundLight(atlasSize(this.gfx.environment, limit), this.gfx.base >= 1))
    this.water = new HarbourWater(scene, atlas, (target) => this.bindMirror(target))
    this.stream = buildCity(scene, this.city, this.road, this.glow, this.dome, light, this.water.material)
    this.compactBlocks = streetDepth(scene, this.camera, this.stream.pvs)
    this.bounce = new StreetField(scene, atlas, bounceField, this.city, this.road)
    this.districtField = new StreetField(scene, atlas, reflectionField, this.road, this.city)
    this.surfaceMaps = new SurfaceResources(scene, this.road, this.city, light.lamps, atlas)
    this.glow.setTexture('probeTex', atlas)
    for (const m of [this.city, this.road]) m.setArray4('lightBars', light.lamps.data)
    this.groundLight = light.texture(scene)
    this.lamps = light.lamps
    this.directLight = new DirectLightResources(scene, [this.city, this.road], this.lamps, this.atlas, this.stream.gantryIds)
    for (const material of [this.city, this.road, this.glow])
      material.setTexture('groundLight', this.groundLight)
    this.mirror = new MirrorTexture('wet asphalt', { width: 4, height: 4 }, scene, false)
    this.bindMirror(this.mirror)
    this.road.setTexture('reflection', this.mirror)
    this.city.setTexture('carShadow', this.atlas)
    this.glow.setTexture('carShadow', this.atlas)
    this.road.setTexture('carShadow', this.atlas)
    const cover = (this.cover = roofMap(scene, roofTextureSize(this.gfx.environment, limit)))
    this.road.setTexture('overhangs', cover)
    this.rain = new Rain(scene, cover, this.groundLight)
    this.trails = new TyreTrails(scene, this.groundLight)
    const chevron = new Batch()
    for (const side of [-1, 1])
      chevron.quad([0, 0, 0.76], [side * 1.03, 0, -0.12], [side * 1.03, 0, -0.76], [0, 0, 0.09], 0x1abbb7, 2)
    const arrow = chevron.mesh('route', scene, this.city)
    this.arrows = [arrow, ...Array.from({ length: 7 }, (_, i) => arrow.createInstance('direction' + i))]
    const gate = new Batch(),
      finish = new Batch()
    for (const side of [-1, 1]) {
      for (const m of [gate, finish]) {
        m.box([side * gateRadius, 3.03, 0], 0.21, 6.05, 0.22, 0x00efdb, 2)
        m.box([side * gateRadius, 0.74, 0], 0.87, 1.47, 0.57, 0x112036)
        for (let i = 0; i < 3; i++)
          m.box([side * gateRadius, 0.38 + i * 0.37, -0.31], 0.89, 0.19, 0.14, 0x18ffe5, 2)
      }
      gate.beam([side * 0.94, 5.94, 0], [0, 5.24, 0], 0.133, 0x01ffe1, 2)
    }
    gate.box([0, 6.07, 0], 19.2, 0.054, 0.09, 0x00f4e4, 2)
    sign(finish, { x: 0, z: 0, yaw: 0 }, 5.9, 18.9, 15, 2.04)
    this.gate = gate.mesh('checkpoint', scene, this.city)
    this.finish = finish.mesh('finish', scene, this.city)
    this.strip = dragStrip(scene, this.city)
    this.markers = raceStarts(scene, this.glow)
    this.exterior = scene.meshes.slice()
    this.camera.onProjectionMatrixChangedObservable.add((cam) => {
      if (!this.garage || this.inspectMode || this.photo) return
      // Place the optical axis between the header and the actual parts tray.
      const m = cam.getProjectionMatrix()
      m.setRowFromFloats(
        2, 0, this.garageOffset, m.m[10],
        m.m[11],
      )
    })
    this.rear = new RearView(scene)
    this.rear.texture.setRenderingOrder(0, this.order.compare)
    this.frontSet = new ReflectionSet(
      scene, this.mirror, this.stream.pvs, this.renderEye, this.vehicleMaterials, this.clipMirror,
    )
    this.rearSet = new ReflectionSet(scene, this.rear.texture, this.stream.pvs, this.renderEye, this.vehicleMaterials)
    this.rear.texture.onBeforeRenderObservable.add(() => this.water.material.setFloat('rearPass', 1))
    this.rear.texture.onAfterRenderObservable.add(() => this.water.material.setFloat('rearPass', 0))
    this.stream.onReflectionChange((mesh, add) => {
      for (const set of [this.frontSet, this.rearSet]) {
        if (add) set.include(mesh)
        else set.exclude(mesh)
      }
    })
    this.rear.texture.onBeforeRenderObservable.add(() => this.road.setFloat('mirrors', 0))
    this.rear.texture.onAfterRenderObservable.add(() =>
      this.road.setFloat('mirrors', this.gfx.mirrors ? 1 : 0),
    )
    this.lens = new Lens(this.engine, this.camera, this.rear.texture, this.lamps)
    this.quality()
    window.addEventListener('resize', this.resize)
    window.addEventListener('blur', this.resetLowFrameClock)
    window.addEventListener('focus', this.resetLowFrameClock)
    document.addEventListener('visibilitychange', this.resetLowFrameClock)
  }
  private bindMirror(target: MirrorTexture) {
    target.setRenderingOrder(0, this.order.compare)
    target.onBeforeRenderObservable.add(() => {
      const plane = target.mirrorPlane
      const { x, y, z } = plane.normal
      this.clipMirror.set(x, y, z, plane.d)
      const eye = this.camera.position
      const step = 2 * (eye.x * x + eye.y * y + eye.z * z + plane.d)
      this.renderEye.set(eye.x - step * x, eye.y - step * y, eye.z - step * z)
    })
    target.onAfterRenderObservable.add(() => {
      this.clipMirror.set(0, 0, 0, 0)
      this.renderEye.copyFrom(this.camera.position)
    })
  }
  private flare() {
    const m = this.material(city, true)
    m.setDefine('VEHICLE_PLUME', true)
    addLights(m)
    m.setTexture('atlas', this.atlas).setTexture('probeTex', this.atlas).setTexture('carShadow',this.atlas)
    m.setTexture('groundLight', this.groundLight)
    return m
  }
  private material(fragment: string, alpha = false) {
    const m = new SceneMaterial(
      'Liora',
      this.scene,
      {
        vertexSource:
          fragment === vehicle
            ? '#define VEHICLE\n' + vert
            : fragment === city
              ? '#define DISTRICT\n' + vert
              : fragment === sky
                ? '#define SKY\n' + vert
                : vert,
        fragmentSource: fragment,
      },
      {
        attributes: ['position', 'uv', 'normal', 'color'],
        uniforms: [
          'world',
          'worldViewProjection',
          'projection',
          'viewProjection',
          'spray',
          'eye',
          'time',
          'climate',
          'airGlow',
          'fillLight',
          'driver',
          'cars',
          'signals',
          'beaconA',
          'beaconB',
          'unitPaint',
          'mirrors',
          'beamMount',
          'beamPeerA', 'beamPeerB', 'mountPeerA', 'mountPeerB',
          'streetLook', 'areaPractical', 'tailActivity', 'roadResidue', 'axleFrame',
          'bayProbeOn',
          'trim', 'neonFit',
          'damage',
          'finish',
          'sticker',
          'plateSlot',
          'tint',
          'indoor',
          'sideView',
          'detailBlend',
          'streetRange',
          'roadTier',
          'wetSSR',
          'shadowOrigin',
          'weatherTier',
          'signalMask',
          'glazingSkyline',
          'probeCells',
          'hasAggregate',
          'environmentTier',
          'airTier',
          'covered',
          'mirrorCut',
        ],
        samplers:
          fragment === city
            ? ['atlas', 'groundLight', 'probeTex', 'carShadow', 'horizonTex', 'trafficInk']
            : fragment === asphalt
              ? ['reflection', 'groundLight', 'overhangs', 'carShadow', 'aggregateTex', 'probeTex']
              : fragment === vehicle
                ? ['livery', 'graphicSheet', 'groundLight', 'district', 'backView', 'probeTex', 'horizonTex', 'bayEnv']
                : [],
        needAlphaBlending: alpha,
      },
    )
    m.setDefine('FIELD_LOD', this.engine.webGLVersion >= 2)
    // The city effects, instrument displays and cars are constructed after
    // quality(), so setting only the three original world materials left
    // Low compiling the complete HQ vehicle and city programs.
    const group = fragment === city || fragment === asphalt ? this.streetMaterials
      : fragment === vehicle ? this.vehicleMaterials : undefined
    if (group || fragment === sky) m.setDefine('NIGHTSHIFT_REMASTER', this.gfx.base >= 1)
      .setDefine('NIGHTSHIFT_HIGH', this.gfx.base >= 2).setDefine('NIGHTSHIFT_ULTRA', this.gfx.base === 3)
    if (group) {
      group.add(m)
      m.onDisposeObservable.addOnce(() => group.delete(m))
      const street = group === this.streetMaterials
      const lite = street ? liteStreet(this.gfx) : liteVehicle(this.gfx)
      m.setDefine('LITE_STREET', lite)
      if (!street) m.setDefine('LITE_VEHICLE', lite)
    }
    m.backFaceCulling = false
    // ShaderMaterial stores references to these vectors. Update one set of values per
    // frame, not six dictionaries per trim, billboard and traffic mesh.
    if (fragment === city || fragment === vehicle || fragment === asphalt)
      m.setVector4('streetLook', this.streetLook)
        .setVector4('moisture',this.moisture.levels)
        .setVector4('areaPractical', this.areaPractical).setVector4('tailActivity',this.tailActivity)
        .setVector4('beamMount', this.beamMount)
        .setVector4('beamPeerA', this.peerPose[0]).setVector4('mountPeerA',this.peerMount[0])
        .setVector4('beamPeerB', this.peerPose[1]).setVector4('mountPeerB',this.peerMount[1])
    if (fragment === vehicle) {
      this.bounce.register(m)
      this.districtField.register(m)
    }
    if (fragment === vehicle) m.setVector4('roadResidue', new Vector4(-1,0,-1,-1))
    if (fragment === city || fragment === vehicle) m.setVector4('mirrorCut', this.clipMirror)
    return m
  }
  inspect(enabled: boolean) {
    if (this.inspectMode === enabled) return
    this.inspectMode = enabled
    this.camera.getProjectionMatrix(true)
  }
  dragGarage(dx: number, dy: number) {
    this.focus = undefined
    if (this.inspection) return this.inspection.drag(dx, dy)
    this.orbit -= dx * 0.009
    this.elevation = clamp(this.elevation + dy * 0.012, 0.39, 4)
  }
  zoomGarage(factor: number) {
    this.focus = undefined
    if (this.inspection) return this.inspection.scale(factor)
    this.zoom = clamp(this.zoom * factor, 3.6, 8.3)
  }
  inspectAngle(key?: string) {
    this.doorsOpen = key === 'slide' && !this.doorsOpen
    this.inspection =
      key === 'cabin' || key === 'seats' || key === 'console' || key === 'door' ||
        key === 'driver' || key === 'passenger' || key === 'panel'
        ? new CabinInspection(key)
        : undefined
    if (!key || this.inspection) {
      this.focus = undefined
      return
    }
    if (key === 'overview' || key === 'finish') this.focus = [-2.32, 1.62, 7.04]
    else if (key === 'slide') this.focus = [-1.776, 1.53, 7.05]
    else if (key === 'art-windshield') this.focus = [Math.PI, 3.52, 5.65]
    else if (key === 'art-backglass') this.focus = [0, 3.32, 5.62]
    else if (key === 'art-front') this.focus = [Math.PI, 1.06, 5.76]
    else if (key === 'art-rear') this.focus = [0, 1.15, 5.85]
    else if (key === 'art-hood') this.focus = [Math.PI, 4.8, 5.15]
    else if (key === 'art-roof') this.focus = [0, 6.3, 3.64]
    else if (key === 'art-leftGlass' || key === 'art-rightGlass') this.focus = [key === 'art-leftGlass' ? 1.57 : -1.57, 1.90, 6.12]
    else if (key === 'art-left' || key === 'art-right') this.focus = [key === 'art-left' ? 1.57 : -1.57, 1.14, 7.95]
    else if (key === 'rims') this.focus = [-2.12, 1.25, 7.12]
    else if (['front', 'hood', 'roof'].includes(key))
      this.focus = [-2.48, key === 'roof' ? 3.46 : key === 'hood' ? 2.41 : 1.37, 7.18]
    else if (
      ['side', 'vinyl', 'sticker', 'skirts', 'body', 'height', 'compound', 'tint'].includes(key)
    )
      this.focus = [-1.53, 1.08, 7.78]
    else if (key === 'left') this.focus = [1.57, 1.08, 7.78]
    else if (key === 'right') this.focus = [-1.57, 1.08, 7.78]
    else if (key === 'neon') this.focus = [-1.65, 0.48, 6.45]
    else if (key === 'plate') this.focus = [-0.05, 0.91, 4.13]
    else if (['rear', 'wing'].includes(key)) this.focus = [-0.73, 1.54, 7.31]
  }
  setPhoto(photo?: PhotoCamera) {
    this.photo = photo
    this.camera.getProjectionMatrix(true)
    this.resize()
  }
  get photoReady() {
    return this.lens.ready
  }
  resize = () => {
    this.adaptiveScale.reset(this.time)
    const canvas = this.engine.getRenderingCanvas()!
    const min = displayScale(
      settings.resolution,
      settings.renderPercent,
      settings.quality,
      canvas.clientWidth || innerWidth,
      canvas.clientHeight || innerHeight,
      window.devicePixelRatio || 1,
      Math.min(this.engine.getCaps().maxTextureSize, this.engine.getCaps().maxRenderTextureSize),
    )
    // Leave GPU time for the full starting grid. Begin inside the existing
    // adaptive window on entry-level Intel and let the clock recover pixels
    // as the field spreads out. Fixed resolutions never inherit an old scale.
    const adaptive = settings.resolution === 0 && settings.adaptive
    const start = this.entryGpu && settings.quality === 0
      ? Math.min(1.32, Math.sqrt(canvas.clientWidth * canvas.clientHeight / (960 * 540)) / min)
      : 1
    this.scale = adaptive ? min * Math.max(1, start, this.scale / this.baseScale) : min
    this.baseScale = min
    const limit = this.engine.getCaps()
    const maxSize = Math.min(limit.maxTextureSize, limit.maxRenderTextureSize)
    const photo = this.photo
    const cap = settings.quality > 1 ? 6300000 : 3700000
    const photoScale = photo
      ? Math.max(
          photo.high ? 0.5 : 1,
          Math.sqrt((innerWidth * innerHeight) / cap),
          innerWidth / maxSize,
          innerHeight / maxSize,
        )
      : this.scale
    if (this.engine.getHardwareScalingLevel() !== photoScale)
      this.engine.setHardwareScalingLevel(photoScale) // Babylon resizes internally.
    else this.engine.resize()
    this.lens.configure(settings.quality, photo, this.garage)
  }
  private rebindLight(tier: number, photographic: boolean) {
    const limit = this.engine.getCaps().maxTextureSize
    const light = atlasSize(tier, limit),
      cover = roofTextureSize(tier, limit)
    const oldLight = this.groundLight,
      oldCover = this.cover
    if (this.bakedLight.size !== light || this.bakedLight.photographic !== photographic) {
      this.bakedLight.resize(light, photographic)
      this.groundLight = this.bakedLight.texture(this.scene)
      // Quality transitions are rare. Rebind all car variants including
      // the dashboard, spray and the currently hidden garage in one pass.
      for (const m of this.scene.materials) {
        if (m instanceof ShaderMaterial && m.hasTexture(oldLight))
          m.setTexture('groundLight', this.groundLight)
      }
    }
    if (oldCover.getSize().width !== cover) {
      this.cover = roofMap(this.scene, cover)
      this.road.setTexture('overhangs', this.cover)
    }
    if (this.cover !== oldCover || this.groundLight !== oldLight)
      this.rain.surfaces(this.cover, this.groundLight)
    if (this.groundLight !== oldLight) oldLight.dispose()
    if (this.cover !== oldCover) oldCover.dispose()
  }
  quality() {
    const g = (this.gfx = effectiveGraphics(settings)),
      q = g.mirrors
    const recipe = JSON.stringify(g)
    if (recipe !== this.qualityRecipe) {
      this.qualityRecipe = recipe
      this._qualityRevision++
    }
    if (this.localShadow && this.localShadow.quality !== g.shadow + 1) this.clearLocalShadow()
    // Compile out branches that are identically disabled, rather than paying their
    // register pressure on an entry-level iGPU. Any custom override uses the full shader.
    const street = liteStreet(g), cars = liteVehicle(g)
    const photographic = g.base >= 1, high = g.base >= 2, ultra = g.base === 3
    if (street && !photographic && !this.lowLandscape) {
      this.lowLandscape = this.material(city).setDefine('LOW_LANDSCAPE',true)
        .setTexture('atlas',this.atlas).setTexture('groundLight',this.groundLight)
    }
    this.stream.setLandscapeMaterial(street && !photographic && this.lowLandscape ? this.lowLandscape : this.city)
    const remaster = (m: ShaderMaterial) =>
      m.setDefine('NIGHTSHIFT_REMASTER', photographic).setDefine('NIGHTSHIFT_HIGH', high).setDefine('NIGHTSHIFT_ULTRA', ultra)
    for (const material of this.streetMaterials) remaster(material.setDefine('LITE_STREET',street))
    for (const material of this.vehicleMaterials) remaster(material.setDefine('LITE_STREET',cars).setDefine('LITE_VEHICLE',cars))
    remaster(this.dome)
    this.syncCloudPlate(photographic && g.particles >= 1)
    this.rebindLight(g.environment, photographic)
    this.rear.quality(q)
    this.surfaceMaps.set(g)
    this.directLight.configure(photographic && g.environment >= 1 ? Math.min(g.base,g.environment) : 0)
    const caps = this.engine.getCaps()
    const fullLight = high && caps.maxTexturesImageUnits >= 16
    const useNoise = fullLight && this.engine.webGLVersion >= 2
    if (useNoise) this.noiseField ??= valueNoise(this.scene)
    for (const m of [this.city, this.road]) {
      m.setDefine('FILTERED_NOISE', useNoise)
      if (useNoise) m.setTexture('valueNoise', this.noiseField!)
      else m.removeTexture('valueNoise')
    }
    if (!useNoise) { this.noiseField?.dispose(); this.noiseField = undefined }
    this.bounce.configure(fullLight && g.indirect && g.environment >= 1 && caps.maxTextureSize >= 1536)
    this.districtField.configure(fullLight && g.coatProbes && caps.maxTextureSize >= 1536)
    this.beamWidth = fullLight && g.headShadows && g.fixtureLight && g.shadow > 0 && caps.maxRenderTextureSize >= 512
      ? (ultra && caps.maxRenderTextureSize >= 768 ? 768 : 512) : 0
    if (this.beamShadow && this.beamWidth !== this.beamShadow.width) this.clearBeamShadow()
    for (const m of [this.city,this.road]) {
      m.setDefine('HEAD_SHADOW',!!this.beamWidth)
      if (!this.beamWidth) m.removeTexture('beamDepth')
      else if (!this.beamShadow) m.setTexture('beamDepth',this.atlas).setFloat('beamReady',0)
    }
    this.streetLook.set(+g.fixtureLight, +g.surfacePbr, +g.wetFinish, +g.lightHaze)
    this.syncBooth()
    this.water.quality(g.base)
    if (g.mirrors < 2) this.water.release()
    setFoliageTier(this.atlas, photographic && g.environment >= 1)
    this.stream.configurePalms(photographic && g.environment >= 1 ? Math.min(g.base,g.environment) : 0)
    this.facadeResources.configure(this.scene, this.city, photographic ? Math.min(g.base,g.environment) : 0)
    this.terrainResources.configure(this.scene,this.city,this.atlas,photographic?Math.min(g.base,g.environment):0)
    this.city.setFloat('environmentTier', g.environment)
    this.road.setFloat('roadTier', g.asphalt)
    this.road.setFloat('wetSSR', Number(g.ssr))
    for (const mat of [this.dome, this.city, this.glow, this.road]) mat.setFloat('weatherTier', g.particles)
    this.scale = this.baseScale
    this.resize()
    const targets = this.scene.customRenderTargets,
      at = targets.indexOf(this.mirror)
    if (q && at < 0) targets.push(this.mirror)
    if (!q && at >= 0) targets.splice(at, 1)
    const width = [4, 384, 640, 960][q],
      height = [4, 216, 360, 540][q]
    if (this.mirror.getSize().width !== width || this.mirror.getSize().height !== height)
      this.mirror.resize({ width, height })
    this.road.setFloat('mirrors', q ? 1 : 0)
  }
  // Keep the analytic sky compiling while a remastered optional plate loads.
  // A cold Low boot must not create a GPU texture or download this asset.
  private syncCloudPlate(on: boolean) {
    if (!on) {
      this.dome.setDefine('NIGHTSHIFT_CLOUD_PLATE', false)
      if (this.cloudPlate) {
        this.dome.removeTexture('weatherBank')
        this.cloudPlate.dispose()
        this.cloudPlate = undefined
      }
      return
    }
    if (this.cloudFailed || this.cloudPlate) return
    const t = new Texture(new URL('./night-clouds.webp', import.meta.url).href, this.scene, false, false,
      Texture.TRILINEAR_SAMPLINGMODE,
      () => {
        if (this.cloudPlate === t && !this.scene.isDisposed)
          this.dome.setTexture('weatherBank', t).setDefine('NIGHTSHIFT_CLOUD_PLATE', true)
      },
      () => {
        if (this.cloudPlate !== t) return
        this.cloudFailed = true
        this.cloudPlate = undefined
        t.dispose()
      })
    t.name = 'Liora · cloud transmission'
    t.wrapU = Texture.WRAP_ADDRESSMODE
    t.wrapV = Texture.CLAMP_ADDRESSMODE
    this.cloudPlate = t
  }
  private syncBooth() {
    // The reflection data is loaded only on request. A pending/failed texture
    // is never bound: a texture fetch cannot blank the vehicle or stall the garage.
    const on = this.garage && this.gfx.coatProbes && this.engine.getCaps().maxTexturesImageUnits >= 7
    if (!on && this.bayCoat) { this.bayCoat.dispose(); this.bayCoat = undefined }
    if (on && !this.bayCoat && !this.bayFailed) {
      const tex = new Texture(new URL('./bay07-ibl.png', import.meta.url).href, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE,
        () => { if (!this.scene.isDisposed) this.syncBooth() }, () => { this.bayFailed = true; if (!this.scene.isDisposed) this.syncBooth() })
      this.bayCoat = tex
      tex.name = 'Bay 07 · room radiance'
      tex.wrapU=Texture.WRAP_ADDRESSMODE; tex.wrapV=Texture.CLAMP_ADDRESSMODE
    }
    const ready = on && !this.bayFailed && this.bayCoat?.isReady()
    for (const car of this.vehicles) for (const m of [car.mat,car.pane]) if(m)
      m.setTexture('bayEnv', ready ? this.bayCoat! : this.atlas).setFloat('bayProbeOn', Number(!!ready))
  }
  registration(cars: Car[]) {
    const values = cars.slice(0, 4).map((c) => c.build.plate || '')
    if (cars.length > 4 && cars.some((c) => policeUnit(c))) {
      values[1] = 'ДПС 12'
      values[2] = 'ДПС 07'
    }
    const key = values.join('|')
    if (key === this.registrationKey) return
    this.registrationKey = key
    plates(this.markings, values)
    this.markings.update()
  }
  capture(cars: Car[]) {
    // Skip distant scenery traffic. All active competitors stay eligible.
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]
      if (i < this.racers || (cars[0].x - c.x) ** 2 + (cars[0].z - c.z) ** 2 < 160 ** 2)
        this.motion[i].capture(c)
    }
  }
  replayPolice(police?: RacePolice, scenery?: Session['raceScenery']) {
    if (scenery && this.raceFurniture) this.raceFurniture.source = scenery
    if (police && this.response) this.response.pursuit = police
  }
  use(
    cars: Car[],
    garage = false,
    pursuit?: Pursuit | RacePolice,
    racers = cars.length,
    course?: Pick<Session, 'routeClosures' | 'routeClosuresActive' | 'raceScenery'> & Partial<Pick<Session, 'run'>>,
  ) {
    this.cityStage.reset()
    this.courseMesh?.dispose()
    this.course = course
    this.courseMesh = !garage && course?.routeClosuresActive
      ? routeClosureMesh(course.routeClosures, this.scene, this.city)
      : undefined
    this.followed = 0
    this.racers = Math.max(1, racers)
    this.motion = cars.map(() => new VehicleMotion())
    this.response?.dispose()
    this.response = undefined
    this.raceFurniture?.dispose()
    this.raceFurniture = !garage && course?.raceScenery
      ? new RaceFurnitureView(this.scene, this.city, course.raceScenery) : undefined
    this.registration(cars)
    if (!garage || cars[0]?.spec.shape !== 'kaddy') this.doorsOpen = false
    if (cars[0]?.spec.shape !== 'kaddy' && cars[0]?.spec.shape !== 'sport' && cars[0]?.spec.shape !== 'sedan' &&
        this.inspection && !['cabin', 'seats'].includes(this.inspection.key))
      this.inspection = new CabinInspection('cabin')
    if (this.garage !== garage) {
      this.inspection = undefined
      if (!garage) this.garageOverlay = undefined
      else {
        this.orbit = -2.32
        this.zoom = 7.04
        this.elevation = 1.62
        this.focus = undefined
      }
      this.look = false
      this.garage = garage
      this.lens.configure(settings.quality, this.photo, garage)
      if (garage) this.workshop ??= new Workshop(this.scene, this.mirror)
      this.workshop?.visible(garage)
      this.exterior.forEach((mesh) => mesh.setEnabled(!garage))
      this.stream.reset()
      if (garage) this.clearLocalShadow()
      this.camera.getProjectionMatrix(true)
    }
    this.trails.reset()
    this.closeTraffic.clear()
    this.vehicles.forEach((v) => v.dispose())
    this.vehicles = cars.map((c, i) => {
      const display = !i ? this.material(city) : undefined
      display?.setTexture('groundLight', this.groundLight).setTexture('probeTex', this.atlas).setTexture('carShadow',this.atlas)
      return new CarView(
        this.scene,
        policeVisualBuild(c.build, policeUnit(c)?.tier),
        this.material(vehicle),
        this.city,
        !i,
        this.flare(),
        i < this.racers
          ? (body, glass) => {
              for (const mesh of [body, glass]) {
                this.frontSet.include(mesh)
                if (i) this.rearSet.include(mesh)
              }
            }
          : undefined,
        i < this.racers ? this.material(vehicle, true) : undefined,
        display,
        i === 0 && !garage,
        policeUnit(c)?.tier,
        i > 0 && i < this.racers && (!!course?.run?.online || this.gfx.traffic === 0),
      )
    })
    for (const car of this.vehicles) for (const m of [car.mat, car.pane]) if(m) this.surfaceMaps.coat(m)
    this.syncBooth()
    if (pursuit)
      this.response = new ResponseView(this.scene, this.city, this.glow, pursuit, this.vehicles, cars)
    this.vehicles.forEach((car, i) => {
      const unit = policeUnit(cars[i])
      for (const m of [car.mat, car.pane])
        if (m) {
          m.setFloat('indoor', garage ? 1 + Number(this.night) : 0)
          m.setTexture('district', garage ? this.workshop!.district : this.atlas)
          m.setTexture('backView', i || garage ? this.markings : this.rear.texture)
          m.setFloat('sideView', 0)
          m.setFloat('finish', cars[i].build.finish)
          m.setFloat('plateSlot', unit ? 1 + (unit.id % 2) : i && pursuit ? 3 : Math.min(3, i))
          m.setVector4('unitPaint', responseFinish(cars[i]))
          m.setFloat('sticker', cars[i].build.sticker)
          m.setFloat('tint', policeVisualBuild(cars[i].build,unit?.tier).tint)
          m.setTexture('livery', this.markings)
          m.setTexture('graphicSheet', car.prints?.texture ?? this.markings)
          m.setArray4('lightBars', this.lamps.data)
          m.setTexture('groundLight', this.groundLight)
        }
      if (car.pane) car.pane.forceDepthWrite = true
    })
    this.mirror.renderList = this.scene.meshes.filter(
      (m) =>
        m.material !== this.road &&
        m.metadata?.reflectionDetail !== false &&
        m.material !== this.workshop?.floor &&
        (garage || m.material !== this.workshop?.walls) &&
        (!garage || !this.exterior.includes(m)) &&
        m.material !== this.glow &&
        !m.name.startsWith('direction') &&
        m.name !== 'route' &&
        m.name !== 'plume' &&
        m !== this.rain.mesh &&
        m.name !== 'tread' &&
        m.name !== 'tyre mist' &&
        m.name !== 'weather wisps' &&
        m.name !== 'terrain' &&
        m.name !== 'Рельеф' &&
        (garage || m.name !== 'rim') &&
        m.name !== 'dash' &&
        m.name !== 'interior mirror' &&
        m.name !== 'steering',
    )
    this.rear.setCars(this.vehicles[0].root)
    this.frontSet.reset()
    this.rearSet.reset()
    this.snap(cars[0])
  }
  // Keep the loading screen up while the GPU links the first visible
  // programs. No simulation ticks or countdown elapse during these frames.
  // Validate a road effect that was actually bound in the visible main frame.
  // ShaderMaterial's shared handle alone need not prove that the active road
  // mesh variant finished compiling on a driver with parallel compilation.
  private roadDrawn() {
    const active = this.scene.getActiveMeshes()
    let drew = false
    for (let i = 0; i < active.length; i++) {
      const mesh = active.data[i]
      if (mesh.material !== this.road || !mesh.isEnabled() || !mesh.isVisible || !mesh.getTotalVertices()) continue
      for (const sub of mesh.subMeshes ?? []) {
        if (!sub.effect?.isReady()) return false
        drew = true
      }
    }
    return drew
  }
  private streetPrograms(surface: ShaderMaterial) {
    return Number(!!this.vehicles[0].mat.getEffect()?.isReady()) |
      (Number(!!surface.getEffect()?.isReady()) << 1) |
      (Number(!!this.city.getEffect()?.isReady()) << 2) |
      (Number(this.lens.ready) << 3)
  }
  async prepare(cars: Car[], weather: Weather, run: Run | undefined, garage: boolean, current = () => true) {
    const budget = surfaceWarmupMs(this.gfx, garage, !this.roadMatchesWeather(weather))
    const advanced = budget > 4000
    const started = performance.now(), until = started + budget
    const surface = garage ? this.workshop!.floor : this.road
    // High and Ultra share the detailed glazing and road shader family.
    const primaryReady = () => this.streetPrograms(surface)
    const grace = !garage && this.gfx.base >= 2 ? new StreetProgramWarmup(started, primaryReady()) : undefined
    do {
      if (!current() || this.scene.isDisposed) return
      this.render(0, cars, weather, run, garage)
      if (grace) {
        const ready = primaryReady()
        grace.observe(performance.now(), ready)
        if (ready === 15 && !this.directLight.pending && this.roadDrawn() && performance.now() < grace.hardUntil) return
        if (performance.now() >= grace.until) break
      } else if (
        this.vehicles[0].mat.getEffect()?.isReady() &&
        surface.getEffect()?.isReady() &&
        (garage || this.city.getEffect()?.isReady()) &&
        this.lens.ready &&
        (garage || !this.directLight.pending) &&
        (!advanced || this.roadDrawn())
      )
        return
      // Avoid submitting a whole hidden city every refresh while parallel
      // shader compilation is outstanding. Keep fast starts frame-accurate.
      if (grace && performance.now() - started > 600 && primaryReady() !== 15)
        await new Promise(resolve => setTimeout(resolve, 32))
      await new Promise(requestAnimationFrame)
    } while (performance.now() < (grace?.until ?? until))
    // Preserve the cheap profile/garage behavior. Advanced solo scenes must
    // not uncover the HUD with a missing street; return to the menu with a
    // recoverable notice instead. Network grids have their own warmup path.
    if (advanced && current() && !this.scene.isDisposed) throw new StreetWarmupTimeout()
  }
  // Settings can change while the solo simulation is paused, when the ordinary
  // game loop does not render. Prepare only on a changed-recipe resume, with
  // the existing camera and frozen session; never tick physics/countdown.
  async prepareQualityResume(s: Session, roam: Roam | undefined, current: () => boolean) {
    // First use of High/Ultra can be a cold link even from a running
    // Low session. Apply the same progress-gated grace as street entry.
    const started = performance.now()
    const warmup = new StreetProgramWarmup(started, 0, this.gfx.base >= 2)
    let consecutive = 0
    try {
      do {
        if (!current() || this.scene.isDisposed) return false
        this.render(0, s.cars, s.weather, s.run, false, s.time, roam?.gps.guide, undefined, roam)
        if (!current() || this.scene.isDisposed) return false
        consecutive = this.qualityResumeDrawn() ? consecutive + 1 : 0
        // An explicitly checked mesh can start compiling just in time for
        // its next actual draw. Require two complete frames before the HUD.
        const now = performance.now()
        if (this.gfx.base >= 2) warmup.observe(now, this.streetPrograms(this.road))
        if (consecutive >= 2 && now < warmup.until) return true
        if (now >= warmup.until) return false
        if (now - started > 600 && !consecutive) await new Promise(resolve => setTimeout(resolve, 32))
        await nextPaint()
      } while (performance.now() < warmup.until)
      return false
    } finally {
      this.resetLowFrameClock()
    }
  }
  private qualityResumeDrawn() {
    const hero = this.vehicles[0]
    if (!hero || !hero.mat.getEffect()?.isReady() || !this.road.getEffect()?.isReady() ||
      !this.city.getEffect()?.isReady() || !this.lens.ready || this.surfaceMaps.pending || this.directLight.pending ||
      !hero.shadowBody().isReady(true)) return false
    const active = this.scene.getActiveMeshes()
    let road = false, city = false
    for (let i = 0; i < active.length; i++) {
      const m = active.data[i]
      if (!m.isEnabled() || !m.isVisible || !m.getTotalVertices() || !m.subMeshes?.length) continue
      const heroExterior = (m.material === hero.mat || (!!hero.pane && m.material === hero.pane)) &&
        (m.name === 'panels' || m.name === 'coachwork' || m.name === 'windows' || m.name === 'glazing')
      const isRoad = m.material === this.road, isCity = m.material === this.city
      if (!isRoad && !isCity && !heroExterior) continue
      // A shared ShaderMaterial effect can be ready while a visible submesh
      // is still linking the new variant. Check real road and exterior draws.
      const attached = m.subMeshes.filter(sub => sub.effect)
      if (attached.some(sub => !sub.effect!.isReady())) return false
      if ((isRoad || heroExterior) && attached.length !== m.subMeshes.length) return false
      road ||= isRoad && attached.length > 0
      city ||= isCity && attached.length > 0
    }
    return road && city
  }
  async prepareGrid(
    cars: Car[],
    weather: Weather,
    run: Run,
    current: () => boolean,
    stage: (phase: WarmStage, done?: number, total?: number) => void,
  ) {
    // Wait for the actual attachment callback, not just HTTP fetch completion:
    // decoding, per-car paint/optics and GPU mesh creation happen after fetch.
    const racers = this.vehicles.slice(0, this.racers)
    return warmGrid({
      current: () => current() && !this.scene.isDisposed,
      now: () => performance.now(),
      next: nextPaint,
      stage,
      models: () => {
        const pending = racers.filter((v) => v.detailState === 'waiting').length
        this.stream.warmGridDetail(cars[0], this.gfx.environment)
        return { total: racers.length, pending }
      },
      fallback: () => {
        for (const v of racers) if (v.detailState === 'waiting') v.releaseDetail()
      },
      draw: () => {
        // Work on the initial detail queue under the overlay. Shader linking
        // and the worker's independent surface bake can progress in parallel.
        this.stream.warmGridDetail(cars[0], this.gfx.environment)
        this.render(0, cars, weather, run, false)
        // Let the actual passes compile first. scene.isReady() also queues
        // off-camera variants ahead of the road and the starting grid.
        const active = this.scene.getActiveMeshes()
        const essentials = !!active.length && this.engine._drawCalls.current > 0 && this.lens.ready
        if (!essentials) return false
        // isReady(true) on every candidate can also ask for an unused variant
        // (e.g. the player's dash in a rear/reflection pass). Check the main
        // frame's actual submesh effects, plus the road and city programs.
        {
          let roadDrawn=false, cityDrawn=false
          for (let i=0;i<active.length;i++) {
            const mesh=active.data[i]
            if(!mesh.isEnabled() || !mesh.isVisible || !mesh.getTotalVertices() || !mesh.subMeshes?.length) continue
            const attached=mesh.subMeshes.filter(sub=>sub.effect)
            if(attached.some(sub=>!sub.effect!.isReady())) return false
            if(!attached.length) continue
            roadDrawn ||= mesh.material===this.road
            cityDrawn ||= mesh.material===this.city
          }
          if(!roadDrawn || !cityDrawn) return false
        }
        return racers.every((v) => v.shadowBody().isReady(true))
      },
      settled: () => !this.surfaceMaps.pending && !this.directLight.pending && this.stream.stats().queued === 0,
    }, 10_000, this.gfx.base >= 2 ? 48_000 : 24_000)
  }
  project(p: Pose, height: number) {
    const v = new Vector3(p.x, ground(p.x, p.z) + height, p.z)
    const screen = Vector3.TransformCoordinates(v, this.scene.getTransformMatrix())
    if (screen.z < 0 || screen.z >= 1 || Math.abs(screen.x) > 0.93 || Math.abs(screen.y) > 0.52) return
    return { x: 50 + 50 * screen.x, y: 50 - 50 * screen.y }
  }
  snap(car: Car) {
    this.lens.cut()
    this.rig.snap(car)
    this.trails.breakStrips()
  }
  private trafficDetail(cars: Car[], grade: number) {
    // Limit live GPU buffers to the nearest road users. Decoded GLBs are
    // shared, and an outgoing car cannot attach a late load to a new scene.
    const limit = detailBudget(grade)
    let pick = -1, best = Infinity
    const score=(i:number,d:number)=>{
      const u=policeUnit(cars[i]);return trafficDetailScore(d,!!u,!!u?.siren,grade)
    }
    for (const i of this.closeTraffic) {
      const d=distance(cars[0],cars[i])
      if (limit && cars[i].body.isEnabled() && Number.isFinite(score(i,d)) &&
          d < (grade===1?41:47) && this.closeTraffic.size <= limit) continue
      this.vehicles[i].releaseDetail()
      this.closeTraffic.delete(i)
    }
    if (!limit) return
    const range=grade===1?31:37
    for (let i = this.racers; i < cars.length; i++) {
      const b = cars[i]
      if (b.build.service || Math.abs(cars[0].x-b.x)>=range || Math.abs(cars[0].z-b.z)>=range ||
          this.closeTraffic.has(i) || !b.body.isEnabled()) continue
      const d = distance(cars[0], b)
      if(d>=range)continue
      const value=score(i,d)
      if(value<best){pick=i;best=value}
    }
    if (pick<0) return
    if (this.closeTraffic.size >= limit) {
      let release=-1, worst=best+5 // hysteresis keeps detail attached during close chases
      for (const i of this.closeTraffic) {
        const value=score(i,distance(cars[0],cars[i]))
        if(value>worst){release=i;worst=value}
      }
      if(release<0)return
      this.vehicles[release].releaseDetail()
      this.closeTraffic.delete(release)
    }
    this.closeTraffic.add(pick)
    this.vehicles[pick].requestDetail(policeVisualBuild(cars[pick].build,policeUnit(cars[pick])?.tier), (body, glass) => {
      for (const set of [this.frontSet, this.rearSet]) {
        for (const mesh of [body, glass]) {
          set.include(mesh)
          mesh.onDisposeObservable.addOnce(() => set.exclude(mesh))
        }
      }
    })
  }
  render(
    dt: number,
    cars: Car[],
    w: Weather,
    run?: Run,
    garage = false,
    cityTime = 0,
    guide?: Guidance,
    replay?: { shot: number; timestamp: number },
    roam?: Roam,
    alpha?: number,
    spectator?: number,
    localSteering = false,
  ) {
    const startCpu = settings.stats ? performance.now() : 0
    const dry = dryAsphalt(this.gfx, w)
    if (!garage && dry !== this.dryRoad) {
      this.dryRoad = dry
      this.road.setDefine('DRY_ASPHALT', dry)
    }
    // Poll one asynchronous GPU sample at a time. Always close it in the
    // issuing frame. Drivers without timer support retain the HUD dash.
    if (startCpu && !this.gpuToken && startCpu >= this.nextQuery) {
      this.gpuToken = this.engine.startTimeQuery()
      this.nextQuery = startCpu + 180
    }
    // A hardware resize reallocates and clears the visible WebGL canvas.
    // Commit any adaptive change before *any* rendering, never after the
    // frame has been presented. Hold the first two racing seconds (including
    // countdown and warmup) so shader/uploads don't trigger resize flicker.
    const nextScale = this.adaptiveScale.sample({
      quality: settings.quality, base: this.baseScale, current: this.scale,
      clock: this.time, dt, wall: performance.now(),
      visible: document.visibilityState === 'visible' && document.hasFocus(),
      enabled: !this.photo && !replay && settings.resolution === 0 && settings.adaptive,
      stable: garage || !run || run.time >= 2,
    })
    if (nextScale !== this.scale) {
      this.engine.setHardwareScalingLevel((this.scale = nextScale))
      this.lens.configure(settings.quality, this.photo, garage)
    }
    // Keep mesh and motion arrays in their permanent network seat order. Use
    // the same interpolated pose for the televised car and its chase camera.
    const anchor = spectator ?? 0, c = cars[anchor],
      focus = this.motion[anchor].sample(c, alpha, localSteering),
      cam = this.camera,
      photo = this.photo,
      cut = this.response?.pursuit.cut,
      staging = !photo && !replay && !garage && !cut && spectator === undefined && this.cityStage.gridShot,
      idx = photo
        ? photo.cabin
          ? 1
          : 4
        : garage
          ? this.inspection
            ? 1
            : 4
          : staging || spectator !== undefined || cut || replay?.shot === -1
            ? 0
            : this.cameraIndex
    if (this.followed !== anchor) {
      this.rig.snap(c) // cut between distant entrants, never fly the camera across the city
      this.lens.cut()
      this.followed = anchor
    }
    this.time = replay?.timestamp ?? this.time + dt
    if (garage && this.focus && !photo) {
      const k = 1 - Math.exp(-7.5 * dt)
      this.orbit += angle(this.focus[0] - this.orbit) * k
      this.elevation += (this.focus[1] - this.elevation) * k
      this.zoom += (this.focus[2] - this.zoom) * k
    }
    if (!garage) {
      this.signalMask.set(0, 0, 0, 0)
      for (let j = 0; j < 6; j++) {
        // Six phases, not one bit per intersection: the 18s cycle is offset by 3s per ID.
        const bit = 1 << j
        if (run || green(j, cityTime, true)) this.signalMask.x += bit
        if (run || green(j, cityTime, false)) this.signalMask.y += bit
      }
      this.city.setVector4('signalMask', this.signalMask)
    }
    const t = this.time,
      grade = this.gfx.environment,
      aspect = innerWidth / innerHeight
    const [sx, sz] = dimensions[c.spec.shape]
    const liveDrive = !staging && !garage && !photo && !cut && !replay && spectator === undefined && (!run || run.time > 0 && !run.done)
    // Reserve centimetre-scale clipping only for close inspection. With
    // the exterior rig the old 45 mm near plane quantized shop fronts
    // several centimetres apart to the same depth across an intersection.
    // A fitted bonnet starts immediately below the camera. At wide
    // angles the 24 cm exterior clip plane would slice through the panel.
    const nearHood = !photo && idx === 2 && !this.look && hasFittedPanels(c.spec.shape)
    cam.minZ = garage || cut || replay || staging ? 0.045
      : nearHood ? (settings.hoodHeight < -0.025 || settings.hoodFov > 76 ? 0.045 : 0.09)
      : idx === 1 && !this.look ? 0.09
      : photo || idx === 2 || idx === 4 ? 0.24 : 0.55
    if (photo) photo.position(cam)
    else {
      cam.rotation.z = 0
      this.rig.position(cam, c, idx, this.look, dt, t, this, focus, liveDrive && this.gfx.speedFov, liveDrive && this.gfx.roadShake, liveDrive)
      if (staging) this.cityStage.look(cam, aspect)
      if (garage) this.inspection?.position(cam, c, this.inspectMode, this.garageHeight)
      if (cut) this.response?.cutscene(cam)
      if (replay && run) {
        if (replay.shot === -1) this.rig.finish(cam, cars, run)
        else this.rig.replay(cam, c, run, replay.shot)
      }
    }
    if (!garage) {
      const range = worldBudgets[grade].range
      this.stream(photo ? { x: cam.position.x, z: cam.position.z, yaw: cam.rotation.y } : c, range, t, grade)
      this.city.setFloat('streetRange', range)
      this.glow.setFloat('streetRange', range)
    }
    const pvs = this.stream.pvs
    pvs.range = worldBudgets[grade].range
    pvs.enabled = !garage && !cut && !replay && !staging && !photo &&
      (cam.position.x-c.x)**2+(cam.position.z-c.z)**2 < 20**2
    this.compactBlocks(pvs.enabled && this.gfx.base === 0 && liteStreet(this.gfx) && this.engine.webGLVersion === 2)
    pvs.hidden = pvs.rejected = pvs.terrainHidden = this.frontSet.rejected = this.rearSet.rejected = 0
    // Never reuse a reflection with a different projection. Omit its entire
    // draw only when there cannot be a visible receiving surface this frame.
    // The loading overlay and workshop keep their existing unconditional pass.
    this.moisture.update(w, photo ? 0 : dt, !!replay)
    const captureVisibility = !garage && dt > 0 && this.gfx.mirrors > 0
      ? this.captureVisibility : undefined
    const singlePass = !this.gfx.mirrors && !this.gfx.shadow && !this.gfx.headShadows ? cam : undefined
    const cullVehicles = singlePass && pvs.enabled && dt > 0 && cars.length > 1 &&
      !this.gfx.mechanicalFx && !this.gfx.coachworkFilm
    if (captureVisibility || cullVehicles) this.captureVisibility.refresh(cam)
    scheduleCapture(this.scene, this.mirror, this.gfx.mirrors > 0 && (garage || w.wet > 0 || (this.gfx.base>=2 && this.gfx.wetFinish && this.moisture.levels.y>.04)) &&
      (!captureVisibility || captureVisibility.road(this.scene, this.road, cam.position)))
    this.water.update(cam.position.x, cam.position.z, garage ? 0 : this.gfx.mirrors, this.mirror, captureVisibility, dt === 0 && !photo && !replay)
    if (this.gfx.mirrors > 0) {
      const plane = this.mirror.mirrorPlane
      plane.normal.set(0, 1, 0)
      plane.d = -ground(c.x, c.z)
      plane.normal.x = (ground(c.x - 1, c.z) - ground(c.x + 1, c.z)) * 0.5
      plane.normal.z = (ground(c.x, c.z - 1) - ground(c.x, c.z + 1)) * 0.5
      plane.d -= plane.normal.x * c.x + plane.normal.z * c.z
      if (garage) {
        plane.normal.set(0, 1, 0)
        plane.d = 0
      }
      plane.normalize()
    }
    this.skyLight.update(cam.position.x, cam.position.z, garage)
    const practical=!garage && this.gfx.districtPracticals && grade>=2
    if(practical){
      // Existing atmosphere blends spatially across actual neighbourhood boundaries.
      // Chromatic adaptation only colours light in the influence of practical fixtures.
      const a=this.skyLight.haze, inv=1/Math.max(.01,a.x,a.y,a.z)
      this.areaPractical.set(.25+.75*a.x*inv,.25+.75*a.y*inv,.25+.75*a.z*inv,1)
    }else this.areaPractical.set(0,0,0,0)
    this.tailActivity.set(+c.braking,0,0,0)
    const climate = this.climate.set(w.wet, w.rain, w.fog, w.cloud),
      driver = this.driverPose.set(focus.x, focus.z, Math.sin(focus.yaw), Math.cos(focus.yaw))
    this.beamMount.set(focus.y + .61 - c.build.height*.027, -focus.pitch, 1.91*sz,.69*sx)
    const pursuit = this.response?.pursuit
    const street = this.raceFurniture?.source ?? (pursuit && 'traffic' in pursuit ? pursuit : undefined)
    const switched = this.bakedLight.sync(street?.objects, this.groundLight)
    if (switched.length) this.directLight.sync(switched)
    this.lamps.update(c, !garage && (grade > 0 || this.gfx.fixtureLight || this.gfx.lightHaze))
    let firstLight=70, secondLight=70
    this.peerMount[0].w=this.peerMount[1].w=0
    const shadows = this.shadows
    shadows.length = 0
    if (cars.length > this.racers) this.trafficDetail(cars, this.gfx.traffic)
    this.vehicles.forEach((v, i) => {
      const other = cars[i]
      if (!other.body.isEnabled()) {
        v.root.setEnabled(false)
        return
      }
      const d = distance(c, other)
      const racer = i < this.racers
      const coverage = vehicleCoverage(d, this.gfx.traffic, racer, w.fog)
      if (!coverage) {
        v.root.setEnabled(false)
        return
      }
      const history = !garage && racer && d < 84
      const pose = i === anchor ? focus : this.motion[i].sample(other, alpha)
      if (!garage && (this.gfx.fixtureLight || practical) && i!==anchor && d<secondLight){
        let slot=1
        if(d<firstLight){
          this.peerPose[1].copyFrom(this.peerPose[0]); this.peerMount[1].copyFrom(this.peerMount[0])
          this.tailActivity.z=this.tailActivity.y
          secondLight=firstLight; firstLight=d; slot=0
        } else secondLight=d
        const [width,length]=dimensions[other.spec.shape]
        if(slot===0)this.tailActivity.y=+other.braking;else this.tailActivity.z=+other.braking
        this.peerPose[slot].set(pose.x,pose.z,Math.sin(pose.yaw),Math.cos(pose.yaw))
        this.peerMount[slot].set(pose.y+.61-other.build.height*.027,-pose.pitch,1.91*length,.69*width)
      }
      // Keep the road lighting, contact shadows, interpolation and tyre
      // history of off-camera cars. Skip the entire visual hierarchy only
      // when there are no secondary eyes, casters or finish history to feed.
      if (history && !photo) this.trails.wheel(other, t, w.wet, this.gfx.particles, this.gfx.tyreSpray)
      if (d < 75 && shadows.length < 32)
        shadows.push(pose.x, pose.z, Math.sin(pose.yaw), Math.cos(pose.yaw))
      const draw = !cullVehicles || !i || i === anchor || this.captureVisibility.vehicle(pose)
      v.root.setEnabled(draw)
      if (!draw) return
      v.update(
        other,
        !i && idx === 1 && !this.look,
        t,
        d,
        localWet(other.x, other.z, w.wet),
        history && grade > 0,
        pose,
        coverage,
        this.gfx.tyreSpray,
        this.gfx, !garage, (photo || replay ? 0 : dt), w.rain,
      )
      if (!i) {
        const inCabin = idx === 1 && !this.look
        v.slidingDoors?.update(this.doorsOpen, dt)
        const chase = idx === 0 && !garage && !photo && !replay && !staging && !cut && spectator === undefined
        v.setRoadCabin(chase)
        v.driver?.update(inCabin && !garage, v.steer.rotation.z, c.gear, t)
        v.cabinMirror?.setEnabled(!chase && (!inCabin || this.inspection?.key === 'cabin' || this.inspection?.key === 'driver'))
      }
      if (!i && idx === 1 && !this.look) v.instruments?.update(c, t, run, this.radio, garage, roam)
    })
    while (shadows.length < 32) shadows.push(-5000, 0, 0, 1)
    if (!garage && this.gfx.shadow > 0 && this.engine.getCaps().maxRenderTextureSize >= 512) {
      this.localShadow ??= new LocalCarShadow(this.scene, this.road, this.gfx.shadow + 1,this.city)
      this.localShadow.update(cars, this.vehicles, grade, c, dt === 0)
    } else if (this.localShadow) this.clearLocalShadow()
    if (!garage && this.beamWidth) {
      this.beamShadow ??= new HeadlightShadow(this.scene, this.beamWidth, this.driverPose, this.beamMount, [this.city,this.road])
      this.beamShadow.update(this.vehicles,anchor,this.localShadow)
    } else if (this.beamShadow) this.clearBeamShadow()
    // Replays retain the course even after the street reopens.
    this.courseMesh?.update(!garage && (!!replay || !!this.course?.routeClosuresActive), cam.position, worldBudgets[grade].range)
    this.raceFurniture?.update(cam.position, singlePass)
    const lamps = this.response?.update(cam.position, this.gfx.particles, singlePass)
    const off = this.unlit
    this.renderEye.copyFrom(cam.position)
    const covered = garage ? 0 : shelter(cam.position.x, cam.position.z)
    // Named Medium gets a single inexpensive height layer. Full-strength haze
    // retains the user's independently selected lightHaze switch, and Ultra's
    // extra spatial taps still run only at its existing highest particle tier.
    const airTier = garage ? 0 : this.gfx.lightHaze ? Math.max(2,this.gfx.particles)
      : this.gfx.base >= 1 && this.gfx.particles >= 1 && !settings.customActive ? 1 : 0
    this.streetLook.w = this.gfx.lightHaze ? (this.lens.depthVolumes ? 2 : 1) : 0
    const fogGround = this.gfx.base >= 1 ? ground(c.x,c.z) : 0
    const illuminate = (m: ShaderMaterial) => {
      m.setFloat('airTier', airTier)
      if (this.gfx.base >= 1) m.setFloat('fogGround', fogGround)
      m.setFloat('covered', covered)
      m.setVector4('beaconA', lamps?.[0] ?? off)
      m.setVector4('beaconB', lamps?.[1] ?? off)
      m.setVector3('eye', this.renderEye)
      m.setVector4('climate', climate)
      m.setVector3('airGlow', this.skyLight.haze)
      m.setVector3('fillLight', this.skyLight.fill)
      m.setVector4('driver', driver)
      m.setFloat('time', t)
    }
    illuminate(this.dome)
    illuminate(this.city)
    if (this.lowLandscape && this.gfx.base === 0) illuminate(this.lowLandscape)
    illuminate(this.road)
    illuminate(this.glow)
    illuminate(this.water.material)
    for (const v of this.vehicles) {
      // Its whole hierarchy is disabled (including reflection passes).
      // Active roots are updated above before every draw, including the
      // first frame after entering the visibility radius.
      if (!v.root.isEnabled()) continue
      illuminate(v.mat)
      illuminate(v.fx)
      if (v.pane) illuminate(v.pane)
    }
    this.trails.draw(t)
    this.road.setArray4('cars', shadows)
    this.city.setArray4('cars', shadows)
    neonLight(c.build.neon, t, this.neon)
    const trim = this.neon
    if (!c.build.neon) {
      this.neonModel = -1
      this.neonFit.set(0, 0, 0, 0)
    } else if (c.build.id !== this.neonModel || c.build.skirts !== this.neonSkirt || c.build.aero !== this.neonAero) {
      const [, side, rear, front] = neonRails(c.build)
      if (side && rear && front) this.neonFit.set(
        side.path[1][0] * sx, -side.path[0][2] * sz, -rear.path[2][2] * sz, front.path[2][2] * sz,
      )
      else this.neonFit.set(0, 0, 0, 0)
      this.neonModel = c.build.id
      this.neonSkirt = c.build.skirts
      this.neonAero = c.build.aero
    }
    this.road.setVector3('trim', trim).setVector4('neonFit', this.neonFit)
    this.city.setVector3('trim', trim).setVector4('neonFit', this.neonFit)
    if (garage && this.workshop) {
      this.workshop.setNight(this.night)
      for (const mat of [this.vehicles[0].mat, this.vehicles[0].pane])
        mat?.setFloat('indoor', 1 + Number(this.night))
      const { walls, floor } = this.workshop
      walls.setVector3('eye', cam.position).setVector4('streetLook',this.streetLook)
      floor.setVector3('eye', cam.position)
      floor.setVector3('trim', trim).setVector4('neonFit', this.neonFit)
      floor.setVector4('streetLook', this.streetLook).setVector4('beamMount',this.beamMount).setVector4('driver',driver)
      floor.setFloat('mirrors', this.gfx.mirrors ? 1 : 0)
      floor.setVector2('stretch', new Vector2(sx, sz))
    }
    const rear = !garage && idx === 1 && !this.look && this.gfx.mirrors > 0 && aspect > 1.13
    this.rear.update(focus, rear)
    this.vehicles[0].mat.setFloat('sideView', Number(rear))
    this.rain.update(
      c,
      cam.position,
      t,
      garage ? 0 : w.rain,
      this.gfx.particles,
      garage ? 0 : w.wet,
      garage ? 0 : w.fog,
      !garage,
      this.skyLight.haze,
    )
    const cabin = idx === 1 && !this.look
    const rainfall = garage ? 0 : w.rain * (1 - shelter(c.x, c.z))
    const onGlass = this.vehicles[0].windshield(
      dt,
      t,
      c.speed,
      rainfall,
      cabin,
      settings.windscreen && !garage,
    )
    this.lens.update(dt, garage, tunnelDepth(c.x, c.z), c.impact, rear && !photo ? aspect : 0, onGlass,
      liveDrive && dt>0 && idx===0 && !this.look && this.gfx.speedBlur ? velocityShutter(c.groundSpeed,c.nitroLevel) : 0,
      w.fog, this.skyLight.warmth, rainfall, idx===0 && !this.look, t)
    this.strip(garage ? undefined : run)
    this.arrows.forEach((a, i) => {
      const road = run?.route ?? guide?.path
      const progress = run?.progress ?? guide?.progress ?? 0
      const len = run?.event.length ?? guide?.path.length ?? 0
      const s = Math.floor(progress / 11) * 11 + 11 * (i + 1)
      a.setEnabled(!cut && !photo && !replay && !run?.drag && !!road && s < len && settings.guide)
      if (!road || !a.isEnabled()) return
      const p = road.at(s + (run?.event.start ?? 0))
      const q = offset(p, 0, 1)
      a.position.set(p.x, ground(p.x, p.z) + 0.099, p.z)
      a.rotation.set(ground(p.x, p.z) - ground(q.x, q.z), p.yaw, 0)
    })
    this.cityStage.update(this.scene,this.city,grade,t,dt,roam,garage || !!photo || spectator !== undefined || (!!replay && replay.shot !== -1))
    this.markers(c, photo || cut || roam?.pursuit?.active ? undefined : roam)
    const finish = run && !run.intermediate && run.next - run.progress < 320
    this.gate.setEnabled(!photo && !replay && !!run?.intermediate)
    this.finish.setEnabled(!photo && !!finish && !replay)
    if (run && !replay && !photo && (finish || run.intermediate)) {
      const p = run.checkpoint()
      if (this.lastGate !== p) {
        const mesh = finish ? this.finish : this.gate
        mesh.freezeWorldMatrix(gateTransform(p))
        this.lastGate = p
      }
    } else this.lastGate = undefined
    this.order.move(cam.position.x, cam.position.z)
    this.engine._drawCalls.fetchNewFrame()
    this.lens.beginFrame(this.vehicles,
      cut || staging ? -1 : replay ? 30 + replay.shot : this.look ? 10 + idx : idx)
    try {
      this.scene.render()
    } finally {
      this.lens.endFrame()
    }
    if (startCpu) this.renderCpuMs += (performance.now() - startCpu - this.renderCpuMs) * .12
    if (this.gpuToken) {
      const ns = this.engine.endTimeQuery(this.gpuToken)
      if (ns >= 0) {
        this.renderGpuMs = ns / 1e6
        this.gpuToken = undefined
      }
    }
    if (garage && !this.photo && !this.inspectMode) this.garageOverlay?.()

  }
  private clearBeamShadow() {
    for (const m of [this.city,this.road]) m.setTexture('beamDepth',this.atlas).setFloat('beamReady',0)
    this.beamShadow?.dispose()
    this.beamShadow = undefined
  }
  private clearLocalShadow() {
    if (!this.localShadow) return
    this.road.setTexture('carShadow', this.atlas)
    this.city.setTexture('carShadow', this.atlas)
    this.localShadow.dispose()
    this.localShadow = undefined
  }
  dispose() {
    this.clearLocalShadow()
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('blur', this.resetLowFrameClock)
    window.removeEventListener('focus', this.resetLowFrameClock)
    document.removeEventListener('visibilitychange', this.resetLowFrameClock)
    this.water.release()
    this.lens.dispose()
    this.scene.dispose()
    this.engine.dispose()
    Effect.PersistentMode = this.priorEffectMode
  }
}
