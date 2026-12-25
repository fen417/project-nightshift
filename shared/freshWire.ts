// Never build a JS FIFO of expired world states. A full native/WS send queue
// keeps at most its already-admitted data and one replaceable, bounded-age slot.
export class LatestSend<T> {
  private pending?: { value: T; until: number }
  private timer?: ReturnType<typeof setTimeout>
  constructor(
    private buffered: () => number,
    private write: (v: T) => void,
    private limit = 512,
    private now = () => performance.now(),
    private scheduled = true,
  ) {}
  offer(value: T) {
    this.pending = { value, until: this.now() + 160 }
    this.flush()
  }
  flush() {
    if (!this.pending) return
    if (this.now() > this.pending.until) {
      this.clear()
      return
    }
    if (this.buffered() <= this.limit) {
      const value = this.pending.value
      this.clear()
      this.write(value)
    } else if (this.scheduled && !this.timer)
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.flush()
      }, 20)
  }
  clear() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.pending = undefined
  }
}
export class FramePriority {
  private loaded = ''
  private beat = -Infinity
  private running = false
  private duelLeg = 0
  classify(
    f: { loading?: boolean; loaded?: number; required?: number; duel?: {phase:number}; states?: { done: boolean }[] },
    now = performance.now(),
    buffered = 0,
  ) {
    if (f.loading) {
      const key = f.loaded + '/' + f.required
      if (key === this.loaded && (now - this.beat < 1000 || buffered > 512)) return 'skip'
      this.loaded = key
      this.beat = now
      return 'control'
    }
    if(f.duel && f.duel.phase>this.duelLeg){this.duelLeg=f.duel.phase;this.running=true;return 'control'}
    if (!this.running) {
      this.running = true
      return 'control'
    }
    // A final impact may happen on the finish tick. Keep the last cumulative
    // damage snapshot in order with the podium on both transports.
    if (f.states?.length && f.states.every(s=>s.done)) return 'control'
    return 'fresh'
  }
}
