"""Silhouette and section controls for the fictional cars.

Horizontal wheelbase and total width are additionally scaled by the per-car
dimensions in the shared catalogue, just like the physical collider and wheel sites.
"""
from dataclasses import dataclass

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
    haunch: float       # fender amplitude
    roundness: float    # plan view rounding of bumper
    undercut: float     # side concavity
    clearance: float    # lower sill
    color: tuple

    @property
    def compact(self):
        return self.name in ('yarix','volf','verto')

    @property
    def wheel(self):
        return {'yarix':.292, 'volf':.316, 'verto':.32}.get(self.name,.34)

    @property
    def tall(self):
        return self.compact or self.name in ('hatch','suv')

    @property
    def four(self):
        return self.tall or self.name=='sedan'

    @property
    def exotic(self):
        return self.name in ('sport','gt')


profiles=[
    # Sora R — rising belt, inset door and a low three-light fast roof.
    Profile('coupe',1.335,.879,.691,.925,1.044,-1.712,.251,-.804,.629,.082,.226,.065,.142,(.7,.8,.92)),
    # Pico S — short roof cantilever, vertical hatch and high-set tail lamps.
    Profile('hatch',1.527,.892,.736,.933,1.223,-2.094,.397,-1.566,.693,.049,.214,.029,.163,(.076,.59,.57)),
    # Kestrel — wide shoulders, cab back, long power bulge.
    Profile('fastback',1.364,.943,.829,.967,.871,-1.865,.14,-.949,.681,.082,.126,.046,.158,(.88,.17,.023)),
    # Oria — higher three-box profile, long rear door and a separate boot lid.
    Profile('sedan',1.447,.899,.757,.909,1.122,-1.555,.334,-.871,.673,.043,.212,.032,.157,(.25,.41,1.)),
    # Terra — high step, raised roof, flatter windscreen, square section.
    Profile('suv',1.764,1.061,.981,1.041,1.001,-2.064,.522,-1.698,.765,.066,.096,.021,.204,(.87,.46,.074)),
    # Velis — flowing long rear window and an arched front fender.
    Profile('gt',1.324,.839,.654,.877,.93,-1.944,.175,-.616,.616,.091,.259,.081,.129,(.41,.23,1.)),
    # Ion — forward canopy, rear air galleries and flying buttresses.
    Profile('sport',1.219,.802,.611,.86,1.314,-1.375,.428,-.481,.593,.11,.289,.104,.121,(.91,.034,.091)),
    # Compact five-door with a short tail, sloping bonnet and bubble roof.
    Profile('yarix',1.499,.862,.709,.995,1.269,-2.086,.348,-1.222,.635,.045,.343,.036,.156,(.79,.084,.054)),
    # High seating position, distinct A-pillar quarterlight and a nearly upright hatch.
    Profile('volf',1.584,.917,.801,1.014,1.394,-2.133,.495,-1.629,.694,.053,.235,.021,.158,(.067,.235,.62)),
    # Three-row wedge, long D-pillar glass and a kicked-up rear shoulder.
    Profile('verto',1.617,.952,.775,1.113,1.529,-2.131,.318,-1.612,.695,.051,.273,.043,.165,(.486,.559,.49)),
]
