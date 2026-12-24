# Free-roam civilian population, 0.28.0

**Intent:** make the new urban streets feel occupied while preserving the existing CPU/physics body budget. This changes only free-roam allocation, not the light pursuit allocation, vehicle models, network roster, turn logic, priorities, or collision rules.

| Initial allocation (same start/stock car) | Before, f2e6474 | New |
| --- | ---: | ---: |
| Lumen | 23 | 35 |
| Nine added Liora links | 10 | 20 |
| Legacy inner roads (including the two hills) | 61 | 57 |
| Outer circuit | 50 | 32 |
| **Total** | **144** | **144** |

The city-grid allocation previously started one car every ~780 m. It now uses ~300 m in Lumen and ~335 m on the new Liora roads, retaining at least one civilian on each street. Long urban roads carry both directions. On the older city streets the previous 173 m budget stays unchanged; the two rural inner routes are lighter, as are the outer circuit and expressway. Nothing spawns inside a junction or within 21 m of the player start; there is no visibility-based despawn, recycling or teleport.

## Motion and local density

Headless deterministic survey, 180 simulated seconds, sampling every 0.25 s. The quick diagnostic steps only civilian traffic at 20 Hz. It does not measure FPS or screen visibility. Car count below includes all civilian centres within a radius of 150 m at each listed street midpoint.

| Sample point | Mean before | Mean now | Empty samples before / now |
| --- | ---: | ---: | ---: |
| Lumen / Линия Фонарей | 2.82 | 4.24 | 3.7% / 0.0% |
| Lumen / Биржевой бульвар | 2.24 | 3.69 | 12.9% / 0.0% |
| Lumen / Проспект Террас | 2.26 | 3.60 | 10.8% / 0.0% |
| Lumen / Сады Южной дуги | 1.35 | 1.57 | 19.4% / 9.7% |
| Liora / Проспект Часовщиков | 3.15 | 4.65 | 9.3% / 0.0% |
| Liora / Улица Печатников | 6.48 | 6.65 | 0.0% / 0.0% |
| Liora / Кольцо Лиоры | 3.63 | 3.70 | 0.3% / 0.8% |

This is a redistribution, not a blanket increase. The busy Postal Avenue moderates from 4.67 to 3.23 nearby cars, and rural locations become quieter. Quay density remains low at its midpoint (0.51 to 0.54), consistent with an exposed waterfront rather than an uninterrupted queue.

The diagnostic traversed all 54 roads, maximum continuous wait 25.65 s, minimum centre separation 4.587 m, minimum distance travelled per car 1,025.55 m.

The original fixed-step Session test independently passed: 18,000 steps at 100 Hz, 144 cars, all 54 roads visited, maximum wait **27.73 s** (prior integrated build 32.12 s; limit 48 s), minimum centre separation **4.465 m** (limit 3.3 m), every car travelled over 500 m. No acceptance threshold or traffic behaviour was changed.

## Reproduction

- `node --import tsx scripts/qa-roam-traffic.ts`: local-density survey (quick civilian-only 20 Hz).
- `node --import tsx scripts/qa-roam-traffic.ts --full`: same survey with the complete normal 100 Hz session.
- `node --import tsx --test tests/roamTrafficDensity.test.ts`: spawn budget, road population, directions, spacing, player spawn protection, and unchanged light allocation.
- `node --import tsx --test --test-name-pattern='civilian traffic clears intersections' tests/roads.test.ts`: the original full 100 Hz traffic acceptance test.
