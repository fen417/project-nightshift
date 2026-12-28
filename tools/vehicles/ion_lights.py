"""Wrapped optics and cooling apertures of the Ion Z10."""

from die import Die, bezier, chain, mirror, oval, parting, scale
from fastback import intake
from hatch_parts import axial, plate, pocket
from mesh import mix, ramp, steps

SIDES = (-1, 1)

# The two low beams look through one continuous swept cover on each side.
HEAD = chain(
    bezier((0.287, 0.456), (0.343, 0.435), (0.387, 0.411), (0.472, 0.416), 13),
    bezier((0.472, 0.416), (0.62, 0.424), (0.738, 0.427), (0.785, 0.466), 14),
    bezier((0.785, 0.466), (0.835, 0.51), (0.87, 0.597), (0.888, 0.659), 11),
    bezier((0.888, 0.659), (0.88, 0.671), (0.766, 0.641), (0.692, 0.622), 9),
    bezier((0.692, 0.622), (0.542, 0.588), (0.362, 0.521), (0.287, 0.456), 18),
)
VENT = chain(
    bezier((0, 0.422), (0.17, 0.421), (0.244, 0.426), (0.287, 0.409), 11),
    bezier((0.287, 0.409), (0.382, 0.373), (0.554, 0.226), (0.645, 0.17), 18),
    bezier((0.645, 0.17), (0.665, 0.151), (0.541, 0.152), (0, 0.152), 14),
)
MOUTH = chain(mirror(VENT), VENT)
DUCT = chain(
    bezier((0.389, 0.365), (0.482, 0.372), (0.695, 0.394), (0.782, 0.398), 14),
    bezier((0.782, 0.398), (0.855, 0.402), (0.873, 0.356), (0.853, 0.274), 11),
    bezier((0.853, 0.274), (0.845, 0.237), (0.835, 0.159), (0.81, 0.157), 7),
    bezier((0.81, 0.157), (0.791, 0.156), (0.704, 0.159), (0.694, 0.163), 4),
    bezier((0.694, 0.163), (0.64, 0.194), (0.451, 0.328), (0.389, 0.365), 16),
)


def diamond(d, t, w, h):
    # Four folded chrome faces, with the paint showing in the opening.
    points = [(0, t + h), (w, t), (0, t - h), (-w, t)]
    d.bevel('black', points, [(1.07, -0.005), (1.07, 0.003), (0.522, 0.003), (0.49, -0.004)])
    d.bevel('bright', points, [(1, 0.003), (1, 0.005), (0.828, 0.009), (0.597, 0.005), (0.57, 0.003)])


def headlamp(f, s):
    at, rim = pocket(f, s, HEAD, (0.633, 0.523), steps(0.294, 0.887, 26), steps(0.417, 0.657, 13))
    # Black projector housings, two reflector rings and a convex lens.
    for u, t, r in [(0.569, 0.515, 0.031), (0.703, 0.55, 0.035)]:
        eye = oval(u, t, r * 1.039, r * 1.137, 1, 24)
        rim(
            'metal', eye, [(1.079, -0.039), (1.045, -0.013), (0.965, -0.008), (0.697, -0.009), (0.69, -0.035)]
        )
        rim('bright', eye, [(0.983, -0.011), (0.944, -0.005), (0.853, -0.006), (0.85, -0.012)])
        rim('black', eye, [(0.855, -0.009), (0.611, -0.027), (0.006, -0.028)])
        rim('opal', eye, [(0.673, -0.019), (0.516, -0.009), (0.348, -0.007), (0.004, -0.005)])
        rim('lamp', eye, [(0.42, -0.008), (0.308, -0.005), (0.01, -0.002)])
    hook = chain(
        bezier((0.35, 0.451), (0.429, 0.448), (0.673, 0.458), (0.736, 0.484), 18),
        bezier((0.736, 0.484), (0.789, 0.501), (0.816, 0.585), (0.853, 0.635), 15),
    )
    # Variable-section guides taper out to both ends of the J.
    for key, h, width in [('metal', -0.022, 0.018), ('opal', -0.014, 0.011), ('lamp', -0.006, 0.007)]:
        rows = []
        for i, (x, t) in enumerate(hook):
            w = width * (0.178 + 0.822 * ramp(-1, 6, i) * ramp(len(hook), len(hook) - 5, i))
            rows.append(
                [
                    at(x - w * v * ramp(0.724, 0.84, x), t + w * v, h - 0.009 * v**4)
                    for v in [-1, -0.77, 0, 0.77, 1]
                ]
            )
        f.m.parts[key].grid(rows)
    turn = 'turnL' if s < 0 else 'turnR'
    f.m.tube(
        turn,
        [
            at(x, t, -0.009)
            for x, t in bezier((0.747, 0.461), (0.796, 0.479), (0.817, 0.537), (0.843, 0.588), 12)
        ],
        0.005,
        6,
    )


def nose(m, f, edge, rows):
    half = chain(
        bezier((0, 0.609), (0.156, 0.609), (0.308, 0.605), (0.395, 0.647), 15),
        bezier((0.395, 0.647), (0.532, 0.715), (0.649, 0.807), (0.726, 0.974), 14),
        bezier((0.726, 0.974), (0.821, 1.174), (0.864, 1.293), (0.922, 1.391), 13),
    )
    hem = chain(mirror(half), half, [(q, 1.391) for q in steps(0.922, -0.922, 56)])
    xs = sorted(
        steps(-0.984, 0.984, 54)
        + [s * q for q in (0.27, 0.312, 0.37, 0.437, 0.512, 0.741, 0.803, 0.96, 0.991) for s in SIDES]
    )
    ys = sorted(set(steps(0.14, 1.412, 56) + [row[0] for row in rows[1:-1]]))
    f.sheet('paint', edge, [HEAD, mirror(HEAD), MOUTH, DUCT, mirror(DUCT)], xs, ys, inlay=('hood', hem))
    parting(f, chain(mirror(half), half), 0.0023)
    intake(f, MOUTH, (0, 0.274), 0.085)
    for s in SIDES:
        # Carry the bumper joint from the arch all the way to the lens.
        parting(f, bezier((s, 0.455), (s * 0.947, 0.477), (s * 0.902, 0.543), (s * 0.852, 0.56), 13), 0.0023)
        headlamp(f, s)
        intake(f, DUCT if s > 0 else mirror(DUCT), (s * 0.692, 0.289), 0.074)
        # Two vertical splitter mounts and a diagonal blade in each duct.
        at, _ = axial(f, s)
        m.patch(
            'black',
            oval(0, 0, 0.013, 0.047, 0.39, 16),
            steps(0.152, 0.36, 8),
            lambda q, t: at(0.397 + q[0], t, -0.039 + q[1]),
            loop=True,
        )
        m.patch(
            'metal',
            oval(0, 0, 0.011, 0.029, 0.605, 14),
            steps(0, 1, 18),
            lambda q, v: at(mix(0.457, 0.843, v), 0.343 - 0.092 * v - 0.007 * v**2 + q[0], -0.03 + q[1]),
            loop=True,
        )
        m.tube(
            'bright',
            [at(mix(0.469, 0.836, v), 0.345 - 0.093 * v - 0.007 * v**2, -0.001) for v in steps(0, 1, 21)],
            0.0034,
        )
    diamond(f, 0.527, 0.049, 0.038)
    plate(m, True, 0.331, 0.463, 0.12, 2.271)
    return hem, xs, ys


# Single smoked band with the centre of the boot left clear for the badge.
T = chain(
    bezier((0, 0.842), (0.322, 0.842), (0.681, 0.844), (0.852, 0.847), 26),
    bezier((0.852, 0.847), (0.881, 0.848), (0.898, 0.76), (0.903, 0.708), 8),
    bezier((0.903, 0.708), (0.907, 0.681), (0.855, 0.61), (0.758, 0.609), 13),
    bezier((0.758, 0.609), (0.559, 0.607), (0.324, 0.609), (0, 0.609), 20),
)
PANEL = chain(mirror(T), T)
# A shared heat shield runs behind the diffuser, with a notch around the plate.
L = chain(
    bezier((0, 0.406), (0.129, 0.406), (0.249, 0.402), (0.304, 0.418), 9),
    bezier((0.304, 0.418), (0.368, 0.441), (0.39, 0.52), (0.467, 0.532), 8),
    bezier((0.467, 0.532), (0.569, 0.535), (0.75, 0.532), (0.777, 0.53), 10),
    bezier((0.777, 0.53), (0.855, 0.526), (0.872, 0.427), (0.914, 0.288), 12),
    bezier((0.914, 0.288), (0.948, 0.196), (0.913, 0.156), (0.841, 0.148), 9),
    [(0, 0.148)],
)
HEAT = chain(mirror(L), L)
OUTLET = chain(
    bezier((0.477, 0.353), (0.499, 0.38), (0.518, 0.38), (0.562, 0.38), 6),
    bezier((0.562, 0.38), (0.61, 0.38), (0.715, 0.38), (0.749, 0.377), 6),
    bezier((0.749, 0.377), (0.804, 0.375), (0.824, 0.291), (0.844, 0.238), 10),
    bezier((0.844, 0.238), (0.858, 0.203), (0.838, 0.191), (0.787, 0.191), 6),
    bezier((0.787, 0.191), (0.728, 0.191), (0.571, 0.191), (0.557, 0.192), 6),
    bezier((0.557, 0.192), (0.519, 0.194), (0.504, 0.239), (0.477, 0.353), 8),
)


def tail_lenses(m, b):
    at, _ = pocket(b, 1, PANEL, (0, 0.726), steps(-0.895, 0.895, 56), steps(0.612, 0.84, 15))
    diamond(b, 0.732, 0.04, 0.036)
    for s in SIDES:
        for i in range(2):
            start = 0.375 + 0.027 * i
            y = 0.745 - 0.037 * i
            guide = chain(
                bezier((start, y), (0.462, y + 0.001), (0.673, y + 0.004), (0.752, y + 0.015), 21),
                bezier(
                    (0.752, y + 0.015),
                    (0.788, y + 0.021),
                    (0.837 - 0.012 * i, y + 0.053),
                    (0.857 - 0.014 * i, y + 0.069),
                    11,
                ),
            )
            for key, w, h in [('lens', 0.017, -0.026), ('ruby', 0.011, -0.013), ('tail', 0.006, -0.006)]:
                rows = []
                for j, (u, t) in enumerate(guide):
                    r = w * (0.15 + 0.85 * ramp(-1, 4, j) * ramp(len(guide), len(guide) - 4, j))
                    rows.append([at(s * u, t + r * v, h - 0.012 * v**4) for v in (-1, -0.79, 0, 0.79, 1)])
                m.parts[key].grid(rows)
        # Reverse and indicator optics sit on a black shelf below the red guides.
        for key, a, z in [('reverse', 0.415, 0.532), ('turnL' if s < 0 else 'turnR', 0.544, 0.747)]:
            m.patch(
                key,
                steps(a, z, 12),
                [-1, -0.81, 0.81, 1],
                lambda u, v: at(
                    s * u, 0.668 + 0.009 * ramp(0.53, 0.76, u) + 0.006 * v, -0.011 - 0.006 * v**4
                ),
            )
        b.cord('ruby', [(s * u, 0.504) for u in steps(0.604, 0.751, 10)], -0.021, 0.007, 6)


def pipes(m, b, s):
    at, rim = axial(b, s)
    c = (0.667, 0.282)
    rim(
        'carbon',
        OUTLET,
        [(1.248, -0.039), (1.189, 0.01), (1.084, 0.031), (1, 0.031), (0.96, 0.021), (0.947, -0.044)],
        c,
    )
    rim('metal', OUTLET, [(1.082, 0.029), (1.072, 0.033), (1.033, 0.033), (1.028, 0.029)], c)
    rim('black', OUTLET, [(0.996, 0.016), (0.961, 0.012), (0.93, -0.102), (0.45, -0.106), (0.002, -0.109)], c)
    for u in (0.595, 0.733):
        x, y, z = at(u, 0.285, 0.043)
        center = (x, y, z)
        m.ring(
            'metal',
            center,
            [(0.047, 0.146), (0.055, 0.108), (0.059, 0.009), (0.057, 0), (0.049, 0.001), (0.048, 0.053)],
            28,
        )
        m.ring(
            'bright',
            center,
            [(0.058, 0.005), (0.057, -0.001), (0.052, -0.003), (0.049, 0), (0.048, 0.006)],
            28,
        )
        m.ring('black', center, [(0.05, 0.003), (0.045, 0.021), (0.041, 0.09), (0.002, 0.101)], 24)


def tail(m, b, edge, rows):
    xs = steps(-0.992, 0.992, 64)
    ys = sorted(set(steps(0.142, 1.173, 49) + [row[0] for row in rows[1:-1]]))
    b.sheet('paint', edge, [PANEL, HEAT], xs, ys)
    tail_lenses(m, b)
    at, rim = axial(b)
    rim('paint', HEAT, [(1, 0), (0.989, -0.002), (0.966, -0.022)], (0, 0.313))
    rim('black', HEAT, [(0.979, -0.013), (0.963, -0.015), (0.953, -0.052)], (0, 0.313))
    grille = Die(m, lambda u, t: at(u, t, -0.051), -1)
    grille.sheet('vent', scale(HEAT, 0.956, (0, 0.313)), [OUTLET, mirror(OUTLET)], xs, ys)
    for s in SIDES:
        parting(b, bezier((s, 0.568), (s * 0.951, 0.579), (s * 0.911, 0.608), (s * 0.841, 0.631), 13), 0.0023)
        pipes(m, b, s)
        for q in (0.217, 0.451):
            m.tube('black', [at(s * q, 0.457, -0.064), at(s * q, 0.347, -0.029)], 0.009, 6)
    plate(m, False, 0.501, 0.517, 0.146, -2.167)


def ends(m, f, b, fedge, bedge, front_rows, rear_rows):
    cut = nose(m, f, fedge, front_rows)
    tail(m, b, bedge, rear_rows)
    return cut
