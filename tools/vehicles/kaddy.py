"""Volf Kaddy Maxi 1.6 D. Long-wheelbase seven-seater with two sliding doors.

All sections are in the shared vehicle frame. Apply SZ to recover physical
lengths. The sliding doors have independent skins and real jamb openings.
"""

from math import cos, hypot, pi, sin

from die import Die, bezier, chain, curve, mirror, oval, pane, parting, rolled_sheet
from hatch_kits import aero, install
from hatch_parts import arch_liner, axial, circular_optics, panel_edges, plate, pull, reflectors, wiper_well
from mesh import Shell, mix, ramp, steps
from profiles import glass
from volf import bell, chassis, cooling, medallion

SZ = 3.006 / 2.68
AX, TYRE, ARCH = 1.34, 0.316, 0.381
FLOOR, TOP, TAIL = 0.166, 1.42, 1.089
FRONT_EDGE, REAR_EDGE, REAR_CORNER = 1.772, 2.01, 2.003

# Almost vertical cargo walls, rolled rocker and a long, straight character
# line passing the front handle and terminating under the rear guide rail.
section = curve(
    [
        (0.14, 0.828),
        (0.166, 0.871),
        (0.19, 0.913),
        (0.216, 0.927),
        (0.239, 0.926),
        (0.247, 0.923),
        (0.257, 0.926),
        (0.273, 0.933),
        (0.292, 0.934),
        (0.318, 0.937),
        (0.345, 0.94),
        (0.455, 0.946),
        (0.634, 0.954),
        (0.8, 0.955),
        (0.837, 0.952),
        (0.865, 0.946),
        (0.902, 0.944),
        (0.935, 0.947),
        (0.976, 0.944),
        (1.038, 0.933),
        (1.069, 0.918),
        (1.103, 0.895),
        (1.16, 0.887),
        (1.321, 0.868),
        (1.465, 0.846),
        (1.591, 0.819),
        (1.677, 0.797),
        (1.726, 0.777),
        (1.795, 0.738),
    ]
)

# Die ordinate, height and depth on the centreline, then at the wing.
nose_rows = [
    (0.14, 0.14, 2.059, 0.14, FRONT_EDGE),
    (FLOOR, FLOOR, 2.086, FLOOR, FRONT_EDGE),
    (0.181, 0.181, 2.095, 0.181, FRONT_EDGE),
    (0.195, 0.195, 2.107, 0.195, FRONT_EDGE),
    (0.217, 0.217, 2.108, 0.217, FRONT_EDGE),
    (0.237, 0.237, 2.097, 0.237, FRONT_EDGE),
    (0.261, 0.261, 2.094, 0.261, FRONT_EDGE),
    (0.313, 0.313, 2.102, 0.313, FRONT_EDGE),
    (0.407, 0.407, 2.112, 0.407, FRONT_EDGE),
    (0.442, 0.442, 2.116, 0.442, FRONT_EDGE),
    (0.486, 0.486, 2.118, 0.486, FRONT_EDGE),
    (0.529, 0.529, 2.116, 0.529, FRONT_EDGE),
    (0.572, 0.572, 2.103, 0.572, FRONT_EDGE),
    (0.604, 0.604, 2.073, 0.604, FRONT_EDGE),
    (0.642, 0.642, 2.05, 0.642, FRONT_EDGE),
    (0.705, 0.705, 2.038, 0.705, 1.765),
    (0.771, 0.774, 2.016, 0.771, 1.754),
    (0.812, 0.806, 1.984, 0.804, 1.733),
    (0.862, 0.838, 1.937, 0.842, 1.701),
    (0.928, 0.876, 1.871, 0.876, 1.65),
    (1.029, 0.928, 1.757, 0.921, 1.576),
    (1.163, 0.997, 1.574, 0.973, 1.463),
    (1.278, 1.051, 1.422, 1.019, 1.352),
    (1.355, 1.08, 1.318, 1.049, 1.292),
    (TOP, 1.098, 1.244, 1.068, 1.244),
]
tail_rows = [
    (h, h, z, h, REAR_EDGE - 0.007 * ramp(0.964, TAIL, h))
    for h, z in [
        (0.14, 2.094),
        (FLOOR, 2.131),
        (0.201, 2.168),
        (0.216, 2.192),
        (0.247, 2.217),
        (0.276, 2.222),
        (0.318, 2.227),
        (0.371, 2.229),
        (0.405, 2.227),
        (0.445, 2.213),
        (0.472, 2.181),
        (0.482, 2.141),
        (0.498, 2.124),
        (0.512, 2.141),
        (0.541, 2.147),
        (0.629, 2.149),
        (0.782, 2.148),
        (0.901, 2.14),
        (0.956, 2.136),
        (1.037, 2.125),
        (TAIL, 2.119),
    ]
]
nose, tail = curve(nose_rows), curve(tail_rows)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.239)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 44)]
        + [(a + r / SZ, 0.239), (a + r / SZ, FLOOR)]
    )


def jig(m, p):
    def screen(q, v):
        # This elevation is also used by the real-time wiper shader.
        z = mix(p.screen, p.crown, v)
        width = mix(0.834 + 0.016 * bell(z + 0.55), p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        return (
            width * q,
            y + (1 - q * q) * mix(0.03, 0.045, v),
            z + glass['front'] * (1 - q * q) * sin(pi * v),
        )

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**p.roof_front_power - p.rear_drop * (1 - v) ** 3
        return q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v)

    def breadth(z, y):
        radius = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
        arch = 0.024 * bell((radius - 0.409) / 0.074) - 0.007 * (1 - ramp(0.36, 0.415, radius))
        crease = 0.006 * bell((y - 0.938) / 0.017) - 0.003 * bell((y - 0.877) / 0.021)
        x = section(y)[0] + arch + crease * (1 - ramp(1.34, 1.94, abs(z)))
        x -= 0.012 * bell((y - 0.351) / 0.032) * (1 - ramp(0.812, 0.95, abs(z)))
        x -= 0.02 * ramp(1.763, 2.014, -z) + 0.035 * ramp(1.48, 1.817, z)
        return x

    def flank(z, y):
        # Attach the sides to the exact header, roof and D-post stations.
        fade = 1
        if z >= p.screen:
            target, h, _ = screen(1, 0)
            dz = p.screen
            fade = 1 - ramp(p.screen, 1.56, z)
        elif z >= p.crown:
            target, h, _ = screen(1, (p.screen - z) / (p.screen - p.crown))
            dz = z
        elif z >= p.sail:
            target, h, _ = roof(1, (z - p.sail) / (p.crown - p.sail))
            dz = z
        else:
            v = max(0, (z + REAR_CORNER) / (p.sail + REAR_CORNER))
            target = mix(0.896, p.roof_width, v) + 0.012 * sin(pi * v)
            h = mix(TAIL, roof(1, 0)[1], v)
            dz = max(z, -REAR_CORNER)
            fade = 1 - ramp(REAR_CORNER, 2.039, -z)
        x = breadth(z, y) + (target - breadth(dz, h)) * ramp(h - 0.237, h, y) * fade
        return x, y, z

    def front(q, t):
        yc, zc, ye, ze = nose(t)
        u = abs(q)
        x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.874, 1.309, t)) * u**4 * (1 - u))
        z = mix(zc, ze, 0.265 * u * u + 0.354 * u**6 + 0.381 * u**12)
        y = mix(yc, ye, 0.44 * u * u + 0.56 * u**6)
        z += 0.008 * (1 - ramp(0.259, 0.318, u)) * ramp(0.422, 0.466, t) * (1 - ramp(0.55, 0.593, t))
        # Long paired bonnet ribs fan towards the mirrors.
        line = 0.479 + 0.314 * ramp(0.722, 1.51, t)
        rib = 0.011 * bell((u - line) / 0.053) - 0.003 * bell((u - line + 0.078) / 0.08)
        y += rib * ramp(0.769, 0.93, t) * (1 - ramp(1.32, TOP, t))
        return x, y, z

    def corner(u):
        return 0.07 * u * u + 0.2 * u**8 + 0.73 * u**18

    def rear(q, t):
        yc, zc, ye, ze = tail(t)
        u = abs(q)
        x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(1.033, TAIL, t)) * u**5 * (1 - u))
        z = mix(zc, ze, corner(u))
        # The number plate sits in a deep, rounded recess under the lamp plinth.
        r = max(0, u - 0.307)
        v = max(0, abs(t - 0.804) - 0.058)
        z -= 0.056 * (1 - ramp(0.012, 0.058, hypot(r, v)))
        return x, mix(yc, ye, u * u), -z

    def backlight(q, v):
        y = mix(TAIL, roof(1, 0)[1], v)
        z = mix(-REAR_CORNER, p.sail, v)
        reach = (-p.back - REAR_CORNER) * (1 - v)
        return (
            q * flank(z, y)[0],
            y + 0.045 * (1 - q * q) * v,
            z - (1 - corner(q)) * reach - 0.068 * (1 - q * q) * sin(pi * v),
        )

    smooth = rolled_sheet(flank)
    return (
        Die(m, smooth(front)),
        Die(m, smooth(rear), -1),
        Die(m, smooth(screen)),
        Die(m, smooth(roof), -1),
        Die(m, smooth(backlight), -1),
        [Die(m, lambda z, y, s=s: (s * flank(z, y)[0], y, z), -s) for s in (-1, 1)],
    )


SCUTTLE = chain(
    bezier((0.846, 1.062), (0.891, 1.059), (1.024, 1.056), (1.062, 1.058), 6),
    bezier((1.062, 1.058), (1.098, 1.062), (1.081, 1.093), (1.044, 1.126), 5),
    bezier((1.044, 1.126), (0.982, 1.181), (0.919, 1.236), (0.855, 1.285), 8),
    bezier((0.855, 1.285), (0.828, 1.304), (0.825, 1.294), (0.826, 1.259), 5),
    bezier((0.826, 1.259), (0.827, 1.177), (0.815, 1.063), (0.846, 1.062), 6),
)
DRIVER = chain(
    bezier((0.035, 1.081), (0.276, 1.074), (0.593, 1.065), (0.754, 1.061), 17),
    bezier((0.754, 1.061), (0.786, 1.061), (0.793, 1.066), (0.793, 1.102), 5),
    bezier((0.793, 1.102), (0.793, 1.237), (0.799, 1.304), (0.766, 1.331), 7),
    bezier((0.766, 1.331), (0.59, 1.48), (0.461, 1.577), (0.309, 1.614), 14),
    bezier((0.309, 1.614), (0.217, 1.634), (0.094, 1.641), (0.037, 1.641), 8),
    bezier((0.037, 1.641), (0.011, 1.641), (0.008, 1.637), (0.008, 1.605), 5),
    bezier((0.008, 1.605), (0.008, 1.397), (0.009, 1.231), (0.009, 1.108), 12),
    bezier((0.009, 1.108), (0.009, 1.084), (0.013, 1.081), (0.035, 1.081), 4),
)
# The rear panes form a single visual band. Their adjoining edges are
# straight and square, the two outside corners have a much larger radius.
SLIDE_GLASS = chain(
    bezier((-0.851, 1.114), (-0.669, 1.114), (-0.314, 1.114), (-0.241, 1.114), 17),
    bezier((-0.241, 1.114), (-0.153, 1.114), (-0.14, 1.153), (-0.139, 1.212), 7),
    bezier((-0.139, 1.212), (-0.137, 1.343), (-0.138, 1.459), (-0.139, 1.564), 9),
    bezier((-0.139, 1.564), (-0.139, 1.637), (-0.169, 1.66), (-0.241, 1.661), 7),
    bezier((-0.241, 1.661), (-0.383, 1.664), (-0.669, 1.666), (-0.851, 1.666), 17),
    bezier((-0.851, 1.666), (-0.877, 1.666), (-0.877, 1.666), (-0.877, 1.642), 4),
    [(-0.877, y) for y in steps(1.642, 1.138, 12)],
    bezier((-0.877, 1.138), (-0.877, 1.114), (-0.877, 1.114), (-0.851, 1.114), 4),
)
LUGGAGE = chain(
    bezier((-1.738, 1.114), (-1.52, 1.114), (-1.17, 1.114), (-0.922, 1.114), 19),
    bezier((-0.922, 1.114), (-0.896, 1.114), (-0.896, 1.114), (-0.896, 1.139), 4),
    [(-0.896, y) for y in steps(1.139, 1.641, 13)],
    bezier((-0.896, 1.641), (-0.896, 1.666), (-0.896, 1.666), (-0.922, 1.666), 4),
    bezier((-0.922, 1.666), (-1.136, 1.666), (-1.558, 1.667), (-1.707, 1.662), 18),
    bezier((-1.707, 1.662), (-1.778, 1.659), (-1.812, 1.645), (-1.822, 1.555), 7),
    bezier((-1.822, 1.555), (-1.835, 1.45), (-1.844, 1.297), (-1.844, 1.218), 9),
    bezier((-1.844, 1.218), (-1.844, 1.133), (-1.81, 1.114), (-1.738, 1.114), 7),
)

SLIDER = chain(
    [(-0.886, y) for y in steps(0.307, 1.687, 52)],
    bezier((-0.886, 1.687), (-0.886, 1.719), (-0.877, 1.727), (-0.852, 1.727), 5),
    bezier((-0.852, 1.727), (-0.605, 1.73), (-0.276, 1.729), (-0.092, 1.706), 22),
    bezier((-0.092, 1.706), (-0.049, 1.7), (-0.035, 1.683), (-0.035, 1.641), 6),
    [(-0.035, y) for y in steps(1.641, 0.357, 48)],
    bezier((-0.035, 0.357), (-0.035, 0.283), (-0.036, 0.262), (-0.073, 0.262), 7),
    [(z, 0.262) for z in steps(-0.073, -0.841, 22)],
    bezier((-0.841, 0.262), (-0.88, 0.262), (-0.886, 0.273), (-0.886, 0.307), 5),
)


def mirrors(d, s):
    m = d.m
    support = chain(
        bezier((0.723, 1.061), (0.759, 1.047), (0.808, 1.051), (0.825, 1.067), 5),
        bezier((0.825, 1.067), (0.826, 1.136), (0.821, 1.244), (0.806, 1.277), 6),
        bezier((0.806, 1.277), (0.759, 1.274), (0.726, 1.1), (0.723, 1.061), 7),
    )
    d.bevel('rubber', support, [(1, -0.028), (0.971, 0.01), (0.071, 0.018)])
    # Deep, unpainted pivot and a broad, rounded rectangular mirror.
    m.pod('rubber', (s * 0.954, 1.128, 0.764), (0.15, 0.091, 0.102), 0.44, 18, 8)
    m.pod('black', (s * 0.963, 1.133, 0.773), (0.102, 0.1, 0.104), 0.54, 18, 8)

    def casing(u, v, h):
        return (s * (1.047 + 0.127 * u), 1.189 + 0.097 * v + 0.006 * u, 0.737 + 0.026 * u + h)

    ring = oval(0, 0, 1, 1, 0.43, 44)

    def case(key, sections):
        m.parts[key].grid([[casing(u * k, v * k, h) for u, v in ring] for k, h in sections], loop=True)

    case(
        'black',
        [(0.991, 0.023), (1, -0.014), (0.988, -0.034), (0.94, -0.049), (0.892, -0.046), (0.871, -0.033)],
    )
    case(
        'rubber',
        [(0.008, 0.088), (0.49, 0.083), (0.85, 0.064), (0.961, 0.041), (0.991, 0.012), (0.99, 0.004)],
    )
    # One continuous optical plane. Tapered rings leave a pinhole and
    # produce four radial seams in the environment reflection.
    face = [casing(0.91 * u, 0.91 * v, -0.04) for u, v in ring]
    m.strip('wingglass', face, [casing(0, 0, -0.04)] * len(face), loop=True)


def moulding(d, z0, z1):
    def rub(a, t):
        k = ramp(0, 0.031, t) * ramp(1, 0.969, t)
        return d(mix(z0, z1, t), 0.624 + 0.023 * cos(a) * (0.48 + 0.52 * k), 0.004 + 0.014 * sin(a) * k)

    ts = [0, 0.008, 0.019, 0.04, *steps(0.063, 0.936, 14), 0.973, 0.99, 1]
    d.m.patch('rubber', steps(0, 2 * pi, 12)[:-1], ts, rub, loop=True)
    d.cord('seam', [(z, 0.603) for z in steps(z0, z1, 22)], 0.004, 0.0018)


def sliding_door(d, s, m):
    # This ring also cuts the real opening in the fixed side of the van.
    # Build the two door leaves into one set of movable material groups.
    leaf = Die(m, d.fn, d.side)
    leaf.sheet(
        'paint',
        SLIDER,
        [SLIDE_GLASS],
        steps(-0.878, -0.039, 22),
        sorted(
            steps(0.278, 1.698, 32)
            + [
                0.273,
                0.292,
                0.318,
                0.345,
                0.8,
                0.837,
                0.865,
                0.902,
                0.92,
                0.935,
                0.947,
                0.976,
                1.038,
                1.069,
                1.103,
            ]
        ),
    )
    pane(leaf, SLIDE_GLASS, (-0.503, 1.397), steps(-0.868, -0.138, 16), steps(1.119, 1.655, 14))
    # Flush lip, folded inner skin and weather strip. Extruding across X
    # keeps the opening uniform even at the shoulder and the rocker fold.
    for die, key, widths in [
        (d, 'paint', (0.001, 0.021, 0.091)),
        (d, 'rubber', (0.087, 0.132)),
        (leaf, 'seam', (0.002, 0.016, 0.056)),
    ]:
        die.m.parts[key].grid(
            [
                [
                    (x - s * w, y, z)
                    for x, y, z in [
                        die(z, h)
                        for z, h in (
                            SLIDER
                            if die is d
                            else [(mix(-0.46, a, 0.993), mix(0.995, b, 0.994)) for a, b in SLIDER]
                        )
                    ]
                ]
                for w in widths
            ],
            loop=True,
        )
    d.bevel('rubber', SLIDER, [(1.005, -0.073), (0.985, -0.083), (0.977, -0.117)])
    d.cord('black', SLIDER, -0.082, 0.009, 6, True)
    parting(leaf, SLIDER + SLIDER[:1], 0.0027)
    pull(leaf, -0.185, 0.888, False)
    moulding(leaf, -0.836, -0.046)
    # Ribbed black step well and three guides.
    d.m.pod('rubber', (s * 0.797, 0.285, -0.453), (0.227, 0.061, 0.834), 0.24, 24, 8)
    for x in (0.727, 0.76, 0.793, 0.826, 0.859):
        d.m.box('black', (s * x, 0.317, -0.453), (0.012, 0.007, 0.699))
    for h in (0.334, 1.678):
        d.m.box('seam', (s * (0.841 if h < 1 else 0.739), h, -0.508), (0.019, 0.017, 0.769))
    d.m.box('metal', (s * 0.867, 0.786, -0.85), (0.021, 0.059, 0.016))
    for y in (0.71, 0.862):
        d.m.box('black', (s * 0.844, y, -0.06), (0.031, 0.046, 0.012))
    # Rail in a shallow stamped return on the rear quarter.
    track = [(z, 0.96) for z in steps(-1.986, -0.891, 39)]
    d.route('black', track, [(-0.012, 0.002), (-0.01, 0.005), (0.007, 0.005), (0.012, 0.002)])
    d.route('paint', track, [(0.009, 0.004), (0.013, 0.012), (0.058, 0.008), (0.061, 0.001)])
    d.route('seam', track, [(0.061, 0.002), (0.064, 0.002)])
    d.cord('rubber', [(z, 0.953) for z in steps(-1.956, -0.901, 32)], 0.006, 0.003, 5)
    # The middle carriage follows the rail.
    m.box('black', (s * 0.902, 0.962, -0.857), (0.064, 0.035, 0.052))


def doors(d, s, bounds, leaf):
    m = d.m
    bottom = chain(
        [bounds[0]],
        outline(-AX),
        [(z, FLOOR) for z in steps(-0.91, 0.91, 12)],
        outline(AX),
        [(FRONT_EDGE, FLOOR)],
    )
    rim = chain(bottom, bounds[1:], bounds[:1])
    fuel = oval(-1.84, 0.828, 0.096, 0.081, 0.437, 36)
    outer = chain(
        bezier((0.811, 1.327), (0.809, 1.169), (0.809, 1.107), (0.832, 1.039), 11),
        bezier((0.832, 1.039), (0.866, 0.829), (0.898, 0.55), (0.858, 0.331), 16),
        bezier((0.858, 0.331), (0.85, 0.279), (0.842, 0.262), (0.798, 0.262), 6),
        [(z, 0.262) for z in steps(0.798, -0.013, 22)],
        bezier((-0.013, 0.262), (-0.031, 0.38), (-0.029, 0.834), (-0.026, 1.05), 16),
        [(-0.026, h) for h in steps(1.05, 1.679, 23)],
        bezier((-0.026, 1.679), (0.125, 1.681), (0.27, 1.661), (0.382, 1.636), 12),
        bezier((0.382, 1.636), (0.547, 1.593), (0.679, 1.462), (0.811, 1.327), 15),
    )
    windows = [(SCUTTLE, (0.913, 1.139)), (DRIVER, (0.34, 1.308)), (LUGGAGE, (-1.367, 1.393))]
    extra = [point for a in [-AX, AX] for shift in [0.016, 0.043, 0.086] for point in outline(a, shift)]
    d.sheet(
        'paint',
        rim,
        [edge for edge, _ in windows] + [SLIDER] + ([fuel] if s < 0 else []),
        steps(-2, 1.763, 76),
        sorted(
            steps(0.18, 0.73, 18)
            + steps(0.765, 1.723, 30)
            + [
                0.216,
                0.239,
                0.247,
                0.257,
                0.273,
                0.292,
                0.318,
                0.345,
                0.8,
                0.837,
                0.865,
                0.902,
                0.92,
                0.935,
                0.947,
                0.976,
                1.038,
                1.069,
                1.103,
            ]
        ),
        extra,
        cuts=[outer + outer[:1]],
    )
    if s < 0:
        d.bevel('seam', fuel, [(1.01, -0.003), (1, 0.001), (0.948, 0.001), (0.94, -0.004)])
        d.bevel('paint', fuel, [(0.95, -0.005), (0.944, 0), (0.803, 0.001), (0.01, 0)])
    for edge, c in windows:
        pane(d, edge, c, steps(-1.841, 1.079, 63), steps(1.06, 1.66, 16))
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, 0.021)
    for z, half, low, high in [(0.81, 0.019, 1.063, 1.31), (-0.009, 0.019, 1.08, 1.643)]:
        m.patch(
            'black',
            [-1, -0.92, 0, 0.92, 1],
            steps(0, 1, 16),
            lambda t, v: d(z + half * t, mix(low, high, v), 0.003 - 0.0025 * t**8),
        )
    parting(d, outer + outer[:1], 0.0024)
    parting(d, bezier((FRONT_EDGE, 0.627), (1.693, 0.627), (1.643, 0.605), (1.583, 0.576), 9))
    parting(d, bezier((-REAR_EDGE, 0.497), (-1.895, 0.494), (-1.773, 0.507), (-1.64, 0.497), 11))
    moulding(d, -0.018, 0.817)
    d.cord('rubber', [(z, 1.078 - 0.024 * z) for z in steps(0.013, 0.788, 26)], 0.002, 0.006, 7)
    pull(d, 0.118, 0.888, s < 0)
    mirrors(d, s)
    repeat = oval(0.944, 0.887, 0.049, 0.019, 0.49, 24)
    d.bevel('seam', repeat, [(1, 0), (0.96, 0.004), (0.025, 0.006)])
    d.bevel('opal', repeat, [(0.96, 0.004), (0.89, 0.008), (0.02, 0.009)])
    d.bevel('turnL' if s < 0 else 'turnR', repeat, [(0.714, 0.008), (0.514, 0.011), (0.014, 0.011)])
    for i in range(-3, 4):
        z = 0.944 + 0.011 * i
        d.cord('opal', [(z, 0.875), (z, 0.9)], 0.011, 0.0013, 4)
    sliding_door(d, s, leaf)


def greenhouse(m, f, b, w, r, g, flanks):
    leaf = Shell()
    rect, t, frows, brows, xs = panel_edges(
        f, b, w, r, g, flanks, lambda *args: doors(*args, leaf), FLOOR, nose_rows, tail_rows
    )
    m.parts.update({'slide__' + key: part for key, part in leaf.parts.items()})
    wind = oval(0, 0.467, 0.956, 0.434, 0.23, 92)
    rear = oval(0, 0.496, 0.871, 0.459, 0.217, 92)
    for d, edge in [(w, wind), (g, rear)]:
        d.sheet('paint', rect(t), [edge], steps(-0.976, 0.976, 38), steps(0.019, 0.981, 16))
        pane(d, edge, (0, 0.485), steps(-0.946, 0.946, 31), steps(0.03, 0.97, 17), False)
    r.sheet('roof', rect(t), us=xs[1:-1], vs=t[1:-1])
    for s in (-1, 1):
        r.cord('rubber', [(s * 0.912, v) for v in t], 0.002, 0.006, 8)
        g.cord('seam', [(s * (0.91 + 0.031 * v), v) for v in t], 0.001, 0.0028, 6)
    # Stamped ribs with tapered ends on the long roof.
    for q in (-0.691, -0.461, -0.23, 0, 0.23, 0.461, 0.691):
        m.patch(
            'roof',
            steps(-1, 1, 10),
            steps(0.06, 0.822, 30),
            lambda u, v: r(
                q + 0.036 * u,
                v,
                0.013 * (1 - u * u) ** 2 * ramp(0.06, 0.104, v) * ramp(0.822, 0.735, v) - 0.0008,
            ),
        )
    # Third brake light, rear window element and right-parked wiper.
    high = oval(0, 0.955, 0.171, 0.026, 0.427, 32)
    g.bevel('seam', high, [(1.04, 0), (1.01, 0.006), (0.01, 0.006)])
    g.bevel('ruby', high, [(1, 0.006), (0.948, 0.009), (0.001, 0.01)])
    g.bevel('tail', high, [(0.89, 0.009), (0.86, 0.011), (0.02, 0.012)])
    for j in range(11):
        v = 0.177 + 0.063 * j
        g.cord('metal', [(q, v) for q in steps(-0.772, 0.772, 21)], -0.0003, 0.00064, 3)
    pivot = g(0, 0.135, 0.03)
    m.pod('black', pivot, (0.064, 0.054, 0.054), 0.769)
    m.tube(
        'rubber',
        [pivot, g(0.073, 0.129, 0.034), g(0.373, 0.142, 0.032), g(0.464, 0.146, 0.023)],
        0.014,
        8,
        0.72,
    )
    g.cord('black', [(q, 0.137 + 0.012 * q) for q in steps(0.133, 0.743, 20)], 0.014, 0.0085, 7)
    return rect(frows), rect(brows)


# The grille and both headlamps carry the leading edge of the bonnet.
BROW = chain(
    bezier((0.502, 0.779), (0.581, 0.801), (0.692, 0.851), (0.792, 0.877), 15),
    bezier((0.792, 0.877), (0.829, 0.887), (0.866, 0.89), (0.882, 0.874), 7),
)
HEAD = chain(
    BROW,
    bezier((0.882, 0.874), (0.913, 0.847), (0.891, 0.751), (0.827, 0.689), 10),
    bezier((0.827, 0.689), (0.769, 0.633), (0.595, 0.624), (0.449, 0.63), 14),
    bezier((0.449, 0.63), (0.408, 0.632), (0.404, 0.638), (0.429, 0.679), 6),
    bezier((0.429, 0.679), (0.457, 0.722), (0.478, 0.775), (0.502, 0.779), 7),
)
HALF = chain(
    bezier((0, 0.642), (0.123, 0.642), (0.313, 0.642), (0.391, 0.642), 12),
    bezier((0.391, 0.642), (0.41, 0.644), (0.472, 0.763), (0.485, 0.776), 9),
)
GRILLE = chain(HALF, [(q, 0.776) for q in steps(0.485, -0.485, 34)], mirror(HALF))
MOUTH = chain(
    bezier((0, 0.23), (0.323, 0.23), (0.62, 0.243), (0.775, 0.27), 16),
    bezier((0.775, 0.27), (0.86, 0.281), (0.879, 0.364), (0.864, 0.413), 9),
    bezier((0.864, 0.413), (0.861, 0.43), (0.84, 0.434), (0.809, 0.434), 5),
    bezier((0.809, 0.434), (0.567, 0.432), (0.215, 0.432), (0, 0.432), 16),
)
LOWER = chain(MOUTH, mirror(MOUTH))
LIGHT = oval(0.881, 0.881, 0.114, 0.178, 0.239, 56)


def headlights(f, s):
    m = f.m
    at, rim = axial(f, s)
    c = (0.662, 0.73)
    rim('paint', HEAD, [(1.021, -0.005), (1, 0), (0.981, -0.022)], c)
    rim(
        'black',
        HEAD,
        [(1, -0.018), (0.994, 0.001), (0.936, 0), (0.918, -0.062), (0.521, -0.093), (0.003, -0.104)],
        c,
    )
    rim(
        'metal',
        HEAD,
        [(0.937, -0.018), (0.897, -0.013), (0.846, -0.042), (0.681, -0.074), (0.004, -0.092)],
        c,
    )
    rim('bright', HEAD, [(0.926, -0.011), (0.916, -0.003), (0.893, -0.007), (0.863, -0.022)], c)
    reflectors(f, s, [(0.557, 0.721, 0.06, 0.055), (0.724, 0.754, 0.083, 0.076)])

    # Fine fluting of the clear strip above the inner reflector.
    def fluting(t, v, h):
        u = mix(0.514, 0.688, t)
        base = 0.745 + 0.064 * t
        return at(u, base + v * (0.024 - 0.015 * t), h)

    m.patch('opal', steps(0, 1, 28), [0, 0.48, 1], lambda t, v: fluting(t, v, -0.007))
    m.patch(
        'turnL' if s < 0 else 'turnR', steps(0.04, 0.53, 15), [0.1, 0.84], lambda t, v: fluting(t, v, -0.003)
    )
    for t in steps(0, 1, 23):
        m.tube('bright', [fluting(t, v, -0.001) for v in (0, 1)], 0.0016, 5)
    m.tube('black', [at(u, t, -0.004) for u, t in BROW], 0.006, 6)
    for i in range(6):
        u = 0.817 + 0.008 * i
        m.tube('bright', [at(u, y, -0.015) for y in steps(0.701 + 0.009 * i, 0.845, 6)], 0.0021, 5)
    rim(
        'opticglass', HEAD, [(0.986, 0.002), (0.917, 0.008), (0.71, 0.013), (0.387, 0.018), (0.008, 0.019)], c
    )


def intake(f):
    m = f.m
    cooling(f, GRILLE, (0, 0.709), [(0.685, 0.425), (0.731, 0.453)], 'black')
    for y, width in [(0.686, 0.422), (0.732, 0.451)]:
        f.route(
            'rubber',
            [(u, y) for u in steps(-width, width, 44)],
            [(-0.008, -0.006), (-0.006, 0.002), (0.005, 0.003), (0.008, -0.006)],
        )
    medallion(m, f, 0, 0.71, 0.935)
    cooling(
        f, LOWER, (0, 0.341), [(0.267, 0.473), (0.305, 0.504), (0.344, 0.526), (0.384, 0.538), (0.418, 0.552)]
    )
    # Fog-light inserts flank the five lower grille fins.
    blade = chain(
        bezier((0, 0.243), (0.157, 0.243), (0.345, 0.249), (0.446, 0.254), 14),
        bezier((0.446, 0.254), (0.493, 0.257), (0.506, 0.284), (0.555, 0.43), 11),
    )
    f.cord('black', chain(mirror(blade), blade), 0.001, 0.0042, 6)
    for s in (-1, 1):
        at, rim = axial(f, s)
        insert = chain(
            blade[14:],
            bezier((0.555, 0.43), (0.687, 0.432), (0.783, 0.432), (0.831, 0.43), 8),
            bezier((0.831, 0.43), (0.882, 0.43), (0.883, 0.3), (0.775, 0.279), 11),
            bezier((0.775, 0.279), (0.681, 0.261), (0.569, 0.256), (0.446, 0.254), 9),
        )
        rim(
            'rubber',
            insert,
            [(1, -0.046), (1, 0.001), (0.957, 0.003), (0.654, -0.002), (0.01, -0.015)],
            (0.688, 0.345),
        )
        _, dish = circular_optics(f, s)
        lamp = oval(0.727, 0.347, 0.069, 0.057, 1, 40)
        dish('black', lamp, [(1.177, -0.041), (1.134, 0.006), (0.883, 0.009), (0.603, -0.028), (0.01, -0.03)])
        dish(
            'bright',
            lamp,
            [(1, 0.006), (0.949, 0.013), (0.891, 0.014), (0.807, 0.004), (0.415, -0.009), (0.01, 0)],
        )
        dish('opal', lamp, [(0.769, 0.005), (0.537, 0.012), (0.01, 0.017)])
        dish('opticglass', lamp, [(0.908, 0.013), (0.689, 0.018), (0.29, 0.021), (0.02, 0.022)])
        for u in (0.339, 0.847):
            rim('seam', oval(u, 0.526, 0.012, 0.011, 1, 16), [(1, 0.001), (0.751, 0.0016)])
    plate(m, True, 0.515, 0.491, 0.115, 2.138)


def taillights(b, s):
    m = b.m
    at, rim = axial(b, s)
    c = (0.881, 0.881)
    rim('paint', LIGHT, [(1.018, -0.007), (1, 0), (0.989, -0.02)], c)
    rim('seam', LIGHT, [(0.999, -0.011), (0.994, 0.002), (0.95, 0.003), (0.932, -0.025), (0.01, -0.04)], c)
    rim('lens', LIGHT, [(0.971, -0.009), (0.955, 0.005), (0.827, 0.008), (0.55, 0.01), (0.01, 0.009)], c)
    # Four separate stepped chambers under a wraparound lens.
    for y, h, key in [
        (0.766, 0.052, 'tail'),
        (0.852, 0.03, 'reverse'),
        (0.92, 0.029, 'turnL' if s < 0 else 'turnR'),
        (0.999, 0.048, 'tail'),
    ]:
        edge = oval(0.881, y, 0.102, h, 0.345, 32)
        red = key == 'tail'
        rim('ruby' if red else 'opal', edge, [(1, 0.008), (0.93, 0.012), (0.25, 0.014), (0.023, 0.013)])
        rim(key, edge, [(0.86 if red else 0.62, 0.014), (0.67 if red else 0.58, 0.018), (0.02, 0.021)])
        for i in range(-3, 4):
            hh = y + h * i * 0.23
            m.tube('ruby' if red else 'opal', [at(u, hh, 0.02) for u in steps(0.787, 0.975, 10)], 0.0017, 5)
        for i in range(-5, 6):
            u = 0.881 + 0.016 * i
            m.tube(
                'lens' if red else 'bright', [at(u, y + h * j, 0.021) for j in (-0.77, 0, 0.77)], 0.00089, 4
            )
    rim(
        'opticglass',
        LIGHT,
        [(0.984, 0.004), (0.944, 0.019), (0.731, 0.024), (0.392, 0.028), (0.01, 0.028)],
        c,
    )


def lettering(b, label, u, y):
    strokes = {
        'K': [[(0, 0), (0, 1)], [(1, 1), (0, 0.39)], [(0.36, 0.627), (1, 0)]],
        'A': [[(0, 0), (0.46, 1), (0.57, 1), (1, 0)], [(0.21, 0.36), (0.812, 0.36)]],
        'D': [[(0, 0), (0, 1), (0.72, 1), (1, 0.795), (1, 0.202), (0.72, 0), (0, 0)]],
        'Y': [[(0, 1), (0.5, 0.49), (1, 1)], [(0.5, 0.49), (0.5, 0)]],
        'T': [[(0, 1), (1, 1)], [(0.5, 1), (0.5, 0)]],
        'I': [[(0.5, 1), (0.5, 0)]],
    }
    for i, ch in enumerate(label):
        for stroke in strokes[ch]:
            path = [(u + 0.031 * i + 0.022 * q + 0.003 * h, y + h * 0.021) for q, h in stroke]
            b.cord('metal', path, 0.002, 0.0031, 6)
            b.cord('bright', path, 0.005, 0.0023, 6)


def ends(m, f, b, w, fedge, bedge):
    join = bezier((0.485, 0.776), (0.491, 0.777), (0.496, 0.778), (0.502, 0.779), 2)
    line = bezier((0.792, 0.877), (0.834, 1.023), (0.861, 1.258), (0.922, TOP - 0.029), 28)
    half = chain([(q, 0.776) for q in steps(0, 0.485, 17)], join, BROW[:16], line)
    hem = chain(mirror(half), half, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    xs = sorted(
        set(
            steps(-0.984, 0.984, 56)
            + [
                s * q
                for s in (-1, 1)
                for q in (0.28, 0.312, 0.36, 0.397, 0.422, 0.45, 0.922, 0.961, 0.986, 0.993)
            ]
        )
    )
    ys = sorted(set(steps(0.18, 1.412, 58) + [e[0] for e in nose_rows[2:-1]]))
    f.sheet('paint', fedge, [HEAD, mirror(HEAD), GRILLE, LOWER], xs, ys, inlay=('hood', hem))
    b.sheet(
        'paint',
        bedge,
        [LIGHT, mirror(LIGHT)],
        xs,
        sorted(set(steps(0.18, TAIL - 0.004, 48) + [e[0] for e in tail_rows[2:-1]])),
        [(s * u, y) for y in steps(0.68, 0.922, 16) for u in (0.303, 0.318, 0.338, 0.362) for s in (-1, 1)],
    )
    wiper_well(m, f, w, TOP)
    intake(f)
    for s in (-1, 1):
        headlights(f, s)
        taillights(b, s)
        parting(f, [(s * q, t) for q, t in line])
        parting(f, [(s * q, t) for q, t in join])
        parting(f, bezier((s * 0.823, 0.687), (s * 0.883, 0.649), (s * 0.93, 0.629), (s, 0.627), 11))
        parting(b, [(s * 0.91, y) for y in steps(1.055, TAIL, 4)])
        parting(
            b,
            chain(
                [(s * 0.91, y) for y in steps(0.706, 0.541, 12)],
                bezier((s * 0.91, 0.541), (s * 0.91, 0.509), (s * 0.878, 0.498), (s * 0.856, 0.498), 6),
                [(s * q, 0.498) for q in steps(0.856, 0, 24)],
            ),
        )
        parting(b, [(s * q, 0.497) for q in steps(0.859, 1, 9)])
        for u in (0.347, 0.842):
            ring = oval(s * u, 0.338, 0.016, 0.014, 1, 20)
            b.bevel('seam', ring, [(1.03, 0), (1, 0.004), (0.12, 0.005)])
            b.bevel('paint', ring, [(0.828, 0.005), (0.764, 0.007), (0.11, 0.007)])
        m.pod('opal', (s * 0.119, 0.873, -2.13), (0.063, 0.009, 0.022), 0.63, 14, 6)
    m.patch('rubber', steps(-1, 1, 60), steps(FLOOR, 0.215, 8), lambda q, t: b(q, t, 0.002))
    b.cord('seam', [(q, 0.216) for q in steps(-1, 1, 60)], 0.002, 0.0025, 6)
    medallion(m, b, 0, 0.998, 0.935)
    # Cast lamp carrier above the plate, mechanical latch below it.
    m.pod('seam', (0, 0.902, -2.121), (0.68, 0.061, 0.071), 0.27, 32, 8)
    m.pod('paint', (0, 0.904, -2.128), (0.675, 0.056, 0.076), 0.331, 32, 8)
    latch = oval(0, 0.628, 0.109, 0.037, 0.372, 36)
    b.bevel('seam', latch, [(1.03, 0), (1, 0.005), (0.014, 0.006)])
    b.bevel('rubber', latch, [(0.99, 0.004), (0.91, 0.011), (0.703, 0.01), (0.695, 0.006)])
    b.cord('metal', [(u, 0.64) for u in steps(-0.084, 0.084, 10)], 0.012, 0.0029, 6)
    lettering(b, 'KADDY', -0.691, 0.865)
    lettering(b, 'TDI', 0.592, 0.865)
    plate(m, False, 0.804, 0.518, 0.115, -2.101)
    return hem, xs, ys


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p)
    edges = greenhouse(m, f, b, w, r, g, flanks)
    cut = ends(m, f, b, w, *edges)
    chassis(m, f, b)
    m.box('black', (0, 0.281, -1.933), (1.789, 0.127, 0.274))
    m.ring('metal', (-0.415, 0.14, -2.112), [(0.028, 0.117), (0.028, -0.106), (0.022, -0.108)], 20)
    m.ring('black', (-0.415, 0.14, -2.112), [(0.022, -0.108), (0.006, -0.097)], 20)
    install(m, p, f, b, r, flanks, outline, cut, ARCH)
    aero(m, f, b, flanks, outline, kaddy=True)
