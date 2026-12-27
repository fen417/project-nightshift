// Render the production engine graph in Chromium and return measurements only.
export async function measurePowertrains() {
  const [{ Mixer }, { Motor }, { stock, tune, models }, { settings }] = await Promise.all([
    import('/src/audio/mixer.ts'),
    import('/src/audio/engine.ts'),
    import('/shared/catalog.ts'),
    import('/src/settings.ts'),
  ])
  const original = window.AudioContext
  const previous = { ...settings }
  const sr = 48000,
    len = 3.8
  window.AudioContext = function () {
    return new OfflineAudioContext(4, Math.ceil(sr * len), sr)
  }
  Object.assign(settings, { engine: 0.65, world: 0, police: 0, ui: 0, music: 0 })
  function rms(data, start, end) {
    let sum = 0
    const first = Math.floor(sr * start),
      last = Math.floor(sr * end)
    for (let i = first; i < last; i++) sum += data[i] ** 2
    return Math.sqrt(sum / (last - first))
  }
  function spectrum(data, start) {
    // FFT of the post-fader waveform; remove level before comparing the
    // 1/2-octave bins. Merely changing volume cannot pass the identity check.
    const n = 4096,
      edge = [40, 64, 90, 128, 180, 256, 360, 512, 720, 1024, 1440, 2048, 2880, 4096, 5760]
    const bands = Array(edge.length - 1).fill(0)
    for (const offset of [0, 4096]) {
      const re = new Float64Array(n),
        im = new Float64Array(n),
        at = Math.floor(sr * start) + offset
      for (let i = 0, j = 0; i < n; i++) {
        re[j] = data[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
        let bit = n >> 1
        while (j & bit) {
          j ^= bit
          bit >>= 1
        }
        j ^= bit
      }
      for (let m = 2; m <= n; m *= 2)
        for (let base = 0; base < n; base += m)
          for (let k = 0; k < m / 2; k++) {
            const j = base + k,
              l = j + m / 2,
              theta = (-2 * Math.PI * k) / m,
              cs = Math.cos(theta),
              sn = Math.sin(theta)
            const x = re[l] * cs - im[l] * sn,
              y = re[l] * sn + im[l] * cs
            re[l] = re[j] - x
            im[l] = im[j] - y
            re[j] += x
            im[j] += y
          }
      for (let b = 0; b < bands.length; b++)
        for (let i = Math.ceil((edge[b] * n) / sr); i < (edge[b + 1] * n) / sr; i++)
          bands[b] += re[i] ** 2 + im[i] ** 2
    }
    const total = bands.reduce((a, b) => a + b, 0)
    return bands.map((v) => 10 * Math.log10(Math.max(0.00003, v / total)))
  }
  async function render(id, modifications = false) {
    const s = new Mixer(),
      m = new Motor(s),
      ctx = s.ctx,
      build = stock(id)
    // Let asynchronous decoding finish before the offline clock starts.
    // A failed download should not silently measure the fallback instead.
    const deadline = performance.now() + 12000
    if (modifications) m.spool.prepare()
    while (!m.prepare(models[id].shape) || !m.linkage.length || (modifications && !m.spool.loop)) {
      if (performance.now() > deadline) throw Error('Missing motor audio for ' + models[id].shape)
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    if (modifications) {
      build.mods.turbo = 2
      build.mods.exhaust = 2
      build.mods.intake = 2
    }
    const car = {
      build,
      spec: tune(build),
      speed: 26,
      groundSpeed: 26,
      gear: 3,
      rpm: 4050,
      lateral: 0,
      looseSurface: 0,
      loads: [0, 0, 0, 0],
      slip: 0,
      gearbox: {},
      braking: false,
      impact: 0,
      nitroLevel: 0,
    }
    m.seek(car)
    const channel = ctx.createChannelMerger(4),
      left = ctx.createChannelSplitter(2)
    s.output.disconnect()
    s.output.connect(left)
    left.connect(channel, 0, 0)
    const click = ctx.createGain(),
      lim = ctx.createGain()
    click.connect(channel, 0, 1)
    lim.connect(channel, 0, 2)
    channel.connect(ctx.destination)
    let where
    // Also monitor the exact triggered voices as a sidechain, leaving their
    // original envelopes, destination and relative levels unchanged.
    const originalClip = s.clip.bind(s),
      originalNote = s.note.bind(s),
      originalHit = s.hit.bind(s)
    const tapped = (bus) => {
      if (!where) return bus
      const tap = ctx.createGain()
      tap.connect(bus)
      tap.connect(where)
      return tap
    }
    s.clip = (bus, ...args) => originalClip(tapped(bus), ...args)
    s.note = (bus, ...args) => originalNote(tapped(bus), ...args)
    s.hit = (bus, ...args) => originalHit(tapped(bus), ...args)
    const tick = (gas, cabin = false) => m.update(car, gas, cabin, 0, 0, 0, 0, false)
    tick(0.18)
    const stages = [
      [0.5, () => tick(0.87)],
      [
        1.14,
        () => {
          where = click
          car.gear = 4
          car.gearbox.shifting = 0.14
          tick(0.87)
          where = undefined
        },
      ],
      [
        1.31,
        () => {
          car.gearbox.shifting = 0
          tick(0.87)
        },
      ],
      [
        1.67,
        () => {
          where = lim
          tick(0.02)
          where = undefined
        },
      ],
      [2.13, () => tick(0.87, true)],
      [2.83, () => tick(0.87, false)],
      [
        3.36,
        () => {
          settings.engine = 0
          s.levels()
        },
      ],
    ]
    const waits = stages.map(([t, fn]) =>
      ctx.suspend(t).then(() => {
        fn()
        return ctx.resume()
      }),
    )
    const out = await ctx.startRendering()
    await Promise.all(waits)
    settings.engine = 0.65
    const signal = out.getChannelData(0)
    let peak = 0
    for (const v of signal) peak = Math.max(peak, Math.abs(v))
    return {
      name: car.spec.name,
      fft: spectrum(signal, 0.88),
      cruise: rms(signal, 0.26, 0.47),
      pull: rms(signal, 0.83, 1.08),
      shift: rms(out.getChannelData(1), 1.14, 1.34),
      lift: rms(out.getChannelData(2), 1.68, 2.11),
      cabin: rms(signal, 2.54, 2.78),
      exterior: rms(signal, 3.08, 3.33),
      mute: rms(signal, 3.68, 3.78),
      peak,
    }
  }
  try {
    const fleet = []
    for (let id = 0; id < models.length; id++) fleet.push(await render(id))
    const repeat = await render(0),
      upgraded = await render(0, true)
    const d = (a, b) => Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0) / a.length)
    let nearest = { db: Infinity, cars: [] }
    for (let i = 0; i < fleet.length; i++)
      for (let j = 0; j < i; j++) {
        const db = d(fleet[i].fft, fleet[j].fft)
        if (db < nearest.db) nearest = { db, cars: [fleet[i].name, fleet[j].name] }
      }
    return {
      rows: fleet.map(({ fft, ...v }) => v),
      nearest,
      repeatDb: d(repeat.fft, fleet[0].fft),
      upgradeLift: upgraded.lift,
    }
  } finally {
    Object.assign(settings, previous)
    window.AudioContext = original
  }
}
