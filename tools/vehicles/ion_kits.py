"""Ion bolt-on parts. Each variant mates to the factory flanges.

Front lips, sill rails, diffuser fins and wing shoes have independent
mounts so they can also be combined with the five club packs.
"""

from math import cos, pi, sin

from coupe_kits import blade, build_wing, extrusion, mudguards, plate_side, tie
from die import oval
from hatch_kits import arch, bonnet_kit
from mesh import mix, ramp, steps

SIDES = (-1, 1)


def splitter(m, d, floor):
    # Depth, vertical drop, return height, side reach and material.
    specs = [
        (0.043, 0.012, 0.008, 0.012, 'carbon'),
        (0.071, 0.018, 0.027, 0.027, 'accent'),
        (0.084, 0.028, 0.051, 0.039, 'paint'),
        (0.056, 0.023, 0.015, 0.022, 'paint'),
        (0.091, 0.026, 0.072, 0.034, 'paint'),
        (0.126, 0.037, 0.045, 0.046, 'carbon'),
        (0.064, 0.027, 0.113, 0.057, 'paint'),
        (0.147, 0.043, 0.093, 0.064, 'carbon'),
        (0.109, 0.034, 0.096, 0.043, 'paint'),
    ]
    for k, (reach, drop, lift, width, mat) in enumerate(specs):
        name = f'front{k}__'
        key = name + mat

        def point(q, w, h):
            u = abs(q)
            side = ramp(0.799, 0.963, u)
            x, _, z = d(q, 0.157)
            span = reach * (1 - 0.705 * u**6)
            if k in (2, 4, 6, 8):
                span *= 0.84 + 0.251 * cos(8 * u)
            y = floor - drop + h * (drop + 0.014 + lift * side * (0.84 + 0.16 * u))
            return x + q * width * w, y, z + span * w

        extrusion(
            m,
            key,
            steps(-1, 1, 52),
            [
                (-0.669, 0.899),
                (-0.099, 1),
                (0.083, 0.907),
                (0.30, 0.458),
                (0.886, 0.33),
                (1, 0.215),
                (0.974, 0.066),
                (0.844, 0),
                (-0.778, 0),
            ],
            point,
        )
        if k in (1, 2, 4, 5, 8):
            trim = name + ('accent' if k == 5 else 'carbon')
            m.tube(trim, [point(q, 1, 0.114) for q in steps(-1, 1, 48)], 0.006, 6)
        for s in SIDES:
            if k in (2, 4, 5, 6, 7, 8):
                for i in range(2 if k in (4, 7) else 1):
                    blade(
                        m,
                        d,
                        name + 'carbon',
                        1,
                        s,
                        0.849,
                        0.997,
                        0.216 + 0.099 * i,
                        0.065 if k != 6 else 0.118,
                        0.092 if k in (5, 7) else 0.066,
                    )
            if k in (5, 7):
                tie(m, name, d(0.397 * s, 0.259, 0.004), point(0.39 * s, 0.888, 0.327), sleeve='metal')
            if k in (6, 8):
                blade(m, d, key, 1, s, 0.737, 0.967, 0.157, 0.074, 0.071, 0.028)
            if k == 7:
                # Curved end fence keyed into the lip, free of the tyre.
                def fence(q, w, h):
                    x, y, z = point(s * q, 0.916, 0.191)
                    return x + s * w, y + h * (0.024 + 0.071 * ramp(0.784, 0.96, q)), z

                extrusion(
                    m, key, steps(0.784, 1, 21), [(-0.009, 0), (-0.005, 1), (0.003, 1), (0.008, 0)], fence
                )


def diffuser(m, d, floor):
    # The centre throat falls below the outlets on either side. Each row
    # changes vane count, rake, trailing edge and the two exhaust surrounds.
    specs = [
        (0.039, 0.014, 0.0, (0.174, 0.422), 'carbon'),
        (0.054, 0.021, 0.029, (0.247,), 'accent'),
        (0.071, 0.029, 0.052, (0.101, 0.317, 0.432), 'paint'),
        (0.046, 0.02, 0.012, (0.196, 0.39), 'paint'),
        (0.086, 0.027, 0.05, (0.126, 0.417), 'carbon'),
        (0.126, 0.038, 0.067, (0.085, 0.257, 0.431), 'carbon'),
        (0.079, 0.029, 0.039, (0.332,), 'paint'),
        (0.142, 0.043, 0.083, (0.189, 0.411), 'carbon'),
        (0.095, 0.033, 0.046, (0.152, 0.302, 0.445), 'paint'),
    ]
    for k, (depth, drop, lift, fins, mat) in enumerate(specs):
        name = f'rear{k}__'
        key = name + 'carbon'

        def tunnel(q, w, h):
            x, _, z = d(0.495 * q, 0.355)
            y = floor - drop + (0.233 + drop) * h
            z -= 0.027 + depth * 0.343
            z += 0.261 * (1 - h) ** 2 * w - 0.013 * q * q - 0.013 * h
            return x, y, z

        extrusion(
            m,
            key,
            steps(-1, 1, 26),
            [
                (0.53, 0.993),
                (0.12, 1),
                (-0.02, 0.973),
                (0.027, 0.907),
                (0.372, 0.646),
                (0.712, 0.327),
                (0.866, 0.047),
                (0.964, 0),
                (1.43, 0),
                (1.638, 0.857),
            ],
            tunnel,
        )
        for s in SIDES:
            for x in fins:
                anchor = -2.097 + 0.117 * x**2
                plate_side(
                    m,
                    key,
                    s * x,
                    0.009,
                    [
                        (-1.812, floor - drop + 0.044),
                        (anchor - depth + 0.041, floor - drop),
                        (anchor - depth - 0.047, floor - drop + 0.013),
                        (anchor - depth - 0.061, 0.167),
                        (anchor - depth * 0.55 - 0.079, 0.344),
                        (anchor - 0.045, 0.363),
                        (-1.886, 0.245),
                    ],
                )

            # A continuous lower return wraps up the outside of each bank
            # of two pipes. It never spans the outlet cutouts.
            def skirt(q, w, h):
                x, _, z = d(q * s, 0.185)
                y = floor - drop + 0.018 * ramp(0.515, 0.641, q) + (0.038 + drop) * h
                y += (lift + 0.075) * ramp(0.808, 0.963, q) * (0.17 + 0.83 * h)
                return x + s * (0.006 + 0.019 * k / 8) * w, y, z - (depth + 0.02) * w * (1 - 0.66 * q**8)

            extrusion(
                m,
                name + mat,
                steps(0.451, 1, 25),
                [
                    (-1.23, 0.69),
                    (-0.23, 1),
                    (0.739, 1),
                    (0.981, 0.87),
                    (1, 0.406),
                    (0.823, 0.066),
                    (-1.45, 0),
                ],
                skirt,
            )
            if k in (2, 4, 5, 7, 8):
                m.tube(
                    name + ('metal' if k == 7 else mat if k in (2, 8) else 'accent'),
                    [skirt(u, 0.976, 0.722) for u in steps(0.509, 0.995, 22)],
                    0.0052,
                )
            if k in (6, 7, 8):
                blade(m, d, key, -1, s, 0.854, 0.997, 0.17, 0.154, 0.08, 0.021)
            if k in (2, 4, 6, 8):
                m.tube(name + mat, [tunnel(u, 0.171, 0.994) for u in steps(0, s, 16)], 0.014, 7)


def sills(m, d, s, floor):
    specs = [
        (0.031, 0.012, 0.002, 'carbon'),
        (0.044, 0.019, 0.011, 'paint'),
        (0.067, 0.029, 0.028, 'accent'),
        (0.055, 0.024, 0.007, 'paint'),
        (0.077, 0.026, 0.016, 'carbon'),
        (0.096, 0.04, 0.074, 'paint'),
        (0.071, 0.032, 0.065, 'paint'),
        (0.116, 0.043, 0.059, 'carbon'),
        (0.101, 0.039, 0.068, 'paint'),
    ]
    for k, (width, drop, lift, mat) in enumerate(specs):
        name = f'skirts{k}__'

        def point(q, w, h):
            z = 0.936 * q
            x, _, _ = d(z, 0.179)
            shape = 1 - 0.22 * q**4
            if k in (2, 5, 6, 8):
                shape -= 0.34 * cos(3.55 * q)
            y = floor - drop + h * (0.047 + drop + lift * (0.41 + 0.59 * q**4 - 0.44 * q))
            return x + s * (w * width * shape - 0.012), y, z

        extrusion(
            m,
            name + mat,
            steps(-1, 1, 34),
            [
                (-0.862, 0.878),
                (0.025, 1),
                (0.286, 0.807),
                (0.474, 0.46),
                (0.891, 0.232),
                (1, 0.181),
                (0.994, 0.047),
                (0.881, 0),
                (-1.246, 0),
            ],
            point,
        )
        if k in (2, 4, 5, 6, 8):
            trim = name + ('accent' if mat == 'carbon' else 'carbon')
            m.tube(trim, [point(q, 0.984, 0.118) for q in steps(-1, 1, 33)], 0.007, 6)
        if k in (5, 7, 8):
            for i in range(3 if k == 7 else 2):
                z = -0.908 + 0.087 * i
                x, y, _ = point(z / 0.936, 0.804, 0.073)
                h = 0.189 - 0.026 * i if k == 7 else 0.116 - 0.031 * i
                plate_side(
                    m,
                    name + 'carbon',
                    x,
                    0.008,
                    [(z, y), (z, y + h), (z + 0.043, y + h - 0.012), (z + 0.123, y + 0.008)],
                )


def wings(m, b):
    for k, spec in enumerate(
        [
            (0.867, 0.224, 1.105, 0.091, 0.153, 'carbon'),
            (0.807, 0.179, 1.027, 0.063, 0.159, 'carbon'),
            (0.778, 0.126, 0.952, 0.053, 0.253, 'paint'),
            (0.809, 0.222, 1.019, 0.099, 0.176, 'paint'),
            (0.903, 0.234, 1.139, 0.047, 0.217, 'carbon'),
            (0.943, 0.264, 1.204, 0.065, 0.232, 'carbon'),
            (0.754, 0.166, 0.992, 0.079, 0.234, 'paint'),
            (0.947, 0.276, 1.193, 0.071, 0.227, 'carbon'),
        ],
        1,
    ):
        build_wing(m, b, k, *spec, base=-2.052, foot_z=-1.994)
    # The GT Twin has colour-matched end plate beads and exposed fixings.
    span, chord = 0.947, 0.276
    for s in SIDES:
        end = [
            (s * span, 1.193 + 0.115 * v - 0.024 * u, -1.981 + (u + 0.16 * v) * chord * 0.598)
            for u, v in oval(0, 0, 1, 1, 0.317, 20)
        ]
        m.tube('wing8__paint', end + end[:1], 0.0085, 6)
        for z, y in [(-1.893, 1.173), (-2.066, 1.212), (-1.975, 1.119)]:
            m.pod('wing8__metal', (s * 0.955, y, z), (0.007, 0.013, 0.013), 0.85, 8, 4)


def clubs(m, f, b, flanks, outline):
    for s, d in zip(SIDES, flanks):
        mudguards(m, s, outline)
        for k in (1, 2):
            key = f'aero{k}__'

            def lower(q, w, h):
                x, _, z = f(q * s, 0.151)
                return (
                    x + s * 0.077 * q * w,
                    0.087 + 0.009 * h + 0.013 * q**8,
                    z + 0.175 * (1 - 0.51 * q**6) * w,
                )

            extrusion(
                m,
                key + 'carbon',
                steps(0.014 if k == 1 else 0, 0.996, 23),
                [(-0.756, 0), (-0.718, 1), (0.96, 1), (1, 0.62), (0.979, 0)],
                lower,
            )
            for q in (0.308, 0.772, 0.96):
                m.tube(key + 'carbon', [lower(q, -0.26, 1), f(s * q, 0.148)], 0.014, 6)
            if k == 1:
                tie(m, key, lower(0.297, 0.919, 1), f(0.296 * s, 0.164), sleeve='metal')
            else:
                for h in (0.19, 0.303):
                    blade(m, f, key + 'accent', 1, s, 0.875, 0.996, h, 0.088, 0.132, 0.018)

        def rail(z, w, h):
            x, _, _ = d(z, 0.18)
            return x + s * 0.144 * w, 0.083 + 0.011 * h, z

        extrusion(
            m,
            'aero3__carbon',
            steps(-0.932, 0.932, 26),
            [(-0.39, 0), (-0.39, 1), (0.96, 1), (1, 0.51), (0.975, 0)],
            rail,
        )
        for z in [-0.851, 0, 0.847]:
            m.tube('aero3__carbon', [rail(z, -0.111, 1), d(z, 0.151)], 0.022, 6)
        for z in (-0.912, -0.786):
            x, y, _ = rail(z, 0.944, 0.55)
            plate_side(
                m, 'aero3__accent', x, 0.009, [(z, y), (z, y + 0.161), (z + 0.049, y + 0.144), (z + 0.153, y)]
            )
        # Five additional channels under the stock diffuser or its replacement.
        for x in (0.109, 0.333, 0.514):
            plate_side(
                m,
                'aero5__carbon',
                s * x,
                0.009,
                [(-1.78, 0.094), (-2.251, 0.081), (-2.303, 0.103), (-2.172, 0.178), (-1.812, 0.198)],
            )
        m.box('aero5__carbon', (s * 0.272, 0.091, -2.007), (0.547, 0.016, 0.485))
        m.tube('aero5__accent', [(0, 0.097, -2.251), (s * 0.542, 0.097, -2.251)], 0.005, 6)


def fittings(m, f, b, flanks, outline, cut, radius, floor):
    bonnet_kit(m, f, cut, ion=True)
    for s, d in zip(SIDES, flanks):
        for a in (-1.34, 1.34):
            arch(m, d, s, a, outline, radius)
        sills(m, d, s, floor)
    splitter(m, f, floor)
    diffuser(m, b, floor)
    wings(m, b)
    clubs(m, f, b, flanks, outline)
