import { roads, type Pose } from './roads'

// Bounds include every sampled spline point, not just control points. Each segment lies in
// its box; this is a conservative rejection only. Exact nearest/speed/road height are unchanged.
const boxes = roads.map(r => {
  let left=Infinity,right=-Infinity,south=Infinity,north=-Infinity
  for(const p of r.samples){left=Math.min(left,p.x);right=Math.max(right,p.x);south=Math.min(south,p.z);north=Math.max(north,p.z)}
  return {left,right,south,north}
})
export function roadCouldBeCloser(i:number, p:Pick<Pose,'x'|'z'>, radius:number) {
  if (radius<0) return false
  const b=boxes[i], dx=Math.max(0,b.left-p.x,p.x-b.right),dz=Math.max(0,b.south-p.z,p.z-b.north)
  return dx*dx+dz*dz<=radius*radius+1e-8
}
