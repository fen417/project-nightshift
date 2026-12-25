# 0.35.0: reproducible graphics A/B
Use the same scripts for 0.34.0 and candidate, same Chrome version/renderer,
display scaling, viewport, case order, warmup and frame count. Keep one window
and one benchmark running at once. On a weak GPU do not run the two cases
in parallel. A/B/A (label baseline, candidate, baseline-repeat) recommended.

Cloud software runs are **only rendering correctness**, never an actual UHD 610
FPS result. Report GPU times only when real timer queries resolved without a
disjoint condition; raw pending/discarded counts are included. FPS calculated
as 1000 / mean frame interval, not arithmetic mean instantaneous FPS.

## Developer matched-pose benchmark
From the checkout containing scripts and installed dependencies, use
`scripts/qa-graphics035.mjs`. It enters the real Free Roam menu with an isolated
guest profile, then explicitly stops the app loop and runs actual View on
fixed-time stock sessions with deterministic traffic, weather, camera, pose,
city shader clock, loading order and synthetic motion. Thus it tests the
renderer at matched poses, not the behavior/speed of the live physics engine
or the full HUD. Initial app startup is still measured. Drawing calls and
indices are counted at actual WebGL calls, not approximated from active meshes.
Image readback is outside sampled frames. Scene geometry / material / target /
residency counts and GL errors are collected. No external resources or audio.

PowerShell example:
```powershell
$env:NS_SOURCE = 'C:\path\exact-034-checkout'
$env:NS_LABEL = 'before'
$env:NS_OUTPUT = 'C:\qa\graphics035'
$env:NS_SIZE = '1280x720'
$env:NS_FRAMES = '90'
$env:NS_WARM = '45'
$env:NS_SCENES = 'liora-low,liora-high,liora-moving-low,liora-moving-high,northrail-high,cockpit-high,garage-high,high-ao-ssr-off,high-bloom-off'
node scripts/qa-graphics035.mjs
$env:NS_SOURCE = 'C:\path\035-release'
$env:NS_LABEL = 'after'
node scripts/qa-graphics035.mjs
python scripts/qa-graphics035-compare.py C:\qa\graphics035\before C:\qa\graphics035\after --out C:\qa\graphics035\compare
```

For real hardware, leave NS_SOFTWARE_GL unset. Chrome default installed channel
is used; optionally set CHROME_PATH explicitly. If actual returned device is
SwiftShader, llvmpipe, or software, label timing accordingly. For cloud
correctness use NS_SOFTWARE_GL=1, CHROME_PATH=/tmp/chromium (if present),
NS_SIZE=640x360 and a smaller NS_FRAMES; this is not a hardware comparison.
The complete scene matrix also includes ultra, Mirage, Cape, Vector, cockpit
Ultra, garage Ultra; omit NS_SCENES for all. NS_SHOTS=0 disables the post-benchmark
readback. PNGs should be examined visually; compare.py refuses mismatched poses
and paired scene order, and writes pixel delta and side-by-side images if Pillow
is installed. A small pixel delta is not proof of identical perceived appearance.

## Production menu benchmark
Build each checkout's ordinary dist, set the same NS_SIZE, NS_FRAMES, NS_WARM,
NS_OUTPUT, NS_LABEL; unset NS_SOURCE and NS_SCENES or set NS_SCENES such as
'0-free,2-free,0-garage,2-garage'. Run
`node scripts/qa-graphics-production035.mjs <dist path>` for each version.
The player holds W via actual UI input in Free Roam, and enters garage via
menu; no developer hook. Work is sampled at actual render cadence, so free-roam
trajectory is not guaranteed exactly identical under different GPU load.
Record failures of district tile requests (including normal aborts) separately
from console/GL errors and failed asset responses.
