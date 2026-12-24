// Real exported vehicle vertex/fragment shaders, deterministic untextured material
// test rig (curved panels, same lights and mesh). No gameplay, audio, GPU FPS claim.
// CHROME_PATH=/tmp/chromium NS_SOFTWARE_GL=1 node --import tsx scripts/qa-coachwork-layers.mjs <baseline checkout> <output>
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
const baseline = process.argv[2]
const output = process.argv[3]
assert.ok(baseline && output, 'Expected baseline checkout and output directory')
const source = async (root) => {
  const { vert, vehicle } = await import(pathToFileURL(resolve(root, 'src/rendering/shaders.ts')).href)
  return { vert, vehicle }
}
const [a, b] = await Promise.all([source(baseline), source('.')])
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    ...(process.env.NS_SOFTWARE_GL
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : []),
  ],
})
await mkdir(output, { recursive: true })
try {
  const page = await browser.newPage()
  const rig = await page.evaluate(
    ({ a, b }) => {
      const chart = [
        ['metallic red', 1, [0.58, 0.065, 0.036], 0],
        ['satin red', 1, [0.58, 0.065, 0.036], 1],
        ['gloss red', 1, [0.58, 0.065, 0.036], 2],
        ['glass', 2, [0.11, 0.2, 0.29], 0],
        ['glass on satin body', 2, [0.11, 0.2, 0.29], 1],
        ['chrome', 8, [0.68, 0.73, 0.8], 0],
        ['carbon', 14, [0.081, 0.11, 0.15], 0],
        ['carbon on satin body', 14, [0.081, 0.11, 0.15], 1],
        ['bronze alloy', 16, [0.67, 0.44, 0.21], 0],
        ['tyre', 19, [0.07, 0.09, 0.13], 0],
        ['opal lamp cover', 24, [0.72, 0.78, 0.83], 0],
        ['ruby lamp cover', 25, [0.62, 0.032, 0.061], 0],
        ['headlight emitter', 3, [0.63, 0.86, 1], 0],
        ['brake emitter', 4, [1, 0.035, 0.055], 0],
        ['paint black', 1, [0.028, 0.036, 0.051], 0],
        ['paint blue', 1, [0.04, 0.19, 0.63], 2],
      ]
      const modes = [
        { name: 'low-dry', quality: 0, wet: 0, indoor: 1 },
        { name: 'medium-dry', quality: 1, wet: 0, indoor: 1 },
        { name: 'high-dry', quality: 2, wet: 0, indoor: 0 },
        { name: 'high-wet', quality: 2, wet: 1, indoor: 0 },
        { name: 'ultra-garage', quality: 3, wet: 0, indoor: 1 },
      ]
      const grid = 4,
        side = 104,
        width = grid * side
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = width
      const gl = canvas.getContext('webgl2', {
        preserveDrawingBuffer: true,
        antialias: false,
        premultipliedAlpha: false,
      })
      if (!gl) throw Error('WebGL2 unavailable')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.clearColor(0.024, 0.029, 0.044, 1)
      // All materials use precisely the same convex shape, inputs, vertex normals,
      // three interleaved paint/lamp/etc tags and world positions. No game assets.
      const geometry = (tag, rgb) => {
        const arrays = []
        const sample = (i, j) => {
          const lat = (Math.PI * i) / 28,
            lon = (2 * Math.PI * j) / 48
          const n = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)]
          const p = n.map((v) => v * 0.34)
          p[1] += tag === 19 || tag === 16 ? 0 : 0.9
          return [...p, ...n, ...rgb, tag, j / 48, i / 28]
        }
        for (let i = 0; i < 28; i++)
          for (let j = 0; j < 48; j++)
            arrays.push(
              ...sample(i, j),
              ...sample(i + 1, j),
              ...sample(i, j + 1),
              ...sample(i, j + 1),
              ...sample(i + 1, j),
              ...sample(i + 1, j + 1),
            )
        return new Float32Array(arrays)
      }
      const mesh = chart.map(([_, tag, rgb]) => {
        const data = geometry(tag, rgb)
        return { tag, data }
      })
      const ident = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
      const tex = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([59, 46, 35, 40]),
      )
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      // Synthetic deterministic input to the same street-light uniform: no
      // assertion that this rig represents a particular street or hardware.
      const lamps = new Float32Array(72)
      lamps.set([1.3, 2.1, 1.7, 0.8, 1, 0, 0, 0.085, 0.96, 0.72, 0.44, 0.73], 0)
      lamps.set([-1.9, 2.7, 0.46, 0.8, 0, 0, 1, 0.099, 0.31, 0.58, 0.96, 0.61], 12)
      const create = ({ vert, vehicle }) => {
        const compile = (stage, source) => {
          const shader = gl.createShader(stage)
          gl.shaderSource(shader, source)
          gl.compileShader(shader)
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
          return shader
        }
        const start = performance.now(),
          program = gl.createProgram()
        const vs = compile(
          gl.VERTEX_SHADER,
          '#version 300 es\n#define VEHICLE\n' +
            vert
              .replace(/\battribute\b/g, 'in')
              .replace(/\bvarying\b/g, 'out')
              .replace(/\btexture2D\b/g, 'texture'),
        )
        const fs = compile(
          gl.FRAGMENT_SHADER,
          '#version 300 es\nout highp vec4 plotColor;\n' +
            vehicle
              .replace(/\bvarying\b/g, 'in')
              .replace(/\btexture2D\b/g, 'texture')
              .replace(/\bgl_FragColor\b/g, 'plotColor'),
        )
        gl.attachShader(program, vs)
        gl.attachShader(program, fs)
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
        gl.deleteShader(vs)
        gl.deleteShader(fs)
        const compileMs = performance.now() - start
        const buffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.useProgram(program)
        const attr = (name, n, offset) => {
          const i = gl.getAttribLocation(program, name)
          if (i >= 0) {
            gl.enableVertexAttribArray(i)
            gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, offset * 4)
          }
        }
        attr('position', 3, 0)
        attr('normal', 3, 3)
        attr('color', 4, 6)
        attr('uv', 2, 10)
        const location = (name) => gl.getUniformLocation(program, name)
        const f = (name, ...values) =>
          gl[['', 'uniform1f', 'uniform2f', 'uniform3f', 'uniform4f'][values.length]](
            location(name),
            ...values,
          )
        const mat = (name, m) => gl.uniformMatrix4fv(location(name), false, m)
        const uniforms = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, i) =>
          gl.getActiveUniform(program, i),
        )
          .map((x) => [x.name, x.type, x.size])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
        f('eye', 0.0, 1.27, 3.8)
        f('fillLight', 0.19, 0.23, 0.28)
        f('airGlow', 0.085, 0.118, 0.16)
        f('signals', 0.42, 0.32, 0, 0)
        f('streetLook', 1, 1, 1, 0)
        f('roadResidue', -1, 0, -1, -1)
        f('probeCells', 0)
        f('bayProbeOn', 0)
        f('areaPractical', 0.11, 0.08, 0.18, 1)
        f('damage', 0, 0, 0, 0)
        f('unitPaint', 0, 0, 0, 0)
        f('mirrorCut', 0, 0, 0, 0)
        gl.uniform4fv(location('lightBars[0]'), lamps)
        return { program, buffer, compileMs, uniforms, f, mat }
      }
      const draw = (p, mode) => {
        gl.useProgram(p.program)
        gl.bindBuffer(gl.ARRAY_BUFFER, p.buffer)
        p.f('indoor', mode.indoor)
        p.f('climate', mode.wet, mode.wet, 0, 0)
        p.f('detailBlend', 1, 0, mode.quality, 0)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        for (const [i, row] of chart.entries()) {
          const { tag, data } = mesh[i],
            high = tag === 19 || tag === 16 ? 0 : 0.9
          const m = ident.slice()
          m[13] = 0.9 - high
          p.mat('world', m)
          // Camera always faces the convex test patch. World-position offset
          // and local wheel coordinates retained for the actual shader.
          const vp = ident.slice()
          vp[0] = vp[5] = 2.6
          vp[10] = -0.5
          vp[13] = -2.6 * high
          p.mat('worldViewProjection', vp)
          p.f('finish', row[3])
          gl.viewport((i % grid) * side, (grid - 1 - Math.floor(i / grid)) * side, side, side)
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW)
          gl.drawArrays(gl.TRIANGLES, 0, data.length / 12)
        }
      }
      const run = (src) => {
        const p = create(src),
          scenes = {}
        for (const mode of modes) {
          draw(p, mode)
          gl.finish() // compile/first submission not counted in warm batch
          const ms = performance.now()
          for (let i = 0; i < 2; i++) draw(p, mode)
          gl.finish()
          const batchMs = performance.now() - ms
          const pixels = new Uint8Array(width * width * 4)
          gl.readPixels(0, 0, width, width, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          const colors = chart.map((row, i) => {
            const samples = [],
              rgb = [0, 0, 0]
            for (let y = 18; y < 86; y++)
              for (let x = 18; x < 86; x++) {
                if ((x - 51.5) ** 2 + (y - 51.5) ** 2 > 31 ** 2) continue
                const k =
                  4 * ((grid - 1 - Math.floor(i / grid)) * side * width + (i % grid) * side + y * width + x)
                const [r, g, b] = pixels.slice(k, k + 3)
                rgb[0] += r
                rgb[1] += g
                rgb[2] += b
                samples.push(0.2126 * r + 0.7152 * g + 0.0722 * b)
              }
            samples.sort((a, b) => a - b)
            return {
              name: row[0],
              rgb: rgb.map((v) => +(v / samples.length).toFixed(2)),
              p10: +samples[Math.floor(samples.length * 0.1)].toFixed(2),
              p90: +samples[Math.floor(samples.length * 0.9)].toFixed(2),
              pixels: samples.length,
            }
          })
          // Tiny interior crops naturally give exact low/medium parity; comparing
          // full render output includes all specular branches, silhouettes and seams.
          scenes[mode.name] = { batchMs, colors, png: canvas.toDataURL('image/png'), err: gl.getError() }
        }
        gl.deleteBuffer(p.buffer)
        gl.deleteProgram(p.program)
        return { compileMs: p.compileMs, uniforms: p.uniforms, scenes }
      }
      const old = run(a),
        current = run(b)
      return { renderer, meshTriangles: 16 * 28 * 48 * 2, drawCalls: 16, old, current }
    },
    { a, b },
  )
  assert.deepEqual(
    rig.old.uniforms,
    rig.current.uniforms,
    'additional uniform/sampler or removed original interface',
  )
  for (const mode of ['low-dry', 'medium-dry'])
    assert.equal(rig.old.scenes[mode].png, rig.current.scenes[mode].png, mode + ' changed')
  for (const [name, scene] of Object.entries(rig.current.scenes)) {
    assert.equal(scene.err, 0, name)
    if (name.startsWith('high') || name.startsWith('ultra')) {
      if (process.env.NS_EXPECT_IDENTICAL === '1') assert.equal(scene.png, rig.old.scenes[name].png, name + ' civilian material changed')
      else assert.notEqual(scene.png, rig.old.scenes[name].png, name + ' not visibly changed')
      assert.deepEqual(scene.colors[3].rgb, scene.colors[4].rgb, 'paint coating leaked into glass')
      assert.deepEqual(scene.colors[6].rgb, scene.colors[7].rgb, 'paint coating leaked into carbon')
      assert.ok(scene.colors[0].rgb[0] > scene.colors[0].rgb[2] * 1.25, 'red metallic lost pigment')
      assert.ok(scene.colors[15].rgb[2] > scene.colors[15].rgb[0] * 1.25, 'blue gloss lost pigment')
      assert.ok(
        scene.colors[5].p90 > scene.colors[9].p90,
        'chrome should reflect more than vulcanised rubber',
      )
      assert.notDeepEqual(scene.colors[1].rgb, scene.colors[2].rgb, 'satin and gloss indistinguishable')
    }
    // Braking/turning/headlight controls retain existing emission response
    // in the identical dry booth rig (use High+ / material only).
  }
  for (const [label, version] of [
    ['before', rig.old],
    ['after', rig.current],
  ])
    for (const [mode, scene] of Object.entries(version.scenes)) {
      assert.equal(scene.err, 0)
      await writeFile(
        join(output, label + '-' + mode + '.png'),
        Buffer.from(scene.png.split(',')[1], 'base64'),
      )
      delete scene.png
    }
  await writeFile(join(output, 'swatch-manifest.json'), JSON.stringify(rig, null, 2))
  console.log(
    JSON.stringify({
      renderer: rig.renderer,
      meshTriangles: rig.meshTriangles,
      drawCalls: rig.drawCalls,
      totals: Object.fromEntries(
        Object.entries(rig.current.scenes).map(([k, v]) => [
          k,
          { before: rig.old.scenes[k].batchMs, after: v.batchMs },
        ]),
      ),
    }),
  )
} finally {
  await browser.close()
}
