import { bakeDirectLight, type DirectLightJob } from './directLightBake'
import { bakeFixtureGrid } from './fixtureGrid'
self.onmessage = ({ data }: MessageEvent<DirectLightJob & { grid: boolean }>) => {
  const tex = bakeDirectLight(data)
  const grid = data.grid ? bakeFixtureGrid(data) : undefined
  self.postMessage({ tex, grid }, { transfer: grid ? [tex.buffer, grid.buffer] : [tex.buffer] })
}
