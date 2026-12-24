/** Deterministic survey of the live simulation graph; not a screenshot or FPS run.
 * node --import tsx scripts/qa-street-atlas.ts <out.svg>
 */
import { writeFileSync } from 'node:fs'
import { roads, roadNames, connections, junctions } from '../shared/roads'
import { exits } from '../shared/roadGraph'
import { lumenFirstRoad, lumenRoads } from '../shared/lumen'
const pos = (x: number, z: number) => [580 + x * 0.305, 497 - z * 0.305]
const total = roads.reduce((sum, r) => sum + r.length, 0)
const nodes = connections.map((_, i) => exits(i).length)
const summary = {
  roads: roads.length,
  metres: Math.round(total),
  nodes: nodes.length,
  junctions: nodes.filter((n) => n >= 3).length,
  t: nodes.filter((n) => n === 3).length,
  x: nodes.filter((n) => n === 4).length,
}
const xml = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const polylines = roads.map((r, i) => {
  const pts = r.samples
    .filter((_, j) => j % 3 === 0 || j === r.samples.length - 1)
    .map((p) =>
      pos(p.x, p.z)
        .map((n) => n.toFixed(2))
        .join(','),
    )
    .join(' ')
  return (
    '<polyline points="' +
    pts +
    '" fill="none" stroke="' +
    (i < lumenFirstRoad ? '#bbc9dd' : i < lumenFirstRoad + lumenRoads.length ? '#80dbd0' : '#f9be72') +
    '" stroke-width="' +
    Math.max(1, r.halfWidth * 0.22) +
    '"><title>' +
    xml(roadNames[i]) +
    '</title></polyline>'
  )
})
const dots = junctions.map((p, i) => {
  const [cx, cy] = pos(p.x, p.z)
  return (
    '<circle cx="' +
    cx +
    '" cy="' +
    cy +
    '" r="' +
    (nodes[i] >= 3 ? 2.4 : 1.4) +
    '" fill="' +
    (nodes[i] >= 3 ? '#f9ecbe' : '#687988') +
    '"/>'
  )
})
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1140 1120"><rect width="1140" height="1120" fill="#0d1726"/><g>' +
  polylines.join('') +
  dots.join('') +
  '</g><g fill="#d5e2ec" font-family="sans-serif"><text x="30" y="1052" font-size="27">NIGHTSHIFT / ЛИОРА</text><text x="30" y="1082" font-size="18">' +
  summary.roads +
  ' дорог · ' +
  (total / 1000).toFixed(2) +
  ' км · ' +
  summary.junctions +
  ' перекрёстков</text></g></svg>'
if (!process.argv[2]) throw new Error('Supply the SVG output path')
writeFileSync(process.argv[2], svg)
console.log(JSON.stringify(summary))
