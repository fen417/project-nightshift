import { curbs, facilityAt, yardAt } from '../../../shared/curbs'
import { sidewalkOffset } from '../../../shared/sidewalks'
import { ground, roads } from '../../../shared/roads'
import { pt, type Batch, type Point } from '../geometry'
import type { Landscape } from './kit'

type Span = (typeof curbs)[number][number]
const steel = 88

/** The stock city uses one narrow diamond beam. Place a rolled W-section
 * over its road-facing side, following the exact clipped support line and
 * shoulder widths. No new barrier footprint or collision. */
function railFace(b: Batch, ri: number, c: Span) {
  const { a, b: end, side, start, end: stop } = c
  const left = sidewalkOffset(ri, start, side), right = sidewalkOffset(ri, stop, side)
  const y0 = ground(a.x,a.z), y1 = ground(end.x,end.z)
  const A = (t: number, y: number, along = 0): Point => pt(a,y0+y,(left+t)*side,along)
  const B = (t: number, y: number): Point => pt(end,y1+y,(right+t)*side)
  // Upper/lower ridges hide the original beam with a folded, subtly
  // asymmetric profile. Everything remains centred on its existing post.
  const section = [[-.027,.673],[-.078,.606],[-.066,.535],[-.083,.47],[-.031,.411]]
  const inks = [0x76828b,0x606d75,0x4d5b66,0x68747e]
  for (let i=0;i<section.length-1;i++){
    const [x,y]=section[i], [xx,yy]=section[i+1]
    b.quad(A(x,y),B(x,y),B(xx,yy),A(xx,yy),inks[i],steel,Math.max(.01,stop-start),Math.hypot(xx-x,yy-y))
  }
  if (start % 4 === 0) {
    // Coupler and two small stamped fastener faces; aligned only with the
    // stock posts, never on a clipped driveway or phantom span.
    const plate = (x: number,y: number,dx: number,dz: number,col: number) =>
      b.quad(A(x,y-dx,-dz), A(x,y-dx,dz), A(x,y+dx,dz), A(x,y+dx,-dz),col,steel)
    plate(-.095,.537,.102,.072,0x69747b)
    plate(-.102,.574,.027,.039,0x9da5a5)
    plate(-.102,.499,.026,.037,0x4b5359)
  }
}

/** Same exact stock eligibility as city.ts. Group by original 128m chunks;
 * the bounded streamer never builds/uploads these groups on Low. */
export function registerRoadsideHardware(ctx: Pick<Landscape,'detail'>) {
  for(let ri=0;ri<5;ri++){
    const road=roads[ri], groups=new Map<number,Span[]>()
    for(const c of curbs[ri]){
      if(facilityAt(ri,c.start,c.side)||yardAt(ri,c.start,c.side))continue
      const key=Math.floor(c.start/128)*128
      let spans=groups.get(key)
      if(!spans)groups.set(key,spans=[])
      spans.push(c)
    }
    for(const [start,spans] of groups){
      const p=road.at(Math.min(start+64,road.length))
      let radius=0
      for(const c of spans)for(const end of [c.a,c.b])
        radius=Math.max(radius,Math.hypot(end.x-p.x,end.z-p.z)+5.1)
      ctx.detail({
        id:'road-metal-rail-'+ri+'-'+start,
        x:p.x,z:p.z,radius,minTier:1,reach:108,
        build(b){for(const c of spans)railFace(b,ri,c)},
      })
    }
  }
}
