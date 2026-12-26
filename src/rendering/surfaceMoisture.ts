import { Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { Weather } from '../../shared/weather'

// Visual reservoirs in seconds. Rain fills exposed surfaces first and
// porous stone retains moisture. Tyre forces keep using shared/weather.
export class SurfaceMoisture {
  readonly levels = Vector4.Zero()
  private weather?: Weather
  private replay = false
  update(w: Weather,dt: number,inReplay: boolean) {
    const l=this.levels
    if (w!==this.weather || inReplay || this.replay) {
      this.weather=w
      this.replay=inReplay
      l.set(w.wet,w.wet,w.wet,w.wet)
      return
    }
    if (dt<=0) return
    const rain=Math.min(1,w.rain*1.4)
    const exposed=Math.max(w.wet,rain), stone=Math.max(w.wet,.83*rain)
    const approach=(x:number,y:number,fill:number,dry:number) =>
      y+(x-y)*Math.exp(-dt/(x<y?fill:dry))
    l.x=approach(l.x,exposed,1.3,3.8) // exposed crown
    l.y=approach(l.y,w.wet,4,23) // depressions and joints
    l.z=approach(l.z,stone,6,34) // porous masonry
    l.w=approach(l.w,Math.max(.56*w.wet,rain),.8,2.9) // thin film on coated metal
  }
}
