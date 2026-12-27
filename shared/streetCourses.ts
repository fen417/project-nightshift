import type { Segment } from './race'
import { connections, roads } from './roads'

// Each turn names the road, the next junction and (only at the ring seam)
// the wrap direction. Use the stations of the actual junction, including
// streets crossing between knots. Never interpolate across a missing road.
export type StreetTurn = [road: number, to: number, wrap?: -1 | 1]

export function streetSegments(from: number, ...turns: StreetTurn[]): Segment[] {
  return turns.map(([ri, to, wrap = 0]) => {
    const a = connections[from]?.find(q => q.ri === ri)
    const b = connections[to]?.find(q => q.ri === ri)
    if (!a || !b || from === to || (wrap && !roads[ri].loop))
      throw Error('Invalid course link ' + from + ' via ' + ri + ' to ' + to)
    from = to
    return [ri, a.s, b.s + roads[ri].length * wrap]
  })
}
