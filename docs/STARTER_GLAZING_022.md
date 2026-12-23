# Starter glazing and mirrors | 0.21.0 → 0.22.0
Scope: fictional five-door starter bodies only. Openings reference real silhouettes, not purported OEM glass patterns. No third-party photos are included in game assets or comparison sheets.

## Identify first, then fit
- **Yarix SCP-10**: first-generation Toyota Yaris/Vitz XP10, SCP10 (1.0); the contemporary European five-door 1.3 press photos show the comparable greenhouse, not the same engine/trim. [Toyota first-gen press pack](https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Gen1-Yaris-archive-press-pack.pdf), [1999–2003 five-door exteriors](https://media.toyota.co.uk/images/yaris-1-3-litre-exterior-1999-2003/): T826 profile, T832 almost frontal and T830 front quarter. Black mirror housing and sail at front door, compact rounded screen surrounds. Enlarged lower wiper well and upper steel header; moved smaller black housing forward.
- **Volf Plus**: launch-generation Golf Plus (Europe 2005, Golf V architecture), neither regular Golf nor later Sportsvan. [VW launch generation](https://www.volkswagen-newsroom.com/en/golf-plus-3604), [side/rear quarter DB2004AU01589](https://www.volkswagen-newsroom.com/en/images/detail/volkswagen-golf-plus-3428), [front quarter DB2004AU01582](https://www.volkswagen-newsroom.com/en/images/detail/volkswagen-golf-plus-8947). Tall body should not be shortened. Black forward quarter-light division, body-coloured mirror with repeater near the leading door edge. Largest forward correction of the three.
- **Koralla Verto**: European seven-seat Corolla Verso launched May 2004, not compact Japanese first Corolla Spacio/Corolla Verso or separate Toyota Verso 2009. [Toyota UK April 2004 launch](https://media.toyota.co.uk/the-new-toyota-corolla-verso/), [2004–2007 exterior photos](https://media.toyota.co.uk/images/corolla-verso-exterior-2004-2007/): cc5 profile, b20 near-front, ba12 front quarter. Largest clear opening retained; painted wide mirror pedestal bolted to door below belt, dark seam at foot, separate forward triangle. Plain mirror housing; the on-body side repeater remains on the wing.

## What can be estimated from photos
On near-side views mark projected centre of the near-side rear wheel R, front wheel F, and middle of the mirror mounting foot M. Setback = (F−M)/(F−R); does not depend on uniform image resizing. Approximate manually read triplets, x in diagnostic resized crops (same coordinate origin for all three points within a row):
- T826: R≈135, F≈424, M≈358 → 23% of the wheelbase (reading error about ±2 points).
- DB2004AU01589 (rear quarter, **not orthographic**): R≈229, F≈404, M≈363 → 23–24% (allow about ±5 points for parallax).
- cc5: R≈137, F≈395, M≈342/343 → 20–21% (about ±2 points).

Front / near-frontal press shots were used to check glass corners, visible dark border, sill below the wipers, painted roof header, mirror relationship and relative screen heights; side shots check mirror feet, fixed leading panes and A-pillar junctions. A press photo at an unknown pitch/focal length is not an orthographic dimension. The new aperture parameters are an art fit, **not OEM millimetre measurements from these photos**. Maker photos show both compact MPVs have genuinely tall glazing, so Verto was not cut back as much as Yarix. Existing game overall lengths and 2370/2578/2750 mm wheelbases were untouched, as were physical colliders and suspension.

## Repeatable game geometry measurements
See measurements.json. The front projected clear opening is the main visibility measure, *not* outer panel area or sloped sheet area. Sample twin left/right edge and centre shape on the original and new parametric surface in front orthographic x/y, with the game catalogue x scale. Baseline excludes old black frit (0.032 at centre top/bottom, per-side 0.045 plus the old corner taper); new shape uses the actual tint-mesh boundaries. Front projected area is integrated over a 72×72 grid; centre clear height is vertical y difference, width is measured midway up the aperture. Setback uses the mount centre behind the front axle divided by wheelbase. On the published 0.22.0 source revision `95804b9`, `blender --background --factory-startup --python tools/vehicles/assess-projections.py` reproduces these measurements; later silhouette revisions may produce different values.

| Game model | Centre height, mm | Width midway, mm | Projected area, m² | Area Δ | Mirror setback, % wheelbase |
| --- | ---: | ---: | ---: | ---: | ---: |
| Yarix | 490 → 420 | 1268 → 1219 | .600 → .488 | −18.5% | 28.5 → 22.3 |
| Volf | 515 → 453 | 1367 → 1327 | .681 → .577 | −15.3% | 33.5 → 25.3 |
| Verto | 531 → 485 | 1383 → 1358 | .711 → .632 | −11.0% | 23.1 → 19.2 |

Front pane/steel/frit/cowl are separate adjacent geometry on the same support curve, not overlays on a bigger transparent panel. The glass-only rain pass, wipe projections and stock optics are retained. Medium and distant traffic shells now use the same aperture parameters; geometry tests cover the render mesh, both fallback tiers, mirror optic height/station and indicator location. Original interior enclosure tests remain; body-envelope checks include solid forward frame where there is *no* glass; wiper-contact rays test the actual transparent aperture independently.

## Body dimensions, final GLB vs manufacturer

The same method as models.test.ts: stock parts only, longitudinal mesh extrema, painted body width below 0.86 m excluding mirrors, roof material maximum (not roof accessories), catalogue wheel sites. Millimetres; differences are measurements of the fictional model, not manufacturing tolerances.

| Prototype/model | OEM length × body width × height | Final measured mesh | OEM / game wheelbase |
| --- | --- | --- | --- |
| Yaris XP10 / Yarix | 3615 × 1660 × 1500 | 3637 × 1683 × 1473 | 2370 / 2370 |
| Golf Plus 2005 / Volf | 4206 × 1759 × 1580 | 4201 × 1773 × 1563 | 2578 / 2578 |
| Corolla Verso 2004 / Verto | 4360 × 1770 × 1620 | 4381 × 1792 × 1603 | 2750 / 2750 |

Sources: [Toyota 1999 specifications](https://media.toyota.co.uk/the-toyota-yaris-25-years-of-success/), [VW Self-Study Programme 338, p. 6](https://www.vaglinks.com/Docs/SSP/VWUSA.COM_SSP_338_VW_The_Golf_Plus_2005.pdf#page=6) (manufacturer document, archival copy), [Toyota Germany November 2004 press kit](https://www.toyota-media.de/blog/toyota-modelle/artikel/toyota-corolla-verso-kompakte-grossraumlimousine-mit-platz-fur-sieben/text). The same wheelbase is retained across the update; exterior extents are close to the reference, but detailed surfaces remain stylised rather than scan reproductions.

## Reproduction and visual artifacts
- npm run models -- yarix volf verto  (or a single key); only these three game GLBs rebuilt.
- node --import tsx scripts/render-starter-models.mjs  (optional car keys): stock 900×600, 32 render samples, WebP quality 92, geometry decoded by the game's own loader and processed by its coachwork/optics pipelines, plus its own stock wheels.
- NS_BODY_VIEWS=/absolute/folder node --import tsx scripts/render-starter-models.mjs renders front, side, three-quarter orthographic series, same camera/scale/lighting by version.
- **compare-studio.jpg**: same 3/4 studio setup and stock wheels, before vs after; **compare-front.jpg**, **compare-side.jpg**: same-camera orthographic detail. Original/final renders and export logs are supplied in the release QA archive. Source photography was consulted privately, not reproduced.
- Browser career master: mobile and desktop screenshots and assertions in the release QA archive. This validates shipped entry-point loading / model choices rather than just an isolated showcase.
- Live garage: entered through shipped menu (?qa, development checkout), selected stock IDs 7/8/9 under Chromium/SwiftShader, verified an enabled GLB coachwork with 38,336/42,312/40,674 vertices respectively; captured garage-7.png, garage-8.png, garage-9.png in the release QA archive; no fallback warnings or page errors. Geometry regression 11/11 and TypeScript clean. This is not a hardware-GPU performance claim.
