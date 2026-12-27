import { ground, offset, roads } from '../../shared/roads'
import { roadLuminaire } from './nightPhotometry'

/** Reconstruct only the emitted lenses of the *actual registered* crane plots.
 * The detail planner already owns these IDs, even on Low. No new Low emitter
 * array, analytic/reflection slot, ground stamp or probe signature. */
export function withGantryLights(base: Float32Array, ids: Iterable<string>, tier: number, axes?: number[]) {
  const extra: number[] = []
  const key = (x: number,y: number,z: number) => Math.round(x*4)+'/'+Math.round(y*4)+'/'+Math.round(z*4)
  const seen = new Set<string>()
  for (let j = 0; j < base.length; j += 6) seen.add(key(base[j],base[j+1],base[j+2]))
  for (const id of ids) {
    const match = /^port-gantry-frame-(\d+)-(\d+)-(-?1)$/.exec(id)
    if (!match) continue
    const [, roadIndex, station, handed] = match, ri = +roadIndex, side = +handed, r = roads[ri]
    if (!r) continue
    const p = r.at(+station, side*(r.halfWidth+18.5))
    p.yaw += side*Math.PI/2
    const y = ground(p.x,p.z)
    const lens = (x: number,z: number,h: number,length: number,width: number,color: number, across = false) => {
      const at = offset(p,x,z), height = y+h, id = key(at.x,height,at.z)
      if (seen.has(id)) return
      seen.add(id)
      extra.push(at.x,height,at.z,length*.5,width*.5,roadLuminaire(color))
      // The stock lens is long along local Z, the upper one along X.
      if (axes) {
        const yaw = p.yaw - (across ? 0 : Math.PI / 2)
        axes.push(Math.cos(yaw), -Math.sin(yaw))
      }
    }
    // Identical centers/extents to the six stock floodlight boxes in
    // streetscape.crane. The two added fixtures of craneWorks exist only
    // on High/Ultra original port sectors.
    for (const x of [-7.8*.68,7.8*.68]) for (const z of [-16,-5,6])
      lens(x,z,18.27,1.52,1.24,0xffb456)
    if (tier >= 2 && (ri === 4 || ri === 8))
      for (const x of [-5.3,5.3]) lens(x,1.32,17.96,1.52,.89,0xffc68a,true)
  }
  if (!extra.length) return base
  const all = new Float32Array(base.length+extra.length)
  all.set(base);all.set(extra,base.length)
  return all
}
