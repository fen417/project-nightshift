# Lumen: production drive and rendering acceptance

Run `npm run build` and `CHROME_PATH=/path/to/chrome node --import tsx scripts/qa-lumen-drive.mjs`. In a software-rendered CI environment set `NS_SOFTWARE_GL=1`. To test an integrated worktree, set `NS_QA_ROOT`; `NS_QA_DIST` can point to its frozen distribution. Source, district packs, version and entry must correspond. No images or video are collected.

Each preset uses a fresh browser profile. The runner imports a synthetic legacy pilot through the standard profile dialog, selects the district in the map, observes the map's route stroke and HUD guidance, and drives using normal keyboard events. Low starts 38 m from the connection to the former network; Ultra starts on the boulevard to inspect the nearer streamed detail. These are staged starts, not drives from the default new-career spawn. The car is never teleported or moved by script after import. After reaching the landmark, the pilot saves through the ordinary menu, reloads the tab and continues from the saved new road. No `?qa`, test global, direct save injection or race event is used.

Rendering checks fingerprint the resident shell/storefront position buffers from deterministic geometry and the streamed upper/interior buffers from the shipped tile files. The browser matches these when an active vertex array is actually submitted to WebGL. Draw submission is not an opinion on appearance, a visibility test of individual pixels, or a hardware FPS benchmark. A software renderer only proves that this browser exercised the advertised rendering paths. Existing suites cover the rest of the road graph and career; this smoke follows one physical entry route and one short boulevard segment, not every street.

## Final shipping browser check (0.26.0)

The frozen shipping distribution after the southwest mountain clearance fix, `index-Bri8mWsV.js` (SHA-256 `106070784f3f9b728581aeefba5bc2cd7c5e7cafd920badb71167bff4ddc0afe`) and `game-CuRPdee8.js` (SHA-256 `0eecf41666c4ac06706145f27bd96646c04370df973e21cc5f1448ed4baf9607`), was exercised locally with real Chromium WebGL2 via SwiftShader. Both journeys also passed on the earlier integrated build.

| Preset / staged start | GPS at departure | Continuous travel until arrival notification | HUD peak / worst route-centre deviation | Distinct submitted shell / storefront / upper / shop-detail groups | Tier-3 upper / shop groups | District tiles requested |
| --- | ---: | ---: | --- | --- | --- | ---: |
| Low, old quarry road 21 | 357 m | 330 m | 49 km/h / 2.2 m | 48 / 12 / 0 / 0 | 0 / 0 | 0 |
| Ultra, road 24 | 92 m | 81 m | 50 km/h / 0.3 m | 26 / 8 / 26 / 19 | 7 / 4 | 6 |

On Low the road labels progressed through Старый карьер → Карьерный подъезд → Проспект Маяка → Биржевой бульвар. Both presets produced the named arrival notification, saved/restored on road 24 (at 336.30/337.28 m respectively), and had no error-level console messages, page exceptions or failing HTTP responses. GPS distance, continuous vehicle travel, and the landmark's arrival radius need not match: GPS routes to the centre of the destination and the arrival event occurs within 12 m. Draw groups count cumulative unique geometry submissions, not hundreds of separate buildings, and the two runs have different routes; their absolute shell totals should not be compared as a preset benchmark.
