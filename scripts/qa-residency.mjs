// Check resource identities during live profile changes without reading frame pixels.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5275, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
  const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  p.setDefaultTimeout(65000)
  const errors = []
  const log = (m) => {
    if (errors.length < 2) console.error(m)
    errors.push(m)
  }
  p.on('pageerror', (e) => log(e.message))
  p.on('console', (m) => {
    if (
      m.type() === 'error' ||
      /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete|Feedback loop|shader compilation failed/i.test(
        m.text(),
      )
    )
      log(m.text().slice(-450))
  })
  p.on('download', () => log('unexpected download'))
  await p.addInitScript(() =>
    localStorage.setItem('nightshift.settings', JSON.stringify({ quality: 0, adaptive: false, weather: 3 })),
  )
  await p.goto('http://127.0.0.1:5275/?qa')
  await p.click('[data-act="free"]')
  await p.waitForFunction(() => window.nightTest?.state === 'driving')
  const init = await p.evaluate(async () => {
    const { roads } = await import('/shared/roads.ts')
    const { selectGraphics } = await import('/src/graphicsProfile.ts')
    const { settings } = await import('/src/settings.ts')
    const { view: v, session: s } = nightTest
    const draw = () => new Promise(requestAnimationFrame)
    const caps = v.engine.getCaps()
    const c = s.player
    const site = (ri, station) => {
      c.reset(roads[ri].at(station))
      v.snap(c)
    }
    const grade = (q) => {
      selectGraphics(settings, q)
      v.quality()
    }
    const sample = async (n = 48) => {
      for (let i = 0; i < n || (i < 240 && (v.surfaceMaps.worker || !v.lens.ready)); i++) await draw()
      const m = v.surfaceMaps,
        targets = v.scene.customRenderTargets
      const inputs = v.scene.materials.filter((m) =>
        m.getActiveTextures().some((t) => !t || !t.getInternalTexture()),
      )
      return {
        q: settings.quality,
        light: v.groundLight.getSize().width,
        roof: v.cover.getSize().width,
        programs: Object.keys(v.engine._compiledEffects).length,
        hdr: !!v.lens.hdr,
        depth: !!v.lens.passes[0].inputTexture?.depthStencilTexture,
        ...v.lens.streetEffects,
        stone: m.gravel?.getSize().width || 0,
        probes: m.lighting?.getSize().width || 0,
        materials: v.scene.materials.length,
        missing: inputs.map((m) => m.name).slice(0, 6),
        textures: v.scene.textures.length,
        meshes: v.scene.meshes.length,
        targets: targets.map((t) => t.name),
        rear: v.rear.texture.getSize().width,
        mirror: v.mirror.getSize().width,
        quay: v.water.target?.getSize().width || 0,
        candidates: v.frontSet.list.length,
        resident: v.stream.stats().resident,
        ready: v.lens.ready,
        gl: v.engine._gl.getError(),
        state: nightTest.state,
      }
    }
    window.survey = { v, site, grade, sample, draw, caps, native: caps.textureHalfFloatRender }
    site(14, 1325)
    return sample()
  })
  console.log('low', JSON.stringify(init))
  const clean = (s) => {
    assert.ok(s.ready && !s.gl && !s.missing.length, JSON.stringify(s))
    assert.equal(s.state, 'driving')
  }
  const low = (s) => {
    clean(s)
    assert.deepEqual(
      [s.light, s.roof, s.stone, s.probes, s.mirror, s.rear, s.quay, s.resident, s.targets.length],
      [1152, 1664, 0, 0, 4, 4, 0, 0, 0],
    )
  }
  low(init)
  const results = []
  for (const q of [1, 2, 3, 0, 3, 0]) {
    const result = await p.evaluate(async (q) => {
      const { v, grade, sample } = survey
      v.cameraIndex = q === 0 ? 0 : 1
      grade(q)
      const stats = await sample(72)
      const t = v.water.target
      let renders = 0,
        draws = 0,
        candidates = 0
      if (t) {
        const observer = t.onAfterRenderObservable.add(() => {
          renders++
          draws = Math.max(draws, v.engine._drawCalls.current)
          candidates = Math.max(candidates, v.frontSet.list.length)
        })
        await sample(4)
        t.onAfterRenderObservable.remove(observer)
      }
      return { ...stats, renders, draws, waterCandidates: candidates }
    }, q)
    console.log('live', JSON.stringify(result))
    clean(result)
    if (!q) low(result)
    else {
      assert.equal(result.stone, [0, 256, 512, 1024][q])
      assert.equal(result.probes, [0, 48, 96, 192][q])
      assert.ok(result.candidates > 0 && result.candidates < result.meshes)
      assert.ok(result.targets.includes('rear glass'))
      if (q > 1) {
        assert.ok(result.quay > 0 && result.renders && result.waterCandidates > 0)
        assert.ok(result.hdr && result.wetSSR && result.depthContact && result.depth)
      }
    }
    results.push(result)
  }
  const fallback = await p.evaluate(async () => {
    const { caps, grade, sample, native } = survey
    caps.textureHalfFloatRender = false
    try {
      grade(3)
      return await sample()
    } finally {
      caps.textureHalfFloatRender = native
      grade(0)
    }
  })
  console.log('fallback', JSON.stringify(fallback))
  clean(fallback)
  assert.equal(fallback.hdr, false)
  assert.ok(!fallback.wetSSR && !fallback.depthContact)
  const final = await p.evaluate(async () => {
    const { site, grade, sample } = survey
    grade(2)
    grade(3)
    grade(1)
    grade(0)
    site(0, 140)
    return sample(80)
  })
  low(final)
  assert.equal(final.textures, init.textures)
  assert.ok(
    final.materials <= init.materials + 2 && final.meshes <= init.meshes + 5,
    JSON.stringify({ init, final }),
  )
  await p.evaluate(() => survey.grade(3))
  await p.waitForFunction(() => survey.v.lens.ready && !survey.v.surfaceMaps.worker)
  await p.keyboard.press('p')
  await p.waitForFunction(() => nightTest.photo && nightTest.view.lens.ready)
  const photo = await p.evaluate(() => survey.sample(36))
  console.log('photo', JSON.stringify(photo))
  assert.ok(photo.hdr && photo.depth && photo.wetSSR && photo.depthContact && !photo.gl)
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => !nightTest.photo && nightTest.state === 'driving')
  assert.deepEqual(errors, [])
  console.log('residency, worker cancellation, unsupported HDR and photo passed')
} finally {
  await browser?.close()
  await server.close()
}
