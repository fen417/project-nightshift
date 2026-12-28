"""Sora R body options. Work on the same two dies as the stock bumpers.

The apron, the wing and the bolt-on kit can all change independently.
Leave the headlights, parking sensors, number recess and twin pipes clear.
"""

from math import pi, sin

from die import Die
from mesh import mix, ramp, steps

SIDES = (-1, 1)


def plate_side(m, key, x, width, outline, holes=()):
    """Sheet stock with machined openings and a rolled perimeter."""
    d = Die(m, lambda z, y: (x, y, z))
    for side in SIDES:
        d.sheet(key, outline, holes, depth=side * width)
    for ring in [outline, *holes]:
        d.bevel(key, ring, [(1, -width), (1, width)])


def extrusion(m, key, path, profile, point):
    """Sweep a closed section and close both machined ends."""
    rows = [[point(q, w, h) for w, h in profile] for q in path]
    m.parts[key].grid(rows, loop=True)
    for end in [rows[0], rows[-1]]:
        mid = tuple(sum(j) / len(j) for j in zip(*end))
        m.strip(key, end + end[:1], [mid] * (len(end) + 1))


def blade(m, d, key, side, s, a, b, low, rise, reach, thick=0.012):
    # Horizontal foil with an integral return inside the aperture. Cut
    # against the die along Z so that even a vertical intake keeps its gap.
    def point(t, w, h):
        q = mix(a, b, t)
        x, y, z = d(s * q, low + rise * t)
        chord = reach * (0.48 + 0.52 * sin(pi * t * 0.71))
        return (
            x + s * w * chord * 0.73 * ramp(0.763, 1, q),
            y + thick * h + 0.14 * w * chord,
            z + side * (w * chord - (0.036 if w < 0 else 0)),
        )

    extrusion(
        m,
        key,
        steps(0, 1, 13),
        [(-0.2, 0.31), (0.82, 0.49), (1, 0.31), (1, -0.31), (0.82, -0.49), (-0.2, -0.28)],
        point,
    )


def tie(m, key, a, b):
    """Splitter stay with two pressed sockets and a turnbuckle."""
    m.tube(key + 'metal', [a, b], 0.006, 8)
    m.tube(key + 'bright', [tuple(mix(x, y, k) for x, y in zip(a, b)) for k in (0.37, 0.58)], 0.008, 6)
    for end in (a, b):
        m.pod(key + 'carbon', end, (0.036, 0.026, 0.031), 0.47, 8, 4)


def apron_detail(m, d, edge, side, k, name):
    front = side > 0
    carbon = name + 'carbon'
    for s in SIDES:
        if k == 1:
            # Blade. A single bright knife edge over each painted corner.
            blade(
                m, d, carbon, side, s, 0.62 if front else 0.735, 0.994, 0.19 if front else 0.302, 0.081, 0.047
            )
        elif k == 2:
            # Vector / Vortex. An open chevron wraps around the duct.
            path = (
                [
                    (0.727, 0.455),
                    (0.882, 0.452),
                    (0.918, 0.413),
                    (0.936, 0.313),
                    (0.939, 0.212),
                    (0.932, 0.169),
                ]
                if front
                else [(0.507, 0.406), (0.741, 0.403), (0.796, 0.36), (0.854, 0.255), (0.878, 0.174)]
            )
            d.route(
                carbon,
                [(s * q, y) for q, y in path],
                [
                    (s * w, h)
                    for w, h in (
                        (-0.024, -0.009),
                        (-0.016, 0.009),
                        (0.011, 0.019),
                        (0.022, 0.008),
                        (0.031, -0.007),
                    )
                ],
            )
        elif k == 3:
            # Body-coloured street lip, a narrow polished reveal, no fins.
            m.tube(name + 'bright', [edge(s * t, (0.965, 0.281)) for t in steps(0.04, 0.931, 24)], 0.004, 6)
        elif k in (4, 5, 7):
            # Apex and both circuit trims use end fences of different
            # heights. Shape the rising edge along the lower bumper rail.
            x, y, z = edge(s * (0.95 if front else 0.921), (0.81, 0.174))
            height = {4: 0.091, 5: 0.124, 7: 0.162}[k]
            outline = [
                (z - side * dz, y + h * height)
                for dz, h in [
                    (-0.015, 0.12),
                    (0.01, 0.96),
                    (0.037, 1),
                    (0.172, 0.41),
                    (0.192, 0.03),
                    (0.06, -0.03),
                ]
            ]
            plate_side(m, name + ('accent' if k == 7 else 'carbon'), x, 0.006, outline)
            if k == 4:
                blade(
                    m,
                    d,
                    carbon,
                    side,
                    s,
                    0.678 if front else 0.769,
                    1,
                    0.263 if front else 0.325,
                    0.092,
                    0.077,
                )
            if k == 5 and front:
                tie(m, name, edge(s * 0.519, (0.812, 0.32)), d(s * 0.563, 0.376, 0.007))
            if k in (5, 7) and not front:
                # Extra diffuser fences flank the stock four webs, clear
                # of the silencers. Longitudinal fins have a tapered exit.
                for u in [0.253] if k == 5 else [0.251, 0.414]:
                    plate_side(
                        m,
                        carbon,
                        s * u,
                        0.006,
                        [(-2.253, 0.104), (-2.206, 0.276), (-2.128, 0.251), (-1.983, 0.122)],
                    )
            if k == 7:
                for j in (0, 1):
                    blade(
                        m,
                        d,
                        carbon,
                        side,
                        s,
                        0.781 if front else 0.755,
                        1,
                        (0.239 if front else 0.32) + j * 0.111,
                        0.046 + j * 0.02,
                        0.074 + 0.016 * j,
                    )
        elif k == 6:
            # Air Scoop. Three full-depth louvres across each front duct
            # and a separate slotted outlet above each rear silencer.
            if not front:
                panel = [
                    (s * q, t) for q, t in [(0.713, 0.424), (0.921, 0.423), (0.962, 0.561), (0.811, 0.539)]
                ]
                d.sheet(name + 'vent', panel, depth=0.005)
                d.bevel(carbon, panel, [(1.067, -0.009), (1.02, 0.009), (1, 0.016), (0.93, 0.003)])
            for j in range(3):
                a = (0.784 - 0.042 * j) if front else (0.751 + 0.024 * j)
                blade(
                    m,
                    d,
                    carbon,
                    side,
                    s,
                    a,
                    0.918 if front else 0.942,
                    (0.272 + 0.066 * j) if front else (0.443 + 0.036 * j),
                    0.012,
                    0.026,
                )
        elif k == 8:
            # GT valance. Raised bridge over the duct with a bright
            # reveal and two tapered splitter braces.
            low = 0.469 if front else 0.414
            blade(m, d, carbon, side, s, 0.555, 0.99, low, 0.047, 0.062, 0.036)
            blade(m, d, name + 'bright', side, s, 0.612, 0.979, low + 0.022, 0.041, 0.057, 0.006)
            for u in (0.623, 0.921) if front else (0.852, 0.907):
                x, y, z = edge(s * u, (0.81, 0.249))
                top = d(s * (u + 0.024), low + 0.02, 0.019)
                m.tube(carbon, [(x, y, z), top], 0.018, 8, 0.56)


def splitter(m, d, s, kit):
    """Each half seats under the sill. A gap separates the Club blades."""
    key = 'aero' + str(kit) + '__'
    side = -1 if kit == 5 else 1
    start = 0.061 if kit == 1 else 0

    def point(u, w, h):
        x, _, z = d(s * u, 0.184)
        span = 1 - 0.78 * u**6
        if kit == 1:
            span *= 0.63 + 0.37 * ramp(0.059, 0.26, u)
        return x * 1.042, 0.09 + h + 0.013 * u**6, z + side * w * span

    rail = [
        (-0.097, 0.002),
        (0.105, 0),
        (0.121, 0.004),
        (0.126, 0.012),
        (0.119, 0.018),
        (0.074, 0.021),
        (-0.097, 0.022),
    ]
    extrusion(m, key + 'carbon', steps(start, 1, 33), rail, point)
    for u in [0.237, 0.744]:
        x, y, z = point(u, -0.044, 0.02)
        m.box(key + 'carbon', (x, y + 0.036, z), (0.034, 0.09, 0.084))
    if kit == 1:
        tie(m, key, point(0.453, 0.083, 0.022), d(s * 0.465, 0.231, 0.005))
        m.tube(key + 'bright', [point(t, 0.125, 0.012) for t in steps(0.069, 0.526, 14)], 0.004, 5)
    if kit == 2:
        m.tube(key + 'accent', [point(t, 0.126, 0.012) for t in steps(0, 1, 25)], 0.006, 6)
        for y, reach in [(0.313, 0.096), (0.401, 0.078)]:
            blade(m, d, key + 'accent', 1, s, 0.705, 1, y, 0.042, reach, 0.016)
    if kit == 5:
        # Extend the four stock strakes to the mouth of the diffuser.
        # The outer two cheeks stay inboard of the hot exhaust tips.
        for x in (0.161, 0.346, 0.438):
            plate_side(
                m,
                key + 'carbon',
                s * x,
                0.011,
                [(-2.287, 0.096), (-2.28, 0.154), (-2.231, 0.244), (-2.198, 0.252), (-2.062, 0.097)],
            )
        m.tube(key + 'accent', [point(u, 0.124, 0.011) for u in steps(0, 0.494, 16)], 0.006, 6)


def side_rail(m, s):
    # The rail is below the deepest skirt option. The three upright
    # strakes look like the taillamp slashes when seen in profile.
    def point(z, w, h):
        return s * (0.872 + w * (1 - 0.26 * (z / 0.904) ** 6)), 0.088 + h, z

    extrusion(
        m,
        'aero3__carbon',
        steps(-0.904, 0.904, 23),
        [(-0.041, 0.003), (0.17, 0), (0.186, 0.007), (0.181, 0.016), (0.152, 0.02), (-0.041, 0.024)],
        point,
    )
    for z in [-0.718, 0.718]:
        m.box('aero3__carbon', (s * 0.857, 0.134, z), (0.042, 0.075, 0.121))
    for j in range(3):
        z = -0.751 + 0.151 * j
        x, y, _ = point(z, 0.161, 0.011)
        h = 0.113 - 0.018 * j
        plate_side(
            m,
            'aero3__accent',
            x,
            0.009,
            [(z, y), (z - 0.04, y + h), (z - 0.011, y + h), (z + 0.116, y + 0.024), (z + 0.122, y)],
        )


def mudguards(m, s, outline):
    """Four strapped flaps aligned to the trailing edge of each tyre."""
    for axle in [-1.34, 1.34]:
        z = outline(axle)[0][0]
        boot = [(0.684, 0.296), (0.934, 0.296), (0.986, 0.106), (0.718, 0.087)]

        def flap(x, y, t, z=z):
            return (s * x, y, z - 0.014 + t + 0.19 * (y - 0.296))

        rows = [[flap(x, y, dz) for x, y in boot] for dz in (-0.006, 0.006)]
        m.parts['aero4__rubber'].grid(rows, loop=True)
        for row in rows:
            m.strip('aero4__rubber', row[:2], row[2:][::-1])
        strap = [flap(0.936, 0.126, -0.012), flap(0.869, 0.262, -0.012)]
        m.tube('aero4__accent', strap, 0.012, 6, 0.41)
        for p in strap:
            m.pod('aero4__metal', p, (0.023, 0.023, 0.016), 0.82, 8, 4)


def aero(m, front, rear, outline):
    for s in SIDES:
        splitter(m, front, s, 1)
        splitter(m, front, s, 2)
        side_rail(m, s)
        mudguards(m, s, outline)
        splitter(m, rear, s, 5)
