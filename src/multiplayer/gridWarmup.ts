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
  stage(phase: WarmStage, done?: number, total?: number): void
  next(): Promise<void>
  now(): number
}
export async function warmGrid(w: GridWarmup, assetMs = 10_000, shaderMs = 24_000) {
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
  do {
    if (!w.current()) return false
    if (w.draw()) return true
    if (w.now() - graphics >= shaderMs) break
    await w.next()
  } while (true)
  throw Error('Графика стартовой решётки не успела загрузиться. Снизьте качество и войдите снова.')
}
