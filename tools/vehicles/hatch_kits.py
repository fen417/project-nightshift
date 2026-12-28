"""Optional stamped parts for the three starter cars. Generate from the same dies
as the stock panels, in their own groups. Only the fitted parts enter the
opaque vertex batch. No per-frame ray casts or runtime mesh generation.
"""

from math import cos, pi, sin

from die import TAU, Die, oval
from mesh import mix, ramp, steps


def arch(m, d, s, a, outline, radius):
    # Full skirt-height end returns. Do not intrude into the tire opening
    # on lowered cars. The rear bumper turns sharply just aft of the tire.
    for k, (width, depth, mat) in enumerate(
        [
            (0.045, 0.045, 'paint'),
            (0.023, 0.019, 'paint'),
            (0.051, 0.033, 'carbon'),
            (0.079, 0.078, 'paint'),
            (0.061, 0.052, 'paint'),
            (0.074, 0.101, 'paint'),
        ],
        1,
    ):
        key = 'body' + str(k) + '__'

        def path(u, height):
            result = []
            for z, y in outline(a, width * u):
                end = ramp(1.57, 1.777, abs(z)) * (1 - ramp(0.35, 0.65, y))
                # Taper only the added width where the bumper wraps.
                # Even the narrowest lip stays outside the original arch.
                z = mix(z, a + (z - a) * (radius + 0.27 * width * u) / (radius + width * u), end)
                x, _, _ = d(z, y)
                result.append((x + s * height, y, z))
            return result

        rows = [
            path(u, h)
            for u, h in [
                (1, -0.008),
                (0.98, 0.003),
                (0.85, depth * 0.49),
                (0.61, depth * 0.86),
                (0.25, depth),
                (0.056, depth * 0.97),
                (0.0, depth * 0.8),
                (0.0, -0.012),
            ]
        ]
        m.parts[key + mat].grid(rows)
        if k in [5, 6]:
            for x, y, z in path(0.61, depth * 0.872)[2:-2:6]:
                m.pod(key + ('metal' if k == 5 else 'rubber'), (x, y, z), (0.007, 0.013, 0.014), 0.68, 6, 4)


def skirt(m, d, s, floor, tall=False, sliding=False):
    for k, (drop, width, lift, material) in enumerate(
        [
            (0.018, 0.042, 0.011, 'paint'),
            (0.038, 0.078, 0.051, 'accent'),
            (0.017, 0.03, 0.002, 'paint'),
            (0.024, 0.068, 0.013, 'carbon'),
            (0.044, 0.091, 0.041, 'paint'),
            (0.032, 0.087, 0.063, 'paint'),
            (0.04, 0.076, 0.083, 'carbon'),
            (0.042, 0.104, 0.061, 'paint'),
        ],
        1,
    ):
        key = 'skirts' + str(k) + '__'

        def station(q, t, h):
            z = (0.981 if sliding else 0.916 if tall else 0.925) * q
            shape = abs(q) ** 4
            pinch = 1 - 0.16 * shape - 0.26 * ramp(0.86, 1, abs(q))
            if k == 6:
                pinch -= 0.24 * cos(q * 3)
            flare = lift * shape * (1 - 0.37 * q)
            x = (0.899 if tall else 0.873) + (0.05 + width) * t * pinch
            y = floor - drop + h * (drop + 0.073 + flare) + shape * 0.022
            if sliding:
                # The sliding leaf sweeps the entire rear of the sill from
                # y=0.259 up. Keep the sill profile and its end fins below.
                top = 0.24 + shape * (0.005 + 0.079 * lift)
                y = mix(floor - drop + shape * 0.012, top, h)
            return (s * x, y, z)

        rail = [
            (-0.4, 0.76),
            (0.38, 1),
            (0.55, 0.95),
            (0.69, 0.72),
            (0.86, 0.32),
            (1, 0.17),
            (0.99, 0.029),
            (0.73, 0),
            (-0.67, 0.06),
            (-0.4, 0.76),
        ]
        m.patch(key + material, steps(-1, 1, 26), rail, lambda q, a: station(q, *a))
        for u in (-1, 1):
            m.strip(key + material, [station(u, *a) for a in rail], [station(u, 0.05, 0.58)] * len(rail))
        if k in [2, 5, 7, 8]:
            fin = key + ('accent' if k == 7 else 'carbon')
            m.tube(fin, [station(q, 0.982, 0.086) for q in steps(-1, 1, 24)], 0.012, 6, 0.64)
            for i in range(2 if k < 7 else 3):
                q = -0.84 + i * 0.135
                m.parts[fin].grid(
                    [
                        [
                            station(q + u, t, h)
                            for u, h in [(0, 0.1), (0.129, 0.1), (0.041, 0.69), (0.016, 0.72)]
                        ]
                        for t in [0.66, 1.015]
                    ],
                    loop=True,
                )
                for t in [0.66, 1.015]:
                    m.strip(
                        fin,
                        [station(q, t, 0.1), station(q + 0.016, t, 0.72)],
                        [station(q + 0.129, t, 0.1), station(q + 0.041, t, 0.69)],
                    )


def apron(m, d, side, tall=False, van=False):
    front = side == 1
    # The lead edge follows the lower return. The center steps down below
    # the cooling intake, outer shoulders sweep up onto the stock bumper.
    for k, (depth, drop, rise, width, material) in enumerate(
        [
            (0.04, 0.014, 0.021, 0.995, 'accent'),
            (0.081, 0.032, 0.116, 1, 'paint'),
            (0.024, 0.012, 0.022, 0.973, 'paint'),
            (0.055, 0.026, 0.071, 0.996, 'paint'),
            (0.087, 0.037, 0.038, 1, 'carbon'),
            (0.05, 0.023, 0.143, 0.992, 'paint'),
            (0.106, 0.043, 0.085, 1, 'carbon'),
            (0.091, 0.035, 0.107, 0.994, 'paint'),
        ],
        1,
    ):
        key = ('front' if front else 'rear') + str(k) + '__'

        def shape(q, t, h):
            u = abs(q)
            a = (0.026 if front else 0.051) + rise * ramp(0.419, 0.76, u) * (1 - 0.44 * u**10)
            # Keep the exhaust aperture open in every rear kit.
            relief = 0 if front or tall else 0.079 * (1 - ramp(0.014, 0.146, abs(q + 0.548)))
            if tall:
                # Leave the stock fog housings and reflector strip clear.
                a *= 0.72 if front else 0.59
            if van:
                if front:
                    # End the high returns just below the 0.246 m fog recess.
                    a = min(a, 0.073)
                else:
                    # Leave room for the rolled exhaust tip on the left.
                    relief = 0.054 * (1 - ramp(0.076, 0.146, abs(q + 0.474)))
            y = 0.166 - drop + h * (drop + a) + relief * (1 - 0.21 * h)
            x, _, z = d(q * width, max(0.166, y))
            roll = ramp(0.63, 1.0, u)
            offset = 0.015 + depth * (1 - 0.72 * roll)
            if k == 5:
                offset += 0.019 * (1 - u**4)
            return (x + q * t * (0.024 + 0.01 * roll), y, z + side * offset * t)

        cross = [
            (-0.68, 0.98),
            (0.1, 1),
            (0.27, 0.954),
            (0.39, 0.736),
            (0.56, 0.34),
            (0.84, 0.261),
            (1, 0.184),
            (1, 0.061),
            (0.9, 0.007),
            (-1.16, 0),
            (-1.22, 0.57),
            (-0.68, 0.98),
        ]
        us = steps(-1, 1, 52)
        m.patch(key + material, us, cross, lambda q, a: shape(q, *a))
        for s in [-1, 1]:
            m.strip(key + material, [shape(s, *a) for a in cross], [shape(s, 0, 0.42)] * len(cross))
        if k in [2, 4, 5, 6, 7, 8]:
            accent = key + ('accent' if k in [5, 7] else 'carbon')
            if (k == 6 or k == 2) and front:
                for s in [-1, 1]:

                    def port(q, v):
                        return shape(s * (0.696 + q * 0.125), 0.57 - 0.245 * v, 0.648 + v * 0.207)

                    m.patch(accent, steps(-1, 1, 10), [-1, 0, 1], port)
                    m.tube(accent, [port(x, y) for x, y in oval(0, 0, 1, 1, 0.46, 20)], 0.006, 6)
            else:
                m.tube(accent, [shape(q, 0.98, 0.18) for q in us], 0.008, 6)
            if k in [2, 5, 7, 8]:
                # End plates or diffuser fences, pressed into the extension.
                positions = [-0.91, 0.91] if front else [-0.83, -0.316, 0, 0.316, 0.83]
                for q in positions:
                    x, y, z = shape(q, 0.86, 0.11)
                    m.pod(accent, (x, y + 0.013, z - side * 0.052), (0.015, 0.078, 0.139), 0.38, 10, 4)


def bonnet_kit(m, base, cut, tall=False, van=False, ion=False):
    # Only one pressed sheet is fitted. Every replacement is trimmed to
    # the original hem at the grille, lamp brows, wings and scuttle.
    hem, xs, ys = cut

    def bands(d, name):
        for s in [-1, 1]:
            m.patch(
                name + '__accent',
                steps(0.101, 0.164, 5),
                steps(0.617 if ion else 0.704 if van else 0.804 if tall else 0.693, 1.391, 44),
                lambda x, t: d(s * x / base(1, t)[0], t, 0.0035),
            )

    bands(base, 'bands0')
    for k in [2, 3, 4, 5, 6, 7]:
        key = 'hood' + str(k) + '__'
        d = base
        extra = []
        if k in [3, 5, 7]:
            peak = 0.064 if k == 5 else 0.041
            width = 0.303 if k == 5 else 0.265
            start, run = (0.844, 0.469) if tall else (0.767, 0.502)

            def crown(q, t):
                # A raised centre with zero first and second derivatives at
                # both ends. Offsetting along Y keeps the stripe coordinates
                # stable and avoids a dark fold at the bottom of the dome.
                x, y, z = base(q, t)
                v = min(1, max(0, (t - start) / run))
                u = min(1, abs(q) / (width * (0.81 + 0.19 * v)))
                height = peak * (1 - u * u) ** 3 * sin(pi * v) ** 3
                return x, y + height, z

            d = Die(m, crown)
            extra = [
                (u, t)
                for u in steps(-width, width, 21)
                for t in (steps(start, start + run, 21) if tall else steps(0.77, 1.27, 21))
            ]
            if k != 7:
                bands(d, 'bands' + str(k))
        vents = []
        # Centre, half-width, length, row count, sweep and rise of the blade.
        layout = {
            2: (0.322, 0.102, 0.034, 3, 0.053, 0.012),
            4: (0.346, 0.121, 0.026, 4, 0.042, 0.017),
            5: (0.427, 0.09, 0.034, 3, 0.064, 0.016),
            6: (0.515, 0.085, 0.026, 4, 0.095, 0.019),
            7: (0.398, 0.125, 0.029, 4, 0.126, 0.02) if ion else (0.418, 0.102, 0.023, 5, 0.042, 0.013),
        }
        if k != 3:
            x0, half, depth, count, sweep, rise = layout[k]
            for s in [-1, 1]:
                for j, t in enumerate(steps(0.995 if tall else 0.924, 1.247 if tall else 1.176, count - 1)):
                    a = j / (count - 1)
                    q = s * (x0 + sweep * (a - 0.42))
                    radius = half * (0.876 + 0.124 * sin(pi * a))

                    def plan(u, v):
                        return q + radius * u, t + depth * v + 0.008 * s * u

                    ring = [plan(u, v) for u, v in oval(0, 0, 1, 1, 0.43, 32)]
                    vents.append(ring)
                    # Draw steel down around the aperture, then close the
                    # cavity below the louvre so daylight never shines through.
                    d.bevel(key + 'hood', ring, [(1, 0), (0.979, 0.001), (0.952, 0), (0.925, -0.006)], (q, t))
                    d.bevel(
                        key + 'black',
                        ring,
                        [(0.934, -0.004), (0.922, -0.022), (0.895, -0.026), (0.52, -0.028), (0.001, -0.029)],
                        (q, t),
                    )

                    def blade(u, section):
                        v, h = section
                        edge = 1 - abs(u) ** 6
                        return d(*plan(u, v * (0.81 + 0.19 * edge)), h * edge - 0.002 * (1 - edge))

                    # Leading rolled edge, bevel, upper face and underside.
                    profile = [
                        (-0.65, -0.007),
                        (-0.60, -0.002),
                        (-0.45, 0.002),
                        (0.41, rise),
                        (0.58, rise),
                        (0.65, rise - 0.003),
                        (0.61, rise - 0.006),
                        (0.49, rise - 0.007),
                        (-0.57, -0.008),
                        (-0.65, -0.007),
                    ]
                    m.patch(
                        key + ('carbon' if k in [5, 7] else 'paint'), steps(-0.973, 0.973, 18), profile, blade
                    )
        d.sheet(
            key + 'hood',
            hem,
            vents,
            [u for u in xs if abs(u) < 0.922],
            [t for t in ys if 0.55 < t < 1.391],
            extra,
        )


def wings(m, roof, p):
    for k, (half, chord, rise, sweep, pitch, mat) in enumerate(
        [
            (0.594, 0.114, 0.056, 0.016, 0.12, 'paint'),
            (0.719, 0.161, 0.155, 0.041, 0.21, 'carbon'),
            (0.625, 0.118, 0.042, 0.018, 0.28, 'paint'),
            (0.718, 0.154, 0.101, 0.069, 0.15, 'paint'),
            (0.721, 0.163, 0.171, 0.087, 0.19, 'carbon'),
            (0.777, 0.174, 0.216, 0.071, 0.33, 'carbon'),
            (0.653, 0.117, 0.079, 0.069, 0.18, 'paint'),
            (0.739, 0.142, 0.209, 0.044, 0.23, 'carbon'),
        ],
        1,
    ):
        key = 'wing' + str(k) + '__'
        y0 = roof(0, 0)[1]

        def center(t):
            return (half * t, y0 + rise - 0.036 * t * t, p.sail - sweep * t * t - 0.035)

        def foil(t, a, lower=False):
            x, y, z = center(t)
            u = cos(a)
            return (
                x,
                y + 0.021 * sin(a) * (1 + 0.34 * u) - pitch * u * chord * 0.58 - (0.067 if lower else 0),
                z + u * chord * (1 - 0.28 * t**4) - (0.066 if lower else 0),
            )

        span = steps(-1, 1, 24)
        outline = steps(0, TAU, 16)[:-1]
        for secondary in [False, True] if k == 8 else [False]:
            part = key + mat
            m.patch(part, outline, span, lambda a, t: foil(t, a, secondary), loop=True)
            for s in [-1, 1]:
                m.strip(
                    part,
                    [foil(s, a, secondary) for a in outline],
                    [foil(s, 0, secondary)] * len(outline),
                    loop=True,
                )
        for s in [-1, 1]:
            if k in [2, 5, 6, 8]:
                x, y, z = center(s)
                m.pod(
                    key + 'accent',
                    (x, y - 0.004, z - 0.018),
                    (0.013, 0.136 if k == 8 else 0.102, 0.27),
                    0.42,
                    14,
                    6,
                )
            t = s * 0.669
            x, y, z = center(t)

            def foot(q, v):
                kx = q * 0.034
                a, b, c = roof((x + kx) / p.roof_width, 0.046)
                return (a, mix(b - 0.009, y, v), mix(c, z, v) + 0.058 * (1 - 0.44 * v))

            rows = []
            for v in [0, 0.061, 0.17, 0.88, 1]:
                row = []
                for u, w in oval(0, 0, 1, 1, 0.42, 14):
                    a, b, c = foot(u * (1 - 0.55 * ramp(0.058, 0.27, v)), v)
                    row.append((a, b, c - 0.075 + 0.067 * w))
                rows.append(row)
            m.parts[key + ('paint' if k in [1, 3, 7] else 'carbon')].grid(rows, loop=True)


def graphics(m, d, s, roof, width, tall, sliding=False):
    # Split the film on the shut line so the sliding door can travel with
    # its own markings. The fixed front door carries the small emblem.
    m.patch(
        'decal__sticker',
        steps(0.017, 0.797, 20) if sliding else steps(-0.39, 0.39, 20),
        steps(0.391, 0.594, 12) if sliding else steps(0.532, 0.827, 12) if tall else steps(0.369, 0.66, 12),
        lambda z, y: d(z, y, 0.004),
    )
    for j in range(3):
        m.patch(
            'slideVinyl__accent' if sliding and j < 2 else 'vinyl__accent',
            steps(0, 1, 4),
            steps(0.525, 0.813, 22) if tall else steps(0.30, 0.691, 22),
            lambda t, h: d(([-0.84,-0.55,0.045][j] if sliding else -0.79 + 0.254 * j)
                + 0.895 * (h - (0.5 if tall else 0.28)) + 0.159 * t, h, 0.004),
        )
    for j in range(2):
        if sliding:
            m.patch('slideStripe__accent', steps(-0.862, -0.039, 21), steps(0, 1, 4),
                lambda z, t: d(z, 0.294 + 0.071 * j + 0.039 * t, 0.004))
        m.patch(
            'stripe__accent',
            steps(-0.023, 0.849, 21) if sliding else steps(-0.862, 0.849, 40),
            steps(0, 1, 4),
            lambda z, t: d(
                z,
                (
                    0.294 + 0.071 * j + 0.039 * t
                    if tall
                    else 0.315 + 0.084 * j + 0.048 * t + 0.068 * ramp(-0.37, -0.97, z)
                ),
                0.004,
            ),
        )
    m.patch(
        'stripe__accent', steps(0.15, 0.245, 4), steps(0, 1, 20), lambda x, u: roof(s * x / width, u, 0.004)
    )


def install(m, p, f, b, r, flanks, outline, bonnet_cut, radius=0.348):
    tall = p.name in ('volf', 'verto', 'kaddy')
    for d, s in zip(flanks, [-1, 1]):
        for a in [-1.34, 1.34]:
            arch(m, d, s, a, outline, radius)
        skirt(m, d, s, p.clearance, tall, p.name == 'kaddy')
        graphics(m, d, s, r, p.roof_width, tall, p.name == 'kaddy')
    van = p.name == 'verto'
    apron(m, f, 1, tall, van or p.name == 'kaddy')
    apron(m, b, -1, tall, van or p.name == 'kaddy')
    bonnet_kit(m, f, bonnet_cut, tall, van)
    wings(m, r, p)


def aero(m, f, b, flanks, outline, van=False, kaddy=False):
    # Club splitter and Neon splitter share the base channel. Bolt-on aero
    # sits one level below the maximum-drop valance and uses its own mounts.
    for k in [1, 2, 5]:
        key = 'aero' + str(k) + '__'
        side = -1 if k == 5 else 1
        d = b if k == 5 else f

        def plate(q, section):
            u, h = section
            x, _, z = d(q, 0.207)
            if (van or kaddy) and k == 5:
                h -= 0.024 * (1 - ramp(0.05, 0.101, abs(q + 0.445)))
            return (x * 1.041, 0.108 + h + 0.016 * q**6, z + side * (u * (1 - 0.75 * q**6)))

        path = [
            (-0.094, 0),
            (0.121, 0.0),
            (0.133, 0.007),
            (0.13, 0.019),
            (0.099, 0.023),
            (-0.089, 0.023),
            (-0.094, 0),
        ]
        m.patch(key + 'carbon', steps(-1, 1, 52), path, plate)
        for s in (-1, 1):
            m.strip(key + 'carbon', [plate(s, a) for a in path], [plate(s, (0, 0.011))] * len(path))
            for q in [0.344, 0.745]:
                x, y, z = plate(s * q, (-0.047, 0.017))
                m.box(key + 'carbon', (x, 0.155, z), (0.037, 0.086, 0.087))
            if k == 2:
                # Fit above each van's fog recess and below the parking sensors.
                levels = [0.459, 0.493] if kaddy else [0.382, 0.411] if van else [0.317, 0.405]
                for t in levels:

                    def wing(q, h):
                        x, y, z = d(s * q, t + 0.091 * (q - 0.73))
                        return (
                            x + s * (0.016 + 0.059 * ramp(0.75, 0.966, q)),
                            y + h,
                            z + 0.058 * (1 - 0.8 * q**8),
                        )

                    m.patch(key + 'accent', steps(0.686, 1, 16), [-0.011, 0.006], wing)
                    m.strip(
                        key + 'accent',
                        [wing(q, 0.006) for q in steps(0.686, 1, 16)],
                        [d(s * q, t + 0.091 * (q - 0.73), -0.012) for q in steps(0.686, 1, 16)],
                    )
            if k == 5:
                for q in [0.176, 0.314 if kaddy else 0.349, 0.751]:
                    x, y, z = plate(s * q, (0.023, 0.02))
                    m.pod(key + 'carbon', (x, 0.14, z), (0.018, 0.092, 0.166), 0.42, 10, 4)
    for d, s in zip(flanks, [-1, 1]):
        m.pod('aero3__carbon', (s * 0.94, 0.123, 0), (0.24, 0.029, 1.784), 0.29, 28, 6)
        for z in [-0.774, -0.61, -0.45]:
            m.pod('aero3__accent', (s * 1.042, 0.163, z), (0.014, 0.094, 0.124), 0.46, 10, 6)
        for z in [-0.723, 0.723]:
            m.box('aero3__carbon', (s * 0.836, 0.151, z), (0.089, 0.086, 0.105))
        for a in [-1.34, 1.34]:
            z = outline(a)[0][0]
            q = [(0.692, 0.274), (0.927, 0.274), (0.975, 0.105), (0.696, 0.091)]
            m.parts['aero4__rubber'].grid(
                [[(s * x, y, z + dz + 0.12 * (y - 0.274)) for x, y in q] for dz in [-0.021, -0.003]],
                loop=True,
            )
            for dz in [-0.021, -0.003]:
                row = [(s * x, y, z + dz + 0.12 * (y - 0.274)) for x, y in q]
                m.strip('aero4__rubber', row[:2], row[2:][::-1])
            m.tube(
                'aero4__accent', [(s * 0.914, 0.127, z - 0.027), (s * 0.852, 0.262, z - 0.024)], 0.009, 6, 0.3
            )
