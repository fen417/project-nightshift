// The server parks the race clock separately. Never acknowledge a timer in lieu
// of a draw: only absent optional assets may degrade to the installed geometry.
export type WarmStage = 'cars' | 'materials' | 'peers'
export const nextPaint = () =>
  new Promise<void>((resolve) => {
    // Background tabs often suspend rAF. Let cancellation/deadlines progress there.
    const done = () => {
      cancelAnimationFrame(id)
      clearTimeout(timer)
      resolve()
    }
    const id = requestAnimationFrame(done)
    const timer = window.setTimeout(done, 120)
  })
export const paintOverlay = async () => {
  await nextPaint()
  await nextPaint()
}
export interface GridWarmup {
  current(): boolean
  models(): { total: number; pending: number }
  fallback(): void
  draw(): boolean
  /** Optional nearby detail and surface worker. Missing optional data never aborts a valid grid. */
  settled?(): boolean
  stage(phase: WarmStage, done?: number, total?: number): void
  next(): Promise<void>
  now(): number
}
export async function warmGrid(w: GridWarmup, assetMs = 10_000, shaderMs = 24_000, settleMs = 4_500) {
  const start = w.now()
  for (;;) {
    if (!w.current()) return false
    const { total, pending } = w.models()
    w.stage('cars', total - pending, total)
    if (!pending) break
    if (w.now() - start >= assetMs) {
      w.fallback()
      break
    }
    await w.next()
  }
  w.stage('materials')
  await w.next() // paint the next status before the first real (possibly expensive) draw
  const graphics = w.now()
  let firstReady: number | undefined
  let consecutive = 0
  // A successful shader link is not a steady rendered frame. Allow several
  // actual paints, while the start clock is still parked, for the GPU upload
  // queue and active detail variants to catch up. Streaks break when a newly
  // attached mesh starts compiling. Slow optional uploads cannot deadlock a room.
  do {
    if (!w.current()) return false
    const ready = w.draw(), now = w.now()
    if (ready) {
      firstReady ??= now
      consecutive++
      if (consecutive >= 3 &&
          (!w.settled || w.settled() || now - firstReady >= settleMs || now - graphics >= shaderMs)) return true
    } else consecutive = 0
    if (now - graphics >= shaderMs && (!ready || consecutive < 3 && now - graphics >= shaderMs + 1500)) break
    await w.next()
  } while (true)
  throw Error('Графика стартовой решётки не успела загрузиться. Снизьте качество и войдите снова.')
}
