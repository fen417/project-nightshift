# Working in NIGHTSHIFT

- Start with README.md and HANDOFF.md; open ARCHITECTURE.md, GAME_DESIGN.md, ROADMAP.md or ART_DIRECTION.md only for the relevant subsystem.
- Runtime roots: src/, shared/, server/, assets/, public/. Respect the existing game and version.
- Keep production build, Yandex build, release smoke, model-generation pipeline and license metadata intact. Run npm run check and the relevant build; verify changed behavior via the actual game.
- Historical QA and reference assets are available on demand at commit 47b4dbdf2c00340aa65731e51e97849fa6342d6c. Do not load the complete historic tree by default. Use the archived tests selectively in a separate worktree; do not claim they pass on changed code without running them.
- Keep temporary scripts, screenshots, exported reports, logs, archives and benchmark output outside the tracked tree. Use a targeted test only if needed for ongoing maintenance; do not reintroduce the historical QA suite wholesale.
- No history rewrite or release publication as a side effect of maintenance.
