/** Read-only, 2-D broad phase. Each registration pre-expands its interest bounds.
 * The stable camera query reads exactly one cell. No global walk on a camera cut. */
export class FootprintGrid<T> {
  private rows = new Map<number, Map<number, T[]>>()
  private empty: readonly T[] = []
  constructor(readonly cellSize: number) {}
  insert(item: T, x0: number, z0: number, x1: number, z1: number) {
    for (let x = Math.floor(x0 / this.cellSize); x <= Math.floor(x1 / this.cellSize); x++) {
      let row = this.rows.get(x)
      if (!row) this.rows.set(x, (row = new Map()))
      for (let z = Math.floor(z0 / this.cellSize); z <= Math.floor(z1 / this.cellSize); z++) {
        const bucket = row.get(z)
        if (bucket) bucket.push(item)
        else row.set(z, [item])
      }
    }
  }
  at(x: number, z: number): readonly T[] {
    return this.rows.get(Math.floor(x / this.cellSize))?.get(Math.floor(z / this.cellSize)) ?? this.empty
  }
}

export interface StaticSpan {
  x0: number
  z0: number
  x1: number
  z1: number
  reach?: number
  pad: number
  enable: (on: boolean) => void
}
export class StaticVisibility {
  private grid = new FootprintGrid<StaticSpan>(128)
  private active = new Set<StaticSpan>()
  private next = new Set<StaticSpan>()
  private all: StaticSpan[] = []
  private x = Infinity
  private z = Infinity
  private range = -1
  candidates = 0
  constructor(private maxRange: number) {}
  add(s: StaticSpan) {
    const r = (s.reach ?? this.maxRange + s.pad) + 8
    this.grid.insert(s, s.x0 - r, s.z0 - r, s.x1 + r, s.z1 + r)
    this.all.push(s)
    s.enable(false)
  }
  /** View.use re-enables every exterior on leaving the garage; synchronize once, not per frame. */
  reset() {
    for (const s of this.all) s.enable(false)
    this.active.clear()
    this.x = Infinity
  }
  update(x: number, z: number, range: number) {
    if (range === this.range && (x - this.x) ** 2 + (z - this.z) ** 2 < 9) return
    this.x = x
    this.z = z
    this.range = range
    const nearby = this.grid.at(x, z)
    this.candidates = nearby.length
    this.next.clear()
    for (const s of nearby) {
      const dx = Math.max(0, s.x0 - x, x - s.x1),
        dz = Math.max(0, s.z0 - z, z - s.z1)
      const was = this.active.has(s)
      const r = (s.reach ?? range + s.pad) + (was ? 7 : 0)
      if (dx * dx + dz * dz < r * r) {
        this.next.add(s)
        if (!was) s.enable(true)
      }
    }
    for (const s of this.active) if (!this.next.has(s)) s.enable(false)
    const old = this.active
    this.active = this.next
    this.next = old
  }
  get activeCount() {
    return this.active.size
  }
}
