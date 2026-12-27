"""NIGHTSHIFT Volf Plus. First-series tall hatch, left hand drive.

The scuttle, the two quarter lights and the centre of each arch are hard
points. All other stampings, the glazing and the kits share the same dies.
Dimensions are in the car frame before the catalogue width / wheelbase scale.
"""

from functools import lru_cache
from math import cos, sin, pi, exp, hypot, sqrt
from die import Die, bezier, chain, curve, mirror, oval, scale, rolled_sheet, pane, parting
from mesh import mix, ramp, steps
from hatch_kits import install, aero

SZ = 2.578 / 2.68
FLOOR, TOP, TAIL = 0.166, 1.42, 1.133
AX, TYRE, ARCH = 1.34, 0.316, 0.375
REAR_CORNER = 1.777

# Vertical section of the door skin, including the folded rocker.
section = curve(
    [
        (0.144, 0.810),
        (0.166, 0.863),
        (0.197, 0.907),
        (0.227, 0.931),
        (0.241, 0.935),
        (0.258, 0.933),
        (0.273, 0.928),
        (0.294, 0.934),
        (0.332, 0.939),
        (0.5, 0.960),
        (0.727, 0.968),
        (0.839, 0.961),
        (0.872, 0.957),
        (0.898, 0.946),
        (0.933, 0.914),
        (0.977, 0.882),
        (1.018, 0.868),
        (1.19, 0.815),
        (1.32, 0.776),
        (1.425, 0.732),
        (1.49, 0.702),
        (1.565, 0.641),
        (1.61, 0.577),
    ]
)
# station, centre Y/Z, outer Y/Z. The central bonnet and wing meet at
# the rear tip of the lamp, then the curved shoulder runs to the scuttle.
nose_rows = [
    (0.145, 0.142, 2.151, 0.145, 1.81),
    (0.166, 0.166, 2.177, 0.166, 1.81),
    (0.19, 0.187, 2.193, 0.190, 1.81),
    (0.218, 0.219, 2.199, 0.218, 1.81),
    (0.239, 0.239, 2.196, 0.239, 1.81),
    (0.251, 0.253, 2.187, 0.251, 1.81),
    (0.265, 0.264, 2.198, 0.265, 1.81),
    (0.301, 0.302, 2.203, 0.301, 1.81),
    (0.392, 0.392, 2.214, 0.392, 1.81),
    (0.435, 0.435, 2.220, 0.435, 1.81),
    (0.508, 0.508, 2.226, 0.508, 1.81),
    (0.562, 0.562, 2.220, 0.562, 1.81),
    (0.597, 0.597, 2.206, 0.597, 1.81),
    (0.634, 0.634, 2.181, 0.634, 1.81),
    (0.669, 0.669, 2.160, 0.669, 1.81),
    (0.709, 0.707, 2.124, 0.707, 1.81),
    (0.77, 0.765, 2.073, 0.764, 1.79),
    (0.795, 0.784, 2.05, 0.78, 1.77),
    (0.861, 0.829, 1.993, 0.811, 1.721),
    (0.92, 0.858, 1.924, 0.838, 1.653),
    (1.024, 0.901, 1.772, 0.879, 1.55),
    (1.157, 0.941, 1.578, 0.917, 1.433),
    (1.294, 0.975, 1.364, 0.949, 1.319),
    (1.36, 0.991, 1.266, 0.962, 1.255),
    (TOP, 1.003, 1.183, 0.973, 1.183),
]
tail_rows = [
    (0.15, 0.15, 1.963, 0.15, 1.813),
    (0.166, 0.166, 1.984, 0.166, 1.813),
    (0.206, 0.206, 2.022, 0.206, 1.813),
    (0.246, 0.246, 2.05, 0.246, 1.813),
    (0.29, 0.29, 2.076, 0.29, 1.813),
    (0.32, 0.32, 2.083, 0.32, 1.813),
    (0.336, 0.336, 2.084, 0.336, 1.813),
    (0.355, 0.355, 2.102, 0.355, 1.813),
    (0.388, 0.388, 2.113, 0.388, 1.813),
    (0.473, 0.473, 2.12, 0.473, 1.813),
    (0.549, 0.55, 2.112, 0.549, 1.813),
    (0.583, 0.583, 2.100, 0.583, 1.813),
    (0.605, 0.605, 2.071, 0.605, 1.813),
    (0.618, 0.618, 2.041, 0.618, 1.813),
    (0.637, 0.636, 2.035, 0.637, 1.813),
    (0.687, 0.687, 2.039, 0.687, 1.813),
    (0.783, 0.783, 2.046, 0.783, 1.813),
    (0.906, 0.906, 2.051, 0.906, 1.812),
    (1.012, 1.012, 2.044, 1.012, 1.794),
    (1.084, 1.084, 2.026, 1.084, 1.786),
    (TAIL, 1.122, 2.006, 1.124, REAR_CORNER),
]
nose, tail = curve(nose_rows), curve(tail_rows)


def bell(x):
    return exp(-x * x)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.239)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 44)]
        + [(a + r / SZ, 0.239), (a + r / SZ, FLOOR)]
    )


def jig(m, p):
    def screen(q, v):
        # This section is also evaluated by the wiper vertex shader.
        z = mix(p.screen, p.crown, v)
        width = mix(0.834 + 0.016 * bell(z + 0.55), p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        return width * q, y + (1 - q * q) * mix(0.03, 0.045, v), z + 0.012 * (1 - q * q) * sin(pi * v)

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**4 - p.rear_drop * (1 - v) ** 3
        return q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v)

    def breadth(z, y):
        lift = 0.044 * (1.008 - z) * ramp(0.492, 0.892, y)
        d = y - lift
        x = section(d)[0]
        radius = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
        x += 0.023 * bell((radius - 0.391) / 0.083) - 0.008 * (1 - ramp(0.36, 0.403, radius))
        x += 0.01 * bell((abs(z) - AX) / 0.48) * ramp(0.315, 0.661, y) * (1 - ramp(0.767, 0.91, y))
        # The handle swage crosses both door leaves, dying into the arches.
        x += (0.0062 * bell((d - 0.866) / 0.025) - 0.0031 * bell((d - 0.829) / 0.036)) * (
            1 - ramp(1.13, 1.69, abs(z))
        )
        x -= 0.034 * bell((abs(z) - 1.838) / 0.127)
        x -= 0.033 * ramp(1.50, 1.84, -z) * ramp(0.65, 0.98, y)
        return x

    def flank(z, y):
        x = breadth(z, y)
        v = (z - p.sail) / (p.crown - p.sail)
        if z >= p.screen:
            target, h, _ = screen(1, 0)
            x += (target - breadth(p.screen, h)) * ramp(h - 0.27, h, y) * (1 - ramp(p.screen, 1.49, z))
        elif z <= -REAR_CORNER:
            x += (
                (0.822 - breadth(-REAR_CORNER, 1.124))
                * ramp(0.854, 1.124, y)
                * (1 - ramp(REAR_CORNER, 1.935, -z))
            )
        else:
            if v >= 1:
                target, h, _ = screen(1, (p.screen - z) / (p.screen - p.crown))
            elif v < 0:
                u = (z + REAR_CORNER) / (p.sail + REAR_CORNER)
                target = mix(0.822, p.roof_width, u) + 0.013 * sin(pi * u)
                h = mix(1.124, roof(1, 0)[1], u)
            else:
                target, h, _ = roof(1, v)
            x += (target - breadth(z, h)) * ramp(h - 0.27, h, y)
            x += 0.007 * sin(pi * ramp(h - 0.171, h, y)) * ramp(-0.093, 0.07, v) * (1 - ramp(0.927, 1.19, v))
        return x, y, z

    def front(q, t):
        yc, zc, ye, ze = nose(t)
        u = abs(q)
        x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.868, 1.34, t)) * (0.73 * u**3 + 0.27 * u**5) * (1 - u))
        a = 0.30 * u * u + 0.34 * u**5 + 0.36 * u**10
        z = mix(zc, ze, a)
        y = mix(yc, ye, 0.33 * u * u + 0.67 * u**6)
        z += 0.012 * (1 - u * u) * sin(pi * ramp(0.76, TOP, t))
        # Two long, shallow pressed folds from the end of the grille.
        line = 0.466 + 0.309 * ramp(0.716, 1.503, t)
        y += (
            (0.009 * bell((u - line) / 0.06) - 0.003 * bell((u - line + 0.084) / 0.089))
            * ramp(0.716, 0.98, t)
            * (1 - ramp(1.204, TOP, t))
        )
        z += 0.008 * (1 - ramp(0.229, 0.316, u)) * ramp(0.391, 0.467, t) * (1 - ramp(0.558, 0.633, t))
        return x, y, z

    def rear(q, t):
        yc, zc, ye, ze = tail(t)
        u = abs(q)
        a = 0.19 * u * u + 0.39 * u**6 + 0.42 * u**14
        x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(1.006, TAIL, t)) * (0.5 * u**3 + 0.5 * u**5) * (1 - u))
        z = mix(zc, ze, a)
        # Trapezoidal registration well in the tailgate, with a return
        # under the latch. Keep the two light units on a common surface.
        z -= (
            0.053
            * (1 - ramp(0.293 + 0.17 * (t - 0.764), 0.357 + 0.17 * (t - 0.764), u))
            * ramp(0.661, 0.738, t)
            * (1 - ramp(0.876, 0.914, t))
        )
        z += 0.009 * (1 - ramp(0.325, 0.38, u)) * bell((t - 0.916) / 0.014)
        return x, mix(yc, ye, u * u), -z

    def rear_glass(q, v):
        y = mix(1.124, roof(1, 0)[1], v)
        z = mix(-REAR_CORNER, p.sail, v)
        a = 0.19 * q * q + 0.39 * q**6 + 0.42 * q**14
        return (
            flank(z, y)[0] * q,
            y + (1 - q * q) * mix(-0.002, 0.045, v),
            z - (1 - a) * (2.006 - REAR_CORNER) * (1 - v) - 0.044 * (1 - q * q) * sin(pi * v),
        )

    smooth = rolled_sheet(flank)
    return (
        Die(m, smooth(front)),
        Die(m, smooth(rear), -1),
        Die(m, smooth(screen)),
        Die(m, smooth(roof), -1),
        Die(m, smooth(rear_glass), -1),
        [Die(m, lambda z, y, s=s: (s * flank(z, y)[0], y, z), -s) for s in (-1, 1)],
    )


# Four panes per side. The mirror sits on a black separator between
# the fixed light and the moving glass, not on the sloping A-pillar.
QUARTER = chain(
    bezier((0.844, 0.974), (0.899, 0.966), (1.026, 0.962), (1.056, 0.964), 7),
    bezier((1.056, 0.964), (1.089, 0.968), (1.083, 0.989), (1.052, 1.013), 5),
    bezier((1.052, 1.013), (0.972, 1.069), (0.918, 1.102), (0.856, 1.137), 8),
    bezier((0.856, 1.137), (0.833, 1.148), (0.829, 1.139), (0.829, 1.109), 5),
    bezier((0.829, 1.109), (0.825, 1.041), (0.815, 0.977), (0.844, 0.974), 5),
)
FORWARD = chain(
    bezier((-0.134, 1.018), (0.162, 1.003), (0.535, 0.986), (0.749, 0.975), 17),
    bezier((0.749, 0.975), (0.778, 0.975), (0.779, 0.99), (0.781, 1.057), 5),
    bezier((0.781, 1.057), (0.785, 1.155), (0.788, 1.166), (0.752, 1.19), 6),
    bezier((0.752, 1.19), (0.592, 1.297), (0.344, 1.411), (0.174, 1.448), 14),
    bezier((0.174, 1.448), (0.071, 1.471), (-0.017, 1.481), (-0.122, 1.485), 8),
    bezier((-0.122, 1.485), (-0.164, 1.487), (-0.171, 1.476), (-0.166, 1.45), 5),
    bezier((-0.166, 1.45), (-0.156, 1.28), (-0.161, 1.152), (-0.157, 1.055), 8),
    bezier((-0.157, 1.055), (-0.157, 1.03), (-0.153, 1.02), (-0.134, 1.018), 4),
)
BACK = chain(
    bezier((-0.321, 1.024), (-0.614, 1.04), (-0.884, 1.05), (-1.043, 1.061), 13),
    bezier((-1.043, 1.061), (-1.087, 1.063), (-1.085, 1.066), (-1.084, 1.104), 4),
    bezier((-1.084, 1.104), (-1.079, 1.249), (-1.057, 1.377), (-1.046, 1.443), 8),
    bezier((-1.046, 1.443), (-1.043, 1.471), (-1.034, 1.476), (-1.003, 1.48), 5),
    bezier((-1.003, 1.48), (-0.748, 1.503), (-0.543, 1.502), (-0.32, 1.493), 15),
    bezier((-0.32, 1.493), (-0.282, 1.492), (-0.28, 1.478), (-0.279, 1.446), 5),
    bezier((-0.279, 1.446), (-0.271, 1.272), (-0.266, 1.111), (-0.269, 1.059), 8),
    bezier((-0.269, 1.059), (-0.269, 1.021), (-0.289, 1.024), (-0.321, 1.024), 5),
)
FIXED = chain(
    bezier((-1.15, 1.066), (-1.201, 1.07), (-1.376, 1.077), (-1.388, 1.081), 6),
    bezier((-1.388, 1.081), (-1.415, 1.084), (-1.415, 1.095), (-1.412, 1.128), 5),
    bezier((-1.412, 1.128), (-1.399, 1.251), (-1.383, 1.328), (-1.363, 1.372), 7),
    bezier((-1.363, 1.372), (-1.344, 1.414), (-1.262, 1.444), (-1.117, 1.466), 9),
    bezier((-1.117, 1.466), (-1.089, 1.469), (-1.087, 1.463), (-1.092, 1.429), 5),
    bezier((-1.092, 1.429), (-1.111, 1.304), (-1.12, 1.22), (-1.126, 1.092), 8),
    bezier((-1.126, 1.092), (-1.126, 1.066), (-1.131, 1.064), (-1.15, 1.066), 4),
)


def arch_liner(d, s, a):
    m = d.m
    lip = [d(z, y) for z, y in outline(a)]
    inset = [(x - s * 0.018, y, z) for x, y, z in lip]
    m.parts['paint'].grid(
        [
            [d(z, y, -0.002) for z, y in outline(a, 0.024)],
            [d(z, y, 0.0035) for z, y in outline(a, 0.009)],
            lip,
            inset,
        ]
    )
    bore = 0.436 if a > 0 else 0.553
    deep = [(s * bore, y, z) for _, y, z in lip]
    m.parts['rubber'].grid([inset, [(s * 0.855, y + 0.007, z) for _, y, z in lip], deep])
    m.strip('black', deep, [(s * bore, 0.192, a)] * len(deep))
    m.box('black', (s * (bore - 0.021), 0.406, a), (0.041, 0.47, 0.675))
    for dz in [-ARCH / SZ, ARCH / SZ]:
        m.box('rubber', (s * 0.702, 0.184, a + dz), (0.321, 0.036, 0.018))


def mirrors(d, s):
    m = d.m
    support = chain(
        bezier((0.707, 0.969), (0.749, 0.965), (0.867, 0.959), (0.879, 0.974)),
        bezier((0.879, 0.974), (0.864, 1.071), (0.821, 1.151), (0.802, 1.153)),
        bezier((0.802, 1.153), (0.768, 1.141), (0.71, 1.037), (0.707, 0.969)),
    )
    d.bevel('rubber', support, [(1, -0.02), (0.97, 0.008), (0.05, 0.017)])
    m.tube(
        'black',
        [d(0.792, 1.011, -0.011), (s * 0.935, 1.012, 0.767), (s * 0.993, 1.053, 0.71)],
        0.034,
        14,
        0.719,
    )

    def casing(u, v, h):
        return (s * (1.026 + 0.13 * u), 1.067 + 0.076 * v + 0.007 * u, 0.694 + 0.027 * u + h)

    ring = oval(0, 0, 1, 1, 0.704, 44)

    def case(key, sections):
        m.parts[key].grid([[casing(u * k, v * k, h) for u, v in ring] for k, h in sections], loop=True)

    case(
        'black',
        [(0.989, 0.015), (1, -0.01), (0.989, -0.034), (0.922, -0.048), (0.879, -0.042), (0.86, -0.031)],
    )
    cap = [
        (0.01, 0.101),
        (0.28, 0.099),
        (0.56, 0.089),
        (0.845, 0.067),
        (0.947, 0.046),
        (0.988, 0.023),
        (1, -0.006),
        (0.98, -0.011),
    ]
    case('paint', cap)
    case('wingglass', [(0.915, -0.032), (0.832, -0.039), (0.65, -0.042), (0.33, -0.044), (0.002, -0.044)])

    # Follow the cap over the outer corner; the clear edge goes right
    # around to the black housing so the repeater is visible in profile.
    def indicator(t, y, h=0):
        p = t * 5
        i = min(4, int(p))
        a, b = cap[i + 1 : i + 3]
        r, z = (mix(a[j], b[j], p - i) for j in (0, 1))
        v = -0.232 + 0.071 * t + y
        u = max(0, r ** (2 / 0.704) - abs(v) ** (2 / 0.704)) ** 0.352
        return casing(u + (0.003 + h) * t**2 / 0.13, v, z + (0.003 + h) * (1 - t * t))

    m.patch('rubber', steps(0.01, 1, 26), [-0.122, 0, 0.115], indicator)
    m.patch('opal', steps(0.026, 0.987, 25), [-0.103, 0, 0.094], lambda t, y: indicator(t, y, 0.0014))
    m.patch(
        'turnL' if s < 0 else 'turnR',
        steps(0.038, 0.98, 23),
        [-0.056, 0.014],
        lambda t, y: indicator(t, y, 0.0025),
    )


def pull(d, z, y, driver):
    ring = oval(z, y, 0.095, 0.044, 0.914, 32)
    d.bevel('paint', ring, [(1.025, -0.001), (1, 0.002), (0.9, 0.002), (0.76, -0.008)])
    d.bevel('paint', ring, [(0.877, 0.002), (0.82, 0.005), (0.48, 0.001), (0.01, 0.001)])

    def handle(t, a):
        k = 0.57 + 0.43 * (1 - abs(t) ** 7)
        return d(
            z + t * 0.116,
            y + 0.005 - 0.006 * t + 0.017 * k * cos(a),
            0.022 + 0.015 * (1 - t**4) + 0.017 * k * sin(a) - 0.015 * abs(t) ** 9,
        )

    d.m.patch('paint', steps(0, pi * 2, 12)[:-1], steps(-1, 1, 24), lambda a, t: handle(t, a), loop=True)
    cap = oval(z - 0.101, y + 0.01, 0.021, 0.019, 0.65, 18)
    d.bevel('seam', cap, [(1, 0.003), (1, 0.02), (0.01, 0.022)])
    d.bevel('paint', cap, [(0.93, 0.021), (0.86, 0.027), (0.03, 0.028)])
    if driver:
        d.bevel(
            'metal', oval(z - 0.101, y + 0.01, 0.009, 0.009, 1, 16), [(1, 0.027), (0.81, 0.03), (0.01, 0.03)]
        )
        d.cord('seam', [(z - 0.101, y + 0.005), (z - 0.101, y + 0.015)], 0.031, 0.0015)


def doors(d, s, bounds):
    bottom = chain(
        [bounds[0]], outline(-AX), [(z, FLOOR) for z in steps(-0.92, 0.92, 12)], outline(AX), [(1.81, FLOOR)]
    )
    rim = chain(bottom, bounds[1:], bounds[:1])
    fuel = oval(-1.586, 0.886, 0.082, 0.079, 1, 38)
    outer = chain(
        bezier((0.856, 0.959), (0.913, 0.708), (0.91, 0.482), (0.884, 0.302), 18),
        bezier((0.884, 0.302), (0.878, 0.266), (0.863, 0.26), (0.809, 0.26), 6),
        bezier((0.809, 0.26), (0.33, 0.26), (-0.473, 0.26), (-0.784, 0.26), 22),
        bezier((-0.784, 0.26), (-0.891, 0.26), (-0.887, 0.296), (-0.916, 0.417), 8),
        bezier((-0.916, 0.417), (-1.029, 0.806), (-1.458, 0.756), (-1.465, 1.084), 18),
        bezier((-1.465, 1.084), (-1.457, 1.279), (-1.416, 1.41), (-1.326, 1.447), 14),
        bezier((-1.326, 1.447), (-1.035, 1.541), (-0.564, 1.56), (-0.128, 1.521), 26),
        bezier((-0.128, 1.521), (0.091, 1.506), (0.247, 1.473), (0.388, 1.411), 12),
        bezier((0.388, 1.411), (0.546, 1.341), (0.724, 1.233), (0.813, 1.19), 12),
        bezier((0.813, 1.19), (0.814, 1.134), (0.817, 1.011), (0.856, 0.959), 9),
    )
    centre = bezier((-0.17, 0.26), (-0.207, 0.617), (-0.204, 1.052), (-0.229, 1.528), 67)
    extra = [pt for a in [-AX, AX] for shift in [0.017, 0.05, 0.097] for pt in outline(a, shift)]
    windows = [
        (QUARTER, (0.908, 1.026)),
        (FORWARD, (0.271, 1.206)),
        (BACK, (-0.653, 1.264)),
        (FIXED, (-1.223, 1.228)),
    ]
    d.sheet(
        'paint',
        rim,
        [q for q, c in windows] + ([fuel] if s > 0 else []),
        steps(-1.801, 1.8, 77),
        sorted(
            steps(0.178, 0.715, 18)
            + steps(0.74, 1.087, 23)
            + steps(1.097, 1.544, 15)
            + [0.23, 0.242, 0.258, 0.273, 0.293]
        ),
        extra,
        cuts=[outer + outer[:1], centre],
    )
    if s > 0:
        d.bevel('seam', fuel, [(1.012, -0.002), (1, 0.001), (0.942, 0.001), (0.941, -0.003)])
        d.bevel('paint', fuel, [(0.955, -0.005), (0.944, 0.0), (0.79, 0.001), (0.01, 0.001)])
    for q, c in windows:
        pane(d, q, c, steps(-1.412, 1.08, 52), steps(0.965, 1.505, 14))
    for a in (-AX, AX):
        arch_liner(d, s, a)
    # Black B-post covers and two thinner divisions in the doors.
    for foot, top, width, lo, hi in [
        (0.799, 0.808, 0.029, 0.97, 1.174),
        (-0.214, -0.223, 0.061, 1.02, 1.493),
        (-1.106, -1.069, 0.024, 1.063, 1.475),
    ]:
        d.m.patch(
            'black',
            [-1, -0.91, 0, 0.91, 1],
            steps(0, 1, 18),
            lambda t, v: d(mix(foot, top, v) + width * t, mix(lo, hi, v), 0.0026 - 0.0022 * t**8),
        )
    parting(d, outer + outer[:1], 0.00225)
    parting(d, centre, 0.0026)
    parting(d, bezier((1.81, 0.639), (1.741, 0.628), (1.69, 0.595), (1.625, 0.569), 12))
    parting(d, bezier((-1.813, 0.615), (-1.725, 0.617), (-1.679, 0.603), (-1.625, 0.57), 12))
    # End the lower trim at each wheel opening. The sill stays painted.
    for z0, z1, top in [(-1.813, -AX - ARCH / SZ, 0.335), (AX + ARCH / SZ, 1.81, 0.25)]:

        def return_strip(t, y):
            z = mix(z0, z1, t)
            if y > TYRE and z0 < 0:
                z += t * ((ARCH - sqrt(ARCH**2 - (y - TYRE) ** 2)) / SZ)
            return d(z, y, 0.0046)

        d.m.patch('rubber', steps(0, 1, 5), steps(FLOOR, top, 14), return_strip)
        d.cord('seam', [(z, top) for z in steps(z0, z1, 8)], 0.005, 0.0023)
    # Door bump strips are separated at the actual door parting line.
    for z0, z1 in [(-0.886, -0.203), (-0.18, 0.805)]:

        def moulding(t, a):
            z = mix(z0, z1, t)
            k = ramp(0, 0.023, t) * ramp(1, 0.977, t)
            return d(z, 0.498 - 0.026 * z + 0.022 * cos(a) * (0.71 + 0.29 * k), 0.003 + 0.014 * sin(a) * k)

        d.m.patch(
            'paint',
            steps(0, pi * 2, 10)[:-1],
            [0, 0.008, 0.016, 0.036, *steps(0.062, 0.936, 14), 0.976, 0.99, 1],
            lambda a, t: moulding(t, a),
            loop=True,
        )
        d.cord('seam', [(z, 0.479 - 0.026 * z) for z in steps(z0, z1, 23)], 0.003, 0.0018)
    d.cord('rubber', [(z, 1.015 - 0.048 * z) for z in steps(-1.408, 1.071, 54)], 0.002, 0.0065, 7)
    pull(d, -0.067, 0.878, s < 0)
    pull(d, -1.237, 0.933, False)
    mirrors(d, s)


def greenhouse(m, p, f, b, w, r, g, flanks):
    xs = sorted(steps(-1, 1, 62) + [s * u for s in [-1, 1] for u in [0.922, 0.955, 0.982, 0.991]])
    t = steps(0, 1, 32)

    def rows(sections):
        return sorted(set(steps(FLOOR, sections[-1][0], 60) + [x[0] for x in sections[1:]]))

    frows, brows = rows(nose_rows), rows(tail_rows)

    def rect(ys):
        return chain(
            [(x, ys[0]) for x in xs],
            [(1, y) for y in ys],
            [(x, ys[-1]) for x in xs[::-1]],
            [(-1, y) for y in ys[::-1]],
        )

    def boundary(d, ys):
        return [(z, y) for _, y, z in [d(1, t) for t in ys]]

    rim = chain(
        boundary(b, brows)[:1],
        boundary(f, frows),
        boundary(w, t),
        boundary(r, t[::-1]),
        boundary(g, t[::-1]),
        boundary(b, brows[::-1]),
    )
    for d, s in zip(flanks, [-1, 1]):
        doors(d, s, rim)
    wind = oval(0, 0.497, 0.955, 0.463, 0.248, 86)
    rear = oval(0, 0.503, 0.931, 0.479, 0.367, 86)
    for d, edge in [(w, wind), (g, rear)]:
        d.sheet('paint', rect(t), [edge], steps(-0.984, 0.984, 40), steps(0.02, 0.98, 14))
        pane(d, edge, (0, 0.5), steps(-0.942, 0.942, 32), steps(0.027, 0.973, 17), False)
    r.sheet('roof', rect(t), us=xs[1:-1], vs=t[1:-1])
    for s in [-1, 1]:
        r.cord('rubber', [(s * 0.909, v) for v in t], 0.002, 0.006, 8)
        g.cord('seam', [(s * (0.937 + 0.014 * v), v) for v in t], 0.001, 0.0027, 6)

    # Short roof extension, clear central LED, edge seal and washer.
    def spoiler(q, a):
        h, z = a
        x, y, v = r(q, 0)
        return x, y + h - 0.003 * q**2, v - z * (1 - 0.36 * q**6)

    section = [
        (-0.032, -0.021),
        (-0.005, -0.054),
        (0.009, -0.023),
        (0.011, 0.061),
        (0.004, 0.107),
        (-0.007, 0.119),
        (-0.032, 0.109),
        (-0.047, 0.074),
        (-0.049, 0.022),
        (-0.032, -0.021),
    ]
    m.patch('paint', steps(-0.949, 0.949, 46), section, spoiler)
    for s in (-0.949, 0.949):
        m.strip('paint', [spoiler(s, a) for a in section], [spoiler(s, (-0.013, 0.032))] * len(section))
    m.patch('black', steps(-0.295, 0.295, 20), [(-0.007, 0.119), (-0.034, 0.111)], spoiler)
    m.patch('tail', steps(-0.284, 0.284, 20), [(-0.009, 0.121), (-0.03, 0.115)], spoiler)
    for j in range(10):
        v = 0.157 + 0.073 * j
        g.cord('metal', [(q, v) for q in steps(-0.811, 0.811, 18)], -0.0001, 0.00068, 3)
    pivot = g(0, 0.129, 0.024)
    m.pod('black', pivot, (0.062, 0.049, 0.042), 0.76)
    m.tube(
        'rubber',
        [pivot, g(0.074, 0.152, 0.029), g(0.328, 0.181, 0.028), g(0.42, 0.194, 0.021)],
        0.013,
        8,
        0.69,
    )
    g.cord('black', [(q, 0.181 + 0.031 * q) for q in steps(0.11, 0.746, 19)], 0.013, 0.0085, 7)
    m.pod('rubber', r(0, 0.094, 0.012), (0.049, 0.03, 0.087), 0.74)
    m.tube('black', [r(0, 0.094, 0.021), r(0, 0.061, 0.096), r(0, 0.038, 0.154)], 0.0048, 8)
    return rect(frows), rect(brows)


# Outlines in coordinates of the rolled nose. The upper inner section of
# each headlight is also the cut line of the bonnet.
BROW = chain(
    bezier((0.448, 0.644), (0.48, 0.706), (0.507, 0.748), (0.541, 0.782), 8),
    bezier((0.541, 0.782), (0.584, 0.825), (0.632, 0.869), (0.718, 0.871), 13),
)
HEAD = chain(
    BROW,
    bezier((0.718, 0.871), (0.788, 0.878), (0.865, 0.855), (0.888, 0.821), 9),
    bezier((0.888, 0.821), (0.915, 0.787), (0.876, 0.704), (0.816, 0.668), 10),
    bezier((0.816, 0.668), (0.761, 0.635), (0.605, 0.618), (0.482, 0.621), 14),
    bezier((0.482, 0.621), (0.449, 0.622), (0.442, 0.633), (0.448, 0.644), 5),
)
CENTRE = chain(
    bezier((0, 0.64), (0.143, 0.64), (0.291, 0.64), (0.339, 0.641), 10),
    bezier((0.339, 0.641), (0.373, 0.642), (0.393, 0.694), (0.456, 0.761), 10),
    bezier((0.456, 0.761), (0.469, 0.775), (0.446, 0.777), (0.42, 0.777), 4),
)
GRILLE = chain(CENTRE, [(q, 0.777) for q in steps(0.42, -0.42, 32)], mirror(CENTRE))
MOUTH = chain(
    bezier((0, 0.261), (0.215, 0.261), (0.409, 0.262), (0.493, 0.269), 16),
    bezier((0.493, 0.269), (0.526, 0.271), (0.492, 0.332), (0.466, 0.401), 8),
    bezier((0.466, 0.401), (0.454, 0.437), (0.418, 0.43), (0.369, 0.431), 6),
    bezier((0.369, 0.431), (0.279, 0.432), (0.049, 0.431), (0, 0.431), 10),
)
LOWER = chain(MOUTH, mirror(MOUTH))
FOG = chain(
    bezier((0.518, 0.431), (0.661, 0.431), (0.794, 0.44), (0.848, 0.393), 10),
    bezier((0.848, 0.393), (0.904, 0.345), (0.856, 0.274), (0.77, 0.269), 10),
    bezier((0.77, 0.269), (0.702, 0.264), (0.647, 0.265), (0.592, 0.266), 9),
    bezier((0.592, 0.266), (0.559, 0.266), (0.552, 0.297), (0.523, 0.373), 6),
    bezier((0.523, 0.373), (0.508, 0.412), (0.499, 0.431), (0.518, 0.431), 6),
)
LIGHT = chain(
    bezier((0.436, 0.898), (0.552, 0.887), (0.794, 0.895), (0.86, 0.904), 15),
    bezier((0.86, 0.904), (0.942, 0.917), (0.981, 0.943), (0.975, 1.009), 10),
    bezier((0.975, 1.009), (0.973, 1.082), (0.904, 1.094), (0.791, 1.095), 10),
    bezier((0.791, 1.095), (0.681, 1.096), (0.534, 1.099), (0.483, 1.067), 12),
    bezier((0.483, 1.067), (0.433, 1.037), (0.417, 0.938), (0.421, 0.917), 8),
    bezier((0.421, 0.917), (0.421, 0.905), (0.424, 0.899), (0.436, 0.898), 4),
)


def axial(d, sign=1):
    """Build a lamp recess along the sightline, avoiding pinched corners
    where the surface normal turns into the outside edge of the bumper."""

    def at(u, t, h=0):
        x, y, z = d(sign * u, t)
        return x, y + (0.345 * h if d.side > 0 else 0), z + d.side * h

    def rim(key, ring, rows, c=None):
        d.m.parts[key].grid([[at(x, v, h) for x, v in scale(ring, k, c)] for k, h in rows], loop=True)

    return at, rim


def circular_optics(d, s):
    # A circle in panel UV becomes a teardrop at the shoulder. Work in
    # physical X/Y here and find the surface depth of each lens sample.
    @lru_cache(maxsize=16000)
    def depth(x, y):
        q, t = x, y
        for i in range(4):
            a, h, z = d(q, t)
            tx, ty, _ = d(q + 0.0003, t)
            ux, uy, _ = d(q, t + 0.0003)
            ax, ay, bx, by = tx - a, ty - h, ux - a, uy - h
            det = ax * by - ay * bx
            if abs(det) < 1e-10:
                break
            q = max(0.30, min(0.947, q + 0.0003 * ((x - a) * by - (y - h) * bx) / det))
            t += 0.0003 * (ax * (y - h) - ay * (x - a)) / det
            if abs(x - a) + abs(y - h) < 0.00002:
                return z
        return d(q, t)[2]

    def at(x, y, h=0):
        return (s * x, y, depth(x, y) + d.side * h)

    def rim(key, ring, rows):
        d.m.parts[key].grid([[at(x, y, h) for x, y in scale(ring, k)] for k, h in rows], loop=True)

    return at, rim


def lamp(f, s):
    m = f.m
    at, rim = axial(f, s)
    c = (0.687, 0.742)
    turn = 'turnL' if s < 0 else 'turnR'
    rim('paint', HEAD, [(1.027, -0.005), (1, 0), (0.991, -0.005), (0.972, -0.026)], c)
    rim(
        'black',
        HEAD,
        [(1, -0.016), (0.986, 0.0015), (0.944, 0.001), (0.902, -0.049), (0.695, -0.093), (0.001, -0.104)],
        c,
    )
    rim(
        'bright',
        HEAD,
        [(0.954, -0.006), (0.93, -0.002), (0.914, -0.006), (0.852, -0.046), (0.689, -0.077), (0.01, -0.092)],
        c,
    )
    rim('metal', HEAD, [(0.884, -0.011), (0.854, -0.027), (0.814, -0.04)], c)
    point, dish = circular_optics(f, s)
    # Two differently sized bowls in one continuous chrome mask.
    for i, (u, t, rx, ry) in enumerate([(0.536, 0.686, 0.054, 0.049), (0.715, 0.731, 0.087, 0.079)]):
        ring = oval(u, t, rx, ry, 1, 48)
        dish('mirror', ring, [(1.09, -0.044), (1, -0.011), (0.974, -0.006), (0.893, -0.018), (0.862, -0.026)])
        dish('bright', ring, [(1.02, -0.009), (0.993, -0.004), (0.948, -0.004), (0.916, -0.013)])
        for j in range(20):

            def rib(a, r):
                return point(
                    u + rx * r * cos(a),
                    t + ry * r * sin(a),
                    -0.079 + 0.072 * r * r + 0.0023 * r * sin(20 * a),
                )

            m.patch(
                'bright',
                steps(j * pi / 10, (j + 1) * pi / 10, 3),
                [0.23, 0.453, 0.603, 0.732, 0.858, 0.946],
                rib,
            )
        dish(
            'mirror', ring, [(0.45, -0.064), (0.396, -0.039), (0.34, -0.029), (0.19, -0.028), (0.02, -0.036)]
        )
        dish('opal', ring, [(0.34, -0.027), (0.277, -0.022), (0.181, -0.021)])
        dish(
            'lamp' if i else 'bright',
            ring,
            [(0.222, -0.026), (0.182, -0.018), (0.119, -0.012), (0.002, -0.01)],
        )
        for a in (-0.78, 2.41):
            m.tube(
                'metal',
                [
                    point(u + rx * r * cos(a), t + ry * r * sin(a), -0.021 + 0.007 * r)
                    for r in [0.227, 0.5, 0.82]
                ],
                0.0016,
                5,
            )
    # Clear corner flutes in front of the amber indicator capsule.
    pod = oval(0.841, 0.772, 0.033, 0.046, 0.74, 26)
    rim('opal', pod, [(1, -0.042), (0.99, -0.009), (0.694, -0.017), (0.01, -0.044)])
    rim(turn, pod, [(0.647, -0.026), (0.571, -0.016), (0.012, -0.012)])
    for j in range(-4, 5):
        u = 0.841 + 0.006 * j
        h = 0.041 * sqrt(1 - (j / 5) ** 2)
        m.tube('bright', [at(u, t, -0.009) for t in steps(0.772 - h, 0.772 + h, 5)], 0.0017, 5)
    for j in range(16):
        u = 0.562 + j * 0.013
        m.tube(
            'bright',
            [at(u, t, -0.026) for t in [0.64 + 0.0028 * max(j - 9, 0), 0.654 + 0.0028 * max(j - 9, 0)]],
            0.0013,
            5,
        )
    rim(
        'opticglass',
        HEAD,
        [(0.98, 0.003), (0.92, 0.007), (0.796, 0.011), (0.595, 0.014), (0.3, 0.017), (0.02, 0.018)],
        c,
    )


def tails(b, s):
    m = b.m
    at, rim = axial(b, s)
    c = (0.692, 0.997)
    rim('paint', LIGHT, [(1.019, -0.005), (1, 0), (0.985, -0.029)], c)
    rim('black', LIGHT, [(1, -0.018), (0.984, 0.002), (0.958, 0.002), (0.951, -0.031), (0.012, -0.05)], c)
    rim('lens', LIGHT, [(0.972, -0.008), (0.958, 0.006), (0.883, 0.01), (0.559, 0.007), (0.01, 0.008)], c)
    point, dish = circular_optics(b, s)
    # Two annular lights under the same cover. The outer ring follows the
    # swept corner. The inner ring stays with the tailgate when opened.
    for i, (x, y, rx, ry) in enumerate([(0.513, 0.988, 0.086, 0.078), (0.737, 0.995, 0.089, 0.081)]):
        ring = oval(x, y, rx, ry, 1, 52)
        dish(
            'ruby',
            ring,
            [(1.044, 0.009), (1, 0.014), (0.948, 0.018), (0.68, 0.018), (0.55, 0.012), (0.01, 0.013)],
        )
        dish('bright', ring, [(0.979, 0.016), (0.962, 0.019), (0.947, 0.017)])
        dish('tail', ring, [(0.933, 0.018), (0.893, 0.022), (0.73, 0.023), (0.631, 0.02), (0.59, 0.017)])
        # Individual Fresnel cells form a recessed ring and two reflectors.
        for n in range(20):
            angle = n * pi / 10
            for rho, k in [(0.803, 'ruby')]:
                xi, yi = x + rx * rho * cos(angle), y + ry * rho * sin(angle)
                dish(k, oval(xi, yi, 0.0058, 0.0049, 1, 7), [(1, 0.019), (0.909, 0.023), (0.023, 0.0245)])
        dish('mirror', ring, [(0.615, 0.018), (0.578, 0.021), (0.541, 0.017), (0.342, 0.013), (0.01, 0.014)])
        core = 'reverse' if not i else ('turnL' if s < 0 else 'turnR')
        dish(core, ring, [(0.50, 0.016), (0.45, 0.017), (0.264, 0.022), (0.01, 0.022)])
        for j in range(-3, 4):
            h = 0.446 * sqrt(1 - (j / 4) ** 2)
            m.tube(
                'opal', [point(x + k * rx, y + 0.111 * ry * j, 0.0235) for k in steps(-h, h, 6)], 0.00145, 4
            )
    for j in range(5):
        u = 0.902 + 0.012 * j
        m.tube('ruby', [at(u, y, 0.012) for y in steps(0.933 + 0.003 * j, 1.061 - 0.004 * j, 6)], 0.0027, 5)
    rim(
        'opticglass',
        LIGHT,
        [(0.965, 0.008), (0.902, 0.024), (0.739, 0.03), (0.443, 0.031), (0.002, 0.032)],
        c,
    )
    m.tube('seam', [at(0.659 + 0.034 * (t - 0.993), t, 0.032) for t in steps(0.891, 1.097, 12)], 0.0038, 6)


def medallion(m, d, u, v):
    # Circular badge on its own mounting plane. The grille falls away
    # more steeply than the badge, so the collar varies in depth.
    _, y, z = d(u, v)
    front = d.side > 0
    ry = 0.067 if front else 0.059
    rx = ry / 0.909

    def at(q, t, h):
        return q, y + t - v, z + d.side * (h + (0.022 if front else 0) - (0.43 if front else 0.041) * (t - v))

    def rim(key, edge, profile):
        m.parts[key].grid([[at(a, b, h) for a, b in scale(edge, k)] for k, h in profile], loop=True)

    border = oval(u, v, rx, ry, 1, 40)
    rim('rubber', border, [(0.976, -0.076), (1, 0.012), (0.986, 0.018), (0.016, 0.02)])
    rim('bright', border, [(1, 0.013), (0.981, 0.025), (0.935, 0.028), (0.854, 0.026), (0.829, 0.02)])
    rim('seam', border, [(0.85, 0.022), (0.66, 0.025), (0.01, 0.026)])
    for side in [-1, 1]:
        m.tube(
            'bright',
            [
                at(u + side * rx * q, v + ry * t, 0.029)
                for q, t in [(0.622, 0.39), (0.49, 0.39), (0.055, -0.523), (0.0, -0.571)]
            ],
            0.0055,
            9,
        )
        m.tube(
            'metal',
            [
                at(u + side * rx * q, v + ry * t, 0.029)
                for q, t in [(0.231, 0.60), (0.09, 0.062), (0.0, -0.058)]
            ],
            0.0048,
            8,
        )


def cooling(f, edge, c, rows):
    at, rim = axial(f)
    rim('paint', edge, [(1.02, -0.005), (1, 0), (0.974, -0.016)], c)
    rim('rubber', edge, [(1, -0.011), (0.983, -0.002), (0.955, -0.006), (0.912, -0.074)], c)
    rim('black', edge, [(0.935, -0.069), (0.858, -0.075), (0.573, -0.079), (0.306, -0.08), (0.01, -0.08)], c)
    for y, width in rows:
        upper = c[1] > 0.5
        h = 0.013 if upper else 0.0058
        f.m.patch(
            'paint' if upper else 'lattice',
            steps(-1, 1, 35),
            [(-1, -0.022), (-0.91, -0.006), (-0.62, -0.001), (0.616, -0.001), (0.927, -0.006), (1, -0.035)],
            lambda t, a: at(t * width, y + h * a[0], a[1]),
        )
    for j in range(-6, 7):
        if abs(j) in (0, 1) and c[1] > 0.5:
            continue
        f.m.tube(
            'lattice',
            [at(j * rows[0][1] / 7, y, -0.039) for y in steps(rows[0][0] - 0.033, rows[-1][0] + 0.026, 6)],
            0.004,
            5,
        )


def fog(f, s):
    at, rim = axial(f, s)
    c = (0.694, 0.343)
    rim('paint', FOG, [(1.023, -0.003), (1, 0), (0.981, -0.017)], c)
    rim(
        'rubber',
        FOG,
        [(1, -0.016), (0.982, 0), (0.947, -0.004), (0.91, -0.051), (0.53, -0.072), (0.01, -0.069)],
        c,
    )
    for j in range(4):
        y = 0.291 + j * 0.036
        f.m.patch(
            'lattice',
            steps(0.571 - 0.011 * j, 0.826, 15),
            [(-0.006, -0.043), (-0.004, -0.017), (0.004, -0.017), (0.006, -0.041)],
            lambda u, a: at(u, y + a[0], a[1]),
        )
    bulb = oval(0.749, 0.35, 0.066, 0.055, 1, 38)
    rim('black', bulb, [(1.21, -0.053), (1.19, 0), (0.991, 0.005), (0.874, -0.031)])
    rim('metal', bulb, [(0.994, 0.004), (0.89, 0.011), (0.795, 0.006), (0.51, -0.029), (0.01, -0.041)])
    rim('bright', bulb, [(0.809, 0.007), (0.746, 0.006), (0.677, -0.004), (0.412, -0.014), (0.01, -0.015)])
    rim('opal', bulb, [(0.616, -0.006), (0.493, 0.002), (0.01, 0.007)])
    rim('opticglass', bulb, [(0.889, 0.006), (0.641, 0.012), (0.382, 0.015), (0.01, 0.017)])


def plate(m, front):
    y, w, h, z, s = (0.523, 0.463, 0.12, 2.250, 1) if front else (0.803, 0.517, 0.146, -2.015, -1)
    m.pod('black', (0, y, z - s * 0.015), (w + 0.045, h + 0.025, 0.056), 0.246, 32, 10)
    m.patch(
        'frontplate' if front else 'plate',
        [-w / 2, w / 2],
        [-h / 2, h / 2],
        lambda x, t: (x, y + t, z + s * 0.014),
    )
    for a in (-1, 1):
        m.pod('metal', (a * (w / 2 + 0.009), y, z + s * 0.011), (0.01, 0.01, 0.005), 0.97, 10, 4)


def ends(m, f, b, w, fedge, bedge):
    # Grille top -> inner lamp -> crown -> A-pillar. Every replacement
    # uses this complete chain, with no part of the stock hood underneath.
    top = [(q, 0.777) for q in steps(0, 0.42, 16)]
    join = chain(CENTRE[-5:][::-1], bezier((0.456, 0.761), (0.48, 0.765), (0.518, 0.761), (0.541, 0.782), 5))
    line = bezier((0.718, 0.871), (0.776, 0.994), (0.851, 1.291), (0.922, TOP - 0.029), 28)
    half = chain(top, join, BROW[8:], line)
    hem = chain(mirror(half), half, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    xs = sorted(
        set(
            steps(-0.983, 0.983, 54)
            + [
                s * q
                for s in (-1, 1)
                for q in [0.26, 0.275, 0.291, 0.31, 0.333, 0.35, 0.374, 0.922, 0.963, 0.985, 0.993]
            ]
        )
    )
    ys = sorted(set(steps(0.18, 1.413, 61) + [k[0] for k in nose_rows[2:-1]]))
    f.sheet(
        'paint', fedge, [HEAD, mirror(HEAD), GRILLE, LOWER, FOG, mirror(FOG)], xs, ys, inlay=('hood', hem)
    )
    b.sheet(
        'paint',
        bedge,
        [LIGHT, mirror(LIGHT)],
        xs,
        sorted(set(steps(0.18, 1.125, 48) + [k[0] for k in tail_rows[2:-1]])),
    )
    # Perforated wiper well and the flexible seal at the base of the glass.
    m.patch('rubber', steps(-0.922, 0.922, 48), [TOP - 0.028, TOP - 0.014, TOP], lambda q, t: f(q, t, 0.003))
    m.patch(
        'black',
        steps(-0.913, 0.913, 48),
        [0, 0.018, 0.035, 0.057],
        lambda q, t: w(q, t * (1 - 0.88 * q**8), 0.0035),
    )
    w.cord('rubber', [(q, 0.053 * (1 - 0.88 * q**8)) for q in steps(-0.913, 0.913, 56)], 0.004, 0.004, 7)
    for i in range(-19, 20):
        q = 0.018 * i
        w.cord('rubber', [(q, 0.004), (q, 0.04)], 0.0047, 0.003, 5)
    parting(f, [(q, TOP - 0.029) for q in steps(-0.922, 0.922, 56)])
    cooling(f, GRILLE, (0, 0.714), [(0.685, 0.389), (0.732, 0.43)])
    cooling(f, LOWER, (0, 0.347), [(0.296, 0.496), (0.333, 0.486), (0.368, 0.472), (0.402, 0.455)])
    for s in (-1, 1):
        lamp(f, s)
        tails(b, s)
        fog(f, s)
        parting(f, [(s * q, t) for q, t in line])
        parting(f, [(s * q, t) for q, t in join[-6:]])
        parting(f, bezier((s * 0.809, 0.662), (s * 0.872, 0.665), (s * 0.927, 0.648), (s, 0.639), 9))
        # Body colour rubbing strip below the headlight.
        f.m.patch(
            'paint',
            steps(0.337, 0.962, 33),
            steps(0, 2 * pi, 12),
            lambda q, a: f(
                s * q,
                0.532 - 0.014 * q + 0.036 * cos(a),
                0.0001 + 0.014 * min(ramp(0.337, 0.376, q), ramp(0.962, 0.933, q)) * sin(a),
            ),
            loop=False,
        )
        f.cord('seam', [(s * q, 0.497 - 0.014 * q) for q in steps(0.351, 0.951, 31)], 0.005, 0.0016)
        parting(
            b,
            chain(bezier((s * 0.662, 1.133), (s * 0.665, 1.117), (s * 0.661, 1.107), (s * 0.662, 1.093), 4)),
        )
        parting(
            b,
            chain(
                bezier((s * 0.656, 0.892), (s * 0.65, 0.811), (s * 0.637, 0.754), (s * 0.626, 0.682), 12),
                bezier((s * 0.626, 0.682), (s * 0.62, 0.623), (s * 0.606, 0.619), (s * 0.548, 0.619), 8),
                bezier((s * 0.548, 0.619), (s * 0.313, 0.619), (s * 0.184, 0.618), (0, 0.618), 15),
            ),
        )
        parting(b, bezier((s * 0.634, 0.72), (s * 0.769, 0.713), (s * 0.921, 0.598), (s, 0.615), 20), 0.002)
        # Low red retroreflectors in the black rear valance.
        ring = oval(s * 0.762, 0.313, 0.116, 0.023, 0.562, 32)
        b.bevel('seam', ring, [(1.022, 0.002), (1, 0.009), (0.03, 0.01)])
        b.bevel('ruby', ring, [(0.974, 0.009), (0.91, 0.013), (0.04, 0.014)])
        m.pod('opal', b(0.128 * s, 0.895, 0.008), (0.058, 0.012, 0.018), 0.53, 14, 6)
    for d, h, rows in [(f, 0.25, nose_rows), (b, 0.335, tail_rows)]:
        m.patch(
            'rubber',
            steps(-1, 1, 64),
            sorted(set(steps(FLOOR, h, 9) + [row[0] for row in rows if FLOOR < row[0] < h])),
            lambda q, t: d(q, t, 0.0046),
        )
        parting(d, [(q, h) for q in steps(-1, 1, 60)], 0.003)
    for s in [-1, 1]:
        parting(
            b,
            bezier((s * 0.662, 1.133), (s * 0.737, 1.133), (s * 0.821, 1.133), (s * 0.937, 1.133), 16),
            0.002,
        )
    medallion(m, f, 0, 0.708)
    medallion(m, b, 0, 1.012)
    plate(m, True)
    plate(m, False)
    return hem, xs, ys


def chassis(m, f, b):
    for d, s in [(f, 1), (b, -1)]:
        row = [
            d(q, FLOOR)
            for q in sorted(steps(-1, 1, 62) + [i * a for i in (-1, 1) for a in [0.922, 0.955, 0.982, 0.991]])
        ]
        m.strip('rubber', row, [(x, FLOOR + 0.003, 1.778 * s) for x, y, z in row])
    m.box('rubber', (0, 0.207, 0), (0.87, 0.082, 3.668))
    m.box('black', (0, 0.207, 0), (1.76, 0.082, 1.885))
    m.box('rubber', (0, 0.424, 1.27), (0.858, 0.512, 1.263))
    m.box('black', (0, 0.320, -1.416), (1.09, 0.252, 1.016))
    m.ring('metal', (-0.415, 0.176, -1.82), [(0.027, 0.105), (0.028, -0.105), (0.022, -0.119)], 20)
    m.ring('black', (-0.415, 0.176, -1.82), [(0.022, -0.119), (0.004, -0.106)], 20)


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p)
    edges = greenhouse(m, p, f, b, w, r, g, flanks)
    cut = ends(m, f, b, w, *edges)
    chassis(m, f, b)
    install(m, p, f, b, r, flanks, outline, cut, ARCH)
    aero(m, f, b, flanks, outline)
