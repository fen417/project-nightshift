// Outside of the four terminal L-bends: no triangle of terrain showing
// between the lane ribbons, and no break in the player's retaining curb.
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import {
  lumenBendArcs,
  lumenWalk,
  lumenBlocks,
  lumenWalkY,
  lumenFirstRoad,
  lumenRoads,
} from '../../../shared/lumen'
import { alleyHitsRect, alleyLocal, serviceAlleys } from '../../../shared/serviceAlleys'
import { ground, roadLayer, type Pose } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
export function lumenCorners(
  scene: Scene,
  city: ShaderMaterial,
  asphalt: ShaderMaterial,
  add: (mesh: Mesh) => void,
) {
  // One jointed sidewalk ring per block. Per-road strips used to overlap with a
  // differently rotated texture at every 90-degree corner.
  for (const block of lumenBlocks) {
    const g = new Batch()
    const y = ground(block.x0, block.z0) + lumenWalkY
    const rect = (x0: number, x1: number, z0: number, z1: number, finish: number) => {
      const u = (x: number, z: number): Point => [x, y, z]
      if (!alleyHitsRect({ x: (x0+x1)/2, z:z0, yaw:0 },x1-x0,z1-z0,0)) {
        g.quad(u(x0, z0), u(x1, z0), u(x1, z1), u(x0, z1), finish, 10.25, x1 - x0, -(z1 - z0), 0.2, -1)
        return
      }
      // Subtract the actual service-lane opening from the sidewalk ring, so
      // the graded asphalt ramp is visible instead of being buried in paving.
      type P = { x: number; z:number }
      let pieces: P[][] = [[{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}]]
      const half = (poly: P[], f: (p:P)=>number, sign:number) => {
        const out: P[]=[]
        for (let i=0;i<poly.length;i++) {
          const a=poly[i],b=poly[(i+1)%poly.length],fa=f(a)*sign,fb=f(b)*sign
          if (fa>=0) out.push(a)
          if ((fa<0)!==(fb<0)) {
            const t=fa/(fa-fb)
            out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})
          }
        }
        return out
      }
      for(const a of serviceAlleys) {
        pieces = pieces.flatMap(poly => {
          let rem=poly
          const out:P[][]=[]
          for(const f of [
            (p:P)=>alleyLocal(a,p).side+a.width, (p:P)=>a.width-alleyLocal(a,p).side,
            (p:P)=>alleyLocal(a,p).s, (p:P)=>a.length-alleyLocal(a,p).s,
          ]) {
            const ext=half(rem,f,-1)
            if(ext.length>=3)out.push(ext)
            rem=half(rem,f,1)
            if(rem.length<3)break
          }
          return out
        })
      }
      for(const poly of pieces) for(let j=1;j+1<poly.length;j++){
        const a=poly[0],b=poly[j],c=poly[j+1]
        if(Math.abs((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x))<1e-7)continue
        g.quad(u(a.x,a.z),u(b.x,b.z),u(c.x,c.z),u(c.x,c.z),finish,10.25)
        const start=g.uv.length-8
        for(const [i,p] of [a,b,c,c].entries()){g.uv[start+2*i]=p.x-x0+.2;g.uv[start+2*i+1]=-1-(p.z-z0)}
      }
    }
    const { x0, x1, z0, z1, edges } = block,
      d = lumenWalk - 0.19
    rect(x0 - d, x1 + d, z0 - d, z0, lumenRoads[edges[0] - lumenFirstRoad].finish)
    rect(x0 - d, x1 + d, z1, z1 + d, lumenRoads[edges[1] - lumenFirstRoad].finish)
    rect(x0 - d, x0, z0, z1, lumenRoads[edges[2] - lumenFirstRoad].finish)
    rect(x1, x1 + d, z0, z1, lumenRoads[edges[3] - lumenFirstRoad].finish)
    add(g.mesh('Люмен · тротуар ' + block.id, scene, city, 'static'))
  }
  for (const row of new Set(lumenBendArcs.map((a) => a.bend.row))) {
    const kerbs = new Batch(),
      road = new Batch()
    for (const { bend, a, b, outerA, outerB } of lumenBendArcs) {
      if (bend.row !== row) continue
      const def = lumenRoads[bend.road - lumenFirstRoad]
      const y = ground(bend.x, bend.z)
      const point = (p: Pick<Pose, 'x' | 'z'>, dy: number): Point => [p.x, y + dy, p.z]
      const face = (
        batch: Batch,
        A: Point,
        B: Point,
        C: Point,
        D: Point,
        color: number,
        k = 0,
        w = 1,
        h = 1,
        u = 0,
        v = 0,
      ) => {
        if (bend.dx * bend.dz < 0) batch.quad(D, C, B, A, color, k, w, h, u, v)
        else batch.quad(A, B, C, D, color, k, w, h, u, v)
      }
      const lift = roadLayer(bend.road)
      // The duplicated final vertex leaves one valid triangle and a nonzero
      // normal even with flat shading. Keep UV axes metric and nondegenerate.
      const fan = bend.dx * bend.dz < 0 ? [bend, b, a, a] : [bend, a, b, b]
      road.quad(
        point(fan[0], lift),
        point(fan[1], lift),
        point(fan[2], lift),
        point(fan[3], lift),
        (Math.round(def.width * 10) << 16) | (def.wear << 8) | 128,
        100,
      )
      for (const [i, q] of fan.entries()) {
        road.uv[road.uv.length - 8 + 2 * i] = q.x - bend.x
        road.uv[road.uv.length - 7 + 2 * i] = q.z - bend.z
      }
      face(kerbs, point(a, -0.56), point(b, -0.56), point(b, lumenWalkY), point(a, lumenWalkY), 0xa0abb7)
      face(
        kerbs,
        point(a, lumenWalkY),
        point(outerA, lumenWalkY),
        point(outerB, lumenWalkY),
        point(b, lumenWalkY),
        def.finish,
        10.25,
        6,
        -1.63,
        0.19,
        -1,
      )
      face(
        kerbs,
        point(outerA, lumenWalkY),
        point(outerA, -1.2),
        point(outerB, -1.2),
        point(outerB, lumenWalkY),
        0x454856,
      )
    }
    add(road.mesh('tarmac · Lumen bends', scene, asphalt, 'precise'))
    add(kerbs.mesh('Люмен · закругления', scene, city, 'static'))
  }
}
