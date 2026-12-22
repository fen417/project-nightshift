// This function runs inside an isolated Playwright page. Car motion follows
// each existing road spline. Teleports between roads are timed separately.
export async function routeSurvey({ laps, speed, warmup }) {
  const { view, session } = window.nightTest
  const { Weather, roads, perf } = window.graphicSurvey
  const c = session.player
  const gl = view.engine._gl
  const next = () => new Promise(requestAnimationFrame)
  const fmt = (v) => +v.toFixed(2)
  const heap = () => (performance.memory ? fmt(performance.memory.usedJSHeapSize / 1048576) : null)
  const mean = (values, n = values.length, start = 0) => {
    let total = 0
    for (let i = 0; i < n; i++) total += values[start + i]
    return total / n
  }
  const summary = (a) => {
    a.sort((x, y) => x - y)
    const n = a.length,
      tail = Math.ceil(n * 0.01),
      ms = mean(a)
    return {
      frames: n,
      meanFps: fmt(1000 / ms),
      onePercentLowFps: fmt(1000 / mean(a, tail, n - tail)),
      meanMs: fmt(ms),
      p95Ms: fmt(a[Math.ceil(n * 0.95) - 1]),
      p99Ms: fmt(a[Math.ceil(n * 0.99) - 1]),
      maxMs: fmt(a[n - 1]),
      over33ms: a.filter((dt) => dt > 33.34).length,
      over50ms: a.filter((dt) => dt > 50).length,
    }
  }
  const counters = () => {
    const r = view.stream.stats()
    return {
      heapMB: heap(),
      geometryBytes: r.geometryBytes,
      resident: r.resident,
      meshes: view.scene.meshes.length,
      textures: view.scene.textures.length,
      materials: view.scene.materials.length,
      programs: Object.keys(view.engine._compiledEffects).length,
    }
  }
  const runs = []
  const durationStart = performance.now()
  const original = view.render
  // Feed spray and camera FOV the requested velocity only at render time.
  // Traffic and police continue to tick. The session's drivetrain and inputs are untouched.
  view.render = function (...args) {
    const actual = c.speed
    c.speed = speed / 3.6
    try {
      return original.apply(view, args)
    } finally {
      c.speed = actual
    }
  }
  try {
    for (let lap = 0; lap < laps; lap++) {
      const data = [],
        intervals = [],
        cold = []
      let sumDraw = 0,
        sumTri = 0,
        maxDraw = 0,
        maxTri = 0,
        peakHeap = 0,
        maxBytes = 0
      let gpuMs = 0,
        gpuSamples = 0
      const begin = counters()
      for (const [ri, r] of roads.entries()) {
        session.weather = new Weather(ri % 5)
        const path = []
        let s = 0,
          draw = 0,
          tri = 0,
          upload = 0,
          queued = 0
        let then = await next()
        c.reset(r.at(0))
        view.snap(c)
        for (let i = 0; i < warmup; i++) {
          const t = await next()
          cold.push(t - then)
          then = t
        }
        perf.cpu.length = perf.gpu.length = 0
        while (s < r.length) {
          const now = await next(),
            dt = now - then
          then = now
          if (dt <= 0) continue
          s += (speed * dt) / 3600
          c.reset(r.at(Math.min(s, r.length)))
          path.push(dt)
          intervals.push(dt)
          const n = view.engine._drawCalls.current,
            t = Math.round(view.scene.getActiveIndices() / 3)
          sumDraw += n
          sumTri += t
          draw = Math.max(draw, n)
          tri = Math.max(tri, t)
          if (path.length % 8 === 1) {
            const state = view.stream.stats()
            upload = Math.max(upload, state.lastUploadMs)
            queued = Math.max(queued, state.queued)
            maxBytes = Math.max(maxBytes, state.geometryBytes)
            peakHeap = Math.max(peakHeap, heap() || 0)
          }
        }
        if (window.nightTest.state !== 'driving' || gl.getError() !== gl.NO_ERROR || gl.isContextLost())
          throw new Error('Drive interrupted on road ' + ri)
        maxDraw = Math.max(maxDraw, draw)
        maxTri = Math.max(maxTri, tri)
        for (const time of perf.gpu) gpuMs += time
        gpuSamples += perf.gpu.length
        data.push({
          ri,
          distanceM: fmt(r.length),
          weather: session.weather.mode,
          ...summary(path),
          maxDraw: draw,
          maxActiveTriangles: tri,
          peakObservedUploadMs: fmt(upload),
          peakObservedQueue: queued,
          gpuSceneMs: perf.gpu.length ? fmt(mean(perf.gpu)) : null,
          sceneSubmissionMs: perf.cpu.length ? fmt(mean(perf.cpu)) : null,
          ...counters(),
        })
      }
      runs.push({
        lap: lap + 1,
        begin,
        end: counters(),
        ...summary(intervals),
        transitions: summary(cold),
        meanDraw: fmt(sumDraw / intervals.length),
        maxDraw,
        meanActiveTriangles: Math.round(sumTri / intervals.length),
        maxActiveTriangles: maxTri,
        gpuSceneMs: gpuSamples ? fmt(gpuMs / gpuSamples) : null,
        peakObservedHeapMB: peakHeap,
        peakObservedDetailBytes: maxBytes,
        segments: data,
      })
    }
  } finally {
    view.render = original
  }
  return {
    speedKmh: speed,
    metresPerLap: fmt(roads.reduce((sum, road) => sum + road.length, 0)),
    elapsedS: fmt((performance.now() - durationStart) / 1000),
    runs,
  }
}
