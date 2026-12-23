# 0.26.1 independent controls, checkpoints and optics QA

Compare against the actual 0.26.0 release `d3994768bc86fdbbe78448ec40c0aaac3541ced6`, not an earlier handling branch. Each runner accepts `NS_QA_ROOT=/path/to/checkout`; install that revision's package dependencies. No screenshots, recordings, desktop controls or remote services are used.

## High-speed road inputs

`node --import tsx scripts/qa-0261-street.mjs /tmp/curves.json`. Across two checkouts compare row-for-row, keyed by course, car, surface, assist and input. All use the same real road geometry, 100 Hz Rapier, full city-wall colliders, three stock cars (IDs 7, 0, 4), dry and 0.85 wet, the production keyboard event and analog trigger/stick sampling. Vehicles are deliberately staged at the tested entrance speed rather than wasting years of in-game time accelerating or making incomparable starts. From there only real controls affect the car. The five normal trials use the same driver observing the changing path at 10 Hz, no brake button, handbrake, nitro, teleport or scripted corrective torque from the test. Commands naturally need not be identical once the vehicle response differs. The two independent 210 km/h straight trials play *strictly identical*, timed, open-loop steering inputs on each revision, one with a matched 200 ms countersteer and one with a later 100 ms countersteer.

Balanced, statistics across both controls, 3 cars and 2 surfaces per section (12 each):

| Actual course | Entry km/h | RMS lateral error before → after, m | Mean speed before → after, km/h | Runs with wall contact before → after |
|---|---:|---:|---:|---:|
| Aura waterfront, first bend | 100 | 1.01 → 1.02 | 98.4 → 98.4 | 0 → 0 |
| Cargo arc | 142 | 1.88 → 1.51 | 139.8 → 139.9 | 0 → 0 |
| Mirage in reverse | 151 | 3.63 → 1.89 | 147.6 → 148.0 | 2 → 0 |
| Vector sweeper | 178 | 4.46 → 2.35 | 171.2 → 172.7 | 1 → 0 |
| Aura high-speed sweep | 203 | 2.85 → 2.35 | 197.4 → 197.4 | 2 → 0 |

Across these sections, dry/wet, the old Balanced had 5/60 runs with contact, Arcade 3/60; the final configuration has 0/60 each. Averaged RMS in Balanced: keyboard 0.62 → 0.38 m; analog 4.91 → 3.26 m. The comparison does **not** mean every bend became more precise for every driver. The broad 100 km/h sweep is essentially unchanged; the quicker 210 km/h response makes deliberately large corrections travel further sideways. Both final matched- and late-countersteer straight trials had zero collisions on Balanced/Arcade, unlike the rejected first tuning that contacted a wall in 2 Balanced and 4 Arcade late-countersteer trials. All 84 Simulation output rows match the release byte-for-byte (this selected suite, not every possible input). This is an input-policy test, not a substitute for a human handling evaluation or a GPU benchmark.

## Physical checkpoint width

`node --import tsx scripts/qa-0261-street-gates.mjs /tmp/gates.json --verify`. Across the 32 campaign events / 10 disciplines including forks, take every distinct gate section on the main route and changed sections on the alternate road. Build an independent horizontal cut at 0.25 m resolution through each real registered road verge and tapered service-bay edges. Transform both posts using the actual render matrix. Sweep a runner through each edge 18 cm inside the physical roadway and 12 cm inside the visible pillars, then separately sweep outside and backward. These focused tests stage the previous legal gate; they're **not** claims of playing 32 races end-to-end. A few negative controls physically running into drag closures are classified as unrelated blocked-hazard controls rather than successful timing checks.

1,203 route planes sampled. Both actual road edges counted in 2,406/2,406 cases, and both rendered-column inner limits in 2,406/2,406 (the old centre-radius rule accepted 4/2,406 probes 18 cm inside the pavement edge). Maximum pillar deviation from the independently sampled road edge: 5.4 cm. All 2,406 off-road and 2,406 outside-the-pillars crossings were rejected; no reverse, non-crossing or transverse passes awarded a gate in 1,202 eligible tests each. All ten nearby, disjoint parallel-road controls rejected. One uphill hairpin in event 20, gate index 30, initially missed the inside edge and is included in the passing sweep. These are shared Run timing checks, not a substitute for separate private two-client transport tests.

## Medium optical setting

`NS_SOFTWARE_GL=1 CHROME_PATH=/path/to/chrome node --import tsx scripts/qa-0261-street-optic-toggle.mjs`. A synthetic pilot is imported through the production UI on the runway. At speed, choose the named Medium preset, disable peripheral blur in its custom derivative while leaving speed FOV alone, restore the blur, then switch to Low. Observe the lens draws' actual shutter uniform at speeds above 70 km/h rather than an options checkbox or a screenshot. `NS_QA_BASELINE=1` expects the old release's Medium and Low disabled by default.

In the integrated build `index-DUk4evjv.js`, four consecutive stages on the same real keyboard-driven career run passed. Named Medium, 71–89 km/h: submitted shutter uniforms 0.017–0.064; turn off only blur in the menu, 89–107 km/h: exactly zero, speed-FOV remained on; turn it back on, 109–126 km/h: 0.147–0.233; choose named Low, 126–137 km/h: zero. At least seven observed lens submissions per state, no console/page exception. These numbers describe the normalized shader input, not frame rate or the number of pixels of blur.

The exact shipping binary (entry `index-CNO8QH8p.js`, SHA-256 `5e452c3660582c40bde824544fc513a2c6496bc2158b256781b0ed92bf0c5f24`; `game-BQ5rbqld.js`, SHA-256 `de61517fa7e024903f1308e0fd795d83035ed18b37a224b0b9ce8a3a4cf77a8f`) passed all four phases again: Medium 70–93 km/h = 0.015–0.077; Medium Custom off 93–106 = 0; Custom on 107–121 = 0.135–0.207; Low 124–131 = 0. The frozen source at `968174e` also passed the complete gate suite after the separate speed-camera scoring adjustment, and all 252 handling rows matched the accepted candidate exactly.
