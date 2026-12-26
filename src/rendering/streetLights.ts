import { lampColour } from './nightPhotometry'
import type { Pose } from '../../shared/roads'
import { clamp } from '../../shared/roads'
import { FootprintGrid } from './spatialVisibility'
import { roofSize, roofLeft, roofBottom } from '../../shared/shelter'

interface Bar {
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
  directSources(axes?: number[]) {
    const seen = new Set<Bar>(), values: number[] = []
    const size = this.grid.cellSize
    for (let z = Math.floor(roofBottom / size) * size; z <= roofBottom + roofSize; z += size)
      for (let x = Math.floor(roofLeft / size) * size; x <= roofLeft + roofSize; x += size)
        for (const bar of this.grid.at(x + .5, z + .5)) {
          if (seen.has(bar)) continue
          seen.add(bar)
          axes?.push(bar.axisX,bar.axisZ)
          values.push(bar.x, bar.y, bar.z, bar.half, bar.radius, bar.color)
        }
    return Float32Array.from(values)
  }
  private nearest: Bar[] = []
  readonly data = new Array<number>(limit * 12).fill(0)
  add(p: Pose, y: number, length: number, radius: number, color: number) {
    const bar: Bar = {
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
vec3 paintLights(vec3 pos,vec3 n,vec3 ray,vec3 base,float sheen){
 vec3 color=vec3(0.);
 for(int j=0;j<${limit * 3};j+=3){
   vec4 emission=lightBars[j+2];
   // Empty/faded slots have exactly zero emitted radiance. Keep the
   // fixed six-light upper bound; no material bindings or tier changes.
   if(emission.w<=0.)continue;
   vec4 origin=lightBars[j], line=lightBars[j+1];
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
