# STREET WET / 0.28.0

Base: NIGHTSHIFT 0.27.0, `104b06d`. This change concerns render appearance only. Road geometry, camber/contact/grip, collision, recorded tyre loads, tyre tracks, atmospheric time progression and cover maps remain authoritative and unchanged.

## Material and light

- The existing wetness control gates a revised water layer. Metric paired wheel depressions follow the same lane centres as AI (an additional pair on the outer lane of wide roads). Real broad water basins still use the shared physics harmonics. Road drainage markings, porous asphalt, repairs, lane paint and sheltered pavement attenuate the coherent film; finer harmonic contrast and wheel grooves fade as their projected footprint grows. This is optical relief, not another mesh/collision surface.
- Damp binder remains rough, while standing water smooths away exposed aggregate. World-space mip-filtered aggregate slopes perturb the reflection normal at close range. Clear dielectric Fresnel (F0 ≈ 0.02) and a bounded reflection/diffuse energy partition replace the old additive quadratic mirror response on the refined material. Display-referred source colours are approximated as linear with square/square-root operations; this is a physically inspired material, not a calibrated photometric renderer.
- Reuse the planar capture, directional baked probes, six nearest strip emitters, current player beam and up to two nearest peer beam mounts. Near wet receivers get finite pairs of reflected front lamps with the dipped-beam cut, front-facing cone and distance falloff; tails and real sign strips are blended into that same reflection budget. Reduce analytic duplicate brightness when the planar capture is trustworthy. Keep the inexpensive traffic cue for cars without a selected analytic emitter. Existing shadows, rain cover and mist remain.
- Shared ground-light atlas retains the local warm/cool practical pools and dark intervals rather than tinting all of Lumen or Mirage. NIGHTSHIFT has no full day/night clock; this is night-time spatial light contrast. Existing SSR is only tagged for coherent sufficiently smooth water, not every damp pixel. No additional passes, textures, atlas resolution, draw calls, scene objects, uniforms, materials or screen-ray steps.
- Named Low/Medium (and custom wet-finish off) preserve the legacy material. High/Ultra use the refined layer. HQ front glints are bounded to eligible receivers within 32 m of the eye and 28 m forward of the individual mount; all distant objects still use existing probe/planar fallback. Deeper water can also skip redundant planar blur taps; maximum taps remain the existing 3/5. User-defined mirror/SSR/fixture toggles remain independent.

## Reproduce measurements

The regular target tests and actual Babylon shader link are separate from measuring scene FPS:

```sh
node_modules/.bin/tsc --noEmit
NIGHTSHIFT_ROAD_GL=1 CHROME_PATH=/tmp/chromium NS_SOFTWARE_GL=1 \
  node --import tsx --test tests/roadSurface.test.ts tests/weather.test.ts
```

The isolated material fixture renders the production road vertex and fragment programs, not a JS reconstruction of the math. A fixed 320×200 WebGL viewport contains a 16 m metric road ribbon, one precomputed light atlas, two local colours, actual lamp uniforms, an aggregate and probe bake, and a synthetic reference reflection capture. It checks real rendered dry/rain/storm across all four presets, alpha eligibility, bounded glint/cutoff samples, roughness, drainage, paint, covered pavement, paired tread profile, and Fresnel. These sample inputs are not screenshots of the live city and the synthetic reflection is deliberately identical on every variant.

Snapshot the exported original GLSL on a clean worktree of the base revision, then run the fixture on the candidate:

```sh
# In a BASE (104b06d) checkout with dependencies installed:
node --import tsx --input-type=module -e "import {asphalt,vert} from './src/rendering/shaders.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('/tmp/ns28-road-base.json',JSON.stringify({asphalt,vert}))"

# In the candidate checkout:
NS_WET_BASE=/tmp/ns28-road-base.json NS_WET_OUT=/tmp/ns28-wet-shader \
  CHROME_PATH=/tmp/chromium NS_SOFTWARE_GL=1 node --import tsx scripts/qa-wet-road.mjs
```

Leaving out `NS_WET_BASE` runs the material assertions and captures the candidate only. For an independently installed real Chrome / Chromium, set `CHROME_PATH` and omit `NS_SOFTWARE_GL`. The fixture emits JSON metrics and optionally PNGs, and opens no game, network or audio resources. Its wall time measures three synchronized software draw submissions, not hardware GPU time, race performance or a target FPS. For real gameplay review use the normal Free Drive entry in the integrated build, observe the same stationary Lumen and Mirage street poses and camera before/after at the player's chosen presets, and repeat on the target physical GPU.

## Observed result, 24 Dec 2026

Production change: `60d3b10`. Test device: WebGL 2.0 / ANGLE, Vulkan SwiftShader (Subzero); zero GL errors. The optional road/city/sky/rain/field shader-link and weather tests reported 6/6 passes during development; the final fixture re-linked and rasterized the production road shader for all four presets, both baseline and candidate, and passed all material assertions.

The 27,892 road pixels per frame are exactly the same in both variants. Every Low and Medium output (clear, rain, storm) was **byte-identical** across RGBA. High/Ultra changed selectively:

| Material sample | 0.27.0 | 0.28.0 |
| --- | ---: | ---: |
| High rain, wet-tag pixels | 6,307 | 5,256 |
| High storm, wet-tag pixels | 7,148 | 6,338 |
| High clear, wet-tag pixels | 0 | 0 |
| High rain, mean road luma | 0.12990 | 0.13048 |
| High rain, peak road luma | 0.65223 | 0.58623 |
| High rain, saturated road pixels | 0 | 0 |

The reduction in eligible wet pixels (16.7% in rain, 11.3% in storm) measures the **material's SSR opportunity mask**, not guaranteed execution savings from a later post-process. In the actual GLSL helper, quantized 8-bit readback of roughness was 0.616 for damp stone, 0.518 in a wheel depression, 0.420 in a shallow gutter, 0.173 in a deep basin; a grating reduced coherent coverage. A forward, aligned headlamp glint returned 0.773, while behind-source, wrong viewing ray and above-cutoff cases returned 0. Clear water reflected more at grazing angles than normal incidence and an uncovered deep basin was more coherent than damp or sheltered pavement.

The 3-draw submission/finish measurements landed at the timer's 0–0.1 ms resolution; those data are **not usable for timing** and must not be interpreted as a GPU or frame-rate improvement. Numerical comparisons above are actual readPixels results, not estimated visual metrics. Baseline/candidate PNGs and raw JSON were preserved with the QA artifacts; screenshots of the integrated city from the normal player entry point are a separate acceptance step.
