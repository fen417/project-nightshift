import test from 'node:test'
import assert from 'node:assert/strict'
import { cityLinkStart } from '../shared/cityLinks'
import { roadNames, roads } from '../shared/roads'
import { roadSurfaceTag, PavementFamily } from '../src/rendering/roadSurface'
import { Batch } from '../src/rendering/geometry'
import { asphalt, vert, sky, city, vehicle } from '../src/rendering/shaders'
import { fallingRainFragment, fallingRainVertex } from '../src/rendering/rain'
import { fieldVertex, fieldFragment } from '../src/rendering/weatherField'

test('all physical roads have a bounded per-vertex pavement tag; junction alpha and width survive', () => {
  assert.equal(roadNames.length, roads.length)
  assert.equal(roads.length, cityLinkStart + 9)
  const materials = new Set<number>()
  for (const [i, r] of roads.entries()) {
    const family = roadSurfaceTag(i, false)
    materials.add(family)
    const widthByte = Math.round(r.halfWidth * 10)
    for (const drains of [false, true]) {
      const code = roadSurfaceTag(i, drains)
      assert.equal(code % 128, family)
      const allow = drains && family !== PavementFamily.Upland && family !== PavementFamily.Quarry
      assert.equal(code >= 128, allow)
      const b = new Batch()
      b.quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], (widthByte << 16) | (81 << 8) | code, -184)
      for (let v = 0; v < 4; v++) {
        const data = new Float32Array(b.col.slice(v * 4, v * 4 + 4))
        assert.equal(Math.round(data[0] * 255), widthByte)
        assert.equal(Math.round(data[1] * 255), 81)
        assert.equal(Math.floor(data[2] * 255 + 0.5), code)
        assert.equal(data[3], -184)
      }
    }
  }
  assert.deepEqual([...materials].sort(), [0, 1, 2, 3, 4, 5])
  assert.equal(roadSurfaceTag(14, false), PavementFamily.Coast)
  assert.equal(roadSurfaceTag(16, false), PavementFamily.Airfield)
  assert.equal(roadSurfaceTag(21, false), PavementFamily.Quarry)
  assert.throws(() => roadSurfaceTag(roads.length, false), RangeError)
})

// Optional, capture-free, validate the real exported shader plus its actual attributes
// and sampler/quality uniforms on a WebGL 2 implementation. No readPixels/screenshots.
test(
  'city, road, sky, rain and atmospheric field link on WebGL2',
  { skip: !process.env.NIGHTSHIFT_ROAD_GL },
  async () => {
    const { chromium } = await import('playwright-core')
    const browser = await chromium.launch({
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: process.env.CHANNEL || 'chrome' }),
      headless: true,
      args: process.env.NS_SOFTWARE_GL === '1' ?
        ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio'] :
        ['--mute-audio'],
    })
    try {
      const page = await browser.newPage()
      // tsx preserves function names using this helper; the evaluated closure runs
      // in a fresh browser realm, outside Node's module scope.
      await page.evaluate('globalThis.__name = (fn) => fn')
      for (const [vertexSource, fragmentSource, expected] of [
        ['#define DISTRICT\n' + vert, city, ['probeTex', 'environmentTier', 'mirrorCut', 'streetRange']],
        [
          '#define DISTRICT\n#define INSTANCES\n#define THIN_INSTANCES\n' + vert,
          city,
          ['probeTex', 'streetRange'],
        ],
        [vert, asphalt, ['roadTier', 'aggregateTex', 'probeTex', 'reflection', 'groundLight', 'overhangs']],
        [vert, '#define LITE_STREET\n' + asphalt, ['groundLight', 'overhangs']],
        ['#define VEHICLE\n'+vert, vehicle, ['detailBlend','groundLight','livery','bayProbeOn','mirrorCut','trim']],
        ['#define VEHICLE\n#define LITE_STREET\n#define LITE_VEHICLE\n'+vert,
          '#define LITE_STREET\n#define LITE_VEHICLE\n'+vehicle,
          ['detailBlend','groundLight','livery','indoor','signals','trim']],

        ['#define DISTRICT\n' + vert, '#define LITE_STREET\n' + city, ['streetRange', 'mirrorCut']],
        [vert, sky, ['weatherTier', 'climate']],
        [fallingRainVertex, fallingRainFragment, ['flow', 'viewport', 'overhangs']],
        [fieldVertex, fieldFragment, ['weather', 'groundLight', 'overhangs']],
      ] as const) {
        const active = await page.evaluate(
          ({ vert, asphalt }) => {
            const gl = document.createElement('canvas').getContext('webgl2')
            if (!gl) throw new Error('WebGL2 unavailable')
            const compile = (stage: number, source: string) => {
              const s = gl.createShader(stage)!
              gl.shaderSource(s, source)
              gl.compileShader(s)
              if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
                throw new Error(gl.getShaderInfoLog(s) || 'compile')
              return s
            }
            const p = gl.createProgram()!
            gl.attachShader(
              p,
              compile(
                gl.VERTEX_SHADER,
                '#version 300 es\n' +
                  vert
                    .replace(/\battribute\b/g, 'in')
                    .replace(/\bvarying\b/g, 'out')
                    .replace(/\btexture2D\b/g, 'texture'),
              ),
            )
            const fragment = asphalt
              .replace(/\bvarying\b/g, 'in')
              .replace(/\btexture2D\b/g, 'texture')
              .replace(/\bgl_FragColor\b/g, 'roadColor')
            gl.attachShader(
              p,
              compile(gl.FRAGMENT_SHADER, '#version 300 es\nout highp vec4 roadColor;\n' + fragment),
            )
            gl.linkProgram(p)
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
            const uniforms = Array.from(
              { length: gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) },
              (_, i) => gl.getActiveUniform(p, i)?.name,
            )
            gl.deleteProgram(p)
            return uniforms
          },
          { vert: vertexSource, asphalt: fragmentSource },
        )
        for (const name of expected) assert.ok(active.includes(name), name)
        if (fragmentSource.includes('#define LITE_VEHICLE'))
          // The driver's linker may retain samplers referenced under constant-false
          // branches (observed bayEnv on ANGLE); test the disabled gates, not handles.
          for (const name of ['bayProbeOn','sideView','roadResidue','axleFrame','mirrorCut'])
            assert.ok(!active.includes(name), 'Low vehicle retained unavailable feature: '+name)
        if (fragmentSource.startsWith('#define LITE_STREET'))
          for (const name of [
            'roadTier',
            'reflection',
            'hasAggregate',
            'carShadow',
            'aggregateTex',
            // ANGLE can retain an inactive sampler referenced as a function argument;
            // probeCells is the actual (compile-time-zero) gate on reading it.
            'probeCells',
            'areaPractical',
          ])
            assert.ok(!active.includes(name), 'disabled option retained sampler/uniform: ' + name)
      }
    } finally {
      await browser.close()
    }
  },
)
