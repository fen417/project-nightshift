import { lampColour } from './nightPhotometry'
import type { Pose } from '../../shared/roads'
import { clamp } from '../../shared/roads'
import { FootprintGrid } from './spatialVisibility'
import { lightSpan, roofLeft, roofBottom } from '../../shared/shelter'

interface Bar {
  fixture?: number
  x: number
  y: number
  z: number
  axisX: number
  axisZ: number
  half: number
  radius: number
  color: number
  d2: number
}

// Analytic strip lights share the placements of actual signs and fixtures.
// Limit the shader to six segments and fade out against the next candidate.
// Sliding past one light therefore never pops another one onto the paint.
const limit = 6,
  range = 32
export class StreetLights {
  fixture?: number
  readonly off = new Set<number>()
  private grid = new FootprintGrid<Bar>(48)
  private emitters: number[] = []
  photographic = false
  snapshot(photographic = this.photographic) {
    const data = Float32Array.from(this.emitters)
    for (let i = 2; i < data.length; i += 4) data[i] = lampColour(data[i], photographic)
    return data
  }
  // Only remastered tiers ask for this snapshot. Reuse the pre-existing
  // spatial index and deduplicate its overlapping cells, not a new Low list.
  directSources(axes?: number[], slots?: Map<number, number[]>) {
    const seen = new Set<Bar>(), values: number[] = []
    const size = this.grid.cellSize
    for (let z = Math.floor(roofBottom / size) * size; z <= roofBottom + lightSpan; z += size)
      for (let x = Math.floor(roofLeft / size) * size; x <= roofLeft + lightSpan; x += size)
        for (const bar of this.grid.at(x + .5, z + .5)) {
          if (seen.has(bar)) continue
          seen.add(bar)
          if (slots && bar.fixture !== undefined) {
            const list = slots.get(bar.fixture) ?? []
            list.push(values.length / 6)
            slots.set(bar.fixture, list)
          }
          axes?.push(bar.axisX,bar.axisZ)
          values.push(bar.x, bar.y, bar.z, bar.half, bar.radius, bar.color)
        }
    return Float32Array.from(values)
  }
  private fogCandidates: Bar[] = []
  private fogDistance: number[] = []
  private fogSeen = new Set<Bar>()
  // Rank actual luminaires in the camera frustum, independently from the
  // six body reflections. The final slot controls fade at budget crossings.
  gatherVolumes(eye: {x:number;y:number;z:number}, view: ArrayLike<number>, out: Float32Array, max: number) {
    const near=this.fogCandidates, score=this.fogDistance, seen=this.fogSeen
    seen.clear()
    near.length=score.length=0
    // Each fixture is indexed with 32 m of padding. A 4x4 sample grid
    // covers the entire 116 m search disc, including the sides on a turn.
    for(let x=-84;x<=84;x+=56) for(let z=-84;z<=84;z+=56){
      for(const b of this.grid.at(eye.x+x,eye.z+z)){
        if(seen.has(b) || (b.fixture !== undefined && this.off.has(b.fixture)))continue
        seen.add(b)
        const dx=b.x-eye.x,dy=b.y-eye.y,dz=b.z-eye.z
        const depth=dx*view[2]+dy*view[6]+dz*view[10]
        const side=Math.abs(dx*view[0]+dy*view[4]+dz*view[8])
        const d2=dx*dx+dy*dy+dz*dz
        if(d2>=116*116)continue
        // Continuous off-axis penalty. A suddenly removed peripheral
        // candidate would change the fade threshold of all brighter lamps.
        const fringe=Math.max(0,-10*depth,3.75*(side-1.65*depth-6))
        const rank=Math.sqrt(d2)+.4*side+(b.color>=0?9:0)+fringe
        if(rank>=116)continue
        let i=near.length
        while(i>0 && score[i-1]>rank){
          if(i<=max){near[i]=near[i-1];score[i]=score[i-1]}
          i--
        }
        if(i<=max){near[i]=b;score[i]=rank}
      }
    }
    const count=Math.min(max,near.length), edge=score[max]??116
    for(let i=0;i<count;i++){
      const b=near[i],j=i*12,dx=b.x-eye.x,dy=b.y-eye.y,dz=b.z-eye.z
      const rgb=lampColour(b.color,true)
      const k=clamp((edge-score[i])/13)*clamp((108-score[i])/32)
      const energy=k*k*(3-2*k)*Math.min(1.25,.57+.48*Math.sqrt(b.half*b.radius))
      out[j]=dx*view[0]+dy*view[4]+dz*view[8]
      out[j+1]=dx*view[1]+dy*view[5]+dz*view[9]
      out[j+2]=dx*view[2]+dy*view[6]+dz*view[10]
      out[j+3]=b.color<0 ? 1 : 0
      out[j+4]=(rgb>>16)/255*energy
      out[j+5]=((rgb>>8)&255)/255*energy
      out[j+6]=(rgb&255)/255*energy
      out[j+7]=b.color<0 ? 1.85+b.radius : Math.min(2.25,1.12+b.radius)
      // Transform the authored strip axis to the same view as the eye ray.
      out[j+8]=b.axisX*view[0]+b.axisZ*view[8]
      out[j+9]=b.axisX*view[1]+b.axisZ*view[9]
      out[j+10]=b.axisX*view[2]+b.axisZ*view[10]
      out[j+11]=Math.min(10,b.half)
    }
    return count
  }
  private nearest: Bar[] = []
  readonly data = new Array<number>(limit * 12).fill(0)
  add(p: Pose, y: number, length: number, radius: number, color: number) {
    const bar: Bar = {
      fixture: this.fixture,
      x: p.x,
      y,
      z: p.z,
      axisX: Math.cos(p.yaw),
      axisZ: -Math.sin(p.yaw),
      half: length * 0.5,
      radius,
      color,
      d2: 0,
    }
    this.grid.insert(bar, p.x - range, p.z - range, p.x + range, p.z + range)
    this.emitters.push(p.x, p.z, color, length * radius * 2)
  }
  update(p: { x: number; y: number; z: number }, enabled: boolean) {
    const out = this.data,
      near = this.nearest
    out.fill(0)
    if (!enabled) return
    near.length = 0
    for (const bar of this.grid.at(p.x, p.z)) {
      if (bar.fixture !== undefined && this.off.has(bar.fixture)) continue
      const d2 = (p.x - bar.x) ** 2 + (p.z - bar.z) ** 2 + (p.y + 1 - bar.y) ** 2
      if (d2 >= range ** 2 || (near.length > limit && near[limit].d2 <= d2)) continue
      bar.d2 = d2
      let i = near.length
      while (i && near[i - 1].d2 > d2) {
        if (i <= limit) near[i] = near[i - 1]
        i--
      }
      near[i] = bar
    }
    const edge = Math.sqrt(near[limit]?.d2 ?? range ** 2)
    for (let i = 0; i < Math.min(limit, near.length); i++) {
      const b = near[i],
        j = 12 * i,
        d = Math.sqrt(b.d2)
      // The smooth taper keeps nearby emitters stable at street corners.
      const k = clamp((edge - d) / 4.75)
      out[j] = b.x
      out[j + 1] = b.y
      out[j + 2] = b.z
      out[j + 3] = b.half
      out[j + 4] = b.axisX
      out[j + 6] = b.axisZ
      out[j + 7] = b.radius
      const color = lampColour(b.color, this.photographic)
      out[j + 8] = (color >> 16) / 255
      out[j + 9] = ((color >> 8) & 255) / 255
      out[j + 10] = (color & 255) / 255
      out[j + 11] = (k * k * (3 - 2 * k)) / (1 + 0.0043 * b.d2)
    }
  }
}

export const streetReflections = `
uniform vec4 lightBars[${limit * 3}];
// Only world-space receivers use the grid. Paint on a moving car keeps its
// own six-slot list and the same finite-emitter analytic highlight.
#ifdef FIXTURE_GRID
bool hasSurfaceBars(){return fixtureGridReady>.5 || lightBars[0].w>.0;}
float stripWeight(float d){return fixtureGridReady>.5 ? 1.-smoothstep(68.,108.,d) : 1.-smoothstep(21.,32.,d);}
bool surfaceBar(int i,vec4 ids,vec4 weights,vec3 p,out vec4 bar,out vec4 axis,out vec4 lamp){
 if(fixtureGridReady>.5)return fixtureStrip(ids[i],weights,p,bar,axis,lamp);
 bar=lightBars[i*3];axis=lightBars[i*3+1];lamp=lightBars[i*3+2];
 return lamp.w>.001;
}
#else
bool hasSurfaceBars(){return lightBars[0].w>.0;}
float stripWeight(float d){return 1.-smoothstep(21.,32.,d);}
#endif
vec3 paintLights(vec3 pos,vec3 n,vec3 ray,vec3 base,float sheen){
 vec3 color=vec3(0.);
 #ifdef FIXTURE_GRID
 vec4 weights,ids=fixtureIds(pos,weights);
 for(int j=0;j<4;j++){
   vec4 origin,line,emission;
   if(!surfaceBar(j,ids,weights,pos,origin,line,emission))continue;
 #else
 for(int j=0;j<${limit * 3};j+=3){
   vec4 emission=lightBars[j+2];
   // Empty/faded slots have exactly zero emitted radiance. Keep the
   // fixed six-light upper bound; no material bindings or tier changes.
   if(emission.w<=0.)continue;
   vec4 origin=lightBars[j], line=lightBars[j+1];
 #endif
   vec3 toLight=origin.xyz-pos;
   float along=dot(ray,line.xyz);
   // Closest point on the emitter to the reflected view ray.
   float slide=(along*dot(ray,toLight)-dot(line.xyz,toLight))/max(.001,1.-along*along);
   vec3 delta=toLight+line.xyz*clamp(slide,-origin.w,origin.w);
   float depth=max(0.,dot(delta,ray));
   vec3 error=delta-ray*depth;
   float span=line.w+depth*(.009+.026*sheen);
   float hot=span*span/(max(.0001,span*span+dot(error,error)));
   float lambert=sat(dot(n,toLight)*inversesqrt(max(.001,dot(toLight,toLight))));
   color+=emission.rgb*emission.w*(hot*hot*1.39/(1.+sheen*1.3)+.16*hot+base*.089*lambert);
 }
 return color;
}`
