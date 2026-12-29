import { isLumenRoad, lumenFirstRoad, lumenRoads } from '../../shared/lumen'
import { lumenCorners } from './scenery/lumenCorners'
import { bridges, tunnelEnd, tunnelStart } from '../../shared/shelter'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { visible, type Landscape } from './scenery/kit'
import { shoulder } from './scenery/shoulder'
import { neighborhood } from './scenery/neighborhood'
import { districtLandmarks } from './scenery/districtLandmarks'
import { mirage } from './scenery/mirage'
import { observatory } from './scenery/observatory'
import { airfield } from './scenery/airfield'
import { foundry } from './scenery/foundry'
import { connections } from './scenery/links'
import { promenade } from '../../shared/miragePier'
import { coast, streetDetail } from './waterfront'
import { sign } from './cityAtlas'
import { frontageLight } from './blocks'
import { streetColors as tints } from './frontage'
import { backdrop, clearance, lot, onBridge, terrainPoint } from './streetscape'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { GroundLight } from './groundLight'
import { drawSignal, junctionPaint, planSignals } from './signals'
import { overpass, spanStreet, streetLamp } from './fixtures'
import { dressing, parking } from './pavement'
import { axis, landmarks, trainBody, trainPose, viaduct } from './landmarks'
import { Batch, pt, type Point } from './geometry'
import { furnitureLine } from '../../shared/sidewalks'
import { curbs, edge, facilityAt, yardAt } from '../../shared/curbs'
import { alleyMouth } from '../../shared/serviceAlleys'
import { cityLink, crossing, areaOf, ground, northRoadStart, offset, roads, type Pose } from '../../shared/roads'

import { walkRoadRibbon } from './roadRibbon'
import { roadSurfaceTag } from './roadSurface'
import { registerCoast, registerQuayLot } from './scenery/coastalRemaster'
import { registerCityDetail, stationStairs, trainTrimBody } from './scenery/urbanDetail'
import { streetFootprint } from './shadowCapture'
import { DetailStream, worldBudgets } from './detailStream'
import { DistrictTileCache, districtLoader } from './detailPack'
import { preciseMesh } from './preciseMesh'
import { harbours } from './harbourWater'
import { BlockShells } from './scenery/skylines'
import { roadEdge } from './scenery/roadEdge'
import { horizon as outerHills } from './scenery/horizon'
import { registerServiceAlleys } from './scenery/serviceAlleys'
import { registerLumen } from './scenery/lumenQuarter'
import { registerOuterFacadeProfiles } from './scenery/facadeDistricts'
import { forestLine } from './scenery/treeLine'
import { registerNorthForest } from './scenery/northForest'
import { StaticVisibility } from './spatialVisibility'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import { Facades, StreetVisibility } from './occlusion'
import { CityMeshCandidates } from './meshCandidates'
import { roadsideLot } from './scenery/roadsideInfill'
import { railSpans } from './scenery/railPlan'
import { registerRoadsideHardware, cityRail } from './scenery/roadsideHardware'
import { frontageLotSeed } from './streetscape'
import { PalmRemaster, type PalmSite } from './scenery/palmRemaster'
import { takeCanopies, type CanopySite } from './scenery/canopySites'
import { TreeVolume } from './scenery/treeVolume'
import { terrainGround } from './scenery/terrainFinish'
import { TerrainBackdrop } from './scenery/terrainBackdrop'
import { northRoads, terrainNorth } from '../../shared/north'
const base = (p: Pose) => ground(p.x, p.z)
export function buildCity(
  scene: Scene,
  city: ShaderMaterial,
  asphalt: ShaderMaterial,
  lights: ShaderMaterial,
  sky: ShaderMaterial,
  light: GroundLight,
  water: ShaderMaterial,
) {
  const terrain = new Batch(),
    horizon = new Batch(),
    far = new Batch()
  horizon.box([0, 0, 0], 2200, 2200, 2200, 0)
  const dome = horizon.mesh('sky', scene, sky)
  dome.infiniteDistance = true
  const near: ReturnType<Batch['mesh']>[] = []
  const canopies: CanopySite[] = []
  const collectCanopies = (b: Batch) => {
    for (const site of takeCanopies(b)) {
      canopies.push(site)
      // Conifer cards do not cast opaque shadows. Stamp the root and lower
      // branches once into the existing ground occlusion channel.
      if (site.species < 2 && site.height > 2.1) {
        const [x, , z] = site.foot
        const radius = Math.max(1.7, site.width * 0.61)
        light.spot({ x, z, yaw: site.yaw }, radius, radius * 0.84, 0, 0, 0.76)
      }
    }
  }
  const palmSites: PalmSite[] = []
  const addPalm=(site:PalmSite)=>palmSites.push(site)
  // Paired coastal palms. Mountain trees share a single base on all tiers.
  const plants = new Map<Mesh, { high: Mesh; visible: boolean }>()
  let plantHigh = false
  const distant = new Map<ReturnType<Batch['mesh']>, number>()
  const farMesh = (b: Batch, name: string, glow = false, reach = 660) => {
    collectCanopies(b)
    const m = visible(b).mesh(name, scene, glow ? lights : city, 'static')
    distant.set(m, reach)
    near.push(m)
  }
  // Split the terrain into independent tiles. Off-camera scenery can leave
  // the draw list without changing the 16 m tessellation along a tile seam.
  // Adjacent terrain cells use exactly the same sample. Compute each
  // lattice point only once (Float64 retains the original arithmetic);
  // preserve every vertex, triangle, UV, material and tile seam.
  const terrainWest = -1536, terrainSouth = -1920, terrainEast = 1920
  const latticeDepth = 1 + (terrainNorth - terrainSouth) / 16
  const sampled = new Float64Array((1 + (terrainEast - terrainWest) / 16) * latticeDepth)
  const latticeIndex = (x: number, z: number) => ((x - terrainWest) / 16) * latticeDepth + (z - terrainSouth) / 16
  for (let x = terrainWest; x <= terrainEast; x += 16)
    for (let z = terrainSouth; z <= terrainNorth; z += 16)
      sampled[latticeIndex(x, z)] = terrainPoint(x, z)
  const f = (a: number, b: number): Point => [a, sampled[latticeIndex(a, b)], b]
  for (let x0 = terrainWest; x0 < terrainEast; x0 += 384)
    for (let z0 = terrainSouth; z0 < terrainNorth; z0 += 384) {
      const tile = new Batch()
      for (let x = x0; x < x0 + 384; x += 16)
        for (let z = z0; z < z0 + 384; z += 16) {
          const color =
            z > 732 ? 0x233a35 : z < -660 ? 0x4b3830 : x > 860 ? 0x333647 : x < -849 ? 0x36253c : 0x152339
          tile.quad(f(x, z), f(x + 16, z), f(x + 16, z + 16), f(x, z + 16), color, terrainGround)
        }
      farMesh(tile, 'Рельеф', false, 900)
    }
  backdrop(far)
  coast(far)
  const wheel = landmarks(far)
  const rotor = wheel.mesh('Orbit · observation wheel', scene, city)
  rotor.position.set(...axis)
  rotor.freezeWorldMatrix()
  const train = trainBody().mesh('North Line', scene, city)
  const cars = [train, ...[1, 2, 3].map((n) => train.createInstance('North Line ' + n))]
  for (const [x1, x2, z1, z2, y] of harbours) {
    terrain.quad([x1, y, z1], [x2, y, z1], [x2, y, z2], [x1, y, z2], 0x082031, 15)
  }
  const waterMesh = terrain.mesh('terrain', scene, water)
  near.push(waterMesh)
  distant.set(waterMesh, 660)
  farMesh(far, 'skyline')
  type Mesh = ReturnType<Batch['mesh']>
  let reflectionChange: ((mesh: AbstractMesh, add: boolean) => void) | undefined
  const tileCache = new DistrictTileCache(districtLoader(scene))
  scene.onDisposeObservable.addOnce(() => tileCache.clear())
  const detail = new DetailStream(
    (recipe, reach) => {
      const packed = tileCache.get(recipe)
      const batches = packed ? undefined : ([new Batch(), new Batch()] as const)
      if (batches) recipe.build(...batches)
      const meshes: ReturnType<Batch['mesh']>[] = []
      let bytes = 0,
        triangles = 0
      for (const index of [0, 1] as const) {
        const material = index ? lights : city
        const raw = batches?.[index],
          part = packed?.[index]
        if (!part?.idx.length && !raw?.idx.length) continue
        const tag = 4096 + 128 * Math.round(reach) + 32
        let mesh: Mesh
        if (part) {
          mesh = preciseMesh(part, Math.round(reach), 'detail/' + recipe.id, scene, material)
          bytes +=
            part.pos.byteLength +
            part.norm.byteLength +
            part.col.byteLength +
            part.uv.byteLength +
            part.idx.byteLength
          triangles += part.idx.length / 3
        } else {
          for (let i = 3; i < raw!.col.length; i += 4) raw!.col[i] += tag
          mesh = raw!.mesh('detail/' + recipe.id, scene, material, 'precise')
          mesh.metadata = { moving: raw!.uv.some(n => Math.abs(n) > 8191) }
          bytes +=
            (raw!.pos.length + raw!.pos.length / 3 + raw!.uv.length + raw!.col.length) * 4 +
            raw!.idx.length * (raw!.pos.length / 3 < 65536 ? 2 : 4)
          triangles += raw!.idx.length / 3
        }
        mesh.freezeWorldMatrix()
        meshes.push(mesh)
        // Reflect solid city-scale forms, not decorative halo cards or Ultra microdetail.
        mesh.metadata = { ...mesh.metadata, detailReach: Math.round(reach), reflectionDetail: material === city && recipe.minTier <= 2 }
        if (mesh.metadata.reflectionDetail) reflectionChange?.(mesh, true)
      }
      return {
        bytes,
        triangles,
        show: (on) => {
          for (const mesh of meshes) mesh.setEnabled(on)
        },
        dispose: () => {
          for (const mesh of meshes) {
            if (mesh.metadata?.reflectionDetail) reflectionChange?.(mesh, false)
            mesh.dispose(false, false)
          }
        },
      }
    },
    (r) => tileCache.ready(r),
    (r) => tileCache.estimate(r),
    (recipes) => tileCache.retain(recipes),
  )
  scene.onDisposeObservable.addOnce(() => {
    detail.clear()
    tileCache.clear()
  })
  const landscape: Landscape = { scene, city, lights, light, far: farMesh, detail: (r) => detail.register(r) }
  outerHills(landscape)
  const urbanLot = registerCityDetail(landscape)
  registerLumen(landscape)
  registerOuterFacadeProfiles(landscape)
  registerServiceAlleys(landscape, asphalt, (m) => near.push(m))
  registerCoast(landscape, addPalm)
  registerRoadsideHardware(landscape)
  const wheelAtPier = mirage(landscape)
  observatory(landscape)
  const takeoff = airfield(landscape)
  foundry(landscape)
  const lighthouse = connections(landscape)
  districtLandmarks(landscape)
  const signals = planSignals()
  const shells = new BlockShells()
  lumenCorners(scene, city, asphalt, (m) => near.push(m))
  roads.forEach((road, ri) => {
    const width = road.halfWidth
    // Red stores half-width in tenths of a metre. Green controls the
    // balance between smooth, cool bitumen and older, warmer patchwork.
    const surface =
      (Math.round(width * 10) << 16) |
      ((ri >= northRoadStart ? northRoads[ri - northRoadStart].wear :
        isLumenRoad(ri) ? lumenRoads[ri - lumenFirstRoad].wear : cityLink(ri)?.wear ?? [
        32, 24, 106, 119, 206, 153, 174, 118, 220, 164, 89, 184, 224, 77, 48, 113, 18, 224, 146, 91, 192, 210,
      ][ri]) <<
        8)
    // The new grid is flat and straight: metric road shaders need no extra triangles there.
    const n = Math.ceil(road.length / (ri >= 22 && ri <= 30 ? 4 : 2))
    let floor = new Batch()
    const paint = signals.filter(s => s.road === ri)
    walkRoadRibbon(ri, n, (i, a, b, start, end) => {
      const k = junctionPaint(paint, ri, (a + b) / 2)
      if (i && i % 96 === 0) {
        near.push(floor.mesh('tarmac', scene, asphalt, 'precise'))
        floor = new Batch()
      }
      const color = surface | roadSurfaceTag(ri, areaOf(ri, a) !== 2 && !onBridge(ri, a))
      for (let band = 0; band < 6; band++) {
        floor.quad(start[band], start[band + 1], end[band + 1], end[band],
          color, k, width / 3, b - a, (width * (band - 3)) / 3, a)
        // Preserve metre spacing across flared service bays. Stretching the
        // last lane also stretched the paint, gutters and aggregate.
        if (band === 0 || band === 5) {
          const side = band === 0 ? -1 : 1
          const uv = floor.uv, j = uv.length - 8
          uv[j + (side < 0 ? 0 : 2)] = edge(ri, a, side)
          uv[j + (side < 0 ? 6 : 4)] = edge(ri, b, side)
        }
      }
    })
    if (floor.idx.length) near.push(floor.mesh('tarmac', scene, asphalt, 'precise'))
    // Partition once instead of visiting the complete curb/signal lists for
    // each 128 m chunk. Keep original order inside each chunk for geometry
    // and the accumulation order of ground-light stamps.
    const curbChunks = new Map<number, (typeof curbs)[number]>()
    for (const curb of curbs[ri]) {
      const chunk = Math.floor(curb.start / 128) * 128
      let group = curbChunks.get(chunk)
      if (!group) curbChunks.set(chunk, group = [])
      group.push(curb)
    }
    for (let chunk = 0; chunk < road.length; chunk += 128) {
      const geo = new Batch(true),
        bloom = new Batch()
      const vegetation = ri === 14 ? { low: new Batch(), high: new Batch() } : undefined
      if (ri === 2) {
        viaduct(geo, chunk, light)
        stationStairs(geo, chunk)
      }
      if (ri === 5 && chunk === 512) parking(geo, light)
      for (const signal of paint)
        if (Math.floor(Math.min(road.length - 0.01, signal.at) / 128) * 128 === chunk)
          drawSignal(geo, signal)
      for (const bar of railSpans(ri, chunk)) cityRail(geo, bar)
      for (const curb of curbChunks.get(chunk) ?? []) {
        const { a } = curb
        roadEdge(geo, ri, curb, paint)
        light.spot(a, 2.53, 6.54, 0, 0, 0.52)
      }
      for (let i = chunk; i < Math.min(road.length, chunk + 128); i += 4) {
        const p = road.at(i),
          area = areaOf(ri, i),
          tint = tints[area]
        const atJunction = crossing(p, 4)
        spanStreet(geo, bloom, light, ri, i)
        if (ri < 14 && !alleyMouth(ri, i, undefined, 3)) streetDetail(geo, light, ri, i)
        for (const side of [-1, 1]) {
          const safe = !alleyMouth(ri, i, side, 3) && !atJunction && !yardAt(ri, i, side) && !facilityAt(ri, i, side, 27)
          // At the T junction the side street ends at the opposite kerb.
          // The seaward balustrade runs continuously past it.
          if ((safe && ri >= 14 && !isLumenRoad(ri)) || promenade(ri, i, side))
            shoulder(geo, bloom, light, ri, i, side, vegetation, addPalm)
          if (safe && ri < 14 && i % 16 === 0) dressing(geo, ri, i, side, light)
          const tunnel = ri === 0 && i >= tunnelStart && i <= tunnelEnd
          if (((ri < 14 && i % 32 === 0) || ((isLumenRoad(ri) || cityLink(ri)) && (i + (side > 0 ? 24 : 0)) % 64 === 0)) && !tunnel && !yardAt(ri, i, side))
            streetLamp(geo, bloom, light, ri, i, side)
          if (ri < northRoadStart && i % 24 === 0) {
            const start = geo.pos.length
            const kind = lot(geo, ri, i, side, urbanLot)
            if (kind && kind !== 'forest') shells.collect(geo, start)
            const infillStart=geo.pos.length
            if(roadsideLot(geo,light,ri,i,side,addPalm)?.shell)shells.collect(geo,infillStart)
            if (kind === 'crane' || kind === 'port')
              registerQuayLot(landscape, ri, i, side, kind, frontageLotSeed(ri, i, side))
            const front = offset(p, side * (width + 2.77))
            if (kind === 'yard') {
              light.lamps.add(front, base(p) + 5.67, 10, 0.48, 0x4bf3ae)
              light.spot(offset(p, side * (width + 4.3)), 9, 19, 0x38f7a6, 0.89)
            } else if (kind === 'venue') {
              const color = facilityAt(ri, i, side)?.shop ? 0x92c1ff : 0xffb957
              light.lamps.add({ ...front, yaw: p.yaw + Math.PI / 2 }, base(front) + 4.92, 11, 0.53, color)
              light.spot(offset(p, side * (width + 8)), 16.5, 20.3, color, 1.09)
              light.spot(offset(p, side * (width + 15)), 8.5, 18.5, 0xb3d5ff, 0.94)
            } else if (kind === 'frontage') {
              const color =
                i % 72 === 0
                  ? 0xed8645
                  : ri === 11
                    ? 0xff9735
                    : area === 1
                      ? 0xf89835
                      : ri === 10
                        ? 0xff9158
                        : 0xe5ac78
              light.lamps.add({ ...front, yaw: p.yaw + Math.PI / 2 }, base(front) + 5.14, 9, 0.46, color)
              light.spot(front, 10.2, 19.3, color, 0.63)
              light.spot(offset(p, side * (width + 6.6)), 4, 18.7, 0, 0, 0.98)
            } else if (kind === 'crane') light.spot(front, 14, 18, 0xf98b29, 0.62)
            else if (kind && kind !== 'port' && kind !== 'forest') {
              const color = frontageLight[kind]
              const bright = kind === 'cinema' || kind === 'hotel' || kind === 'terminal'
              light.lamps.add(
                { ...front, yaw: p.yaw + Math.PI / 2 },
                base(front) + 4.69,
                bright ? 12.1 : 7.51,
                bright ? 0.79 : 0.46,
                color,
              )
              light.spot(front, bright ? 13.3 : 11.6, 17.5, color, bright ? 1.16 : 0.77)
              light.spot(offset(p, side * (width + 5.94)), 3.6, 17.2, 0, 0, 0.67)
            }
          }
          const curve = angleDifference(road.at(i + 14).yaw, p.yaw)
          if (safe && !tunnel && i % 16 === 0 && Math.abs(curve) > 0.112 && side * curve < 0) {
            const q = offset(p, side * (width + 1.34 + furnitureLine(ri,i,side)))
            if (clearance(q) < 1) continue
            q.yaw += side * 0.46
            const h=base(q)
            for(const x of [-.778,.778]){
              geo.box(pt(q,h+1.04,x,.14),.089,2.08,.1,0x697689,88,q.yaw)
              geo.box(pt(q,h+.196,x,.14),.23,.211,.234,0x505866,88,q.yaw)
            }
            geo.box(pt(q,h+1.83,0,.081),2.448,1.13,.122,0x80878d,88,q.yaw)
            for(const y of [1.49,2.154])geo.box(pt(q,h+y,0,.174),2.291,.08,.086,0x3c454d,88,q.yaw)
            sign(geo, q, base(q) + 1.83, 2.34, curve > 0 ? 2 : 3, 1.02)
          }
        }
        if (!ri && i >= 1640 && i < 1792) {
          for (const side of [-1, 1]) {
            const hi = offset(p, side * 11.91)
            light.spot(hi, 11, 7.23, 0x3fddea, 0.44)
            if (i === 1680 || i === 1752) {
              geo.beam(pt(hi, base(hi) - 1), pt(hi, base(hi) + 28), 1.34, 0x63758b)
              geo.beam(pt(hi, base(hi) + 28), pt(p, base(hi) + 28, -11.91 * side), 1.21, 0x435d78)
              geo.box(pt(hi, base(hi) + 29.4), 0.53, 0.55, 0.58, 0xff1236, 2)
              for (const dir of [-1, 1])
                for (let n = 0; n < 5; n++) {
                  const foot = road.at(i + (9 + n * 6) * dir, side * 12.13)
                  geo.beam(
                    pt(hi, base(hi) + 26 - n * 2),
                    pt(foot, base(foot) + 0.6),
                    0.121,
                    n % 2 === 0 ? 0x24acbb : 0x96bfda,
                    n % 2 === 0 ? 2 : 0,
                  )
                }
            }
          }
        }
        if (!ri && i >= tunnelStart && i <= tunnelEnd) {
          const lightBase = base(p) + 0.82
          geo.box(pt(p, base(p) + 7.55), 32, 0.92, 5.4, 0x202338, 0, p.yaw)
          for (const direction of [-1, 1]) {
            if (!atJunction && clearance(offset(p, direction * 11.92)) > 1.04) {
              geo.box(pt(p, base(p) + 3.42, direction * 11.95), 1.7, 8, 5.1, 0x485060, 12, p.yaw)
              geo.box(pt(p, lightBase, direction * 10.94), 0.21, 0.15, 4.6, 0x3679a6, 2, p.yaw)
              geo.box(pt(p, lightBase + 4.48, direction * 10.94), 0.21, 0.12, 4.6, 0xfa8238, 2, p.yaw)
            }
            if (i % 8 === 0) geo.box(pt(p, base(p) + 7, direction * 6), 4, 0.14, 0.59, 0xffaa51, 2, p.yaw)
            if (i % 8 === 0) {
              light.lamps.add(offset(p, direction * 6), base(p) + 6.92, 4, 0.26, 0xff9a4a)
              light.spot(offset(p, direction * 5.4), 10, 8.2, 0xff8a35, 0.85)
            }
          }
        }
        if (!ri && bridges.includes(i)) {
          light.spot(p, 15, 10, tint, 0.42, 0.27)
          light.lamps.add(p, base(p) + 9.66, 23, 0.27, tint)
          overpass(geo, p, i, area, tint)
        }
      }
      neighborhood(geo, light, ri, chunk)
      collectCanopies(geo)
      if (vegetation?.low.idx.length && vegetation.high.idx.length) {
        const low = vegetation.low.mesh('verge foliage', scene, city, 'static')
        const high = vegetation.high.mesh('verge foliage · feathered', scene, city, 'static')
        near.push(low)
        plants.set(low, {high,visible:false})
      }
      if (geo.idx.length) {
        const m = geo.mesh('block', scene, city, 'static')
        m.metadata = { shadowFootprint: streetFootprint(geo.pos, geo.col) }
        near.push(m)
      }
      if (bloom.idx.length) near.push(bloom.mesh('halos', scene, lights, 'static'))
    }
  })
  const walls = new Facades()
  for (const shell of shells.tiles.values()) {
    walls.collect(shell.pos)
    farMesh(shell, 'Liora · distant block', false, 805)
  }
  forestLine(scene, city, (m) => {
    near.push(m)
    distant.set(m, 565)
  })
  registerNorthForest(landscape, (m) => {
    near.push(m)
    distant.set(m, 540)
  })
  const visibility = new StaticVisibility(worldBudgets[3].range)
  const pvs = new StreetVisibility(walls)
  const candidates = new CityMeshCandidates(scene, pvs)
  for (const m of near) {
    m.freezeWorldMatrix()
    const box = m.getBoundingInfo().boundingBox
    candidates.register(m)
    const plant = plants.get(m)
    const hiBox = plant?.high.getBoundingInfo().boundingBox ?? box
    if(plant){ plant.high.freezeWorldMatrix(); candidates.register(plant.high) }
    visibility.add({
      x0: Math.min(box.minimumWorld.x, hiBox.minimumWorld.x),
      z0: Math.min(box.minimumWorld.z, hiBox.minimumWorld.z),
      x1: Math.max(box.maximumWorld.x, hiBox.maximumWorld.x),
      z1: Math.max(box.maximumWorld.z, hiBox.maximumWorld.z),
      reach: distant.get(m),
      pad: m.material === asphalt ? 65 : 12,
      enable: (on) => {
        if(plant){
          plant.visible=on
          candidates.visible(plant.high, on && plantHigh)
          candidates.visible(m, on && !plantHigh)
        } else candidates.visible(m,on)
      },
    })
  }
  const palmRemaster=new PalmRemaster(palmSites,scene,city,
    (m)=>{candidates.register(m);reflectionChange?.(m,true)},
    (m)=>{reflectionChange?.(m,false)},
    (m,on)=>candidates.visible(m,on))
  const treeVolume=new TreeVolume(canopies,scene,city,
    (m)=>{candidates.register(m);candidates.visible(m,true);reflectionChange?.(m,true)},
    (m)=>{candidates.visible(m,false);reflectionChange?.(m,false)})
  const terrainBackdrop=new TerrainBackdrop(scene,city,
    (m)=>{candidates.register(m);candidates.visible(m,true);reflectionChange?.(m,true)},
    (m)=>{candidates.visible(m,false);reflectionChange?.(m,false)})
  scene.onDisposeObservable.addOnce(()=>{terrainBackdrop.dispose();treeVolume.reset();palmRemaster.release()})
  let trainSkin: Array<ReturnType<Batch['mesh']> | ReturnType<typeof train.createInstance>> = []
  const releaseTrain = () => {
    for (const m of trainSkin.slice().reverse()) m.dispose()
    trainSkin = []
  }
  let lastGrade = 0
  const stream = (p: Pose, range: number, t: number, quality: number) => {
    wheelAtPier(p.x, p.z, t, quality)
    takeoff(p.x, p.z, t)
    lighthouse(p.x, p.z, t)
    let trainNear = false
    cars.forEach((m, index) => {
      const q = trainPose(t, index)
      m.position.set(q.x, q.y, q.z)
      m.rotation.y = q.yaw
      const metres = Math.hypot(q.x - p.x, q.z - p.z)
      m.setEnabled(metres < range + 18)
      trainNear ||= metres < (trainSkin.length ? 132 : 105)
    })
    if (quality >= 2 && trainNear && !trainSkin.length) {
      const shell = trainTrimBody().mesh('North Line/trim', scene, city)
      trainSkin = [shell, ...[1, 2, 3].map((i) => shell.createInstance('North Line/trim' + i))]
      trainSkin.forEach((m, i) => {
        m.parent = cars[i]
      })
    } else if ((quality < 2 || !trainNear) && trainSkin.length) releaseTrain()
    if(plantHigh !== (quality >= 2)){
      plantHigh=quality>=2
      for(const [low, plant] of plants) if(plant.visible){
        candidates.visible(low,!plantHigh)
        candidates.visible(plant.high,plantHigh)
      }
    }
    visibility.update(p.x, p.z, range)
    palmRemaster.update(p.x,p.z,range)
    if(treeVolume.active&&city.getEffect()?.isReady())treeVolume.update(p.x,p.z)
    if(terrainBackdrop.active&&city.getEffect()?.isReady())terrainBackdrop.update()
    if (quality !== lastGrade) tileCache.configure(quality)
    if (!quality && lastGrade) tileCache.clear()
    lastGrade = quality
    detail.update(p.x, p.z, quality)
  }
  return Object.assign(stream, {
    pvs,
    // Begin fetching/uploading the starting cell while optional cars and baked
    // samplers are already being awaited. Same planner, budget and cache as
    // driving; never wait for decoration to admit a client to the race.
    warmGridDetail: (p: Pose, quality: number) => {
      tileCache.configure(quality)
      detail.warm(p.x, p.z, quality)
    },
    gantryIds: () => detail.matchingIds('port-gantry-frame-'),
    onReflectionChange: (fn: (mesh: AbstractMesh, add: boolean) => void) => {
      reflectionChange = fn
    },
    configurePalms: (tier:number)=>{terrainBackdrop.configure(tier);treeVolume.configure(tier);return city.setDefine('NIGHTSHIFT_PALMS',palmRemaster.configure(tier))},
    reset: () => {
      palmRemaster.hide()
      treeVolume.reset()
      terrainBackdrop.reset()
      visibility.reset()
      detail.clear()
      tileCache.clear()
      releaseTrain()
      wheelAtPier(Infinity, Infinity, 0, 0)
    },
    stats: () => ({
      ...detail.stats(),
      ...tileCache.stats(),
      ...palmRemaster.stats(),
      ...treeVolume.stats(),
      ...terrainBackdrop.stats(),
      staticCandidates: visibility.candidates,
      staticVisible: visibility.activeCount,
      mainMeshCandidates: candidates.count,
    }),
  })
}
function angleDifference(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}
export function addLights(mat: ShaderMaterial) {
  mat.alphaMode = Constants.ALPHA_ADD
  mat.disableDepthWrite = true
}
