# Yandex Games SDK, 0.29.0 integration

## Build targets (explicit, local preview only)

- **Current Pages distribution**: ordinary `npm run build`. The SDK is not requested.
- **Yandex-hosted archive**: build with Vite mode `yandex` (or `VITE_YANDEX_GAMES=1`). The game dynamically requests `/sdk.js` before initializing the SDK. The platform provides this file; do not include/download a copy.
- **Self-hosted iframe**, only if that hosting arrangement is separately chosen: additionally set `VITE_YANDEX_SELF_HOSTED=1`; this build uses the official absolute SDK script address. Never upload an iframe-configured bundle as a hosted archive.
- **Ads disabled in all ordinary and Yandex builds**. `VITE_YANDEX_ADS=1` is a *separate build-time* opt-in in a Yandex build, not a query parameter or end-user switch. Do not set it for publication until rights and business approval are resolved.

The rest of the production pipeline (type check, Vite assets, district pack baking, license report) is still required for an installable archive. These flags alone do not authorize publishing or monetization.

## Lifecycle

- SDK load/init failures and timeouts lead to an explicitly labeled local-only fallback, not a broken loading screen or silent SDK success.
- Read `environment.i18n.lang` at launch before first interactive menu. All current in-game text is Russian; only declare Russian in the platform listing. Untranslated, unsupported interface languages fall back to Russian, not a fictitious English locale.
- Send Game Ready once the home screen and its handlers are available. Mark actual driving, not menus, loads, garage inspection, photo mode or replay.
- SDK pauses, visibility/focus loss, page suspension and interstitial requests are separate hold reasons. Only the final release unblocks the simulation and permits gameplay marking. The user’s own pause persists. Local network input/prediction stops, neutral input is sent, but the remote race authority is not frozen/disconnected.
- Clear input and reset the frame clock on SDK suspension/release. Preserve explicit mute independently; silence menu and game audio while held. Replays interrupted by the platform remain stopped until the player chooses to continue.
- Ads, if explicitly built in, are eligible only after a completed **non-network, non-contract race**, on a trusted user's results-screen transition (retry/home/drive). No automatic countdown, load, garage, live pursuit, or multiplayer advertising. First request only after 3 minutes, then at most one every 3 minutes (SDK limits may be stricter). SDK callbacks settle once; an overlapping SDK hold still blocks continuation. There is no rewarded mechanic, sticky banner, payment, or SDK login integration.

## Verification

- `node --import tsx --test tests/yandexSdk.test.ts`: locale, load/init, marks, startup and overlapping holds, user pause, opt-in advertising, no ads in online/active contexts, callback failures and cleanup.
- `node scripts/qa-yandex-sdk.mjs`: real development entrypoint with a local SDK fixture replacing **only** the SDK script; blocked external/media requests and muted audio. Checks startup hold, Ready, first drive, overlapping pause/focus, frozen simulation clock, manual pause/resume, exit, SDK failure and untouched Pages path. Software rendering is not a GPU performance test.

Real Yandex console debug indicators, live platform advertising callbacks and startup ads, iframe focus conventions across devices, and moderation are **not** established by the local mock. Re-test the actual chosen hosting draft with the developer's authorization and Yandex debug panel. Do not change supported language metadata beyond Russian without complete translations. No real ads, account data, publishing, or copyrighted music playback were used in this verification.

Official documentation:
- [Connection and initialization](https://yandex.com/dev/games/doc/en/sdk/sdk-about)
- [Loading/gameplay events](https://yandex.com/dev/games/doc/en/sdk/sdk-game-events)
- [Pause/resume events](https://yandex.com/dev/games/doc/en/sdk/sdk-events)
- [Automatic language detection, including single-language games](https://yandex.com/dev/games/doc/en/requirements/2/14)
- [Ad callbacks and placement](https://yandex.com/dev/games/doc/en/sdk/sdk-adv)

## Local acceptance evidence (SDK branch)

- TypeScript no-emit check passed, and seven SDK lifecycle tests passed.
- Vite archive build completed, and scanning shipped JS found `/sdk.js` but **no** `https://sdk.games.s3.yandex.net/sdk.js` string. The separate self-hosted iframe build completed and contained the official absolute script path.
- Actual game-entry run from the standard menu with a mocked Yandex SDK and blocked media: a real 3D driving scene loaded and the session clock progressed; the mock emitted only
  `init → locale → ready → start → stop → start → stop → start → stop`.
  The initial startup hold blocked the UI; an English SDK environment resolved to the complete Russian locale. SDK pause froze the simulation clock; overlapping focus loss prevented early resume. A second SDK pause/resume while the user was already paused did not start gameplay. Home exit left the game stopped, with exactly one SDK request, no page exceptions, no initialized game audio engine, and no ad requests. This verifies the local app's behavior against the mock, not the real Yandex loader or moderation.
- The standalone browser fallback/normal-menu repeat was stopped to free the shared browser for integrated QA, rather than counted as passed. Loader failure/timeout and opt-out guards are covered by the local unit fixture. The real entry test above reached all of its gameplay assertions before a separate menu test was interrupted.
