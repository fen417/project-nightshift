# Yandex edition — desktop low-tier rendering acceptance

Base: NIGHTSHIFT 0.28.2 (`d7a29fa`). Changes targeted the graphics subsystem only; Yandex SDK integration, physics, AI, gameplay, authoring data and High/Ultra budgets are unchanged.

## Issues and implementation

- Low already specialized three world ShaderMaterials with LITE_STREET. Cars, panes, instrument displays and flare materials are constructed later, after quality(), so they still compiled code for disabled features. Track the actual material groups (remove disposed materials), apply the Low defines immediately when created and update them on a quality change. The vehicle variant condition is deliberately stricter: Low traffic, no optional vehicle finish/mechanical FX, and every optional street feature disabled. Independent custom controls can never silently select an incompatible shader.
- In the Low vehicle specialization, the disabled side/rear and bay reflection controls, road residue, probe/district finish, lamp list and reflection clip branches are constants or compiled away. The existing Low geometry, material-family response, direct ground lighting, police livery, glass, wet droplets, analogue studio lighting, signals and cross-dither remain. Medium/High/Ultra retain the original full program. No reduction in authored world range or vehicle geometry budgets.
- Babylon's setHardwareScalingLevel() calls resize() internally. Resize the engine once, not twice; still resize for an unchanged scale to pick up CSS canvas dimension changes. The road mirror plane is calculated only when mirrors are selected, avoiding five unused terrain height evaluations and normalization per Low frame.
- The game's physics dt cap of 120 ms is intentional. It is not a frame-performance clock: a saturated desktop could wait at least 17 actual advances before the old two-second adaptive check (more than four wall-clock minutes in the observed software case). Low's automatic-resolution controller now checks actual wall-frame cadence, after at least three valid advancing samples and a second of observation. It resets on resize, visibility/focus changes, pause-like gaps, non-rendered frames and explicit resolution selections. Sustained severe load moves more quickly toward the **same existing** 1.39 maximum scale multiplier. Named Medium/High/Ultra and fixed/native/percentage modes are unchanged. For 420 ms frame intervals the first unit-tested decision occurs at 1,260 ms rather than about 7,140 ms; that is controller response time, not a rendered FPS gain.

## Verification procedure

Targeted TypeScript and unit tests:

```sh
node_modules/.bin/tsc --noEmit
node --import tsx --test tests/graphicsSettings.test.ts tests/districtSurfaces.test.ts tests/vehicleOptics.test.ts tests/roadSurface.test.ts
NIGHTSHIFT_ROAD_GL=1 CHROME_PATH=/tmp/chromium NS_SOFTWARE_GL=1 \
  node --import tsx --test tests/roadSurface.test.ts
```

The optional link test also validates the real full and Low vehicle fragment programs and checks inactive uniforms. The normal unit tests check the exact named/custom recipe predicates, geometry/render-budget invariants and deterministic wall-clock controller behaviour.

Run the real application through the menu, mute, Low Free Drive, actual W input, viewport change and a separate blank tab focus switch. All audio requests and external HTTP/WebSocket requests are blocked; no game audio context is started. On a base worktree with dependencies installed, invoke this script with NS_PERF_ROOT pointing to that tree. The browser uses a DEV QA inspection hook for metrics only; the game's normal entrypoint, renderer, controls and physics are unmodified.

```sh
# Software reference, same initial viewport and fixed adaptive OFF for A/B.
NS_PERF_ROOT=/path/to/base NS_VARIANT=base NS_PERF_OUT=/tmp/ns29-base.json \
  NS_SIZE=1120x700 NS_FRAMES=8 node --import tsx scripts/qa-desktop-low.mjs
NS_VARIANT=candidate NS_EXPECT_LITE=1 NS_PERF_OUT=/tmp/ns29-candidate.json \
  NS_SIZE=1120x700 NS_FRAMES=5 NS_DRIVE_FRAMES=3 NS_RESIZE_SIZE=640x400 \
  NS_RESIZE_FRAMES=3 node --import tsx scripts/qa-desktop-low.mjs
# Physical GPU later: omit SwiftShader flags; Chrome installed on that system.
NS_SOFTWARE_GL=0 NS_VARIANT=hardware NS_PERF_OUT=/tmp/ns29-hardware.json \
  NS_FRAMES=60 node --import tsx scripts/qa-desktop-low.mjs
```

Record actual advancing scene frames, median and p95 interval, CPU-side submission, draw/triangle counts, active shader variant, canvas dimensions, genuine focus/visibility events where available, GL errors, texture and district-residency counts. A lack of visible events in headless Chrome is not evidence that physical alt-tab was tested.

## Baseline observed

The 1120×700 SwiftShader baseline opened the normal menu (6.7 s), entered a real Free Drive HUD in 35.7 s from clicking Free Drive, and recorded 8 stationary frame intervals: p50 85.6 ms / p95 585.6 ms, CPU submission p50 7.5 ms, 78 draws, 279,376 triangles. No resident district detail and gl.getError() = 0. Under held W, 7 advancing intervals had p50 15,157 ms / p95 20,376 ms and the car reached 2.91 m/s. CPU submission p50 was 12.1 ms; the software driver could not sustain ordinary frame cadence. Draw count and triangle count were the same and GL still returned zero. Stopped that run after the driving stage to leave time for candidate acceptance; baseline resize/focus did not pass nor fail independently. Shared cloud CPU scheduling and software GPU queue saturation make these timings unsuitable as hardware FPS or Yandex compliance evidence.

## Candidate observed to HUD

The identical initial 1120×700 viewport opened the menu in 13.6 s and reached an actual Free Drive HUD in 98.7 s. The real player Babylon effect reported both `LITE_STREET true` and `LITE_VEHICLE true`, WebGL 2.0 on ANGLE Vulkan SwiftShader (Subzero), GL error zero, 7 scene textures and zero resident district detail. The disabled vehicle gates roadResidue, axleFrame, mirrorCut, sideView, bayProbeOn and probeCells were absent from active uniforms. ANGLE still retained some sampler handles (bayEnv, probeTex, horizonTex) referenced in constant-false paths. This is not evidence of their dynamic sampling; do not claim the handles are all removed. Cold startup did not improve in this shared, noisy experiment. No actual 30/60 FPS target or physical GPU certification has been established.

Stopped the candidate run deliberately after the real HUD, active program and GL status to free the shared renderer for release QA. The candidate frame/drive/resize/focus stages did not complete; the baseline and candidate are therefore **partial runs, not a passed performance A/B**. The optional raw vehicle-link matrix and live adaptive-resize/focus behaviour remain follow-up checks. Adaptive response was verified through the deterministic targeted unit tests, not a completed hardware drive. The raw partial logs and unit outputs are preserved as release QA evidence. Repeat the complete test on a physical low-end Windows desktop in the actual Yandex host before an acceptance or performance claim.
