"""Koralla Verto, first-series European AR10, seven seats.

Use local metres before the catalogue scales. The wheel hubs are fixed at
+/-1.34. The shoulders run from the swept headlamps to the outer corners of
the high tail lights. The bottom of the rear glass is lower in the centre.
"""

from math import cos, exp, hypot, pi, sin, sqrt

from die import Die, bezier, chain, curve, mirror, oval, pane, parting, rolled_sheet, scale
from hatch_kits import aero, install
from hatch_parts import arch_liner, axial, circular_optics, panel_edges, plate, pull, reflectors, wiper_well
from mesh import mix, ramp, steps

from profiles import glass

SZ = 2.75 / 2.68
SX = 0.915
FLOOR, TOP, TAIL = 0.166, 1.42, 1.11
AX, TYRE, ARCH = 1.34, 0.320, 0.375
REAR_CORNER = 1.806

# Folded sill, lower hollow, high waist and inset side glass.
section = curve(
    [
        (0.14, 0.823),
        (0.166, 0.871),
        (0.203, 0.904),
        (0.226, 0.912),
        (0.24, 0.908),
        (0.256, 0.916),
        (0.307, 0.929),
        (0.416, 0.94),
        (0.541, 0.947),
        (0.706, 0.953),
        (0.795, 0.95),
        (0.823, 0.947),
        (0.854, 0.939),
        (0.887, 0.916),
        (0.929, 0.874),
        (0.96, 0.865),
        (1.075, 0.836),
        (1.24, 0.796),
        (1.39, 0.751),
        (1.5, 0.694),
        (1.62, 0.61),
    ]
)

# Longitudinal sections. Die parameter, centre height/depth, shoulder height/depth.
# The nose turns up as it passes the grille and continues into a short bonnet.
nose_rows = [
    (0.142, 0.151, 2.115, 0.142, 1.795),
    (FLOOR, 0.166, 2.135, FLOOR, 1.795),
    (0.178, 0.178, 2.151, 0.178, 1.795),
    (0.194, 0.194, 2.156, 0.194, 1.795),
    (0.211, 0.212, 2.152, 0.211, 1.795),
    (0.236, 0.236, 2.145, 0.236, 1.795),
    (0.282, 0.282, 2.153, 0.282, 1.795),
    (0.355, 0.355, 2.169, 0.355, 1.795),
    (0.399, 0.399, 2.182, 0.399, 1.795),
    (0.468, 0.468, 2.182, 0.468, 1.795),
    (0.505, 0.505, 2.17, 0.505, 1.795),
    (0.541, 0.541, 2.146, 0.541, 1.795),
    (0.581, 0.581, 2.128, 0.581, 1.795),
    (0.66, 0.658, 2.082, 0.661, 1.795),
    (0.715, 0.694, 2.045, 0.715, 1.782),
    (0.777, 0.727, 1.996, 0.753, 1.744),
    (0.878, 0.773, 1.897, 0.796, 1.656),
    (0.994, 0.821, 1.782, 0.829, 1.55),
    (1.074, 0.853, 1.69, 0.848, 1.48),
    (1.19, 0.895, 1.556, 0.882, 1.396),
    (1.34, 0.945, 1.383, 0.921, 1.287),
    (TOP, 0.97, 1.227 + glass['vertoCowl'], 0.94, 1.227),
]
tail_rows = [
    (0.145, 0.145, 1.894, 0.145, 1.78),
    (FLOOR, FLOOR, 1.934, FLOOR, 1.78),
    (0.194, 0.194, 1.969, 0.194, 1.78),
    (0.242, 0.242, 1.998, 0.242, 1.78),
    (0.311, 0.311, 2.027, 0.311, 1.78),
    (0.385, 0.385, 2.047, 0.385, 1.78),
    (0.446, 0.446, 2.059, 0.446, 1.78),
    (0.481, 0.481, 2.061, 0.481, 1.78),
    (0.51, 0.51, 2.052, 0.51, 1.78),
    (0.532, 0.532, 2.022, 0.532, 1.78),
    (0.546, 0.546, 1.999, 0.546, 1.78),
    (0.568, 0.568, 1.998, 0.568, 1.78),
    (0.635, 0.635, 2.003, 0.635, 1.78),
    (0.708, 0.708, 2.013, 0.708, 1.771),
    (0.802, 0.802, 2.019, 0.802, 1.758),
    (0.846, 0.846, 2.015, 0.846, 1.732),
    (0.892, 0.888, 2.011, 0.892, 1.675),
    (0.963, 0.916, 2.006, 0.963, 1.582),
    (1.064, 0.935, 1.999, 1.064, 1.708),
    (TAIL, 0.941, 1.996, TAIL, REAR_CORNER),
]
nose, tail = curve(nose_rows), curve(tail_rows)


def bell(x):
    return exp(-x * x)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.23)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 48)]
        + [(a + r / SZ, 0.23), (a + r / SZ, FLOOR)]
    )


def jig(m, p):
    def screen(q, v):
        # Windscreen.ts uses this same section to position the two moving blades.
        z = mix(p.screen, p.crown, v)
        x = mix(0.834 + 0.016 * bell(z + 0.55), p.roof_width, v) + glass['side'] * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        bow = glass['front'] * sin(pi * v) + glass['vertoCowl'] * (1 - v) ** 2
        return x * q, y + (1 - q * q) * mix(0.03, 0.045, v), z + (1 - q * q) * bow

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**p.roof_front_power - p.rear_drop * (1 - v) ** 3
        return q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v)

    def breadth(z, y):
        # Keep both handles in the shallow fold below the slanted belt.
        lift = (0.063 * (1.022 - z) + 0.025 * ramp(-0.46, -1.46, z)) * ramp(0.468, 0.938, y)
        h = y - lift
        x = section(h)[0]
        radius = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
        x += 0.0113 * bell((radius - 0.4) / 0.074) + 0.0026 * bell((radius - 0.416) / 0.019)
        x += 0.0015 * bell((abs(z) - AX) / 0.368) * ramp(0.35, 0.67, y)
        x += (0.0052 * bell((h - 0.838) / 0.021) - 0.005 * bell((h - 0.785) / 0.043)) * (
            1 - ramp(1.05, 1.68, abs(z))
        )
        x += (
            0.006 * bell((y - 0.349 + 0.018 * z) / 0.054) - 0.004 * bell((y - 0.407 + 0.018 * z) / 0.07)
        ) * (1 - ramp(0.7, 1, abs(z)))
        x -= 0.019 * ramp(1.48, 1.84, abs(z))
        x -= (0.041 * ramp(1.413, 1.808, -z) + 0.032 * ramp(1.1, 1.74, z)) * ramp(0.57, 0.922, y)
        return x

    def flank(z, y):
        x = breadth(z, y)
        v = (z - p.sail) / (p.crown - p.sail)
        if z >= p.screen:
            target, h, _ = screen(1, 0)
            weight = 1 - ramp(p.screen, 1.519, z)
        elif v >= 1:
            target, h, _ = screen(1, (p.screen - z) / (p.screen - p.crown))
            weight = 1
        else:
            target, h, _ = roof(1, v)
            weight = 1
        at = min(p.screen, z)
        rise = (target - breadth(at, h)) * ramp(h - 0.287, h, y) * weight
        # Control the D pillar by height, including the return around the upper
        # corner. A longitudinal blend here would reverse the transverse tangent.
        a = (y - TAIL) / (roof(1, v)[1] - TAIL)
        pillar = mix(0.824, p.roof_width, a) + 0.035 * a * (1 - a)
        x += mix(rise, pillar - x, ramp(-1.285, -1.616, z) * ramp(0.89, TAIL, y))
        return x, y, z

    def front(q, t):
        yc, zc, ye, ze = nose(t)
        u = abs(q)
        narrow = 1 - ramp(0.937, TOP, t)
        x = flank(ze, ye)[0] * q * (1 + narrow * (0.55 * u**3 + 0.45 * u**5) * (1 - u))
        a = 0.31 * u * u + 0.42 * u**5 + 0.27 * u**11
        # The rear edge of the bonnet has the same transverse bow as the cowl.
        a = mix(a, u * u, ramp(1.174, TOP, t))
        z = mix(zc, ze, a)
        y = mix(yc, ye, mix(0.42 * u * u + 0.58 * u**6, u * u, ramp(1.16, TOP, t)))
        ridge = 0.464 + 0.322 * ramp(0.687, 1.54, t)
        y += (
            (0.009 * bell((u - ridge) / 0.068) - 0.004 * bell((u - ridge + 0.083) / 0.074))
            * ramp(0.676, 0.932, t)
            * (1 - ramp(1.225, TOP, t))
        )
        z -= 0.022 * bell(u / 0.114) * bell((t - 0.68) / 0.059)
        z += 0.006 * (1 - ramp(0.262, 0.34, u)) * ramp(0.35, 0.386, t) * (1 - ramp(0.47, 0.502, t))
        return x, y, z

    def back_roll(q):
        return 0.245 * q * q + 0.415 * q**6 + 0.34 * q**14

    def rear(q, t):
        yc, zc, ye, ze = tail(t)
        u = abs(q)
        # Roll only the outboard part forward into the quarter panel.
        # Leave the plate, reversing lamp and round chamber on a shallow face.
        cap = ramp(0.829, 0.996, u)
        width = mix(flank(-max(ze, 1.78), ye)[0], flank(-ze, ye)[0], cap)
        x = width * q * (1 + (1 - ramp(0.987, TAIL, t)) * (0.49 * u**3 + 0.51 * u**6) * (1 - u))
        y = mix(yc, ye, 0.57 * u * u + 0.43 * u**5)
        z = mix(zc, max(ze, 1.78), back_roll(u)) - max(0, 1.78 - ze) * cap
        edge = 0.323 + 0.36 * (0.771 - t)
        z -= (
            0.051
            * (1 - ramp(edge - 0.055, edge + 0.012, u))
            * ramp(0.559, 0.627, t)
            * (1 - ramp(0.747, 0.79, t))
        )
        z += 0.012 * bell((t - 0.796) / 0.014) * (1 - ramp(0.263, 0.352, u))
        return x, y, -z

    def hatch(q, v):
        z = mix(-REAR_CORNER, p.sail, v)
        y = mix(TAIL, roof(1, 0)[1], v)
        x = flank(z, y)[0] * q
        y += mix((p.boot - TAIL) * (1 - 0.57 * q * q - 0.43 * abs(q) ** 5), 0.045 * (1 - q * q), v)
        z += (p.back + REAR_CORNER) * (1 - back_roll(q)) * (1 - v) - 0.037 * (1 - q * q) * sin(pi * v)
        return x, y, z

    smooth = rolled_sheet(flank)
    return (
        Die(m, smooth(front)),
        Die(m, smooth(rear), -1),
        Die(m, smooth(screen)),
        Die(m, smooth(roof), -1),
        Die(m, smooth(hatch), -1),
        [Die(m, lambda z, y, s=s: (s * flank(z, y)[0], y, z), -s) for s in (-1, 1)],
    )


# In profile the long side light rises through both doors, then pinches
# into a forward-pointing triangle behind the black C pillar.
QUARTER = chain(
    bezier((0.804, 0.937), (0.891, 0.929), (0.989, 0.921), (1.044, 0.921), 7),
    bezier((1.044, 0.921), (1.079, 0.921), (1.068, 0.944), (1.044, 0.966), 6),
    bezier((1.044, 0.966), (0.969, 1.036), (0.876, 1.093), (0.806, 1.146), 9),
    bezier((0.806, 1.146), (0.781, 1.164), (0.779, 1.144), (0.781, 1.097), 5),
    bezier((0.781, 1.097), (0.782, 1.042), (0.778, 0.942), (0.804, 0.937), 6),
)
FORWARD = chain(
    bezier((-0.012, 0.994), (0.203, 0.977), (0.553, 0.952), (0.69, 0.945), 17),
    bezier((0.69, 0.945), (0.721, 0.945), (0.723, 0.962), (0.724, 1.012), 6),
    bezier((0.724, 1.012), (0.725, 1.117), (0.739, 1.169), (0.706, 1.198), 7),
    bezier((0.706, 1.198), (0.62, 1.273), (0.383, 1.399), (0.266, 1.447), 16),
    bezier((0.266, 1.447), (0.184, 1.481), (0.086, 1.491), (-0.004, 1.494), 8),
    bezier((-0.004, 1.494), (-0.028, 1.495), (-0.035, 1.486), (-0.035, 1.453), 5),
    bezier((-0.035, 1.453), (-0.033, 1.324), (-0.029, 1.195), (-0.031, 1.025), 10),
    bezier((-0.031, 1.025), (-0.031, 1.002), (-0.029, 0.996), (-0.012, 0.994), 4),
)
BACK = chain(
    bezier((-0.171, 1.005), (-0.58, 1.03), (-0.869, 1.058), (-1.08, 1.086), 18),
    bezier((-1.08, 1.086), (-1.102, 1.089), (-1.109, 1.099), (-1.109, 1.126), 5),
    bezier((-1.109, 1.126), (-1.107, 1.222), (-1.109, 1.365), (-1.101, 1.463), 9),
    bezier((-1.101, 1.463), (-1.1, 1.486), (-1.096, 1.495), (-1.074, 1.498), 5),
    bezier((-1.074, 1.498), (-0.835, 1.513), (-0.462, 1.516), (-0.177, 1.502), 19),
    bezier((-0.177, 1.502), (-0.145, 1.501), (-0.145, 1.486), (-0.145, 1.451), 5),
    bezier((-0.145, 1.451), (-0.143, 1.361), (-0.138, 1.184), (-0.14, 1.036), 9),
    bezier((-0.14, 1.036), (-0.14, 1.015), (-0.146, 1.004), (-0.171, 1.005), 5),
)
FIXED = chain(
    bezier((-1.215, 1.107), (-1.294, 1.118), (-1.354, 1.137), (-1.393, 1.182), 8),
    bezier((-1.393, 1.182), (-1.475, 1.27), (-1.554, 1.367), (-1.604, 1.442), 10),
    bezier((-1.604, 1.442), (-1.621, 1.468), (-1.607, 1.479), (-1.58, 1.479), 6),
    bezier((-1.58, 1.479), (-1.478, 1.483), (-1.319, 1.495), (-1.205, 1.496), 10),
    bezier((-1.205, 1.496), (-1.184, 1.496), (-1.178, 1.481), (-1.178, 1.448), 5),
    bezier((-1.178, 1.448), (-1.18, 1.355), (-1.182, 1.258), (-1.182, 1.147), 7),
    bezier((-1.182, 1.147), (-1.182, 1.108), (-1.186, 1.102), (-1.215, 1.107), 5),
)


def mirrors(d, s):
    m = d.m
    foot = chain(
        bezier((0.676, 0.937), (0.724, 0.934), (0.796, 0.929), (0.828, 0.932), 5),
        bezier((0.828, 0.932), (0.824, 0.982), (0.777, 1.108), (0.749, 1.111), 8),
        bezier((0.749, 1.111), (0.728, 1.111), (0.661, 1.011), (0.676, 0.937), 9),
    )
    d.bevel('rubber', foot, [(1.035, -0.019), (1, 0.003), (0.89, 0.014), (0.04, 0.021)])
    m.tube(
        'black',
        [d(0.762, 0.962, -0.014), (s * 0.919, 0.962, 0.72), (s * 0.973, 0.979, 0.683), (s * 1.01, 1, 0.661)],
        0.032,
        14,
        0.69,
    )
    ring = oval(0, 0, 1, 1, 0.68, 42)

    def shell(u, v, h):
        return (
            s * (1.022 + 0.129 * u),
            1.038 + 0.079 * v * (1 - 0.066 * u) + 0.006 * u,
            0.673 + 0.038 * u + h,
        )

    def case(key, rows):
        m.parts[key].grid([[shell(u * k, v * k, h) for u, v in ring] for k, h in rows], loop=True)

    case(
        'black',
        [(0.957, 0.014), (1, -0.005), (0.986, -0.027), (0.926, -0.044), (0.858, -0.038), (0.831, -0.021)],
    )
    case(
        'paint',
        [
            (0.005, 0.103),
            (0.241, 0.1),
            (0.511, 0.091),
            (0.762, 0.073),
            (0.926, 0.046),
            (0.986, 0.021),
            (1, -0.001),
            (0.986, -0.005),
        ],
    )
    case('wingglass', [(0.907, -0.024), (0.853, -0.035), (0.682, -0.038), (0.359, -0.041), (0.001, -0.042)])
    # Early cars have the clear side repeater just above the front arch.
    pod = oval(1.153, 0.776, 0.051, 0.016, 0.76, 28)
    d.bevel('seam', pod, [(1.03, -0.006), (1, 0.004), (0.02, 0.005)])
    d.bevel('opal', pod, [(0.94, 0.004), (0.895, 0.007), (0.611, 0.011), (0.002, 0.012)])
    d.bevel('turnL' if s < 0 else 'turnR', pod, [(0.67, 0.011), (0.58, 0.013), (0.015, 0.014)])
    for j in range(-5, 6):
        z = 1.153 + j * 0.007
        d.cord('bright', [(z, 0.767), (z, 0.785)], 0.014, 0.00084, 4)


def doors(d, s, bounds):
    bottom = chain(
        [bounds[0]],
        outline(-AX),
        [(z, FLOOR) for z in steps(-0.925, 0.925, 14)],
        outline(AX),
        [(1.795, FLOOR)],
    )
    rim = chain(bottom, bounds[1:], bounds[:1])
    fuel = oval(-1.457, 0.862, 0.082, 0.084, 0.984, 42)
    # Metal runs behind the fixed front light and in front of the rearmost pane.
    outer = chain(
        bezier((0.922, 0.923), (0.931, 0.742), (0.944, 0.503), (0.903, 0.294), 21),
        bezier((0.903, 0.294), (0.897, 0.26), (0.876, 0.249), (0.83, 0.249), 6),
        bezier((0.83, 0.249), (0.34, 0.247), (-0.392, 0.246), (-0.842, 0.254), 30),
        bezier((-0.842, 0.254), (-0.893, 0.257), (-0.908, 0.278), (-0.922, 0.377), 8),
        bezier((-0.922, 0.377), (-0.963, 0.653), (-1.132, 0.74), (-1.145, 0.939), 18),
        bezier((-1.145, 0.939), (-1.153, 1.079), (-1.141, 1.286), (-1.139, 1.525), 15),
        bezier((-1.139, 1.525), (-0.801, 1.548), (-0.195, 1.555), (0.052, 1.528), 22),
        bezier((0.052, 1.528), (0.209, 1.512), (0.298, 1.484), (0.426, 1.414), 12),
        bezier((0.426, 1.414), (0.54, 1.35), (0.69, 1.275), (0.762, 1.2), 12),
        bezier((0.762, 1.2), (0.764, 1.132), (0.762, 0.973), (0.778, 0.941), 8),
        bezier((0.778, 0.941), (0.798, 0.93), (0.866, 0.924), (0.922, 0.923), 6),
    )
    centre = bezier((-0.054, 0.248), (-0.086, 0.66), (-0.081, 1.171), (-0.093, 1.539), 70)
    windows = [
        (QUARTER, (0.869, 1.003)),
        (FORWARD, (0.29, 1.193)),
        (BACK, (-0.65, 1.265)),
        (FIXED, (-1.343, 1.322)),
    ]
    extra = [pt for a in (-AX, AX) for shift in (0.017, 0.04, 0.063, 0.1) for pt in outline(a, shift)]
    d.sheet(
        'paint',
        rim,
        [q for q, c in windows] + ([fuel] if s < 0 else []),
        steps(-1.772, 1.79, 79),
        sorted(
            steps(0.174, 0.671, 19) + steps(0.689, 1.076, 26) + steps(1.098, 1.55, 16) + [0.226, 0.24, 0.256]
        ),
        extra,
        cuts=[outer + outer[:1], centre],
    )
    if s < 0:
        d.bevel('seam', fuel, [(1.016, -0.002), (1, 0.001), (0.945, 0.001), (0.927, -0.004)])
        d.bevel('paint', fuel, [(0.944, -0.005), (0.933, 0.001), (0.794, 0.002), (0.012, 0)])
    for q, c in windows:
        pane(d, q, c, steps(-1.61, 1.075, 55), steps(0.932, 1.517, 16))
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, relief=0.014 if a > 0 else 0)
    for foot, top, width, lo, hi in [
        (0.754, 0.757, 0.033, 0.937, 1.183),
        (-0.085, -0.091, 0.063, 0.997, 1.499),
        (-1.147, -1.139, 0.046, 1.092, 1.5),
    ]:
        d.m.patch(
            'black',
            [-1, -0.91, 0, 0.91, 1],
            steps(0, 1, 18),
            lambda t, v: d(mix(foot, top, v) + width * t, mix(lo, hi, v), 0.0025 - 0.002 * t**8),
        )
    parting(d, outer + outer[:1], 0.0022)
    parting(d, centre, 0.0024)
    parting(d, bezier((1.795, 0.553), (1.751, 0.551), (1.689, 0.549), (1.632, 0.548), 12))
    parting(d, bezier((-1.78, 0.595), (-1.717, 0.594), (-1.662, 0.586), (-1.612, 0.57), 12))
    for z0, z1 in [(-0.971, -0.088), (-0.066, 0.921)]:

        def rub_strip(t, a):
            z = mix(z0, z1, t)
            k = ramp(0, 0.026, t) * ramp(1, 0.967, t)
            return d(z, 0.461 - 0.037 * z + 0.023 * cos(a) * (0.61 + 0.39 * k), 0.002 + 0.014 * sin(a) * k)

        d.m.patch(
            'paint',
            steps(0, pi * 2, 10)[:-1],
            [0, 0.01, 0.019, 0.028, *steps(0.055, 0.947, 20), 0.973, 0.99, 1],
            lambda a, t: rub_strip(t, a),
            loop=True,
        )
        d.cord('seam', [(z, 0.439 - 0.037 * z) for z in steps(z0 + 0.008, z1 - 0.008, 22)], 0.003, 0.00145)
    d.cord(
        'rubber',
        [(z, 0.987 - 0.069 * z + 0.024 * ramp(-0.56, -1.3, z)) for z in steps(-1.28, 1.063, 55)],
        0.0017,
        0.0064,
        7,
    )
    pull(d, 0.102, 0.868, s < 0)
    pull(d, -0.959, 0.947, False)
    mirrors(d, s)


def greenhouse(m, f, b, w, r, g, flanks):
    rect, t, front, back, xs = panel_edges(f, b, w, r, g, flanks, doors, FLOOR, nose_rows, tail_rows)
    wind = oval(0, 0.496, 0.957, 0.467, 0.262, 96)
    rear = oval(0, 0.497, 0.921, 0.48, 0.342, 96)
    for die, ring in [(w, wind), (g, rear)]:
        die.sheet('paint', rect(t), [ring], steps(-0.984, 0.984, 44), steps(0.017, 0.985, 16))
        pane(die, ring, (0, 0.5), steps(-0.946, 0.946, 38), steps(0.03, 0.97, 18), False)
    r.sheet('roof', rect(t), us=xs[1:-1], vs=t[1:-1])
    for s in (-1, 1):
        # Low roof channels with raised inner step and removable mounting plugs.
        r.route(
            'black',
            [(s * 0.86, v) for v in t],
            [(-0.027, -0.002), (-0.024, 0.003), (0, 0.004), (0.024, 0.003), (0.027, -0.002)],
        )
        r.cord('rubber', [(s * 0.86, v) for v in t], 0.005, 0.005, 6)
        for v in (0.193, 0.799):
            m.pod('rubber', r(s * 0.86, v, 0.006), (0.036, 0.01, 0.123), 0.38, 12, 4)
        g.cord('seam', [(s * (0.932 + 0.016 * v), v) for v in t], 0.0015, 0.0026, 6)

    # Pressed return over the hatch, not a second wing above the selected spoiler.
    def lip(q, section):
        h, run = section
        x, y, z = r(q, 0)
        return x, y + h - 0.004 * q * q, z - run * (1 - 0.505 * q**6)

    section = [
        (-0.032, -0.021),
        (-0.003, -0.049),
        (0.004, -0.023),
        (0.01, 0.057),
        (0.009, 0.114),
        (0.002, 0.128),
        (-0.013, 0.132),
        (-0.044, 0.118),
        (-0.051, 0.079),
        (-0.047, 0.014),
        (-0.032, -0.021),
    ]
    m.patch('paint', steps(-0.953, 0.953, 46), section, lip)
    for s in (-0.953, 0.953):
        m.strip('paint', [lip(s, a) for a in section], [lip(s, (-0.016, 0.031))] * len(section))
    m.patch('rubber', steps(-0.264, 0.264, 20), [(-0.007, 0.133), (-0.041, 0.121)], lip)
    m.patch('ruby', steps(-0.252, 0.252, 20), [(-0.01, 0.134), (-0.037, 0.124)], lip)
    for j in range(14):
        start = -0.239 + j * 0.0344
        m.patch('tail', [start, start + 0.029], [(-0.014, 0.135), (-0.032, 0.128)], lip)
    # Heater lines stay level across the dip in the glass. Their working
    # heights must remain inside the actual aperture at the outer ends.
    for j in range(10):
        y = 1.082 + j * 0.042
        half = min(0.795, 0.58 + 0.109 * j, 0.596 + 0.1 * (9 - j))
        line = []
        for q in steps(-half, half, 28):
            a, c = g(q, 0)[1], g(q, 1)[1]
            line.append((q, (y - a) / (c - a)))
        g.cord('metal', line, -0.00035, 0.00063, 3)
    pivot = g(-0.045, 0.103, 0.023)
    m.pod('rubber', pivot, (0.064, 0.051, 0.046), 0.71)
    m.tube(
        'black',
        [pivot, g(0.072, 0.115, 0.029), g(0.351, 0.119, 0.031), g(0.418, 0.124, 0.022)],
        0.012,
        9,
        0.69,
    )
    g.cord('black', [(q, 0.121 + 0.018 * q) for q in steps(0.13, 0.736, 20)], 0.011, 0.0083, 7)
    m.pod('rubber', r(0, 0.146, 0.011), (0.052, 0.032, 0.09), 0.72)
    m.tube('black', [r(0, 0.146, 0.018), r(0, 0.122, 0.082), r(0, 0.074, 0.219)], 0.0044, 8)
    return rect(front), rect(back)


# Inner point at the corner of the upper grille. A slender swept brow and
# a long return running up the wing enclose both bowls and the side indicator.
BROW = chain(
    bezier((0.472, 0.654), (0.497, 0.699), (0.594, 0.791), (0.711, 0.879), 15),
    bezier((0.711, 0.879), (0.802, 0.947), (0.883, 1.002), (0.927, 1.018), 13),
)
HEAD = chain(
    BROW,
    bezier((0.927, 1.018), (0.953, 1.028), (0.965, 1.01), (0.961, 0.98), 7),
    bezier((0.961, 0.98), (0.95, 0.885), (0.913, 0.718), (0.86, 0.617), 16),
    bezier((0.86, 0.617), (0.835, 0.565), (0.811, 0.54), (0.772, 0.538), 9),
    bezier((0.772, 0.538), (0.697, 0.533), (0.594, 0.557), (0.524, 0.591), 13),
    bezier((0.524, 0.591), (0.48, 0.614), (0.46, 0.632), (0.472, 0.654), 6),
)
# Small dip in both grille openings around the nose badge.
GRILLE_LIP = chain(
    bezier((0, 0.648), (0.066, 0.648), (0.085, 0.687), (0.157, 0.688), 12),
    bezier((0.157, 0.688), (0.244, 0.689), (0.385, 0.678), (0.442, 0.67), 12),
)
GRILLE_HALF = chain(
    GRILLE_LIP,
    bezier((0.442, 0.67), (0.474, 0.665), (0.461, 0.644), (0.444, 0.614), 7),
    bezier((0.444, 0.614), (0.423, 0.575), (0.397, 0.548), (0.371, 0.547), 7),
    bezier((0.371, 0.547), (0.269, 0.544), (0.215, 0.547), (0.155, 0.545), 11),
    bezier((0.155, 0.545), (0.083, 0.544), (0.077, 0.523), (0, 0.523), 9),
)
GRILLE = chain(GRILLE_HALF, mirror(GRILLE_HALF))
MOUTH = chain(
    bezier((0, 0.368), (0.162, 0.369), (0.377, 0.364), (0.469, 0.358), 16),
    bezier((0.469, 0.358), (0.49, 0.356), (0.499, 0.351), (0.49, 0.331), 6),
    bezier((0.49, 0.331), (0.475, 0.295), (0.443, 0.242), (0.422, 0.231), 9),
    bezier((0.422, 0.231), (0.399, 0.219), (0.067, 0.214), (0, 0.215), 16),
)
LOWER = chain(MOUTH, mirror(MOUTH))
FOG = chain(
    bezier((0.56, 0.353), (0.631, 0.359), (0.743, 0.365), (0.799, 0.362), 12),
    bezier((0.799, 0.362), (0.864, 0.359), (0.878, 0.252), (0.803, 0.248), 13),
    bezier((0.803, 0.248), (0.767, 0.246), (0.634, 0.243), (0.581, 0.249), 9),
    bezier((0.581, 0.249), (0.564, 0.253), (0.529, 0.35), (0.56, 0.353), 9),
)
LIGHT = chain(
    bezier((0.657, 0.617), (0.704, 0.612), (0.878, 0.622), (0.932, 0.636), 10),
    bezier((0.932, 0.636), (0.967, 0.645), (0.97, 0.804), (0.977, 0.904), 12),
    bezier((0.977, 0.904), (0.998, 0.935), (0.995, 0.987), (0.978, 1.021), 6),
    bezier((0.978, 1.021), (0.946, 1.106), (0.838, 1.111), (0.757, 1.074), 12),
    bezier((0.757, 1.074), (0.705, 1.051), (0.697, 0.971), (0.679, 0.893), 9),
    bezier((0.679, 0.893), (0.666, 0.843), (0.648, 0.702), (0.644, 0.643), 12),
    bezier((0.644, 0.643), (0.643, 0.625), (0.649, 0.618), (0.657, 0.617), 5),
)


def headlamp(f, s):
    m = f.m
    at, rim = axial(f, s)
    c = (0.728, 0.716)
    rim('paint', HEAD, [(1.018, -0.004), (1, 0), (0.989, -0.004), (0.976, -0.028)], c)
    rim(
        'black',
        HEAD,
        [
            (1, -0.018),
            (0.989, 0),
            (0.956, 0.001),
            (0.914, -0.021),
            (0.786, -0.081),
            (0.446, -0.106),
            (0.001, -0.116),
        ],
        c,
    )
    rim(
        'mirror',
        HEAD,
        [
            (0.972, -0.011),
            (0.947, -0.002),
            (0.928, -0.003),
            (0.902, -0.016),
            (0.871, -0.035),
            (0.779, -0.058),
            (0.419, -0.094),
            (0.004, -0.103),
        ],
        c,
    )
    rim('bright', HEAD, [(0.946, -0.002), (0.926, -0.001), (0.874, -0.017), (0.862, -0.024)], c)
    rim('metal', HEAD, [(0.859, -0.025), (0.834, -0.036), (0.797, -0.04)], c)
    reflectors(f, s, [(0.568, 0.651, 0.061, 0.055), (0.729, 0.669, 0.088, 0.08)])

    # Turn chamber occupies the pointed return, with a fluted clear lens.
    shell = chain(
        bezier((0.81, 0.836), (0.825, 0.876), (0.888, 0.942), (0.918, 0.949), 9),
        bezier((0.918, 0.949), (0.942, 0.955), (0.904, 0.776), (0.876, 0.76), 8),
        bezier((0.876, 0.76), (0.849, 0.75), (0.815, 0.803), (0.81, 0.836), 8),
    )
    rim('bright', shell, [(1.04, -0.048), (1, -0.014), (0.89, -0.007), (0.728, -0.018), (0.044, -0.039)])
    pod = oval(0.867, 0.844, 0.031, 0.066, 0.93, 28)
    rim('amber', pod, [(1, -0.025), (0.895, -0.013), (0.72, -0.011)])
    rim('turnL' if s < 0 else 'turnR', pod, [(0.85, -0.018), (0.637, -0.008), (0.02, -0.004)])
    for j in range(-5, 6):
        q = 0.865 + j * 0.0066
        h = 0.067 * sqrt(1 - (j / 6) ** 2)
        y = 0.845 + 0.004 * j
        m.tube('opal', [at(q, t, -0.001) for t in steps(y - h, y + h, 6)], 0.0014, 5)
    for j in range(18):
        q = 0.565 + j * 0.013
        t = 0.569 + 0.019 * abs((j - 13) / 13) ** 2
        m.tube('bright', [at(q, t, -0.022), at(q, t + 0.017, -0.014)], 0.0015, 5)
    # Continuous cover with no cut across the long outboard corner.
    rim(
        'opticglass',
        HEAD,
        [
            (0.982, 0.003),
            (0.916, 0.007),
            (0.717, 0.012),
            (0.521, 0.016),
            (0.281, 0.017),
            (0.042, 0.019),
            (0.001, 0.019),
        ],
        c,
    )


def taillamp(b, s):
    m = b.m

    def at(u, t, h=0):
        x, y, z = b(s * u, t)
        wrap = ramp(0.804, 0.989, u)
        return x + s * wrap * h, y, z - (1 - 0.8 * wrap) * h

    def rim(key, path, profile, c=None):
        m.parts[key].grid([[at(u, t, h) for u, t in scale(path, k, c)] for k, h in profile], loop=True)

    c = (0.809, 0.843)
    rim('paint', LIGHT, [(1.026, -0.004), (1, 0), (0.982, -0.022)], c)
    rim('black', LIGHT, [(1, -0.015), (0.984, 0.001), (0.942, 0.002), (0.935, -0.036), (0.01, -0.081)], c)
    rim(
        'lens',
        LIGHT,
        [(0.955, -0.01), (0.938, 0.001), (0.925, 0.003), (0.882, -0.012), (0.429, -0.026), (0.008, -0.027)],
        c,
    )
    rim('ruby', LIGHT, [(0.919, -0.003), (0.9, 0.002), (0.794, -0.002), (0.549, -0.012), (0.02, -0.023)], c)

    # Ribbed clear cap following the corner of the boot, round brake chamber
    # below, and an oval reversing cell with a narrow prism along the sill.
    cap = chain(
        bezier((0.701, 0.918), (0.745, 0.921), (0.913, 0.899), (0.971, 0.91), 10),
        bezier((0.971, 0.91), (1.001, 1.022), (0.899, 1.104), (0.79, 1.064), 12),
        bezier((0.79, 1.064), (0.73, 1.047), (0.715, 0.99), (0.701, 0.918), 9),
    )
    rim(
        'metal',
        cap,
        [(1.031, -0.016), (1, 0.003), (0.921, 0.006), (0.877, -0.004), (0.46, -0.014), (0.021, -0.016)],
    )
    rim(
        'opal',
        cap,
        [
            (0.967, 0.003),
            (0.914, 0.006),
            (0.881, 0.005),
            (0.74, 0.004),
            (0.61, 0.003),
            (0.36, 0.002),
            (0.141, 0.002),
            (0.002, 0.002),
        ],
    )
    marker = oval(0.825, 0.981, 0.063, 0.056, 0.962, 32)
    rim('bright', marker, [(1, -0.009), (0.924, 0.006), (0.795, 0.004), (0.029, -0.003)])
    rim('turnL' if s < 0 else 'turnR', marker, [(0.743, 0), (0.639, 0.005), (0.002, 0.007)])
    for j in range(-10, 11):
        u = 0.834 + 0.011 * j
        t = 0.954 + 0.04 * sqrt(1 - (j / 11) ** 2)
        m.tube('opal', [at(u, v, 0.0075) for v in steps(0.925, t + 0.04, 6)], 0.0014, 5)
    point, cell = circular_optics(b, s)
    ring = oval(0.763, 0.817, 0.094, 0.086, 1, 48)
    cell('lens', ring, [(1.074, -0.021), (1.022, 0.003), (0.981, 0.004), (0.811, -0.01)])
    cell('ruby', ring, [(0.994, 0.002), (0.968, 0.005), (0.936, 0.005), (0.918, -0.002)])
    cell(
        'tail',
        ring,
        [
            (0.926, 0),
            (0.887, 0.007),
            (0.772, 0.009),
            (0.736, 0.006),
            (0.539, 0.002),
            (0.439, 0.003),
            (0.205, 0.009),
            (0.005, 0.01),
        ],
    )
    for j in range(28):
        a = j * pi / 14
        m.tube(
            'ruby',
            [
                point(0.763 + 0.094 * r * cos(a), 0.817 + 0.086 * r * sin(a), h)
                for r, h in ((0.237, 0.01), (0.52, 0.004), (0.812, 0.011), (0.918, 0.006))
            ],
            0.0013,
            4,
        )
    for r in (0.39, 0.633, 0.743):
        loop = [point(x, y, 0.007) for x, y in scale(ring, r)]
        m.tube('ruby', loop + loop[:1], 0.0019, 5)
    rev = oval(0.76, 0.681, 0.084, 0.038, 0.865, 34)
    cell('lens', rev, [(1.093, -0.008), (1, 0.006), (0.86, 0.005), (0.02, -0.017)])
    cell('opal', rev, [(0.923, 0.001), (0.886, 0.007), (0.771, 0.006), (0.43, -0.003), (0.005, -0.004)])
    cell('reverse', rev, [(0.814, 0.002), (0.675, 0.005), (0.269, 0.007), (0.02, 0.008)])
    for j in (-2, -1, 0, 1, 2):
        half = 0.067 * sqrt(1 - (j / 3) ** 2)
        m.tube(
            'opal',
            [point(x, 0.681 + 0.009 * j, 0.008) for x in steps(0.76 - half, 0.76 + half, 9)],
            0.0015,
            4,
        )
    for j in range(6):
        u = 0.908 + 0.009 * j
        m.tube('ruby', [at(u, t, 0.005) for t in steps(0.665, 0.903, 13)], 0.0044, 6)
    rim(
        'opticglass',
        LIGHT,
        [
            (0.975, 0.005),
            (0.916, 0.012),
            (0.802, 0.016),
            (0.609, 0.019),
            (0.351, 0.021),
            (0.12, 0.022),
            (0.004, 0.022),
        ],
        c,
    )


def foglamp(f, s):
    at, rim = axial(f, s)
    c = (0.696, 0.303)
    rim('paint', FOG, [(1.021, -0.004), (1, 0), (0.964, -0.019)], c)
    rim(
        'rubber',
        FOG,
        [
            (0.992, -0.018),
            (0.974, 0.001),
            (0.917, -0.006),
            (0.839, -0.038),
            (0.705, -0.055),
            (0.358, -0.062),
            (0.005, -0.063),
        ],
        c,
    )
    for j in range(3):
        y = 0.278 + 0.027 * j
        f.m.patch(
            'lattice',
            steps(0.578 - 0.006 * j, 0.783, 17),
            [(-0.004, -0.034), (-0.002, -0.009), (0.003, -0.009), (0.005, -0.041)],
            lambda q, a: at(q, y + a[0], a[1]),
        )
    pod = oval(0.784, 0.304, 0.049, 0.044, 1, 36)
    rim('black', pod, [(1.301, -0.044), (1.193, 0), (0.983, 0.006), (0.928, -0.03)])
    rim(
        'metal',
        pod,
        [(1, -0.005), (0.959, 0.006), (0.872, 0.007), (0.824, -0.004), (0.391, -0.026), (0.02, -0.032)],
    )
    rim('bright', pod, [(0.883, 0.004), (0.751, 0.005), (0.548, -0.003), (0.01, -0.012)])
    rim('opal', pod, [(0.674, -0.003), (0.583, 0.004), (0.029, 0.009)])
    rim('opticglass', pod, [(0.872, 0.006), (0.756, 0.012), (0.465, 0.014), (0.015, 0.016)])


def vents(f):
    m = f.m
    for edge, c in [(GRILLE, (0, 0.608)), (LOWER, (0, 0.289))]:

        def border(key, profile):
            m.parts[key].grid(
                [[(x, y, z + h) for x, y, z in [f(u, v) for u, v in scale(edge, k, c)]] for k, h in profile],
                loop=True,
            )

        border('paint', [(1.016, -0.004), (1, 0), (0.987, -0.006), (0.969, -0.019)])
        border('rubber', [(1, -0.016), (0.986, -0.002), (0.951, -0.006), (0.911, -0.062)])
        border('black', [(0.941, -0.051), (0.904, -0.071), (0.717, -0.074), (0.336, -0.081), (0.008, -0.086)])

    def blade(q, t, h):
        x, y, z = f(q, t)
        return x, y, z + h

    for s in (-1, 1):
        # A painted bridge and narrow bright reveal separate two recessed
        # black apertures. The diamond grid terminates behind the aperture.
        section = [
            (-0.012, -0.04),
            (-0.011, -0.002),
            (-0.007, 0.002),
            (0.005, 0.005),
            (0.011, 0.001),
            (0.01, -0.037),
        ]

        def bridge(q, a):
            t = 0.58 + 0.023 * ramp(0.054, 0.149, q) + 0.013 * (q - 0.194)
            return blade(s * q, t + a[0], a[1])

        m.patch('paint', steps(0, 0.445, 34), section, bridge)
        m.patch('bright', steps(0.061, 0.439, 32), [(0.005, 0.005), (0.008, 0.004)], bridge)
        for slant in (-1, 1):
            for j in range(20):
                q = 0.03 + j * 0.0217
                points = []
                for k in range(8):
                    a = q + slant * k * 0.013
                    t = 0.539 + 0.021 * k
                    if 0.028 < a < 0.446 and (a - 0.369) < (t - 0.54) * 0.678 + 0.03:
                        points.append(blade(s * a, t, -0.029))
                if len(points) > 1:
                    m.tube('lattice', points, 0.0026, 4)
    for j in range(4):
        width = 0.436 + j * 0.016
        m.patch(
            'lattice',
            steps(-width, width, 40),
            [(-0.005, -0.026), (-0.004, -0.012), (0.003, -0.011), (0.005, -0.041)],
            lambda q, a: blade(q, 0.246 + j * 0.03 + a[0] + 0.007 * q * q, a[1]),
        )
    for j in range(-7, 8):
        m.tube('black', [blade(j * 0.058, t, -0.023) for t in steps(0.216, 0.369, 7)], 0.0046, 5)


def emblem(d, t):
    # The game's own N device on a small oval plinth. The badge seals the
    # gap between the bridge and the dip in the leading edge of the bonnet.
    _, y, z = d(0, t)
    front = d.side > 0
    w, h = (0.081, 0.055) if front else (0.067, 0.041)

    def at(q, v, depth):
        return q * w, y + v * h, z + d.side * (depth - v * h * (0.484 if front else 0.067))

    edge = oval(0, 0, 1, 1, 1, 40)

    def face(key, profile):
        d.m.parts[key].grid([[at(q * k, v * k, h) for q, v in edge] for k, h in profile], loop=True)

    face('black', [(0.961, -0.079), (1, 0.006), (0.951, 0.012), (0.005, 0.014)])
    face('mirror', [(1, 0.005), (0.974, 0.016), (0.925, 0.019), (0.886, 0.017), (0.856, 0.011)])
    face('bright', [(0.938, 0.018), (0.908, 0.02), (0.879, 0.018)])
    d.m.tube(
        'bright',
        [
            at(-d.side * q, v, 0.018)
            for q, v in [
                (-0.458, -0.465),
                (-0.295, 0.502),
                (-0.213, 0.502),
                (0.217, -0.5),
                (0.291, -0.5),
                (0.451, 0.465),
            ]
        ],
        0.005,
        9,
    )


def model_script(b):
    # Raised, slightly oblique lettering set on the rolled hatch, beside the
    # handle. Keep the game marque and the five letters readable from behind.
    strokes = [
        [[(0, 1), (0.43, 0), (0.57, 0), (1, 1)]],
        [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, 0.5), (0.83, 0.5)]],
        [
            [(0, 0), (0, 1), (0.77, 1), (0.97, 0.9), (0.97, 0.65), (0.81, 0.53), (0, 0.53)],
            [(0.49, 0.53), (1, 0)],
        ],
        [[(0, 1), (1, 1)], [(0.5, 1), (0.5, 0)]],
        [oval(0.5, 0.5, 0.5, 0.5, 0.69, 16)],
    ]
    for i, letter in enumerate(strokes):
        for segment in letter:
            path = [(0.389 + i * 0.038 + 0.027 * x + 0.004 * y, 0.714 + 0.026 * y) for x, y in segment]
            for key, h, r in [('metal', 0.001, 0.003), ('bright', 0.0033, 0.0021)]:
                b.cord(key, path, h, r, 6, closed=i == 4)


def gate(m, b, s):
    # High hatch cut around the corner lamp and shallow threshold below the plate.
    parting(
        b, bezier((s * 0.932, TAIL), (s * 0.895, TAIL), (s * 0.805, 1.105), (s * 0.77, 1.079), 10), 0.0024
    )
    parting(
        b,
        chain(
            bezier((s * 0.679, 0.894), (s * 0.643, 0.79), (s * 0.653, 0.642), (s * 0.611, 0.577), 14),
            bezier((s * 0.611, 0.577), (s * 0.587, 0.539), (s * 0.575, 0.54), (s * 0.518, 0.54), 8),
            bezier((s * 0.518, 0.54), (s * 0.351, 0.54), (s * 0.14, 0.54), (0, 0.54), 18),
        ),
        0.0028,
    )
    parting(b, bezier((s * 0.632, 0.628), (s * 0.708, 0.596), (s * 0.883, 0.606), (s, 0.595), 16))

    # Corner rubbing pads house the low red reflectors.
    def pad(q, a):
        k = ramp(0.248, 0.303, q) * ramp(0.999, 0.936, q)
        return b(s * q, 0.45 + 0.019 * q + 0.036 * cos(a) * (0.594 + 0.406 * k), 0.001 + 0.016 * sin(a) * k)

    m.patch('paint', steps(0.249, 0.999, 46), steps(0, 2 * pi, 12), pad)
    b.cord('seam', [(s * q, 0.414 + 0.019 * q) for q in steps(0.268, 0.985, 36)], 0.003, 0.0015)
    ring = oval(s * 0.761, 0.572, 0.104, 0.017, 0.574, 30)
    b.bevel('seam', ring, [(1.018, -0.006), (1, 0.005), (0.016, 0.006)])
    b.bevel('ruby', ring, [(0.952, 0.006), (0.914, 0.009), (0.007, 0.01)])
    for q in (0.393, 0.884):
        eye = oval(s * q, 0.45 + 0.019 * q, 0.012, 0.011, 1, 16)
        b.bevel('seam', eye, [(1.018, 0.009), (1, 0.018), (0.01, 0.019)])
        b.bevel('paint', eye, [(0.856, 0.018), (0.772, 0.02), (0.015, 0.02)])
    m.pod('opal', b(0.137 * s, 0.77, 0.008), (0.055, 0.011, 0.019), 0.53, 14, 6)


def ends(m, f, b, w, front, back):
    # All seven replacements use the same outside chain. No overlapping
    # fender triangles along the lens or stock skin inside a vent.
    link = bezier((0.442, 0.67), (0.458, 0.67), (0.465, 0.664), (0.472, 0.654), 5)
    line = bezier((0.927, 1.018), (0.93, 1.123), (0.914, 1.27), (0.922, TOP - 0.029), 26)
    half = chain(GRILLE_LIP, link, BROW, line)
    hem = chain(mirror(half), half, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    xs = sorted(
        set(
            steps(-0.979, 0.979, 56)
            + [
                s * q
                for s in (-1, 1)
                for q in (0.253, 0.27, 0.292, 0.313, 0.341, 0.365, 0.384, 0.91, 0.943, 0.967, 0.986, 0.994)
            ]
        )
    )
    ys = sorted(set(steps(0.174, 1.412, 60) + [k[0] for k in nose_rows[2:-1]]))
    f.sheet(
        'paint', front, [HEAD, mirror(HEAD), GRILLE, LOWER, FOG, mirror(FOG)], xs, ys, inlay=('hood', hem)
    )
    b.sheet(
        'paint',
        back,
        [LIGHT, mirror(LIGHT)],
        xs,
        sorted(set(steps(0.176, 1.103, 47) + [k[0] for k in tail_rows[2:-1]])),
    )
    wiper_well(m, f, w, TOP)
    vents(f)
    for s in (-1, 1):
        headlamp(f, s)
        foglamp(f, s)
        taillamp(b, s)
        gate(m, b, s)
        parting(f, [(s * q, t) for q, t in line])
        parting(f, [(s * q, t) for q, t in link])
        parting(f, bezier((0.847 * s, 0.596), (0.897 * s, 0.571), (0.954 * s, 0.558), (s, 0.553), 12))

        def pad(q, a):
            k = ramp(0.285, 0.34, q) * ramp(0.987, 0.951, q)
            return f(
                s * q, 0.457 + 0.012 * q + 0.034 * cos(a) * (0.63 + 0.37 * k), 0.001 + 0.016 * sin(a) * k
            )

        m.patch('paint', steps(0.286, 0.985, 38), steps(0, 2 * pi, 12), pad)
        f.cord('seam', [(s * q, 0.424 + 0.012 * q) for q in steps(0.296, 0.977, 36)], 0.003, 0.0016)
    # Finger recess, overhanging grab rail and key slot in the tailgate.
    b.route(
        'seam',
        [(q, 0.78 + 0.004 * q * q) for q in steps(-0.268, 0.268, 24)],
        [(-0.009, 0.005), (0.008, 0.009)],
    )
    m.patch(
        'paint',
        steps(-0.316, 0.316, 39),
        [(-0.015, -0.031), (-0.014, 0.012), (-0.009, 0.021), (0, 0.019), (0.011, 0.011), (0.015, -0.013)],
        lambda q, a: b(q, 0.793 + a[0], a[1] - 0.03 * ramp(0.282, 0.316, abs(q))),
    )
    b.bevel('metal', oval(0.235, 0.795, 0.009, 0.008, 1, 18), [(1, 0.012), (0.857, 0.021), (0.006, 0.021)])
    emblem(f, 0.608)
    emblem(b, 0.861)
    model_script(b)
    plate(m, True, 0.432, 0.499, 0.115, 2.203)
    plate(m, False, 0.687, 0.507, 0.12, -1.984)
    return hem, xs, ys


def chassis(m, f, b):
    for die, end in [(f, 1.771), (b, -1.76)]:
        floor = [
            die(q, FLOOR)
            for q in sorted(steps(-1, 1, 62) + [s * q for s in (-1, 1) for q in (0.922, 0.955, 0.982, 0.991)])
        ]
        m.strip('rubber', floor, [(x, FLOOR + 0.004, end) for x, y, z in floor])
    m.box('rubber', (0, 0.21, 0), (0.873, 0.084, 3.648))
    m.box('black', (0, 0.208, 0), (1.747, 0.084, 1.916))
    m.box('black', (0, 0.407, 1.28), (0.855, 0.478, 1.28))
    m.box('black', (0, 0.329, -1.432), (1.094, 0.282, 0.948))
    m.pod('metal', (-0.345, 0.224, -1.629), (0.258, 0.148, 0.327), 0.593)
    # Tuck the tailpipe below the return, outboard of the diffuser strut.
    m.tube(
        'metal',
        [(-0.367, 0.194, -1.655), (-0.406, 0.148, -1.739), (-0.414, 0.139, -1.783), (-0.414, 0.139, -1.947)],
        0.022,
        22,
    )
    tip = (-0.414, 0.139, -2.028)
    m.ring('metal', tip, [(0.022, 0.104), (0.024, 0.076), (0.024, 0.006), (0.023, 0.001), (0.019, 0)], 24)
    m.ring('black', tip, [(0.019, 0), (0.019, 0.042), (0.001, 0.057)], 24)


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p)
    edges = greenhouse(m, f, b, w, r, g, flanks)
    cut = ends(m, f, b, w, *edges)
    chassis(m, f, b)
    install(m, p, f, b, r, flanks, outline, cut, ARCH)
    aero(m, f, b, flanks, outline, van=True)
