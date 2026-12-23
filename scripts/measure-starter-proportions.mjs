// Inspect the emitted GLBs, not the art catalogue's target dimensions.
// node --import tsx scripts/measure-starter-proportions.mjs [--base <git-ref>]
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { decodeShell } from '../src/rendering/glb.ts'
import { dimensions } from '../shared/catalog.ts'

const shapes = ['yarix', 'volf', 'verto']
const mm = x => Math.round(x * 1000)
const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : undefined
const source = (file, ref) => ref ? execFileSync('git', ['show', `${ref}:${file}`], { maxBuffer: 8 * 1024 * 1024 }) : readFileSync(file)
function sectionWidth(asset, height, sx) {
  let width = 0
  // Main outer skin above mirror height; rear rail, metal and mirrors are not
  // part of the greenhouse outline. Intersect each triangle with the
  // horizontal plane rather than assuming a vertex lands on it.
  for (const g of asset) {
    if (!['paint', 'roof', 'tint', 'black', 'rubber'].includes(g.name)) continue
    const p = g.positions, idx = g.indices
    for (let i = 0; i < idx.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = idx[i + k] * 3, b = idx[i + (k + 1) % 3] * 3
        const y0 = p[a + 1], y1 = p[b + 1]
        if ((height < y0 && height < y1) || (height > y0 && height > y1)) continue
        if (Math.abs(y1 - y0) < 1e-8) {
          if (Math.abs(height - y0) < 1e-8) width = Math.max(width, Math.abs(p[a]), Math.abs(p[b]))
        } else {
          const t = (height - y0) / (y1 - y0)
          width = Math.max(width, Math.abs(p[a] + (p[b] - p[a]) * t))
        }
      }
    }
  }
  return width > 0 ? mm(2 * sx * width) : null
}
async function snapshot(ref) {
  const profiles = JSON.parse(source('shared/bodyProfiles.json', ref))
  const out = {}
  for (const shape of shapes) {
    const [sx, sz] = dimensions[shape], profile = profiles[shape]
    const bytes = source(`assets/models/${shape}.glb`, ref)
    const asset = await decodeShell(Uint8Array.from(bytes).buffer, shape)
    let low = [Infinity, 0], high = [-Infinity, 0], roof = 0
    for (const g of asset) {
      if (g.name !== 'tint' && g.name !== 'roof') continue
      for (let i = 0; i < g.positions.length; i += 3) {
        const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2]
        if (g.name === 'roof') roof = Math.max(roof, y)
        else if (Math.abs(x) < 0.022 && z > profile.crown - 0.001) {
          if (y < low[0]) low = [y, z]
          if (y > high[0]) high = [y, z]
        }
      }
    }
    if (!Number.isFinite(low[0]) || !Number.isFinite(high[0]) || low[0] >= high[0]) throw Error('Missing centre pane for ' + shape)
    const h = high[0] - low[0], z = (low[1] - high[1]) * sz
    out[shape] = {
      roofMm: mm(roof),
      wheelbaseMm: mm(2.68 * sz),
      clearFrontLowerMm: mm(low[0]),
      clearFrontUpperMm: mm(high[0]),
      clearFrontHeightMm: mm(h),
      clearLowerZRelativeFrontAxleMm: mm((low[1] - 1.34) * sz),
      clearCentreRakeDegrees: Number((Math.atan2(h, z) * 180 / Math.PI).toFixed(1)),
      greenhouseWidthsMm: Object.fromEntries([1300, 1400, 1500].map(y => [y, y / 1000 > roof ? null : sectionWidth(asset, y / 1000, sx)])),
    }
  }
  return out
}
console.log(JSON.stringify({ ...(base ? { base, before: await snapshot(base) } : {}), after: await snapshot() }, null, 2))
