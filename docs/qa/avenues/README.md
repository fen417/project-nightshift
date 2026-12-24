# Liora: street atlas and route audit

The atlases are surveys of gameplay splines, not concept drawings or screenshots. Grey: original city; turquoise: Lumen; amber: new streets outside Lumen. Each dot is a routing node. The baseline is 03e0d38. The second map isolates the old-city changes. The third surveys the integrated city and Lumen on d2d3913.

| Survey | Roads | Real junctions (3+ arms) | T / four-way | All graph nodes |
| --- | ---: | ---: | ---: | ---: |
| [Baseline](before.svg), 33.56 km | 33 | 57 | 44 / 13 | 61 |
| [With the Liora links](after.svg), 40.43 km | 42 | 84 | 62 / 22 | 88 |
| [Integrated Liora + Lumen](combined.svg), 46.50 km | 54 | 110 | 72 / 38 | 114 |

## Design

- **West:** a long north–south quay and a dock-to-gardens avenue replace the drive round the exterior loop. Two secondary streets connect back into the existing garden neighbourhood without crossing the marina water.
- **Centre:** a north–south local street and eastbound avenue connect the old ring, viaduct, workshop district and postal street. Their entries leave the original shops, depot entrances and skywalk piers in place.
- **Foundry:** an 80 km/h freight spine and a shorter warehouse lane cut across the perimeter instead of requiring a full lap.
- Street roles are express road, avenue, street, local lane, industrial road and country road. Each new street supplies its own physical width, speed limit, surface finish and wear. All traffic and GPS turns use real junctions in the shared graph.
- Historical road IDs and stations stay unchanged. Old-Liora links follow the complete Lumen family rather than assuming a fixed ID. Save, route and signal IDs for the established city are not renumbered.

## Reproduce

- `node --import tsx scripts/qa-street-atlas.ts map.svg` exports the currently checked out world and prints exact counts.
- `node --import tsx --test tests/cityLinks.test.ts` verifies historical splines, all new street intersections against the actual sampled geometry, dry ground, GPS connectivity and routable ends.
- `node --import tsx scripts/qa-city-links-drive.ts` drives the stock player car on the dock-to-gardens GPS path, then drives the reverse journey. Both directions: 1,181.03 m route, 86.30 / 86.25 simulated seconds, maximum tracking deviation 0.665 m, maximum collision impulse reported by the player 0. This is a deterministic physics check, not a human lap time or a graphics benchmark.

## Civilian population

Previously every short city street started with at least two civilians, even a 100 m block. Extending the city under that rule added cars faster than road capacity. Keep every street populated, but use a minimum of one resident and scale by length for Lumen and the new municipal links. Original roads 0–21, the light pursuit population, network players, race bots, signal timing and collision rules are unchanged.

With only the old-city links, 143 cars still resulted in a maximum queue of 57.89 s during the 180 s full simulation. Applying the city-grid allocation to Lumen as well brings the full merged network to 144 civilians, compared with 133 on the original graph. Reproduce the full fixed-step check using `node --import tsx --test --test-name-pattern="civilian traffic clears" tests/roads.test.ts`.
