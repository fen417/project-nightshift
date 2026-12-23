# Stock cars for multiplayer AI

The human players choose their own stock cars. The race host shuffles the fleet once per room; eligible bot models are drawn without replacement until the pool is exhausted. Both WebRTC and dedicated replicas use the IDs in the authoritative grid. Ready toggles, route changes and removing/re-adding seats do not reroll the same field. A join, departure or model change can change eligibility before lock. The grid is frozen once loading starts.

- The normal pool is 200–400 stock hp: Pico S (228), Sora R (265), Oria LX (354), Kestrel V8 (398). Within that pool, a model cannot exceed the participating humans’ best power-to-weight ratio by more than 18% or their highest rated speed by more than 40 km/h.
- If all human entries are below 200 hp, stay below 200 hp and cap the advantage at 17% in hp/tonne and 30 km/h rated speed. A Yarix-only room therefore draws Yarix/Volf, not a 398 hp V8.
- If **any** human selects the stock speed leader, expand the draw to all models of at least 200 hp, including that leader. A bot *may* take an Ion Z10; it is not guaranteed or reserved for the owner. Reverting the last human Ion removes that eligibility immediately.
- No CPU engine, grip, route, rewards, price, career lineup or physics parameters change. Network protocol 7 is required for the release’s shared physical race closures, not for the shuffled car IDs. Course/save version remains 2.

Run `node --import tsx scripts/qa-bot-garage.ts` for the stock straight-line bench and seeded draws. Example: same dry level surface, Balanced, stock, no NOS, 100 Hz and 118.5 s under throttle: Ion 305.6 km/h, Velis 267.7 km/h; rated maxima 313/275. Over 1024 deterministic room seeds, with a Yarix owner and Ion guest the first bot drew Ion 156 times. Without a human Ion it is not in the pool.

`tests/botGarage.test.ts` covers both directions of a guest’s eligibility change, leaving, readiness and frozen authoritative models. `tests/directLobby.test.ts` exercises the real invite handlers with in-process delivery doubles. `node --import tsx scripts/qa-lobby-transport.mjs --reconnect` runs two actual SDK/Link clients through comparable, unlocked and re-locked classes, then the full six-place race over loopback WebSocket. These are not public ICE or human-driving tests.
