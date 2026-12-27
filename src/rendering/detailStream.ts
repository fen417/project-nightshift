import { FootprintGrid } from './spatialVisibility'
import type { Batch } from './geometry'

/** A world-space additive surface, not a collider, mode trigger or landmark silhouette. */
export interface DetailRecipe {
  id: string
  x: number
  z: number
  /** Bounding radius enclosing all emitted opaque and glowing geometry. */
  radius: number
  minTier: 1 | 2 | 3
  /** Visibility distance from the edge of that bound, metres. */
  reach: number
  build: (solid: Batch, glow: Batch) => void
}
export interface DetailResource {
  /** Static packed position/normal/color/uv/index buffers; excludes engine/driver overhead. */
  bytes: number
  triangles: number
  show: (on: boolean) => void
  dispose: () => void
}
export const worldBudgets = [
  { range: 142, detailReach: 0, groups: 0, bytes: 0 },
  { range: 193, detailReach: 185, groups: 32, bytes: 12 * 1048576 },
  { range: 266, detailReach: 220, groups: 60, bytes: 28 * 1048576 },
  // Dense Lumen crossings can have 144 in-range groups using <13 MiB.
  // Leave room for the next block while keeping the hard allocation cap.
  { range: 365, detailReach: 278, groups: 160, bytes: 64 * 1048576 },
] as const

interface Entry {
  source: DetailRecipe
  dist: number
  wanted: boolean
  visible: boolean
  value?: DetailResource
}
/** One area upload per frame, nearest first. Residency additionally has a byte ceiling;
 * retained CPU copies inside Babylon are NOT reported as measured VRAM. */
export class DetailStream {
  private grid = new FootprintGrid<Entry>(128)
  private ids = new Set<string>()
  private live = new Set<Entry>()
  private wanted = new Set<Entry>()
  private queue: Entry[] = []
  private q = -1
  private x = Infinity
  private z = Infinity
  private at = -Infinity
  private totalBytes = 0
  private totalTris = 0
  private retired: DetailResource[] = []
  private retiredBytes = 0
  private drain(limit: number, count: number) {
    while (this.retired.length && (count-- > 0 || this.retiredBytes > limit)) {
      const r = this.retired.pop()!
      this.retiredBytes -= r.bytes
      r.dispose()
    }
  }
  private lastBuild = 0
  private rejected = new Set<Entry>()
  private skipped = 0
  private avoidedBytes = 0
  private peakBuild = 0
  private lastBytes = 0
  constructor(
    private upload: (r: DetailRecipe, reach: number) => DetailResource,
    private prepare?: (r: DetailRecipe) => boolean,
    private estimate?: (r: DetailRecipe) => number | undefined,
    private retainPending?: (recipes: readonly DetailRecipe[]) => void,
  ) {}
  // Decide the entire eviction set before touching the live scene. A large
  // incoming sector may fit only after removing a closer one; keep every
  // existing visible group in that case, rather than making holes piecemeal.
  private evictionPlan(entry: Entry, bytes: number, ceiling: number) {
    if (bytes > ceiling) return undefined
    let remaining = this.totalBytes + bytes - ceiling
    const evict: Entry[] = []
    if (remaining > 0) {
      const farther = [...this.live].filter(e => e.dist > entry.dist).sort((a, b) => b.dist - a.dist)
      for (const e of farther) {
        evict.push(e)
        remaining -= e.value!.bytes
        if (remaining <= 0) break
      }
    }
    return remaining <= 0 ? evict : undefined
  }
  register(r: DetailRecipe) {
    if (this.ids.has(r.id)) throw Error('duplicate district detail ' + r.id)
    if (
      !r.id ||
      ![r.x, r.z, r.radius, r.reach].every(Number.isFinite) ||
      r.radius < 0 ||
      r.reach <= 0 ||
      ![1, 2, 3].includes(r.minTier)
    )
      throw Error('invalid district detail ' + r.id)
    this.ids.add(r.id)
    const e: Entry = { source: r, dist: 0, wanted: false, visible: false }
    const d = r.radius + Math.min(r.reach, worldBudgets[3].detailReach) + 104
    this.grid.insert(e, r.x - d, r.z - d, r.x + d, r.z + d)
  }
  // The existing IDs are enough to locate authored fixtures in optional
  // optics; iteration happens on remaster quality setup, never per frame.
  *matchingIds(prefix: string) {
    for (const id of this.ids) if (id.startsWith(prefix)) yield id
  }
  private free(e: Entry, defer = false) {
    if (!e.value) return
    this.totalBytes -= e.value.bytes
    this.totalTris -= e.value.triangles
    if (defer) {
      // Hide immediately, amortize Babylon disposal over subsequent frames.
      // Count the still-live buffers against the same residency ceiling.
      if (e.visible) e.value.show(false)
      this.retired.push(e.value)
      this.retiredBytes += e.value.bytes
    } else e.value.dispose()
    e.value = undefined
    e.visible = false
    this.live.delete(e)
  }
  clear() {
    this.drain(0, Infinity)
    for (const e of this.live) this.free(e)
    for (const e of this.wanted) e.wanted = false
    this.wanted.clear()
    this.rejected.clear()
    this.queue.length = 0
    this.x = Infinity
    this.at = -Infinity
    this.q = -1
  }
  update(x: number, z: number, quality: number, time = performance.now()) {
    const q = Math.max(0, Math.min(3, Math.round(quality))) as 0 | 1 | 2 | 3
    if (!q) {
      if (this.q !== 0) {
        this.clear()
        this.q = 0
      }
      return
    }
    const budget = worldBudgets[q]
    this.drain(budget.bytes-this.totalBytes, 2)
    // Replan only after real movement, tier changes, or discontinuities (replay/teleport).
    const dx = x - this.x,
      dz = z - this.z,
      moved = dx * dx + dz * dz
    if (q !== this.q || moved >= 16) {
      if (q !== this.q) this.clear()
      const dt = (time - this.at) / 1000
      const travel = Math.sqrt(moved)
      const horizon =
        dt > 0 && dt < 0.8 && travel < 80 && Number.isFinite(travel) && travel > 0
          ? Math.min(48, (travel / dt) * 0.59) / travel
          : 0
      const ax = horizon ? x + dx * horizon : x,
        az = horizon ? z + dz * horizon : z
      this.x = x
      this.z = z
      this.at = time
      this.q = q
      for (const e of this.wanted) e.wanted = false
      this.wanted.clear()
      this.queue.length = 0
      for (const e of this.grid.at(x, z)) {
        const r = e.source
        if (q < r.minTier || this.rejected.has(e)) continue
        const d = Math.max(0, Math.hypot(r.x - x, r.z - z) - r.radius)
        const ahead = Math.max(0, Math.hypot(r.x - ax, r.z - az) - r.radius)
        const reach = Math.min(r.reach, budget.detailReach)
        e.dist = Math.min(d, ahead)
        if (e.dist > reach + (e.value ? 52 : 18)) continue
        // Additions close to the road first, rather than insertion order of remote districts.
        e.wanted = d < reach + (e.visible ? 8 : 0)
        // Reserve the Ultra working set for the real view first. A 48 m
        // prediction may schedule speculative uploads with spare capacity,
        // but cannot evict an in-range frontage when the driver brakes.
        if (q === 3 && !e.wanted) e.dist += budget.detailReach + 8
        this.queue.push(e)
      }
      this.queue.sort(
        (a, b) =>
          a.dist - b.dist || a.source.minTier - b.source.minTier || (a.source.id < b.source.id ? -1 : 1),
      )
      if (this.queue.length > budget.groups) this.queue.length = budget.groups
      for (const e of this.queue) this.wanted.add(e)
      for (const e of this.live) {
        if (!this.wanted.has(e)) {
          this.free(e,true)
          continue
        }
        if (e.visible !== e.wanted) {
          e.visible = e.wanted
          e.value!.show(e.visible)
        }
      }
      let n = 0
      for (const e of this.queue) if (!e.value) this.queue[n++] = e
      this.queue.length = n
      // Teleports, replays and fast travel may leave all three downloads
      // looking at the previous neighbourhood. Release only obsolete
      // pending requests; retain the bounded decoded LRU.
      this.retainPending?.(this.queue.map(e => e.source))
    }
    // Request a bounded window asynchronously; if one sector is in flight, a different
    // already-ready one may upload first. Never rebuild a sector merely because its fetch is pending.
    let ready = -1
    for (let i = 0; i < Math.min(12, this.queue.length); i++) {
      const deliver = !this.prepare || this.prepare(this.queue[i].source)
      if (deliver && ready < 0) ready = i
      if (!this.prepare) break
    }
    const entry = ready < 0 ? undefined : this.queue.splice(ready, 1)[0]
    if (!entry) return
    const known = this.estimate?.(entry.source)
    if (known !== undefined && !this.evictionPlan(entry, known, budget.bytes)) {
      if (known > budget.bytes) this.rejected.add(entry)
      this.skipped++
      this.avoidedBytes += known
      return
    }
    if (known !== undefined) this.drain(budget.bytes-this.totalBytes-known, 0)
    const start = performance.now()
    const resource = this.upload(entry.source, Math.min(entry.source.reach, budget.detailReach))
    this.lastBuild = performance.now() - start
    this.peakBuild = Math.max(this.peakBuild, this.lastBuild)
    this.lastBytes = resource.bytes
    const evict = this.evictionPlan(entry, resource.bytes, budget.bytes)
    if (!evict) {
      resource.dispose()
      if (resource.bytes > budget.bytes) this.rejected.add(entry)
      this.skipped++
      return
    }
    for (const e of evict) this.free(e)
    this.drain(budget.bytes-this.totalBytes-resource.bytes, 0)
    entry.value = resource
    this.live.add(entry)
    this.totalBytes += resource.bytes
    this.totalTris += resource.triangles
    entry.visible = entry.wanted
    resource.show(entry.visible)
  }
  /** Loading-overlay only: drain more than one ready upload, within a small
   * main-thread budget. Driving still performs just one upload per frame. */
  warm(x: number, z: number, quality: number, budgetMs = 7) {
    const started = performance.now()
    for (let i = 0; i < 4; i++) {
      const before = this.queue.length
      this.update(x, z, quality)
      if (!this.queue.length || (i > 0 && this.queue.length >= before) || performance.now() - started >= budgetMs) break
    }
  }
  stats() {
    return {
      recipes: this.ids.size,
      resident: this.live.size,
      visible: [...this.live].filter((e) => e.visible).length,
      queued: this.queue.length,
      geometryBytes: this.totalBytes + this.retiredBytes,
      pendingDisposals: this.retired.length,
      triangles: this.totalTris,
      lastUploadMs: this.lastBuild,
      peakUploadMs: this.peakBuild,
      lastUploadBytes: this.lastBytes,
      skippedAdmissions: this.skipped,
      avoidedUploadBytes: this.avoidedBytes,
    }
  }
}
