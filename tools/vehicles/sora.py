"""NIGHTSHIFT Sora R. Two-door fastback on the original 2.68 m hard points.

The cover establishes the rear three-quarter, blade lights and track wing.
The belt, scuttle and rocker are shared by the side, shoulders and both ends.
The coordinates below are in metres, +Z forward. The rest of the garage fits
the same dies as the stock panels, including the replaceable bonnet.
"""

from math import cos, exp, hypot, pi, sin

from die import (
    Die,
    bezier,
    chain,
    curve,
    mirror,
    oval,
    pane,
    parting,
    rolled_sheet,
    scale,
)
from hatch_kits import arch, bonnet_kit, skirt
from hatch_parts import arch_liner, axial, panel_edges, plate, pull, wiper_well
from mesh import mix, ramp, steps
from sora_kits import aero, apron_detail, plate_side

SZ = 1
AX, TYRE, ARCH = 1.34, 0.34, 0.402
FLOOR, TOP, DECK = 0.138, 1.42, 1.185
SIDES = (-1, 1)

# Rocker return, hollow in the door and highlight below the belt.
section = curve(
    [
        (0.123, 0.799),
        (0.138, 0.861),
        (0.166, 0.882),
        (0.192, 0.888),
        (0.207, 0.886),
        (0.225, 0.895),
        (0.265, 0.907),
        (0.29, 0.91),
        (0.308, 0.909),
        (0.352, 0.893),
        (0.403, 0.884),
        (0.481, 0.889),
        (0.637, 0.913),
        (0.759, 0.918),
        (0.798, 0.914),
        (0.821, 0.905),
        (0.857, 0.875),
        (0.916, 0.836),
        (1.003, 0.795),
        (1.146, 0.739),
        (1.227, 0.698),
        (1.275, 0.646),
        (1.338, 0.563),
    ]
)

# Station, centre height and reach, outside height and reach. Increasing
# station turns over the brow and continues to the glass at both ends.
nose_rows = [
    (FLOOR, FLOOR, 2.165, FLOOR, 1.818),
    (0.159, 0.159, 2.197, 0.159, 1.818),
    (0.186, 0.186, 2.207, 0.186, 1.818),
    (0.204, 0.204, 2.195, 0.204, 1.818),
    (0.248, 0.248, 2.171, 0.248, 1.818),
    (0.391, 0.391, 2.178, 0.391, 1.818),
    (0.442, 0.442, 2.184, 0.442, 1.818),
    (0.481, 0.481, 2.194, 0.481, 1.818),
    (0.534, 0.534, 2.212, 0.534, 1.818),
    (0.551, 0.551, 2.21, 0.551, 1.818),
    (0.587, 0.587, 2.184, 0.587, 1.818),
    (0.612, 0.612, 2.163, 0.612, 1.818),
    (0.643, 0.643, 2.16, 0.643, 1.817),
    (0.675, 0.675, 2.168, 0.675, 1.812),
    (0.695, 0.694, 2.164, 0.695, 1.806),
    (0.723, 0.713, 2.14, 0.723, 1.791),
    (0.764, 0.737, 2.085, 0.756, 1.759),
    (0.826, 0.765, 1.994, 0.789, 1.692),
    (0.905, 0.803, 1.859, 0.821, 1.592),
    (1.011, 0.841, 1.671, 0.851, 1.46),
    (1.129, 0.874, 1.453, 0.872, 1.307),
    (1.308, 0.912, 1.135, 0.891, 1.077),
    (TOP, 0.932, 0.927, 0.902, 0.927),
]
tail_rows = [
    (FLOOR, FLOOR, 2.151, FLOOR, 1.837),
    (0.19, 0.19, 2.17, 0.19, 1.837),
    (0.295, 0.295, 2.19, 0.295, 1.837),
    (0.368, 0.368, 2.203, 0.368, 1.837),
    (0.401, 0.401, 2.219, 0.401, 1.837),
    (0.432, 0.432, 2.218, 0.432, 1.837),
    (0.509, 0.509, 2.208, 0.509, 1.837),
    (0.599, 0.599, 2.226, 0.599, 1.837),
    (0.657, 0.657, 2.236, 0.657, 1.842),
    (0.681, 0.681, 2.231, 0.681, 1.856),
    (0.707, 0.707, 2.207, 0.707, 1.871),
    (0.733, 0.733, 2.169, 0.733, 1.889),
    (0.758, 0.758, 2.155, 0.758, 1.902),
    (0.808, 0.808, 2.142, 0.808, 1.908),
    (0.86, 0.86, 2.141, 0.86, 1.908),
    (0.892, 0.892, 2.153, 0.892, 1.903),
    (0.916, 0.916, 2.159, 0.916, 1.892),
    (0.943, 0.936, 2.15, 0.932, 1.879),
    (0.967, 0.945, 2.122, 0.941, 1.862),
    (1.015, 0.949, 2.047, 0.946, 1.84),
    (1.085, 0.961, 1.929, 0.951, 1.809),
    (DECK, 0.987, 1.765, 0.957, 1.765),
]
nose, tail = curve(nose_rows), curve(tail_rows)


def bell(x):
    return exp(-x * x)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r, FLOOR), (a - r, 0.218)]
        + [(a - r * cos(t), TYRE + r * sin(t)) for t in steps(0, pi, 40)]
        + [(a + r, 0.218), (a + r, FLOOR)]
    )


def jig(m, p):
    def screen(q, v):
        # Identical to the moving wiper surface in windscreen.ts.
        z = mix(p.screen, p.crown, v)
        w = mix(0.81 + 0.016 * bell(z + 0.55), p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        return w * q, y + (1 - q * q) * mix(0.03, 0.045, v), z + 0.012 * (1 - q * q) * sin(pi * v)

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**3 - p.rear_drop * (1 - v) ** 3
        return q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v)

    def fastback(q, v):
        z = mix(p.back, p.sail, v)
        w = mix(0.802, p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.boot, roof(1, 0)[1], v) + 0.022 * sin(pi * v)
        return q * w, y + (1 - q * q) * mix(0.03, 0.045, v), z - 0.016 * (1 - q * q) * sin(pi * v)

    def breadth(z, y):
        # The shoulder rises over the rear axle. The lower crease and the
        # fender lip run through the same section, including under the vinyl.
        rise = 0.076 * ramp(0.775, -1.49, z)
        d = y - rise * ramp(0.435, 0.866, y)
        x = section(d)[0]
        radius = hypot(abs(z) - AX, max(0, y - TYRE))
        x += (0.033 if z < 0 else 0.023) * bell((abs(z) - AX) / 0.5) * ramp(0.17, 0.698, y)
        x += 0.041 * bell((radius - 0.409) / 0.112) - 0.015 * bell((radius - 0.387) / 0.028)
        x += 0.006 * bell((d - 0.807) / 0.016) * (1 - ramp(0.91, 1.57, abs(z)))
        x += 0.011 * bell((y - 0.314 - 0.038 * bell((z + 0.2) / 0.6)) / 0.032) * bell(z / 0.895)
        x -= 0.028 * ramp(1.71, 1.934, abs(z))
        return x

    def flank(z, y):
        v = (z - p.sail) / (p.crown - p.sail)
        if v >= 1:
            target, h, end = screen(1, max(0, (p.screen - z) / (p.screen - p.crown)))
        elif v < 0:
            target, h, end = fastback(1, max(0, (z - p.back) / (p.sail - p.back)))
        else:
            target, h, end = roof(1, v)
        x = breadth(z, y)
        x += (target - breadth(end, h)) * ramp(h - 0.22, h, y) * (1 - ramp(0, 0.485, abs(end - z)))
        return x, y, z

    def front(q, t):
        yc, zc, ye, ze = nose(t)
        u = abs(q)
        x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.799, 1.35, t)) * u**3 * (1 - u))
        z = mix(zc, ze, 0.21 * u**2 + 0.36 * u**5 + 0.43 * u**11)
        y = mix(yc, ye, 0.31 * u**2 + 0.69 * u**6)
        # Double bonnet fold and the high outside fenders.
        line = 0.357 + 0.238 * ramp(0.65, 1.422, t)
        lift = ramp(0.69, 0.966, t) * ramp(TOP, 1.238, t) * ramp(1, 0.87, u)
        y += lift * (0.023 * bell((u - line) / 0.11) - 0.008 * bell((u - line - 0.095) / 0.055))
        y += 0.034 * lift * bell((u - 0.829) / 0.113)
        z += 0.022 * bell((u - 0.705) / 0.091) * ramp(0.175, 0.241, t) * (1 - ramp(0.45, 0.516, t))
        return x, y, z

    def rear(q, t):
        yc, zc, ye, ze = tail(t)
        u = abs(q)
        x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(0.897, DECK, t)) * u**3 * (1 - u))
        z = mix(zc, ze, 0.16 * u**2 + 0.35 * u**6 + 0.49 * u**13)
        y = mix(yc, ye, u**2)
        # The registration pocket returns into the diffuser lip.
        edge = 0.448 - 0.57 * (t - 0.422)
        z -= 0.087 * (1 - ramp(edge - 0.056, edge, u)) * ramp(0.299, 0.379, t) * (1 - ramp(0.554, 0.612, t))
        return x, y, -z

    smooth = rolled_sheet(flank)
    return (
        Die(m, smooth(front)),
        Die(m, smooth(rear), -1),
        Die(m, smooth(screen)),
        Die(m, smooth(roof), -1),
        Die(m, smooth(fastback), -1),
        [Die(m, lambda z, y, s=s: (s * flank(z, y)[0], y, z), -s) for s in SIDES],
    )


# Single moving door glass and the sharply tapered fixed quarter light.
DOOR = chain(
    bezier((-0.591, 0.948), (-0.281, 0.925), (0.404, 0.902), (0.617, 0.903), 21),
    bezier((0.617, 0.903), (0.65, 0.904), (0.641, 0.916), (0.616, 0.936), 5),
    bezier((0.616, 0.936), (0.489, 1.036), (0.285, 1.168), (0.127, 1.207), 18),
    bezier((0.127, 1.207), (-0.051, 1.25), (-0.38, 1.245), (-0.601, 1.205), 18),
    bezier((-0.601, 1.205), (-0.644, 1.198), (-0.626, 1.191), (-0.619, 0.97), 8),
    bezier((-0.619, 0.97), (-0.616, 0.952), (-0.612, 0.95), (-0.591, 0.948), 4),
)
QUARTER = chain(
    bezier((-0.644, 0.969), (-0.646, 1.015), (-0.647, 1.138), (-0.655, 1.18), 8),
    bezier((-0.655, 1.18), (-0.657, 1.2), (-0.663, 1.198), (-0.68, 1.194), 4),
    bezier((-0.68, 1.194), (-0.841, 1.168), (-1.097, 1.112), (-1.204, 1.074), 13),
    bezier((-1.204, 1.074), (-1.247, 1.057), (-1.232, 1.045), (-1.185, 1.028), 6),
    bezier((-1.185, 1.028), (-1.032, 0.977), (-0.822, 0.961), (-0.672, 0.95), 13),
    bezier((-0.672, 0.95), (-0.646, 0.948), (-0.645, 0.95), (-0.644, 0.969), 4),
)
BREATHER = chain(
    bezier((0.715, 0.343), (0.711, 0.535), (0.704, 0.645), (0.715, 0.693), 12),
    bezier((0.715, 0.693), (0.718, 0.705), (0.728, 0.709), (0.742, 0.708), 4),
    bezier((0.742, 0.708), (0.851, 0.702), (0.9, 0.705), (0.89, 0.686), 6),
    bezier((0.89, 0.686), (0.813, 0.548), (0.783, 0.452), (0.733, 0.342), 12),
    bezier((0.733, 0.342), (0.726, 0.325), (0.715, 0.332), (0.715, 0.343), 3),
)


def mirrors(d, s):
    m = d.m
    d.bevel(
        'black',
        oval(0.48, 0.883, 0.081, 0.027, 0.55, 24),
        [(1, -0.012), (1, 0.014), (0.66, 0.022), (0.01, 0.022)],
    )
    m.tube('black', [d(0.476, 0.88), (s * 0.923, 0.903, 0.46), (s * 0.98, 0.966, 0.409)], 0.034, 12, 1.22)

    def point(u, v, h):
        return s * (1.024 + 0.117 * u), 0.984 + 0.065 * v + 0.009 * u, 0.377 + 0.036 * u + h

    ring = oval(0, 0, 1, 1, 0.696, 32)

    def shell(key, rows):
        m.parts[key].grid([[point(u * k, v * k, h) for u, v in ring] for k, h in rows], loop=True)

    shell(
        'black',
        [
            (0.89, -0.023),
            (0.906, -0.042),
            (0.945, -0.045),
            (1, -0.027),
            (1, -0.004),
            (0.98, 0.02),
            (0.79, 0.06),
            (0.463, 0.085),
            (0.01, 0.092),
        ],
    )
    shell('wingglass', [(0.904, -0.031), (0.73, -0.037), (0.3, -0.04), (0.001, -0.041)])
    led = [
        point(u, -0.18, h)
        for u, h in [(0.17, 0.093), (0.46, 0.084), (0.79, 0.06), (0.92, 0.037), (0.975, 0.018), (1, -0.01)]
    ]
    m.tube('opal', led, 0.006, 6)
    m.tube('turnL' if s < 0 else 'turnR', [(x + 0.004 * s, y, z + 0.004) for x, y, z in led], 0.0037, 6)


def graphics(d):
    d.m.patch('decal__sticker', steps(-0.39, 0.39, 22), steps(0.412, 0.711, 12), lambda z, y: d(z, y, 0.005))
    # The cover's two tape lines share one low apex. Cut the paint mask
    # with the actual arch contour so no polygon bridges the tyre opening.
    for j, (a, b) in enumerate([(0.204, 0.247), (0.131, 0.175)]):
        point = 0.327 - j * 0.012
        run = steps(0, 1.959, 50)
        line = [
            (0.71 - t, point + k * t - 0.008 * t**3)
            for k in (a, b)
            for t in (run if k == a else reversed(run))
        ]
        d.sheet(
            'vinyl__accent',
            chain(line),
            [outline(-AX, 0.018)],
            steps(-1.214, 0.69, 44),
            steps(0.33, 0.75, 18),
            depth=0.0033,
        )
        d.m.patch(
            'stripe__accent',
            steps(-0.895, 0.674, 44),
            steps(0, 1, 4),
            lambda z, t, j=j: d(z, 0.283 + 0.074 * j + 0.042 * t + 0.036 * ramp(0.123, -0.89, z), 0.0038),
        )
    rear = [(-1.837, 0.602), (-1.524, 0.492), (-1.45, 0.57), (-1.837, 0.657)]
    d.sheet(
        'vinyl__accent',
        rear,
        [outline(-AX, 0.012)],
        steps(-1.83, -1.46, 14),
        steps(0.49, 0.654, 11),
        depth=0.0033,
    )


def doors(d, s, bounds):
    rim = chain(
        [bounds[0]],
        outline(-AX),
        [(z, FLOOR) for z in steps(-0.91, 0.91, 12)],
        outline(AX),
        bounds[1:],
        bounds[:1],
    )
    fuel = [(z + 0.42 * (y - 0.846), y) for z, y in oval(-1.623, 0.846, 0.105, 0.063, 0.567, 32)]
    hem = chain(
        bezier((-0.629, 0.952), (-0.772, 0.804), (-0.726, 0.705), (-0.64, 0.442), 21),
        bezier((-0.64, 0.442), (-0.574, 0.237), (-0.547, 0.219), (-0.469, 0.215), 10),
        bezier((-0.469, 0.215), (-0.22, 0.208), (0.362, 0.195), (0.581, 0.195), 22),
        bezier((0.581, 0.195), (0.639, 0.195), (0.639, 0.241), (0.644, 0.307), 6),
        bezier((0.644, 0.307), (0.654, 0.563), (0.657, 0.808), (0.613, 0.903), 19),
    )
    extra = [pt for a in (-AX, AX) for shift in [0.013, 0.048, 0.092] for pt in outline(a, shift)]
    d.sheet(
        'paint',
        rim,
        [DOOR, QUARTER, BREATHER] + ([fuel] if s > 0 else []),
        steps(-1.897, 1.815, 70),
        sorted(
            steps(0.151, 0.759, 21)
            + steps(0.772, 0.928, 12)
            + steps(0.94, 1.295, 10)
            + [0.193, 0.207, 0.223, 0.29, 0.308, 0.361]
        ),
        extra,
        cuts=[hem],
    )
    parting(d, hem, 0.0024)
    if s > 0:
        d.bevel('seam', fuel, [(1, -0.008), (1, 0.001), (0.949, 0.001), (0.94, -0.005)])
        d.bevel('paint', fuel, [(0.964, -0.004), (0.949, 0), (0.921, 0.0005)])
        d.sheet('paint', scale(fuel, 0.925), us=steps(-1.74, -1.51, 9), vs=steps(0.79, 0.9, 6))
    pane(d, DOOR, (0, 1.068), steps(-0.616, 0.619, 26), steps(0.911, 1.238, 13))
    pane(d, QUARTER, (-0.887, 1.057), steps(-1.22, -0.645, 16), steps(0.96, 1.188, 9))
    d.m.patch(
        'black',
        [-1, -0.9, 0, 0.9, 1],
        steps(0, 1, 12),
        lambda t, v: d(-0.631 - 0.013 * v + 0.019 * t, 0.949 + 0.25 * v, 0.002 - 0.004 * t**8),
    )
    d.cord('seam', [(-0.631 - 0.013 * v, 0.949 + 0.25 * v) for v in steps(0, 1, 12)], 0.003, 0.0025)
    # Deep side air outlet with a single return vane at the top.
    c = (0.76, 0.556)
    d.bevel('paint', BREATHER, [(1, 0), (0.97, 0.001), (0.922, -0.006), (0.833, -0.033)], c)
    d.bevel('black', BREATHER, [(0.92, -0.005), (0.89, -0.023), (0.81, -0.048)], c)
    d.sheet(
        'vent', scale(BREATHER, 0.854, c), us=steps(0.72, 0.875, 5), vs=steps(0.34, 0.697, 8), depth=-0.042
    )
    d.m.patch(
        'black',
        steps(0.721, 0.861, 7),
        [(-0.034, 0.594), (-0.006, 0.63), (-0.004, 0.637), (-0.033, 0.643)],
        lambda z, a: d(z, a[1], a[0]),
    )
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, 0.035)
    parting(d, bezier((1.818, 0.589), (1.779, 0.589), (1.691, 0.602), (1.622, 0.623), 8))
    parting(d, bezier((-1.889, 0.733), (-1.788, 0.691), (-1.697, 0.656), (-1.626, 0.625), 9))
    pull(d, -0.473, 0.806, s < 0)
    mirrors(d, s)
    graphics(d)


def greenhouse(m, f, b, w, r, g, flanks):
    rect, t, frows, brows, xs = panel_edges(f, b, w, r, g, flanks, doors, FLOOR, nose_rows, tail_rows)
    for d, edge in [(w, oval(0, 0.495, 0.938, 0.48, 0.253, 84)), (g, oval(0, 0.52, 0.844, 0.458, 0.435, 78))]:
        d.sheet('paint', rect(t), [edge], steps(-0.983, 0.983, 36), steps(0.021, 0.987, 13))
        pane(d, edge, (0, 0.5), steps(-0.934, 0.934, 27), steps(0.029, 0.965, 14), False)
    # The contrast centre panel stops at the painted rails, leaving both
    # silver cant rails continuous all the way into the rear quarters.
    insert = oval(0, 0.5, 0.889, 0.499, 0.13, 80)
    r.sheet('paint', rect(t), us=xs[1:-1:2], vs=t[1:-1:2], inlay=('roof', insert))
    for s in SIDES:
        r.cord('rubber', [(s * 0.891, v) for v in t], 0.001, 0.004)
        m.patch(
            'stripe__accent',
            steps(0.154, 0.245, 3),
            steps(0, 1, 19),
            lambda x, u, s=s: r(s * x / 0.635, u, 0.003),
        )
    wiper_well(m, f, w, TOP)
    return rect(frows), rect(brows), xs


# The light pockets follow the return around the bumper corners. The clear
# covers are separate panes. All signalling stays on the existing light IDs.
HEAD = chain(
    bezier((0.367, 0.637), (0.421, 0.696), (0.663, 0.724), (0.937, 0.774), 22),
    bezier((0.937, 0.774), (0.951, 0.776), (0.946, 0.749), (0.934, 0.733), 5),
    bezier((0.934, 0.733), (0.879, 0.663), (0.855, 0.644), (0.802, 0.634), 10),
    bezier((0.802, 0.634), (0.67, 0.612), (0.473, 0.594), (0.417, 0.6), 17),
    bezier((0.417, 0.6), (0.393, 0.602), (0.383, 0.618), (0.367, 0.637), 4),
)
TAIL_HALF = chain(
    bezier((0, 0.837), (0.198, 0.837), (0.326, 0.835), (0.403, 0.838), 12),
    bezier((0.403, 0.838), (0.471, 0.839), (0.463, 0.88), (0.553, 0.884), 8),
    bezier((0.553, 0.884), (0.732, 0.891), (0.861, 0.894), (0.918, 0.875), 14),
    bezier((0.918, 0.875), (0.993, 0.85), (0.99, 0.826), (0.961, 0.798), 8),
    bezier((0.961, 0.798), (0.907, 0.746), (0.858, 0.735), (0.79, 0.732), 12),
    bezier((0.79, 0.732), (0.687, 0.728), (0.552, 0.723), (0.491, 0.726), 12),
    bezier((0.491, 0.726), (0.437, 0.728), (0.449, 0.751), (0.383, 0.753), 6),
    bezier((0.383, 0.753), (0.294, 0.754), (0.185, 0.752), (0, 0.753), 12),
)
TAIL = chain(TAIL_HALF, mirror(TAIL_HALF))


def lights(f, b):
    m = b.m
    # One uninterrupted smoked rear panel, including the dark bridges
    # between the three blades on each side and the thin centre guide.
    b.bevel('paint', TAIL, [(1, 0), (0.999, -0.004), (0.99, -0.022)], (0, 0.796))
    b.bevel('black', TAIL, [(1, -0.02), (1, 0.001), (0.992, 0.002), (0.979, -0.035)], (0, 0.796))
    inner = scale(TAIL, 0.994, (0, 0.796))
    b.sheet('black', inner, us=steps(-0.97, 0.97, 50), vs=steps(0.736, 0.89, 8), depth=-0.024)
    b.sheet('opticglass', inner, us=steps(-0.963, 0.963, 55), vs=steps(0.735, 0.88, 9), depth=0.003)
    for key, h, k in [('lens', -0.011, 0.014), ('tail', -0.0035, 0.005)]:
        m.patch(
            key,
            steps(-0.525, 0.525, 36),
            [-1, -0.7, 0.7, 1],
            lambda q, v, k=k, h=h: b(q, 0.782 + 0.001 * q * q + k * v, h - (0.003 if abs(v) == 1 else 0)),
        )
    for s in SIDES:
        turn = 'turnL' if s < 0 else 'turnR'
        for i in range(3):
            x = 0.461 + 0.124 * i

            def blade(t, a, x=x, i=i, s=s):
                # Sculpted hook narrows to a point at the lower inboard tip.
                u, h = a
                w = 0.049 * (1 - (1 - t) ** 6) * (1 - 0.09 * t)
                q = x + 0.136 * t + 0.017 * sin(pi * t) + w * u
                y = 0.755 + 0.1 * t + 0.003 * i + 0.014 * u * sin(pi * t)
                return b(s * q, y, h)

            ts = steps(0.002, 1, 10)
            m.patch('lens', ts, [(-0.98, -0.019), (-0.951, -0.006), (0.94, -0.006), (0.98, -0.019)], blade)
            m.patch('ruby', ts, [(-0.741, -0.007), (-0.601, -0.004), (0.601, -0.004), (0.741, -0.007)], blade)
            m.patch('tail', ts, [(-0.55, -0.004), (-0.42, -0.001), (0.37, -0.001), (0.55, -0.004)], blade)

        def rear_strip(key, u0, u1, y, h, sign=s):
            m.patch(
                key,
                steps(u0, u1, 12),
                [-1, 0, 1],
                lambda pos, v: b(sign * pos, y + h * v + 0.003 * sin(pi * (pos - u0) / (u1 - u0)), -0.008),
            )

        rear_strip('reverse', 0.5, 0.578, 0.863, 0.0039)
        rear_strip(turn, 0.665, 0.875, 0.871, 0.0048)
        b.cord('lens', [(s * q, t) for q, t in TAIL_HALF[19:-17]], -0.003, 0.0054)
        b.cord('ruby', [(s * (0.856 + 0.078 * t), 0.758 + t * 0.089) for t in steps(0, 1, 8)], -0.009, 0.006)
        at, rim = axial(f, s)
        c = (0.681, 0.673)
        rim('paint', HEAD, [(1.016, -0.003), (1, 0), (0.972, -0.015)], c)
        rim('black', HEAD, [(1, -0.013), (0.99, 0.001), (0.942, 0.001), (0.903, -0.041)], c)
        inner = scale(HEAD, 0.961, c)
        for key, h in [('black', -0.032), ('opticglass', 0.003)]:
            Die(m, lambda u, t, at=at, h=h: at(u, t, h), s).sheet(
                key, inner, us=steps(0.391, 0.935, 26), vs=steps(0.597, 0.772, 10)
            )
        # Tri-blade light guides with a single lower return and projector.
        for i in range(3):

            def front_blade(t, a, at=at, i=i):
                v, h = a
                u = 0.521 + i * 0.085 + t * 0.071 + v * (0.019 + 0.006 * t)
                y = 0.617 + 0.0065 * i + (0.056 + 0.005 * i) * t + 0.006 * v * sin(pi * t)
                return at(u, y, h)

            m.patch(
                'bright',
                steps(0, 1, 6),
                [(-1, -0.017), (-0.94, -0.006), (0.94, -0.006), (1, -0.017)],
                front_blade,
            )
            m.patch(
                'lamp',
                steps(0, 1, 6),
                [(-0.78, -0.006), (-0.65, -0.002), (0.67, -0.002), (0.78, -0.006)],
                front_blade,
            )
        return_led = [
            at(u, 0.613 + 0.025 * ((u - 0.412) / 0.374) ** 1.6, -0.005) for u in steps(0.412, 0.786, 22)
        ]
        m.tube('lamp', return_led, 0.0057, 6)
        eye = oval(0.819, 0.689, 0.043, 0.031, 1, 26)
        rim('metal', eye, [(1, -0.033), (0.934, -0.008), (0.824, -0.007), (0.751, -0.018), (0.01, -0.024)])
        rim('opal', eye, [(0.68, -0.018), (0.56, -0.011), (0.18, -0.005), (0.001, -0.004)])
        m.tube(turn, [at(0.854 + 0.057 * t, 0.675 + 0.065 * t, -0.006) for t in steps(0, 1, 9)], 0.005, 7)


def symmetric(half):
    return chain(half, mirror(half))


GRILLE = symmetric(
    chain(
        bezier((0, 0.679), (0.128, 0.679), (0.282, 0.683), (0.352, 0.679), 13),
        bezier((0.352, 0.679), (0.366, 0.677), (0.357, 0.663), (0.363, 0.64), 4),
        bezier((0.363, 0.64), (0.367, 0.625), (0.382, 0.617), (0.39, 0.602), 3),
        bezier((0.39, 0.602), (0.33, 0.594), (0.097, 0.593), (0, 0.593), 14),
    )
)
MOUTH = symmetric(
    chain(
        bezier((0, 0.465), (0.18, 0.465), (0.323, 0.463), (0.436, 0.456), 14),
        bezier((0.436, 0.456), (0.493, 0.451), (0.502, 0.437), (0.514, 0.415), 5),
        bezier((0.514, 0.415), (0.553, 0.353), (0.591, 0.278), (0.608, 0.241), 9),
        bezier((0.608, 0.241), (0.627, 0.212), (0.58, 0.195), (0.527, 0.17), 6),
        bezier((0.527, 0.17), (0.281, 0.177), (0.221, 0.18), (0, 0.18), 14),
    )
)
DUCT = chain(
    bezier((0.661, 0.421), (0.703, 0.448), (0.828, 0.446), (0.855, 0.438), 8),
    bezier((0.855, 0.438), (0.911, 0.415), (0.902, 0.283), (0.916, 0.206), 10),
    bezier((0.916, 0.206), (0.917, 0.182), (0.819, 0.203), (0.805, 0.228), 7),
    bezier((0.805, 0.228), (0.781, 0.264), (0.709, 0.384), (0.661, 0.421), 9),
)


def intake(d, ring, c, depth):
    # Pull the aperture along the direction of flow. A normal offset at
    # the splitter would fold the grille through the lower painted lip.
    def throat(u, t, h):
        x, y, z = d(u, t)
        return x, y, z - h

    def rim(key, rows):
        d.m.parts[key].grid([[throat(u, t, h) for u, t in scale(ring, k, c)] for k, h in rows], loop=True)

    rim('paint', [(1, 0), (0.978, 0.003), (0.947, 0.014), (0.933, depth * 0.67)])
    rim('black', [(0.958, 0.015), (0.946, 0.009), (0.912, 0.012), (0.869, depth)])
    back = Die(d.m, lambda u, t: throat(u, t, depth))
    back.sheet(
        'vent',
        scale(ring, 0.869, c),
        us=steps(c[0] - 0.61, c[0] + 0.61, 36),
        vs=steps(c[1] - 0.168, c[1] + 0.168, 12),
    )


def bonnet(m, f, fedge):
    half = chain(
        bezier((0, 0.692), (0.172, 0.692), (0.292, 0.692), (0.364, 0.695), 12),
        bezier((0.364, 0.695), (0.46, 0.7), (0.626, 0.751), (0.726, 0.784), 14),
        bezier((0.726, 0.784), (0.823, 0.821), (0.778, 1.189), (0.922, TOP - 0.029), 26),
    )
    hem = chain(mirror(half), half, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    xs = sorted(steps(-0.984, 0.984, 52) + [s * q for s in SIDES for q in (0.52, 0.581, 0.703, 0.961, 0.993)])
    ys = sorted(set(steps(0.149, 1.398, 55) + [t[0] for t in nose_rows[1:-1]]))
    f.sheet(
        'paint', fedge, [HEAD, mirror(HEAD), GRILLE, MOUTH, DUCT, mirror(DUCT)], xs, ys, inlay=('hood', hem)
    )
    parting(f, chain(mirror(half), half), 0.0023)
    intake(f, GRILLE, (0, 0.636), 0.041)
    intake(f, MOUTH, (0, 0.304), 0.092)
    for s in SIDES:
        intake(f, DUCT if s > 0 else mirror(DUCT), (s * 0.821, 0.343), 0.065)
        parting(f, bezier((s * 0.816, 0.635), (s * 0.892, 0.623), (s * 0.93, 0.602), (s, 0.589), 9))
        m.box('black', (s * 0.14, 0.411, 2.143), (0.027, 0.061, 0.141))
    plate(m, True, 0.427, 0.463, 0.12, 2.217)
    return hem, xs, ys


# The stepped upper lip leaves a flat area for the plate between the
# outboard exhaust shrouds. The inner diffuser actually recedes under it.
VALANCE_HALF = chain(
    bezier((0, 0.348), (0.163, 0.348), (0.219, 0.347), (0.302, 0.352), 11),
    bezier((0.302, 0.352), (0.352, 0.354), (0.366, 0.439), (0.436, 0.442), 8),
    bezier((0.436, 0.442), (0.568, 0.443), (0.687, 0.434), (0.742, 0.422), 11),
    bezier((0.742, 0.422), (0.829, 0.404), (0.883, 0.247), (0.941, FLOOR), 14),
)
VALANCE = chain(mirror(VALANCE_HALF), VALANCE_HALF, [(q, FLOOR) for q in steps(0.941, -0.941, 58)])


def stern(m, b, bedge):
    xs = sorted(steps(-0.992, 0.992, 57) + [s * v for s in SIDES for v in (0.28, 0.334, 0.401, 0.961, 0.982)])
    ys = sorted(set(steps(0.157, 1.173, 46) + [t[0] for t in tail_rows[1:-1]]))
    well = [
        (s * (0.448 - 0.57 * (y - 0.422) - inset), y)
        for s in SIDES
        for y in steps(0.38, 0.609, 12)
        for inset in [0, 0.014, 0.04, 0.056]
    ]
    b.sheet('paint', bedge, [TAIL, VALANCE], xs, ys, well)
    for s in SIDES:
        # The clamshell lid terminates on the light masks.
        parting(b, bezier((s * 0.674, 0.886), (s * 0.654, 0.953), (s * 0.704, 1.137), (s * 0.679, DECK), 14))
        parting(b, bezier((s * 0.84, 0.736), (s * 0.875, 0.731), (s * 0.934, 0.738), (s, 0.733), 9))
        b.m.patch(
            'vinyl__accent',
            steps(0, 1, 12),
            [-1, 0, 1],
            lambda u, v, s=s: b(s * (0.869 + 0.131 * u), 0.687 - 0.058 * u + 0.027 * u * v, 0.0033),
        )
        # Paired parking sensors and tiny registration lamps.
        for u in [0.509, 0.817]:
            b.bevel('seam', oval(s * u, 0.613, 0.013, 0.011, 1, 12), [(1, 0.0006), (0.8, 0.002)])
        m.pod('opal', (s * 0.126, 0.575, -2.161), (0.062, 0.008, 0.016), 0.4, 12, 4)
    plate(m, False, 0.472, 0.414, 0.17, -2.156)
    m.box('rubber', (0, 0.475, -2.119), (0.235, 0.104, 0.064))
    lip = chain(mirror(VALANCE_HALF), VALANCE_HALF)
    b.route('paint', lip, [(0.008, -0.003), (0.003, 0.001), (0, 0), (-0.007, -0.009)])

    # Trim the return at the floor. Below this point extrapolating a
    # normal on the sill would pinch the ends toward the rear wheels.
    def channel(line, section):
        start = len(m.parts['carbon'].points)
        b.route('carbon', line, section)
        points = m.parts['carbon'].points
        points[start:] = [(x, max(FLOOR, y), z) for x, y, z in points[start:]]

    channel(
        lip,
        [(0, -0.007), (-0.006, 0.003), (-0.014, 0.009), (-0.032, -0.004), (-0.044, -0.011), (-0.065, -0.064)],
    )
    # Deep backing, returned edges and individual rolled exhaust outlets.
    b.sheet('black', VALANCE, us=steps(-0.939, 0.939, 49), vs=steps(0.148, 0.438, 14), depth=-0.058)
    for s in SIDES:
        x = s * 0.585
        c = (x, 0.214, -2.254)
        shroud = chain(
            bezier((0.379, FLOOR), (0.418, 0.301), (0.403, 0.34), (0.5, 0.341), 8),
            bezier((0.5, 0.341), (0.706, 0.342), (0.718, 0.34), (0.746, 0.283), 8),
            bezier((0.746, 0.283), (0.765, 0.243), (0.796, 0.168), (0.811, FLOOR), 6),
        )
        channel(
            [(s * q, y) for q, y in shroud],
            [
                (s * w, h)
                for w, h in [
                    (0.011, -0.062),
                    (0.006, 0.004),
                    (0, 0.015),
                    (-0.014, 0.018),
                    (-0.024, 0.007),
                    (-0.033, -0.069),
                ]
            ],
        )
        b.cord(
            'ruby', [(s * q, 0.38 - 0.018 * (q - 0.49)) for q in steps(0.486, 0.707, 13)], -0.012, 0.008, 7
        )
        m.ring('metal', c, [(0.063, 0.273), (0.075, 0.127), (0.075, 0.016), (0.077, 0.006)], 36)
        m.ring('bright', c, [(0.077, 0.007), (0.077, 0.002), (0.074, 0), (0.07, 0.001), (0.069, 0.007)], 36)
        m.ring('black', c, [(0.069, 0.005), (0.067, 0.071), (0.054, 0.103), (0.001, 0.114)], 36)
        for u in [0.161, 0.346]:
            web = [(0.104, -2.215), (0.301, -2.219), (0.286, -2.133), (0.153, -1.937)]
            fin = Die(m, lambda y, z, x=s * u: (x, y, z), s)
            fin.bevel('carbon', web, [(1, -0.008), (1, 0.005), (0.975, 0.008)])
            for offset in (-0.008, 0.008):
                fin.sheet('carbon', web, depth=offset)
    # Seal the top of the diffuser throat and the leading edge of the floor.
    m.patch(
        'carbon',
        steps(-0.434, 0.434, 26),
        [(-2.164, 0.321), (-2.199, 0.314), (-2.201, 0.304), (-2.091, 0.281), (-1.951, 0.174)],
        lambda x, a: (x, a[1], a[0] + 0.046 * x * x),
    )


def wings(m, b):
    # Span, chord, centre height, sweep, incidence, finish. Slot one is the
    # cover car's high bridge. Other slots keep their own mounting hardware.
    for k, (span, chord, y, sweep, pitch, material) in enumerate(
        [
            (0.924, 0.294, 1.238, 0.077, 0.135, 'carbon'),
            (0.838, 0.195, 1.122, 0.067, 0.143, 'carbon'),
            (0.77, 0.135, 0.998, 0.041, 0.264, 'paint'),
            (0.827, 0.206, 1.077, 0.106, 0.18, 'paint'),
            (0.893, 0.221, 1.179, 0.037, 0.207, 'carbon'),
            (0.949, 0.252, 1.264, 0.067, 0.258, 'carbon'),
            (0.739, 0.18, 1.036, 0.077, 0.283, 'paint'),
            (0.968, 0.303, 1.308, 0.07, 0.23, 'carbon'),
        ],
        1,
    ):
        build_wing(m, b, k, span, chord, y, sweep, pitch, material)


def build_wing(m, b, k, span, chord, y, sweep, pitch, material):
    name = 'wing' + str(k) + '__'
    key = name + material
    base, foot_z = -2.048, -1.98
    if k == 3:
        # Ducktail grows out of the metal from rail to rail.
        def lip(q, a):
            t, depth = a
            return b(q * 0.811, t, depth * (1 - 0.93 * q**6))

        profile = [
            (0.946, -0.007),
            (0.956, 0.045),
            (0.971, 0.061),
            (0.98, 0.064),
            (0.992, 0.061),
            (1.028, 0.034),
            (1.085, 0.006),
            (1.104, -0.007),
        ]
        m.patch(key, steps(-1, 1, 30), profile, lip)
        for s in SIDES:
            m.strip(key, [lip(s, a) for a in profile], [lip(s, (0.998, -0.003))] * len(profile))
        return

    def foil(q, a):
        t, thickness = a
        return (
            q * span,
            y + 0.026 * (1 - q**2) - pitch * chord * t + thickness,
            base + chord * t + sweep * q**2,
        )

    cross = [
        (-0.5, 0),
        (-0.49, 0.007),
        (-0.24, 0.01),
        (0.19, 0.016),
        (0.4, 0.011),
        (0.492, 0.002),
        (0.5, -0.005),
        (0.46, -0.014),
        (0.247, -0.022),
        (-0.119, -0.019),
        (-0.469, -0.009),
        (-0.5, 0),
    ]
    m.patch(key, steps(-1, 1, 28), cross, foil)
    if k == 8:
        m.patch(key, steps(-1, 1, 28), [(t * 0.62 + 0.075, -0.075 + h * 0.82) for t, h in cross], foil)
    for s in SIDES:
        m.strip(key, [foil(s, a) for a in cross], [foil(s, (0, 0))] * len(cross))
        if k in (1, 2, 5, 6, 8):
            height = 0.087 if k == 1 else 0.115 if k == 8 else 0.059
            plate_z = base + sweep
            end = [
                (plate_z + (u + 0.16 * v) * chord * 0.598, y + height * v - 0.024 * u)
                for u, v in oval(0, 0, 1, 1, 0.317, 20)
            ]
            plate_side(m, key, span * s, 0.008, end)
            if k == 1:
                for t in (-0.28, 0.314):
                    x, h, z = foil(s, (t, 0))
                    m.pod(name + 'metal', (x + s * 0.008, h, z), (0.006, 0.012, 0.012), 0.83, 8, 4)

        x, top, z = foil(0.50 * s, (0, -0.013))
        # Place the lower shoe on the actual deck height at this span.
        foot_y = b(x / 0.854, 1.058)[1]
        m.pod(key, (x, foot_y + 0.003, foot_z), (0.091, 0.036, 0.213), 0.37, 14, 4)
        if k in (1, 5, 6, 8):

            def lug(u, t, foot_y=foot_y, z=z, top=top):
                return mix(foot_z, z, t) + u * 0.101, mix(foot_y, top, t)

            support = [
                lug(u, t)
                for u, t in [
                    (-0.955, 0),
                    (0.957, 0),
                    (0.94, 0.104),
                    (0.645, 0.967),
                    (0.539, 1),
                    (-0.852, 1),
                    (-0.943, 0.848),
                ]
            ]
            windows = [
                [lug(u, t) for u, t in path]
                for path in [
                    [(-0.667, 0.859), (0.291, 0.859), (-0.342, 0.343)],
                    [(-0.191, 0.167), (0.579, 0.167), (0.445, 0.738)],
                ]
            ]
            plate_side(m, key, x, 0.014, support, windows)
            m.pod(key, (x, top - 0.008, z), (0.078, 0.036, 0.198), 0.423, 12, 4)
            if k == 1:
                for u, t in [(-0.683, 0.098), (0.702, 0.098), (0.416, 0.936), (-0.684, 0.936)]:
                    a, h = lug(u, t)
                    m.pod(name + 'metal', (x, h, a), (0.049, 0.015, 0.015), 0.52, 6, 3)
        else:
            rail = oval(0, 0, 1, 1, 0.535, 14)
            m.patch(
                key,
                rail,
                [0, 0.12, 0.67, 1.008],
                lambda a, t, x=x, foot_y=foot_y, z=z, top=top: (
                    x + 0.034 * a[0],
                    mix(foot_y, top, t),
                    mix(foot_z, z, t) + 0.077 * a[1],
                ),
                loop=True,
            )


def aprons(m, d, side):
    # The base splitter and optional lips bolt to the same channel. Sweep
    # the rear rail below both exhausts even on the deepest bolt-on kit.
    for k, (reach, drop, corner, mat) in enumerate(
        [
            (0.042, 0.013, 0.047, 'carbon'),
            (0.067, 0.02, 0.057, 'accent'),
            (0.085, 0.03, 0.094, 'paint'),
            (0.055, 0.022, 0.033, 'paint'),
            (0.073, 0.026, 0.073, 'paint'),
            (0.109, 0.034, 0.06, 'carbon'),
            (0.084, 0.025, 0.119, 'paint'),
            (0.113, 0.043, 0.086, 'carbon'),
            (0.108, 0.041, 0.106, 'paint'),
        ]
    ):
        build_apron(m, d, side, k, reach, drop, corner, mat)


def build_apron(m, d, side, k, reach, drop, corner, mat):
    name = ('front' if side > 0 else 'rear') + str(k) + '__'
    key = name + mat

    def edge(q, a):
        w, h = a
        u = abs(q)
        x, _, z = d(q, 0.164)
        rise = 0.024 + corner * ramp(0.748, 0.937, u) * (1 - 0.394 * u**10)
        if side < 0:
            rise -= 0.033 * (1 - ramp(0.079, 0.135, abs(u - 0.647)))
        y = FLOOR - drop + (rise + drop) * h
        if side > 0:
            y += 0.022 * bell((u - 0.547) / 0.078)
        return x + 0.028 * q * w, y, z + side * (reach * (1 - 0.74 * u**6) * w)

    profile = [
        (-1.09, 0.98),
        (0.14, 1),
        (0.29, 0.91),
        (0.619, 0.45),
        (0.956, 0.31),
        (1, 0.188),
        (0.96, 0.013),
        (-1.46, 0),
        (-1.09, 0.98),
    ]
    qs = steps(-1, 1, 48)
    m.patch(key, qs, profile, edge)
    for s in SIDES:
        m.strip(key, [edge(s, a) for a in profile], [edge(s, (0, 0.43))] * len(profile))
    if k in (2, 4, 5, 6, 7, 8):
        trim = name + ('accent' if k in (5, 7) else 'carbon')
        m.tube(trim, [edge(q, (1, 0.12)) for q in qs], 0.008, 6)
    if k:
        apron_detail(m, d, edge, side, k, name)


def underbody(m, f, b, flanks, xs):
    m.box('rubber', (0, 0.175, 0), (0.87, 0.073, 3.772))
    m.box('black', (0, 0.177, 0), (1.746, 0.078, 1.872))
    m.box('rubber', (0, 0.414, 1.321), (0.852, 0.474, 1.249))
    m.box('black', (0, 0.34, -1.427), (1.08, 0.358, 1.021))
    for d, s in [(f, 1), (b, -1)]:
        row = [d(q, FLOOR) for q in xs]
        m.strip('rubber', row, [(x, FLOOR + 0.003, 1.769 * s) for x, y, z in row])
        aprons(m, d, s)
    for d, s in zip(flanks, SIDES):
        for a in (-AX, AX):
            arch(m, d, s, a, outline, ARCH)
        skirt(m, d, s, FLOOR)
        # A low carbon sill, one end fence and a forward kick-up.
        rail = [
            (0.851, 0.191),
            (0.894, 0.184),
            (0.918, 0.152),
            (0.943, 0.14),
            (0.949, 0.136),
            (0.949, 0.119),
            (0.855, 0.118),
            (0.851, 0.191),
        ]
        stock = 'skirts0__carbon'
        m.patch(stock, [-0.937, 0, 0.937], rail, lambda z, a, s=s: (s * a[0], a[1], z))
        for end in SIDES:
            m.strip(
                stock,
                [(s * x, h, end * 0.937) for x, h in rail],
                [(s * 0.903, 0.144, end * 0.937)] * len(rail),
            )
        plate_side(
            m,
            stock,
            s * 0.935,
            0.01,
            [
                (-0.928, 0.133),
                (-0.827, 0.229),
                (-0.768, 0.235),
                (-0.628, 0.235),
                (-0.602, 0.222),
                (-0.726, 0.133),
            ],
        )
        plate_side(m, stock, s * 0.935, 0.01, [(0.656, 0.132), (0.713, 0.196), (0.903, 0.19), (0.931, 0.133)])
        for a, z in [(-1.837, -1.742), (1.742, 1.818)]:
            m.patch('carbon', steps(a, z, 6), steps(FLOOR, 0.191, 6), lambda t, y, d=d: d(t, y, 0.004))


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p)
    fedge, bedge, xs = greenhouse(m, f, b, w, r, g, flanks)
    cut = bonnet(m, f, fedge)
    stern(m, b, bedge)
    lights(f, b)
    underbody(m, f, b, flanks, xs)
    bonnet_kit(m, f, cut)
    wings(m, b)
    aero(m, f, b, outline)
