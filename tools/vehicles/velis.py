"""Velis GT. Long-bonnet V8, two seats and a continuous rolled fastback.

Metres, +Z to the nose, prior to catalogue scaling. The 2.7872 m wheelbase
and wheel centres are shared with the original car. Front, rear, glass and
rockers meet on the same section, including the alternative garage panels.
"""

from math import cos, hypot, pi, sin

from coupe_kits import aero, aprons, build_wing, plate_side
from die import bezier, chain, curve, mirror, oval, pane, parting, scale
from fastback import bell, intake, jig
from hatch_kits import arch, bonnet_kit, skirt
from hatch_parts import arch_liner, panel_edges, plate, wiper_well
from mesh import mix, ramp, steps
from velis_optics import HEAD, TAIL, emblem, headlamp, rear_lights, stop_light

SZ = 1.04
AX, TYRE, ARCH = 1.34, 0.34, 0.398
FLOOR, TOP, DECK = 0.131, 1.42, 1.185
SIDES = (-1, 1)

# The lower highlight sweeps up from the front wheel to the intake of
# the rear arch. The top one dies into a broad, raised rear shoulder.
section = curve(
    [
        # The rolled diffuser return samples the section below the sill.
        (0.064, 0.781),
        (0.113, 0.796),
        (0.123, 0.802),
        (0.131, 0.848),
        (0.15, 0.884),
        (0.171, 0.892),
        (0.202, 0.887),
        (0.244, 0.893),
        (0.279, 0.901),
        (0.289, 0.901),
        (0.334, 0.882),
        (0.421, 0.869),
        (0.525, 0.878),
        (0.583, 0.892),
        (0.612, 0.903),
        (0.739, 0.916),
        (0.792, 0.915),
        (0.815, 0.907),
        (0.839, 0.893),
        (0.862, 0.866),
        (0.906, 0.827),
        (1.013, 0.79),
        (1.132, 0.745),
        (1.216, 0.697),
        (1.272, 0.64),
        (1.338, 0.564),
    ]
)

# Parameter, centre (Y,Z), outer seam (Y,Z). Rear Z is a positive reach.
nose_rows = [
    (FLOOR, FLOOR, 2.201, FLOOR, 1.827),
    (0.15, 0.15, 2.229, 0.15, 1.827),
    (0.169, 0.169, 2.236, 0.169, 1.827),
    (0.186, 0.186, 2.226, 0.186, 1.827),
    (0.226, 0.226, 2.21, 0.226, 1.827),
    (0.292, 0.292, 2.209, 0.292, 1.827),
    (0.425, 0.425, 2.228, 0.425, 1.827),
    (0.506, 0.506, 2.245, 0.506, 1.827),
    (0.535, 0.535, 2.243, 0.535, 1.826),
    (0.578, 0.578, 2.216, 0.578, 1.825),
    (0.61, 0.61, 2.188, 0.61, 1.822),
    (0.65, 0.648, 2.14, 0.65, 1.817),
    (0.686, 0.674, 2.094, 0.686, 1.808),
    (0.744, 0.712, 2.006, 0.739, 1.777),
    (0.822, 0.758, 1.872, 0.793, 1.692),
    (0.904, 0.802, 1.725, 0.836, 1.567),
    (1.014, 0.847, 1.521, 0.86, 1.405),
    (1.158, 0.886, 1.272, 0.876, 1.198),
    (1.288, 0.909, 1.048, 0.887, 1.008),
    (TOP, 0.924, 0.814, 0.894, 0.814),
]
tail_rows = [
    (FLOOR, FLOOR, 2.089, FLOOR, 1.831),
    (0.19, 0.19, 2.108, 0.19, 1.831),
    (0.273, 0.273, 2.126, 0.273, 1.836),
    (0.342, 0.342, 2.139, 0.342, 1.84),
    (0.44, 0.44, 2.149, 0.44, 1.846),
    (0.56, 0.56, 2.151, 0.56, 1.854),
    (0.593, 0.593, 2.146, 0.593, 1.864),
    (0.612, 0.612, 2.127, 0.612, 1.874),
    (0.643, 0.643, 2.106, 0.643, 1.897),
    (0.712, 0.712, 2.096, 0.712, 1.93),
    (0.804, 0.804, 2.098, 0.804, 1.942),
    (0.853, 0.853, 2.113, 0.853, 1.944),
    (0.886, 0.886, 2.126, 0.886, 1.941),
    (0.92, 0.92, 2.139, 0.92, 1.935),
    (0.94, 0.94, 2.141, 0.939, 1.928),
    (0.96, 0.954, 2.131, 0.948, 1.917),
    (0.974, 0.956, 2.112, 0.948, 1.908),
    (1.011, 0.95, 2.069, 0.943, 1.892),
    (1.065, 0.946, 1.996, 0.936, 1.875),
    (1.119, 0.951, 1.917, 0.934, 1.849),
    (DECK, 0.966, 1.807, 0.936, 1.807),
]
nose, tail = curve(nose_rows), curve(tail_rows)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.218)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 40)]
        + [(a + r / SZ, 0.218), (a + r / SZ, FLOOR)]
    )


def breadth(z, y):
    # Shift just the two highlights, leaving the sill and glazing intact.
    hip = ramp(0.56, -1.467, z)
    swell = 0.095 * hip * ramp(0.36, 0.851, y)
    arc = 0.082 * ramp(0.88, -0.78, z) * bell(z / 1.13) * bell((y - 0.319) / 0.135)
    d = y - swell - arc
    radius = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
    x = section(d)[0] + (0.044 if z < 0 else 0.024) * bell((abs(z) - AX) / 0.484) * ramp(0.169, 0.711, y)
    x += 0.041 * bell((radius - 0.415) / 0.107) - 0.014 * bell((radius - 0.384) / 0.026)
    x += 0.009 * bell((d - 0.815) / 0.019) * (1 - ramp(0.61, 1.39, z))
    x += 0.017 * bell((d - 0.327) / 0.032) * bell(z / 0.779)
    return x - 0.033 * ramp(1.64, 1.995, abs(z))


def front(q, t, flank):
    yc, zc, ye, ze = nose(t)
    u = abs(q)
    x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.758, 1.375, t)) * u**3 * (1 - u))
    y = mix(yc, ye, 0.28 * u * u + 0.72 * u**5)
    z = mix(zc, ze, 0.207 * u**2 + 0.357 * u**5 + 0.436 * u**11)
    # Draw the two power lines apart from the prow, with a lower valley
    # between each line and the crown of the neighbouring wheel housing.
    line = 0.287 + 0.253 * ramp(0.564, TOP, t)
    lift = ramp(0.628, 0.922, t) * ramp(TOP, 1.258, t) * ramp(1, 0.866, u)
    y += lift * (0.033 * bell((u - line) / 0.089) - 0.012 * bell((u - line - 0.103) / 0.082))
    y += 0.043 * lift * bell((u - 0.815) / 0.13)
    z += 0.021 * bell((u - 0.697) / 0.078) * ramp(0.13, 0.25, t) * ramp(0.516, 0.401, t)
    return x, y, z


def rear(q, t, flank):
    yc, zc, ye, ze = tail(t)
    u = abs(q)
    x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(0.866, DECK, t)) * u**3 * (1 - u))
    y = mix(yc, ye, u * u)
    z = mix(zc, ze, 0.149 * u**2 + 0.234 * u**6 + 0.617 * u**12)
    # Full-depth returned number recess with a small ledge above it.
    edge = 0.415 - 0.14 * (t - 0.444)
    z -= 0.077 * ramp(edge, edge - 0.061, u) * ramp(0.322, 0.37, t) * ramp(0.565, 0.52, t)
    return x, y, -z


# Side coordinates are longitudinal Z, then height. The door cut is
# interrupted by the side outlet. No line passes through its two vanes.
DOOR = chain(
    bezier((-0.517, 0.932), (-0.278, 0.917), (0.241, 0.899), (0.534, 0.9), 19),
    bezier((0.534, 0.9), (0.568, 0.9), (0.576, 0.907), (0.544, 0.932), 5),
    bezier((0.544, 0.932), (0.355, 1.071), (0.189, 1.167), (-0.038, 1.201), 18),
    bezier((-0.038, 1.201), (-0.221, 1.229), (-0.421, 1.229), (-0.563, 1.216), 14),
    bezier((-0.563, 1.216), (-0.586, 1.214), (-0.587, 1.209), (-0.583, 1.184), 4),
    bezier((-0.583, 1.184), (-0.576, 1.097), (-0.56, 1.005), (-0.548, 0.953), 8),
    bezier((-0.548, 0.953), (-0.545, 0.938), (-0.542, 0.933), (-0.517, 0.932), 4),
)
QUARTER = chain(
    bezier((-0.605, 0.936), (-0.829, 0.944), (-1.113, 0.949), (-1.22, 0.975), 13),
    bezier((-1.22, 0.975), (-1.28, 0.991), (-1.276, 1.012), (-1.235, 1.041), 6),
    bezier((-1.235, 1.041), (-1.095, 1.123), (-0.842, 1.192), (-0.641, 1.207), 15),
    bezier((-0.641, 1.207), (-0.623, 1.208), (-0.619, 1.201), (-0.616, 1.183), 4),
    bezier((-0.616, 1.183), (-0.609, 1.128), (-0.591, 1.023), (-0.585, 0.962), 8),
    bezier((-0.585, 0.962), (-0.582, 0.941), (-0.588, 0.935), (-0.605, 0.936), 4),
)
GILL = chain(
    bezier((0.54, 0.598), (0.545, 0.663), (0.546, 0.715), (0.546, 0.737), 6),
    bezier((0.546, 0.737), (0.55, 0.77), (0.556, 0.778), (0.597, 0.778), 5),
    bezier((0.597, 0.778), (0.697, 0.776), (0.762, 0.775), (0.826, 0.772), 6),
    bezier((0.826, 0.772), (0.89, 0.769), (0.9, 0.744), (0.916, 0.69), 5),
    bezier((0.916, 0.69), (0.939, 0.615), (0.946, 0.571), (0.892, 0.573), 6),
    bezier((0.892, 0.573), (0.784, 0.576), (0.709, 0.577), (0.572, 0.58), 7),
    bezier((0.572, 0.58), (0.545, 0.582), (0.54, 0.586), (0.54, 0.598), 4),
)


def fittings(d, s):
    m = d.m
    c = (0.734, 0.68)
    d.bevel('paint', GILL, [(1, 0), (0.964, 0.003), (0.907, -0.006), (0.844, -0.029)], c)
    d.bevel('black', GILL, [(0.922, -0.008), (0.905, -0.003), (0.846, -0.015), (0.84, -0.048)], c)
    d.sheet('vent', scale(GILL, 0.855, c), us=steps(0.55, 0.91, 8), vs=steps(0.583, 0.774, 6), depth=-0.041)
    for row, end in [(0.639, 0.92), (0.705, 0.904)]:

        def blade(t, a, row=row, end=end):
            h, dy = a
            return d(mix(0.567, end, t), row - 0.011 * t + dy, h + 0.007 * sin(pi * t))

        m.patch(
            'black', steps(0, 1, 12), [(-0.047, -0.008), (-0.003, -0.009), (0, 0.005), (-0.047, 0.012)], blade
        )
        m.patch(
            'bright', steps(0, 1, 12), [(-0.007, -0.006), (0, -0.004), (0.001, 0.003), (-0.008, 0.007)], blade
        )
    # Brushed flush handle and dark pocket.
    grip = oval(-0.407, 0.788, 0.108, 0.022, 0.594, 28)
    d.bevel('black', grip, [(1, -0.006), (1, 0.002), (0.934, 0.005), (0.01, 0.005)])
    d.bevel('metal', grip, [(0.935, 0.003), (0.917, 0.009), (0.837, 0.013), (0.76, 0.014), (0.01, 0.015)])
    d.cord('bright', [(z, 0.798) for z in steps(-0.48, -0.335, 9)], 0.014, 0.0025)
    # Side markers in the two bumper returns.
    for z, y, key in [(1.764, 0.487, 'amber'), (-1.761, 0.551, 'ruby')]:
        lens = [(u, t - 0.092 * (u - z)) for u, t in oval(z, y, 0.052 if z > 0 else 0.079, 0.017, 0.523, 24)]
        d.bevel('black', lens, [(1, -0.003), (1, 0.003), (0.865, 0.004)])
        d.bevel(key, lens, [(0.943, 0.002), (0.83, 0.006), (0.48, 0.008), (0.01, 0.008)])


def mirrors(d, s):
    m = d.m
    base = oval(0.387, 0.859, 0.073, 0.03, 0.573, 24)
    d.bevel('black', base, [(1, -0.009), (1, 0.012), (0.723, 0.022), (0.01, 0.023)])
    # A swept solid stem rises from the waist to a two-piece teardrop cap.
    m.parts['black'].grid(
        [
            [(s * (x + 0.024 * u), y + 0.022 * u, z + v * 0.051) for u, v in oval(0, 0, 1, 1, 0.63, 14)]
            for x, y, z in [
                (0.853, 0.854, 0.389),
                (0.916, 0.879, 0.375),
                (0.963, 0.936, 0.335),
                (0.995, 0.954, 0.328),
            ]
        ],
        loop=True,
    )

    def point(u, v, h):
        return s * (1.024 + 0.112 * u), 0.964 + 0.06 * v + 0.01 * u, 0.318 + 0.034 * u + h

    ring = oval(0, 0, 1, 1, 0.74, 32)
    for key, profile in [
        (
            'black',
            [
                (0.891, -0.036),
                (0.91, -0.045),
                (0.97, -0.041),
                (1, -0.025),
                (1, 0.005),
                (0.937, 0.034),
                (0.796, 0.055),
                (0.533, 0.075),
                (0.001, 0.085),
            ],
        ),
        ('wingglass', [(0.907, -0.035), (0.781, -0.039), (0.363, -0.042), (0.001, -0.043)]),
        ('metal', [(0.96, -0.043), (0.965, -0.044), (0.939, -0.045)]),
    ]:
        m.parts[key].grid([[point(u * k, v * k, h) for u, v in ring] for k, h in profile], loop=True)
    led = [
        point(u, -0.075, h)
        for u, h in [
            (-0.39, 0.083),
            (0.04, 0.085),
            (0.54, 0.076),
            (0.79, 0.056),
            (0.938, 0.035),
            (1, 0.005),
            (1, -0.022),
        ]
    ]
    m.tube('metal', led, 0.008, 6)
    m.tube('turnL' if s < 0 else 'turnR', [(x + 0.004 * s, y, z + 0.007) for x, y, z in led], 0.004, 6)


def graphics(d):
    # Recess the side number between the jambs. Both selectable livery
    # paths end on the sill before the tyre and vent openings.
    d.m.patch(
        'decal__sticker', steps(-0.375, 0.375, 18), steps(0.413, 0.717, 12), lambda z, y: d(z, y, 0.005)
    )
    for j in range(2):
        d.m.patch(
            'stripe__accent',
            steps(-0.922, 0.929, 42),
            steps(0, 1, 3),
            lambda z, v, j=j: d(
                z,
                0.243 + 0.042 * j + (0.025 if j == 0 else 0.013) * v + 0.076 * ramp(0.861, -0.907, z),
                0.0036,
            ),
        )
        d.m.patch(
            'vinyl__accent',
            steps(0, 1, 44),
            steps(0, 1, 4),
            lambda t, v, j=j: d(
                0.886 - 1.79 * t,
                0.347 + 0.337 * t**1.76 + 0.071 * j + (0.054 - 0.02 * j) * v * min(1, 6 * t),
                0.004,
            ),
        )


def doors(d, s, bounds):
    bottom = chain([bounds[0]], outline(-AX), [(z, FLOOR) for z in steps(-0.927, 0.927, 13)], outline(AX))
    rim = chain(bottom, bounds[1:], bounds[:1])
    lower = chain(
        bezier((-0.562, 0.933), (-0.669, 0.793), (-0.548, 0.519), (-0.511, 0.336), 18),
        bezier((-0.511, 0.336), (-0.493, 0.258), (-0.462, 0.233), (-0.384, 0.231), 9),
        bezier((-0.384, 0.231), (-0.149, 0.226), (0.413, 0.204), (0.579, 0.201), 18),
        bezier((0.579, 0.201), (0.65, 0.199), (0.666, 0.202), (0.669, 0.257), 6),
        bezier((0.669, 0.257), (0.675, 0.372), (0.671, 0.494), (0.665, 0.578), 9),
    )
    upper = bezier((0.648, 0.777), (0.64, 0.819), (0.609, 0.87), (0.565, 0.91), 7)
    fuel = oval(-1.615, 0.819, 0.097, 0.072, 0.63, 32)
    samples = [p for a in (-AX, AX) for delta in (0.012, 0.043, 0.084) for p in outline(a, delta)]
    d.sheet(
        'paint',
        rim,
        [DOOR, QUARTER, GILL] + ([fuel] if s > 0 else []),
        steps(-1.938, 1.821, 72),
        sorted(
            steps(0.144, 0.767, 22)
            + steps(0.779, 0.943, 13)
            + steps(0.952, 1.291, 10)
            + [0.171, 0.229, 0.279, 0.289, 0.327]
        ),
        samples,
        cuts=[upper, lower],
    )
    if s > 0:
        d.bevel('seam', fuel, [(1, -0.006), (1, 0.001), (0.941, 0.001), (0.927, -0.008)])
        d.bevel('paint', fuel, [(0.957, -0.005), (0.944, 0.001), (0.923, 0.001)])
        d.sheet(
            'paint', scale(fuel, 0.929), us=steps(-1.703, -1.525, 8), vs=steps(0.75, 0.889, 7), depth=0.001
        )
    for path in [
        lower,
        upper,
        bezier((1.827, 0.53), (1.785, 0.527), (1.732, 0.532), (1.643, 0.572), 7),
        bezier((-1.897, 0.643), (-1.784, 0.622), (-1.709, 0.581), (-1.635, 0.587), 8),
    ]:
        parting(d, path, 0.0023)
    pane(d, DOOR, (-0.077, 1.064), steps(-0.592, 0.566, 28), steps(0.907, 1.218, 12))
    pane(d, QUARTER, (-0.843, 1.058), steps(-1.258, -0.587, 15), steps(0.945, 1.216, 9))
    post = lambda v: -0.565 - 0.04 * v
    d.m.patch(
        'black',
        [-1, -0.87, 0.87, 1],
        steps(0, 1, 11),
        lambda t, v: d(post(v) + 0.022 * t, 0.931 + 0.283 * v, 0.003 - 0.005 * t**8),
    )
    d.cord('seam', [(post(v), 0.933 + 0.278 * v) for v in steps(0, 1, 10)], 0.003, 0.0026)
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, 0.037)
    fittings(d, s)
    mirrors(d, s)
    graphics(d)


def greenhouse(m, f, b, w, r, g, flanks):
    rect, t, frows, brows, xs = panel_edges(f, b, w, r, g, flanks, doors, FLOOR, nose_rows, tail_rows)
    for d, ring in [(w, oval(0, 0.494, 0.939, 0.476, 0.254, 80)), (g, oval(0, 0.51, 0.843, 0.45, 0.387, 78))]:
        d.sheet('paint', rect(t), [ring], steps(-0.983, 0.983, 36), steps(0.021, 0.987, 13))
        pane(d, ring, (0, 0.5), steps(-0.939, 0.939, 27), steps(0.031, 0.969, 14), False)
    r.sheet(
        'paint', rect(t), us=xs[1:-1:2], vs=t[1:-1:2], inlay=('roof', oval(0, 0.5, 0.887, 0.498, 0.145, 80))
    )
    for s in SIDES:
        r.cord('rubber', [(s * 0.89, v) for v in t], 0.001, 0.003)
        m.patch(
            'stripe__accent',
            steps(0.101, 0.164, 3),
            steps(0, 1, 18),
            lambda x, u, s=s: r(s * x / 0.636, u, 0.003),
        )
    wiper_well(m, f, w, TOP)
    stop_light(m, r)
    return rect(frows), rect(brows), xs


half_mouth = chain(
    bezier((0, 0.503), (0.234, 0.503), (0.45, 0.49), (0.527, 0.452), 16),
    bezier((0.527, 0.452), (0.583, 0.428), (0.618, 0.405), (0.617, 0.309), 8),
    bezier((0.617, 0.309), (0.615, 0.242), (0.568, 0.214), (0.508, 0.211), 8),
    bezier((0.508, 0.211), (0.387, 0.202), (0.163, 0.202), (0, 0.202), 12),
)
MOUTH = chain(half_mouth, mirror(half_mouth))
DUCT = chain(
    bezier((0.67, 0.238), (0.684, 0.282), (0.716, 0.394), (0.78, 0.432), 9),
    bezier((0.78, 0.432), (0.84, 0.468), (0.867, 0.458), (0.871, 0.41), 6),
    bezier((0.871, 0.41), (0.878, 0.31), (0.862, 0.272), (0.922, 0.197), 8),
    bezier((0.922, 0.197), (0.853, 0.2), (0.785, 0.199), (0.71, 0.204), 7),
    bezier((0.71, 0.204), (0.682, 0.206), (0.663, 0.211), (0.67, 0.238), 4),
)


def bonnet(m, f, fedge):
    half = chain(
        bezier((0, 0.663), (0.161, 0.663), (0.325, 0.66), (0.462, 0.669), 14),
        bezier((0.462, 0.669), (0.572, 0.676), (0.65, 0.756), (0.703, 0.798), 12),
        bezier((0.703, 0.798), (0.778, 0.872), (0.801, 1.235), (0.922, TOP - 0.029), 24),
    )
    hem = chain(mirror(half), half, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    xs = sorted(
        steps(-0.984, 0.984, 54) + [s * q for s in SIDES for q in (0.456, 0.533, 0.687, 0.948, 0.991)]
    )
    ys = sorted(set(steps(0.136, 1.407, 56) + [row[0] for row in nose_rows[1:-1]]))
    f.sheet('paint', fedge, [HEAD, mirror(HEAD), MOUTH, DUCT, mirror(DUCT)], xs, ys, inlay=('hood', hem))
    parting(f, chain(mirror(half), half), 0.0023)
    c = (0, 0.343)
    intake(f, MOUTH, c, 0.104)
    f.bevel('metal', MOUTH, [(0.988, -0.002), (0.98, 0.001), (0.96, 0.001), (0.947, -0.017)], c)
    f.cord('bright', scale(MOUTH, 0.979, c), 0.001, 0.0026, 6, True)
    # Each horizontal bar is a full-depth airfoil with a thin bright bead.
    for h, w in [(0.255, 0.532), (0.32, 0.567), (0.385, 0.558), (0.444, 0.479)]:

        def louver(q, a, h=h):
            dy, dz = a
            x, y, z = f(q, h + dy)
            return x, y, z + dz

        m.patch(
            'black',
            steps(-w, w, 28),
            [(-0.013, -0.093), (-0.008, -0.017), (0.005, -0.017), (0.007, -0.089)],
            louver,
        )
        m.patch(
            'metal',
            steps(-w, w, 28),
            [(-0.007, -0.021), (-0.004, -0.014), (0.003, -0.014), (0.006, -0.019)],
            louver,
        )
    for s in SIDES:
        intake(f, DUCT if s > 0 else mirror(DUCT), (s * 0.797, 0.309), 0.072)
        f.route(
            'black',
            [
                (s * q, y)
                for q, y in [(0.859, 0.441), (0.853, 0.393), (0.848, 0.306), (0.861, 0.247), (0.926, 0.158)]
            ],
            [
                (s * width, h)
                for width, h in [
                    (-0.021, -0.061),
                    (-0.013, 0.002),
                    (0, 0.012),
                    (0.012, 0.006),
                    (0.021, -0.008),
                ]
            ],
        )
        m.patch(
            'black',
            steps(0.746, 0.874, 8),
            [(-0.006, -0.061), (-0.004, 0.006), (0.003, 0.006), (0.008, -0.058)],
            lambda q, a, s=s: f(s * q, 0.302 + a[0], a[1]),
        )
        f.cord('metal', [(s * q, 0.302) for q in steps(0.748, 0.862, 8)], 0.006, 0.0031)
        parting(f, bezier((s * 0.865, 0.596), (s * 0.898, 0.579), (s * 0.947, 0.537), (s, 0.53), 9))
        headlamp(f, s)
        m.box('black', (s * 0.162, 0.342, 2.174), (0.025, 0.067, 0.113))
    plate(m, True, 0.335, 0.463, 0.12, 2.233)
    emblem(f, 0.581, 0.221, 0.04)
    return hem, xs, ys


# Rolled graphite diffuser with two individual exhaust surrounds.
half_lip = chain(
    bezier((0, 0.322), (0.173, 0.322), (0.381, 0.326), (0.494, 0.337), 13),
    bezier((0.494, 0.337), (0.552, 0.341), (0.695, 0.341), (0.762, 0.336), 9),
    bezier((0.762, 0.336), (0.887, 0.327), (0.867, 0.175), (0.967, FLOOR), 12),
)
LIP = chain(mirror(half_lip), half_lip)
VALANCE = chain(LIP, [(q, FLOOR) for q in steps(0.967, -0.967, 54)])


def stern(m, b, bedge):
    xs = sorted(steps(-0.989, 0.989, 54) + [s * v for s in SIDES for v in (0.325, 0.408, 0.952, 0.984)])
    ys = sorted(set(steps(0.141, 1.174, 46) + [row[0] for row in tail_rows[1:-1]] + [0.366, 0.539, 0.564]))
    well = [
        (s * (0.415 - 0.14 * (y - 0.444) - i), y)
        for s in SIDES
        for y in steps(0.325, 0.566, 14)
        for i in (0, 0.017, 0.042, 0.061)
    ]
    b.sheet('paint', bedge, [TAIL, mirror(TAIL), VALANCE], xs, ys, well)
    b.route('paint', LIP, [(0.009, -0.006), (0.003, 0.001), (0, 0), (-0.009, -0.012)])
    # Run the rolled edge into the apron before the two corner returns.
    b.route(
        'black', LIP[2:-2], [(0, -0.009), (-0.008, 0.004), (-0.031, 0.011), (-0.039, 0.002), (-0.047, -0.062)]
    )
    b.sheet('carbon', VALANCE, us=steps(-0.96, 0.96, 46), vs=steps(0.137, 0.339, 11), depth=-0.058)
    for s in SIDES:
        rear_lights(b, s)
        parting(b, bezier((s * 0.563, 0.857), (s * 0.622, 0.936), (s * 0.731, 1.094), (s * 0.754, DECK), 16))
        parting(b, bezier((s * 0.881, 0.654), (s * 0.926, 0.632), (s * 0.971, 0.653), (s, 0.643), 8))
        reflect = oval(s * 0.666, 0.399, 0.126, 0.018, 0.582, 26)
        b.bevel('black', reflect, [(1, -0.006), (1, 0.003), (0.934, 0.004), (0.812, 0.001)])
        b.bevel('ruby', reflect, [(0.948, 0.003), (0.866, 0.007), (0.24, 0.008), (0.004, 0.008)])
        m.pod('opal', (s * 0.112, 0.536, -2.112), (0.073, 0.007, 0.015), 0.42, 10, 4)
        # Rolled twin outlets are four physical tips, with dark inner bores.
        shroud = oval(s * 0.645, 0.218, 0.195, 0.094, 0.547, 34)
        b.bevel('black', shroud, [(1.055, -0.062), (1, 0.012), (0.909, 0.015), (0.88, -0.061)])
        for x in (0.536, 0.685):
            center = (s * x, 0.215, -2.132 + 0.252 * (x - 0.536))
            m.ring('metal', center, [(0.048, 0.209), (0.059, 0.086), (0.06, 0.01)], 26)
            m.ring(
                'bright',
                center,
                [(0.06, 0.012), (0.061, 0.004), (0.058, 0), (0.054, 0.001), (0.052, 0.007)],
                26,
            )
            m.ring('black', center, [(0.052, 0.005), (0.052, 0.061), (0.042, 0.096), (0.001, 0.103)], 26)
        for x in (0.096, 0.297):
            plate_side(
                m, 'carbon', s * x, 0.007, [(-2.153, 0.119), (-2.127, 0.28), (-2.018, 0.278), (-1.91, 0.139)]
            )
    m.patch(
        'black',
        steps(-0.456, 0.456, 22),
        [(-2.099, 0.29), (-2.126, 0.284), (-2.119, 0.277), (-2.03, 0.248), (-1.906, 0.137)],
        lambda x, a: (x, a[1], a[0] + 0.063 * x * x),
    )
    m.box('rubber', (0, 0.444, -2.071), (0.338, 0.098, 0.061))
    plate(m, False, 0.444, 0.517, 0.146, -2.108)
    emblem(b, 0.767, 0.178, 0.037)


def underbody(m, f, b, flanks, xs):
    m.box('rubber', (0, 0.169, 0), (0.87, 0.074, 3.786))
    m.box('black', (0, 0.176, 0), (1.728, 0.086, 1.91))
    m.box('black', (0, 0.397, 1.318), (0.852, 0.468, 1.227))
    m.box('black', (0, 0.346, -1.393), (1.08, 0.364, 1.074))
    for d, s in [(f, 1), (b, -1)]:
        row = [d(q, FLOOR) for q in xs]
        m.strip('rubber', row, [(x, FLOOR + 0.002, s * 1.742) for x, y, z in row])
        aprons(m, d, s, FLOOR, 0.085, (0.665, 0.134, 0.194))
    for d, s in zip(flanks, SIDES):
        for a in (-AX, AX):
            arch(m, d, s, a, outline, ARCH)
        skirt(m, d, s, FLOOR)
        rail = [
            (0.86, 0.168),
            (0.899, 0.155),
            (0.926, 0.143),
            (0.94, 0.139),
            (0.942, 0.119),
            (0.927, 0.114),
            (0.862, 0.116),
            (0.86, 0.168),
        ]

        def rocker(z, a, s=s):
            return s * (a[0] - 0.009 * bell(z / 0.65)), a[1] + 0.009 * z**4, z

        m.patch('skirts0__carbon', steps(-0.956, 0.956, 18), rail, rocker)
        for z in (-0.956, 0.956):
            m.strip('skirts0__carbon', [rocker(z, a) for a in rail], [rocker(z, (0.898, 0.135))] * len(rail))
        for a, z in [(-1.831, -1.724), (1.724, 1.827)]:
            m.patch('carbon', steps(a, z, 6), steps(FLOOR, 0.165, 4), lambda t, y, d=d: d(t, y, 0.003))


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p, breadth, front, rear)
    fedge, bedge, xs = greenhouse(m, f, b, w, r, g, flanks)
    cut = bonnet(m, f, fedge)
    stern(m, b, bedge)
    underbody(m, f, b, flanks, xs)
    bonnet_kit(m, f, cut)
    for k, spec in enumerate(
        [
            (0.907, 0.244, 1.193, 0.076, 0.145, 'carbon'),
            (0.816, 0.173, 1.084, 0.059, 0.152, 'carbon'),
            (0.786, 0.127, 0.987, 0.048, 0.251, 'paint'),
            (0.828, 0.214, 1.066, 0.102, 0.194, 'paint'),
            (0.892, 0.226, 1.142, 0.052, 0.218, 'carbon'),
            (0.943, 0.259, 1.234, 0.069, 0.248, 'carbon'),
            (0.751, 0.17, 1.034, 0.089, 0.251, 'paint'),
            (0.962, 0.287, 1.277, 0.065, 0.222, 'carbon'),
        ],
        1,
    ):
        build_wing(m, b, k, *spec, base=-2.027, foot_z=-1.981)
    aero(m, f, b, outline, 0.085)
