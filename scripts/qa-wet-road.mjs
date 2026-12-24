// A deterministic isolated WebGL material fixture, not a claim of racing FPS.
// The production vertex and asphalt shaders draw a metric 16 m tarmac ribbon.
// Identical light atlas, lamp mounts, aggregate, synthetic capture and camera
// are used for every variant. No networking/audio/game instantiation.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { asphalt, vert } from '../src/rendering/shaders'
import { wetPavementLibrary } from '../src/rendering/roadSurface'
import { aggregateMap, probeMap } from '../src/rendering/surfaceBake'
import { GroundLight } from '../src/rendering/groundLight'

const out = process.env.NS_WET_OUT
const baseline = process.env.NS_WET_BASE ? JSON.parse(readFileSync(process.env.NS_WET_BASE, 'utf8')) : null
const origin = [-1160, 0, -1372],
  width = 8
const camera = origin.map((v, i) => v + [2.25, 2.65, -7.5][i])
const target = origin.map((v, i) => v + [0, 0.08, 22][i])
const matrix = Matrix.LookAtLH(Vector3.FromArray(camera), Vector3.FromArray(target), Vector3.Up()).multiply(
  Matrix.PerspectiveFovLH(1.05, 1.6, 0.08, 180),
)
const positions = [
  [-width, 0, -10],
  [width, 0, -10],
  [width, 0, 110],
  [-width, 0, 110],
]
const vertices = positions.flatMap((a) => [
  ...a.map((v, i) => v + origin[i]),
  0,
  1,
  0,
  (width * 10) / 255,
  0.32,
  128 / 255,
  0,
  a[0],
  a[2] + 12,
])
const fixture = new GroundLight(1024)
for (const [x, z, y, yaw, length, radius, color] of [
  [-7, 9, 4.2, 0, 3.6, 0.28, 0xffa242],
  [7, 20, 3.4, Math.PI * 0.5, 4.3, 0.2, 0x54c8ff],
  [-7, 36, 5.3, 0, 3.5, 0.42, 0xf76d95],
]) {
  const p = { x: origin[0] + x, z: origin[2] + z, yaw }
  fixture.spot(p, 7.8, 11.5, color, 0.9, 0.0)
  fixture.lamps.add(p, y, length, radius, color)
}
fixture.lamps.update({ x: camera[0], y: camera[1], z: camera[2] + 8 }, true)
const captureSize = 64,
  capture = new Uint8Array(captureSize * captureSize * 4)
for (let j = 0; j < captureSize; j++)
  for (let i = 0; i < captureSize; i++) {
    // A reference capture, not an extra reflection pass or synthetic game screenshot.
    const k = 4 * (j * captureSize + i),
      a = i / captureSize,
      v = j / captureSize
    const sign = (x, r) => Math.max(0, 1 - Math.abs(a - x) / r)
    capture[k] = Math.round(20 + 25 * v + 145 * sign(0.34, 0.065) + 69 * sign(0.72, 0.055))
    capture[k + 1] = Math.round(25 + 35 * v + 88 * sign(0.34, 0.065) + 115 * sign(0.72, 0.055))
    capture[k + 2] = Math.round(37 + 40 * v + 23 * sign(0.34, 0.065) + 175 * sign(0.72, 0.055))
    capture[k + 3] = 255
  }
const pack = (data, w, h) => ({ data: Buffer.from(data).toString('base64'), w, h })
const textures = {
  groundLight: pack(fixture.pixels, fixture.size, fixture.size),
  aggregateTex: pack(aggregateMap(256), 256, 256),
  probeTex: pack(probeMap(48, fixture.lamps.snapshot()), 48, 48 * 8),
  reflection: pack(capture, captureSize, captureSize),
  overhangs: pack(new Uint8Array([0, 0, 0, 255]), 1, 1),
  carShadow: pack(new Uint8Array([0, 0, 0, 255]), 1, 1),
}
const cars = Array.from({ length: 8 }, () => [10000, 10000, 0, 1]).flat()
cars.splice(0, 8, origin[0] + 2.25, origin[2] - 1, 0, 1, origin[0] - 2.4, origin[2] + 15, 0, -1)
const args =
  process.env.NS_SOFTWARE_GL === '1'
    ? [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--disable-dev-shm-usage',
        '--mute-audio',
      ]
    : ['--mute-audio']
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: process.env.CHANNEL || 'chrome' }),
  args,
  headless: true,
})
try {
  const page = await browser.newPage()
  const result = await page.evaluate(
    ({ sources, wetCode, vertices, camera, worldViewProjection, cars, textures, lights, origin }) => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 200
      const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true })
      if (!gl) throw Error('WebGL2 unavailable')
      function compile(type, source) {
        const shader = gl.createShader(type)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
        return shader
      }
      function program(v, f, lite = false) {
        const p = gl.createProgram()
        const prefix = '#version 300 es\n' + (lite ? '#define LITE_STREET\n' : '')
        const vs = compile(
          gl.VERTEX_SHADER,
          prefix +
            v
              .replace(/\battribute\b/g, 'in')
              .replace(/\bvarying\b/g, 'out')
              .replace(/\btexture2D\b/g, 'texture'),
        )
        const fs = compile(
          gl.FRAGMENT_SHADER,
          prefix +
            'out highp vec4 roadColor;\n' +
            f
              .replace(/\bvarying\b/g, 'in')
              .replace(/\btexture2D\b/g, 'texture')
              .replace(/\bgl_FragColor\b/g, 'roadColor'),
        )
        gl.attachShader(p, vs)
        gl.attachShader(p, fs)
        gl.linkProgram(p)
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
        gl.deleteShader(vs)
        gl.deleteShader(fs)
        return p
      }
      const quad = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, quad)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
      const idx = gl.createBuffer()
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)
      const sets = Object.entries(textures).map(([name, { data, w, h }], i) => {
        const t = gl.createTexture()
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          w,
          h,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          Uint8Array.from(atob(data), (s) => s.charCodeAt(0)),
        )
        const aggregate = name === 'aggregateTex'
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          aggregate ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
        )
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, aggregate ? gl.REPEAT : gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, aggregate ? gl.REPEAT : gl.CLAMP_TO_EDGE)
        if (aggregate) gl.generateMipmap(gl.TEXTURE_2D)
        return { name, i, t }
      })
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      const previews = [],
        stats = [],
        pixels = {}
      const median = (a) => [...a].sort((a, b) => a - b)[Math.floor(a.length / 2)]
      const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
      for (const [label, source] of Object.entries(sources))
        for (const grade of [0, 1, 2, 3]) {
          const p = program(source.vert, source.asphalt, grade === 0)
          gl.useProgram(p)
          const loc = (n) => gl.getUniformLocation(p, n)
          const val = (n, x) => gl.uniform1f(loc(n), x)
          const v3 = (n, x) => gl.uniform3fv(loc(n), x)
          const v4 = (n, x) => gl.uniform4fv(loc(n), x)
          const vao = gl.createVertexArray()
          gl.bindVertexArray(vao)
          gl.bindBuffer(gl.ARRAY_BUFFER, quad)
          for (const [n, components, offset] of [
            ['position', 3, 0],
            ['normal', 3, 3],
            ['color', 4, 6],
            ['uv', 2, 10],
          ]) {
            const a = gl.getAttribLocation(p, n)
            if (a < 0) continue
            gl.enableVertexAttribArray(a)
            gl.vertexAttribPointer(a, components, gl.FLOAT, false, 48, offset * 4)
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx)
          for (const { name, i, t } of sets) {
            gl.activeTexture(gl.TEXTURE0 + i)
            gl.bindTexture(gl.TEXTURE_2D, t)
            gl.uniform1i(loc(name), i)
          }
          gl.uniformMatrix4fv(loc('world'), false, I)
          gl.uniformMatrix4fv(loc('worldViewProjection'), false, worldViewProjection)
          v3('eye', camera)
          v3('airGlow', [0.109, 0.126, 0.193])
          v3('fillLight', [0.61, 0.665, 0.805])
          v4('streetLook', grade >= 2 ? [1, 1, 1, 1] : [0, 0, 0, 0])
          v4('areaPractical', grade >= 2 ? [0.65, 0.74, 1, 1] : [0, 0, 0, 0])
          v4('lightBars[0]', lights)
          v4('cars[0]', cars)
          v4('tailActivity', [0, 0, 0, 0])
          v4('driver', cars.slice(0, 4))
          v4('beamMount', [0.61, 0, 1.91, 0.69])
          v4('beamPeerA', cars.slice(4, 8))
          v4('mountPeerA', [0.6, 0, 1.91, 0.69])
          val('time', 12.5)
          val('weatherTier', grade)
          val('airTier', grade)
          val('roadTier', grade)
          val('probeCells', grade ? 48 : 0)
          val('hasAggregate', +!!grade)
          val('mirrors', +!!grade)
          val('wetSSR', +(grade >= 2))
          function draw() {
            gl.viewport(0, 0, canvas.width, canvas.height)
            gl.clearColor(0.025, 0.037, 0.055, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
          }
          for (const [condition, climate] of [
            ['clear', [0, 0, 0, 0.06]],
            ['rain', [0.87, 0.52, 0.14, 0.61]],
            ['storm', [1, 1, 0.42, 0.86]],
          ]) {
            v4('climate', climate)
            for (let i = 0; i < 1; i++) draw()
            gl.finish()
            const times = []
            for (let i = 0; i < 3; i++) {
              const t = performance.now()
              draw()
              gl.finish()
              times.push(performance.now() - t)
            }
            const data = new Uint8Array(canvas.width * canvas.height * 4)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
            const road = []
            let tag = 0,
              strong = 0,
              rgb = 0,
              peak = 0,
              over = 0
            for (let i = 0; i < data.length; i += 4)
              if (data[i + 3]) {
                const lum = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
                road.push(lum)
                rgb += lum
                peak = Math.max(peak, lum)
                tag += +(data[i + 3] < 235 && data[i + 3] >= 193)
                strong += +(data[i + 3] < 213 && data[i + 3] >= 193)
                over += +(data[i] === 255 || data[i + 1] === 255 || data[i + 2] === 255)
              }
            if (road.length < 10000) throw Error('fixture failed to rasterize')
            road.sort((a, b) => a - b)
            const key = grade + '-' + condition
            const before = pixels[key]
            let delta = 0,
              diff = 0
            if (before)
              for (let i = 0; i < data.length; i += 4) {
                const d = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(before[i + k] - data[i + k])))
                delta += d
                diff += +(d > 1)
              }
            else pixels[key] = data
            stats.push({
              label,
              grade,
              condition,
              road: road.length,
              screenTags: tag,
              strongTags: strong,
              luma: +(rgb / road.length).toFixed(5),
              p95: +road[Math.floor(0.95 * road.length)].toFixed(5),
              peak: +peak.toFixed(5),
              saturated: over,
              softwareMs: +median(times).toFixed(2),
              ...(before
                ? { changedOver1: diff, meanMaxByteDelta: +(delta / (data.length / 4)).toFixed(4) }
                : {}),
            })
            if (grade >= 2 && condition !== 'storm')
              previews.push({ label, grade, condition, data: canvas.toDataURL('image/png').split(',')[1] })
          }
          gl.deleteVertexArray(vao)
          gl.deleteProgram(p)
        }

      // Render the actual helper into one pixel per sample, including optics and
      // lamp geometry. These samples are not a second hand-translated JS formula.
      const helper = program(
        'precision highp float;void main(){vec2 q=vec2(float(gl_VertexID&1)*4.-1.,float((gl_VertexID>>1)&1)*4.-1.);gl_Position=vec4(q,0.,1.);}',
        `precision highp float;
      uniform vec4 a,b,c,d;
      uniform float model;
      float sat(float x){return clamp(x,0.,1.);}
      float sq(float x){return x*x;}
      vec2 local(vec4 pose,vec3 p){vec2 delta=p.xz-pose.xy;return vec2(dot(delta,vec2(pose.w,-pose.z)),dot(delta,pose.zw));}
      ${wetCode}
      void main(){
        if(model<.5)gl_FragColor=wetPavement(a.x,a.y,a.z,a.w,b.x,b.y,b.z,b.w,c.x,c.y,c.z,c.w,d.x,d.y);
        else if(model<1.5)gl_FragColor=vec4(wetFresnel(a.x,a.y,a.z,a.w),0.,1.);
        else if(model<2.5)gl_FragColor=vec4(wheelRuts(a.x,a.y,a.z,a.w,b.x),0.,0.,1.);
        else gl_FragColor=vec4(roadHeadlight(vec4(0.,0.,0.,1.),vec4(.6,0.,1.91,.69),a.xyz,normalize(b.xyz),a.w),0.,0.,1.);
      }`,
      )
      gl.useProgram(helper)
      gl.bindVertexArray(null)
      gl.viewport(0, 0, 1, 1)
      const sample = (model, a, b = [0, 0, 0, 0], c = [0, 0, 0, 0], d = [0, 0, 0, 0]) => {
        for (const [key, v] of Object.entries({ a, b, c, d }))
          gl.uniform4fv(gl.getUniformLocation(helper, key), v)
        gl.uniform1f(gl.getUniformLocation(helper, 'model'), model)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const data = new Uint8Array(4)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, data)
        return [...data].map((x) => +(x / 255).toFixed(4))
      }
      const layer = (wet, basin, depth, gutter, ruts, plumbed, drain, paint) =>
        sample(
          0,
          [wet, basin, depth, gutter],
          [ruts, plumbed, 0, 0],
          [drain, 0, paint, 0.65],
          [0.04, 0.5, 0, 0],
        )
      const helpers = {
        dry: layer(0, 0.95, 0, 1, 1, 1, 0, 0),
        covered: layer(0.07, 0.85, 0, 1, 1, 1, 0, 0),
        damp: layer(0.87, 0.54, 0, 0, 0, 1, 0, 0),
        rut: layer(0.87, 0.63, 0, 0, 1, 1, 0, 0),
        gutter: layer(0.87, 0.66, 0, 1, 0, 1, 0, 0),
        basin: layer(0.87, 0.89, 0.87, 0, 0, 1, 0, 0),
        grate: layer(0.87, 0.89, 0.87, 1, 0, 1, 1, 0),
        painted: layer(0.87, 0.89, 0.87, 0, 0, 1, 0, 1),
        facing: sample(1, [1, 0.86, 0.86, 0.16]),
        grazing: sample(1, [0.05, 0.86, 0.86, 0.16]),
        wetFilm: sample(1, [0.05, 0.22, 0.0, 0.65]),
        tread: sample(2, [8 * 0.323 + 0.76, 8, 0, 0.5], [0.03, 0, 0, 0]),
        betweenTreads: sample(2, [8 * 0.323, 8, 0, 0.5], [0.03, 0, 0, 0]),
        frontGlint: sample(3, [0.69, 0, 5, 0.2], [0, 0.6, -3.09, 0]),
        behindLamp: sample(3, [0.69, 0, -2, 0.2], [0, 0.6, 3.91, 0]),
        wrongView: sample(3, [0.69, 0, 5, 0.2], [0, 0.6, 3.09, 0]),
        aboveCutoff: sample(3, [-0.69, 0.599, 10, 0.2], [0, 0.001, -8.09, 0]),
      }
      const error = gl.getError()
      gl.deleteProgram(helper)
      return { renderer, gl: gl.getParameter(gl.VERSION), error, helpers, stats, previews }
    },
    {
      sources: { ...(baseline ? { baseline } : {}), candidate: { asphalt, vert } },
      wetCode: wetPavementLibrary,
      vertices,
      camera,
      worldViewProjection: Array.from(matrix.m),
      cars,
      textures,
      lights: fixture.lamps.data,
      origin,
    },
  )
  if (out) {
    mkdirSync(out, { recursive: true })
    for (const { label, grade, condition, data } of result.previews)
      writeFileSync(join(out, `${label}-${grade}-${condition}.png`), Buffer.from(data, 'base64'))
    writeFileSync(join(out, 'measurements.json'), JSON.stringify({ ...result, previews: undefined }, null, 2))
  }
  console.log(JSON.stringify({ ...result, previews: undefined }, null, 2))
  assert.equal(result.error, 0)
  const h = result.helpers
  assert.deepEqual(h.dry.slice(0, 2), [0, 0])
  assert.equal(h.dry[3], 0)
  assert.ok(h.basin[0] > h.gutter[0] && h.gutter[0] > h.damp[0])
  assert.ok(h.rut[0] > h.damp[0] && h.rut[1] > h.damp[1] && h.rut[2] < h.damp[2])
  assert.ok(h.basin[2] < h.damp[2] && h.basin[3] > h.damp[3] && h.covered[3] < h.damp[3])
  assert.ok(h.grate[1] < h.basin[1] && h.painted[1] < h.basin[1])
  assert.ok(h.grazing[1] > h.facing[1] && h.grazing[1] > h.wetFilm[1] && h.grazing[1] <= 0.76)
  assert.ok(h.tread[0] > 0.85 && h.betweenTreads[0] < 0.05)
  assert.ok(h.frontGlint[0] > 0.3 && h.behindLamp[0] === 0 && h.wrongView[0] === 0 && h.aboveCutoff[0] < 0.05)
  for (const row of result.stats) {
    if (row.condition === 'clear') assert.equal(row.screenTags, 0)
    if (row.grade < 2) assert.equal(row.screenTags, 0)
    if (row.grade >= 2 && row.condition !== 'clear')
      assert.ok(row.screenTags > 0 && row.screenTags < row.road)
    if (row.label === 'candidate' && row.grade < 2 && baseline)
      assert.ok(row.changedOver1 === 0, 'Low/Medium changed materially')
  }
} finally {
  await browser.close()
}
