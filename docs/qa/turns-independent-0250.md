# Street handling: independent on-map acceptance

**Verdict:** the default Balanced preset is materially easier to turn, not just faster to recenter. On the same 86° junction at 59 km/h, the four-car dry/wet, keyboard/stick matrix went from **15/32 runs scraping** the kerb (published 0.24.0, both directions) to **0/32**. This is not a claim that every corner at 59 or 88 km/h is safe.

Compared **44d7f42** (published 0.24.0), **4134022** (0.25.0 before this fix), **0ec7354** (frozen fix). Same independent harness in each checkout, with genuine city geometry, local wetness, contact mesh, stock car, oriented Rapier hull and shipped controls. No rival steering code, teleports after start, brake input, handbrake, nitro or alignment assistance in ordinary tests. The only injected physical state is identical initial road-aligned velocity after suspension settle. Production-browser integration is tested separately by the handling author; this report is headless fixed-step physics, not a subjective playtest or frame-rate benchmark.

| Manoeuvre (initial km/h) | Kerb-contact runs, 0.24 → pre-fix → fixed (of 16) | Mean smallest body clearance (m), same order |
| --- | --- | --- |
| Ring → North Avenue, right (~86°), 44 | 0 → 0 → 0 | 6.98 → 7.02 → 7.29 |
| Same right, 59 | **7 → 8 → 0** | **1.51 → 1.51 → 6.42** |
| Reverse route, left, 59 | **8 → 8 → 0** | **1.16 → 1.15 → 6.25** |
| Old Garden → Market Street, tight (~93°), 31 | 0 → 0 → 0 | 4.53 → 4.53 → 4.72 |
| Market Street shallow S, 78 | 0 → 0 → 0 | 4.95 → 4.99 → 4.91 |
| Vector runway straight, small lane corrections, 110 | 0 → 0 → 0 | 11.22 → 11.21 → 11.14 |
| Deliberately overspeed North right, 88 (not acceptance) | **16 → 16 → 15** | 0.00 → 0.00 → 0.08 |

**Driver.** Stock Yarix SCP-10 (FWD), Sora R (RWD), Terra X (heavy AWD), Ion Z10 (sport AWD); wetness 0/0.85; raw A/D/W holds or normalized analog stick/accelerator through Controls. The same 10 Hz sight-line policy in each build looks ahead, steers towards the exit rather than a waypoint at the gate and lifts to stay near the test speed. Decisions are identical rules, not an identical recording: new grip changes what a driver sees. At 59 km/h the right-turn mean time from start to 80% of total heading change fell from 3.66 → 3.67 → **3.20 s**; speed at the designated apex station was **57.60 → 57.65 → 56.18 km/h**. Worst minimum gap on the fixed right/left was 3.53/3.22 m. Fixed: all **96/96** normal runs reached the exit without kerb contact or any measured hull corner leaving the union of the intended streets.

**Slower correction / sensitivity.** At 5 Hz the 59 km/h right/left stayed clean in 32/32 fixed runs (old 7/16, 9/16 had contact; pre-fix 8/16, 11/16). The more responsive keyboard can require shorter holds: right-hand trials at 10 Hz averaged 9.5 → 19.5 raw key-state changes, stick changes >0.1 fell 11.6 → 6.0 (pre-fix → fixed). At 5 Hz: 6.1 → 9.8 keys; 11.1 → 8.8 stick. This is not an automatic keeper between lane lines.

**Identical physical cue.** Same initial 59 km/h and exactly the same tape in every build: W for 0.5 s, lift, at 1.50 s hold D (or 75% raw stick) for 1.20 s, release for 0.90 s. Across 16 cases the heading change at release increased **34.3° → 34.2° → 50.3°**. Mean instantaneous speed at release was 55.5 → 55.8 → 52.5 km/h; greater cornering load costs some speed without automatic brake. Counting the whole 3.6 s, 12 → 12 → 3 runs touched. Conversely, blindly replaying every corrective action *from the entire old street run* into new physics gives 15/16 contacts at 59 km/h to the right (also 15/16 to the left): the new car turns sooner while the old tape keeps correcting a path it is no longer driving. Sensitivity changed; importing old control recordings is not a viable steering policy.

**Limit.** In the 86° right-turn no-brake sweep (10 Hz), contact counts of 16 at **44/49/54/59/64/69/74/79/84/88 km/h** were **0/0/4/7/13/15/16/16/16/16** (0.24.0), **0/0/3/8/13/15/16/16/16/16** (pre-fix) and **0/0/0/0/0/3/6/11/13/15** (fixed). Highest *sampled* initial speed clean for every car/surface/input here: 49 → 64 km/h. At 88, coming round after an impact does not count as clean. These are not universal speed limits.

**Controls and regressions.** 112 on-map Simulation rows (including stress) matched pre-fix numerically byte-for-byte. Legacy 60-row `qa-steering --verify` passed unchanged: reversal 112.5–135 ms, motorway peak yaw ≤6.624°/s and residual ≤0.134°/s; deliberate drift peak lateral speed 3.069–5.218 m/s. Both steering unit-test files passed (6/6). Arcade/Balanced extra lateral reserve is conditional on commanding a turn: no reserve at ≤18 or ≥129.6 km/h, on a neutral stick, in reverse, while handbraking or in Simulation. No road path is read by the assist. No live gamepad, physical driver or network was used for this independent matrix.

**Measurement and reproduction.** At 100 Hz, sample actual Rapier collision-pair start/end or solver contacts (not a centerline approximation). Independently measure shortest planar distance from the oriented car collider rectangle, including its offset, to local real kerb segments every 50 ms; screen all four body corners against the intended street union. The exit requires correct road, orientation and sufficient progress. Commands between decisions are held. No traffic/opponents were added, separating road impacts from car impacts. Run on an isolated checkout, using the same script when comparing previous revisions:

```sh
node --import tsx scripts/qa-real-turns.ts --verify --out=/tmp/turns.json
node --import tsx scripts/qa-real-turns.ts --cadence=20 --out=/tmp/turns-5hz.json
node --import tsx scripts/qa-real-turns.ts --pulse --out=/tmp/turns-fixed-input.json
node --import tsx scripts/qa-real-turns.ts --sweep --out=/tmp/turns-speeds.json
node --import tsx scripts/qa-real-turns.ts --mode=Simulation --out=/tmp/turns-sim.json
node --import tsx scripts/qa-steering.ts --verify
```

For the deliberately blind transfer use `--tapes=/tmp/old.json` on the old revision and `--replay=/tmp/old.json` on the new one. Published/base pre-fix runs are measured without `--verify` because the new kerb-contact acceptance would fail there.
