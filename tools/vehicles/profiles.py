"""Silhouette and section controls for the fictional cars.

Horizontal wheelbase and total width are additionally scaled by the per-car
dimensions in the shared catalogue, just like the physical collider and wheel sites.
"""
from dataclasses import dataclass
from pathlib import Path
import json


@dataclass(frozen=True)
class Profile:
    name: str
    height: float       # centre of roof
    belt: float         # door at glass
    nose: float         # front edge of bonnet
    boot: float         # trunk lid
    screen: float       # front glass lower extremity
    back: float         # rear glass lower extremity
    crown: float        # leading edge of roof
    sail: float         # trailing edge of roof
    roof_width: float   # half width
    front_drop: float   # roof fall to the windscreen header
    rear_drop: float    # roof fall to the rear window
    lift: float         # curvature of the A-pillar
    kick: float         # belt rise over the rear wheel
    front_end: float    # bumper datums, before the catalogue length scale
    rear_end: float
    gap: float          # clearance between tyre and arch
    haunch: float       # fender amplitude
    roundness: float    # plan view rounding of bumper
    undercut: float     # side concavity
    clearance: float    # lower sill
    quarter_base: float # rear limit of the side glass at the belt
    quarter_head: float # and at the upper rail
    fillet: float
    dip: float          # fall of rear glass at centre
    plate: float
    post: float         # longitudinal position of B-pillar
    jamb: float         # back of the last door
    color: tuple
    roof_front_power: float = 3   # steeper end tangent where the A-pillar rolls into the roof

    @property
    def compact(self):
        return self.name in ('yarix','volf','verto','kaddy')

    @property
    def wheel(self):
        return {'yarix':.292, 'volf':.316, 'verto':.32, 'kaddy':.316}.get(self.name,.34)

    @property
    def tall(self):
        return self.compact or self.name in ('hatch','suv')

    @property
    def four(self):
        return self.tall or self.name=='sedan'

    @property
    def exotic(self):
        return self.name in ('sport','gt')


# The game uses the same section data for its moving wipers and traffic shells.
shared = Path(__file__).resolve().parents[2] / 'shared'
sections = json.loads((shared / 'bodyProfiles.json').read_text(encoding='utf-8'))
glass = json.loads((shared / 'glazing.json').read_text(encoding='utf-8'))

# Aperture fractions, side pressing widths and model-specific mirror anchors.
starter_glazing = json.loads((shared / 'starterGlazing.json').read_text(encoding='utf-8'))

colors = {
    'coupe': (.7,.8,.92),
    'hatch': (.076,.59,.57),
    'fastback': (.88,.17,.023),
    'sedan': (.25,.41,1.),
    'suv': (.87,.46,.074),
    'gt': (.41,.23,1.),
    'sport': (.91,.034,.091),
    'yarix': (.79,.084,.054),
    'volf': (.067,.235,.62),
    'verto': (.486,.559,.49),
    'kaddy': (.169,.188,.191),
}
profiles = [Profile(name, color=colors[name], **params) for name, params in sections.items()]
