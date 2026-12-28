"""Ion Z10. Pressed panels for the two-seat V10, in wheel-station coordinates.

The shoulder, wheel arches, apertures and air ducts are part of the dies.
The front and rear ends use common side stations throughout the kit range.
"""

from math import cos, hypot, pi, sin

from die import Die, bezier, chain, curve, mirror, oval, pane, parting, scale
from fastback import bell, jig
from hatch_parts import arch_liner, panel_edges, wiper_well
from ion_kits import fittings
from ion_lights import ends
from mesh import mix, ramp, steps

SZ = 1.007
AX, TYRE, ARCH = 1.34, 0.34, 0.386
FLOOR, TOP, DECK = 0.139, 1.42, 1.18
SIDES = (-1, 1)

# Station, centre Y/Z, then shoulder Y/Z. The centre of the bonnet
# stays substantially below the peaks of the two wheel housings.
nose_rows = [
    (0.11, 0.11, 2.196, 0.11, 1.844),
    (FLOOR, FLOOR, 2.246, FLOOR, 1.844),
    (0.157, 0.157, 2.26, 0.157, 1.844),
    (0.185, 0.185, 2.257, 0.185, 1.844),
    (0.271, 0.271, 2.248, 0.271, 1.844),
    (0.364, 0.364, 2.264, 0.364, 1.841),
    (0.398, 0.398, 2.277, 0.398, 1.837),
    (0.428, 0.428, 2.289, 0.428, 1.834),
    (0.455, 0.451, 2.29, 0.455, 1.828),
    (0.49, 0.478, 2.271, 0.49, 1.821),
    (0.545, 0.516, 2.229, 0.538, 1.804),
    (0.593, 0.552, 2.185, 0.581, 1.781),
    (0.656, 0.592, 2.122, 0.619, 1.747),
    (0.743, 0.629, 2.038, 0.676, 1.69),
    (0.815, 0.656, 1.976, 0.719, 1.629),
    (0.91, 0.682, 1.869, 0.763, 1.548),
    (1.04, 0.712, 1.691, 0.793, 1.431),
    (1.174, 0.746, 1.501, 0.804, 1.32),
    (1.28, 0.783, 1.338, 0.801, 1.248),
    (1.365, 0.809, 1.216, 0.798, 1.192),
    (TOP, 0.826, 1.157, 0.796, 1.157),
]
tail_rows = [
    (0.106, 0.106, 2.031, 0.106, 1.924),
    (FLOOR, FLOOR, 2.055, FLOOR, 1.924),
    (0.175, 0.175, 2.083, 0.175, 1.924),
    (0.241, 0.241, 2.111, 0.241, 1.924),
    (0.374, 0.374, 2.159, 0.374, 1.926),
    (0.526, 0.526, 2.18, 0.526, 1.927),
    (0.568, 0.568, 2.179, 0.568, 1.927),
    (0.604, 0.604, 2.168, 0.604, 1.926),
    (0.64, 0.64, 2.153, 0.64, 1.925),
    (0.694, 0.694, 2.143, 0.694, 1.924),
    (0.774, 0.774, 2.15, 0.774, 1.922),
    (0.831, 0.831, 2.168, 0.831, 1.918),
    (0.852, 0.852, 2.172, 0.852, 1.916),
    (0.872, 0.869, 2.161, 0.872, 1.91),
    (0.895, 0.88, 2.123, 0.891, 1.901),
    (0.943, 0.883, 2.048, 0.9, 1.882),
    (1.034, 0.898, 1.948, 0.905, 1.847),
    (1.12, 0.923, 1.858, 0.909, 1.819),
    (DECK, 0.942, 1.795, 0.912, 1.795),
]
nose, tail = curve(nose_rows), curve(tail_rows)
section = curve(
    [
        (0.114, 0.813),
        (0.139, 0.849),
        (0.162, 0.871),
        (0.186, 0.878),
        (0.203, 0.875),
        (0.241, 0.861),
        (0.277, 0.845),
        (0.334, 0.838),
        (0.436, 0.842),
        (0.517, 0.853),
        (0.623, 0.869),
        (0.702, 0.872),
        (0.738, 0.864),
        (0.769, 0.853),
        (0.794, 0.835),
        (0.844, 0.805),
        (0.91, 0.776),
        (1.018, 0.708),
        (1.145, 0.626),
        (1.221, 0.569),
    ]
)


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.202)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 48)]
        + [(a + r / SZ, 0.202), (a + r / SZ, FLOOR)]
    )


def breadth(z, y):
    # Keep the return of the wheel lips outside the steered tire. The
    # character line rises as it runs into the intake and rear haunch.
    hip = ramp(0.574, -1.275, z)
    d = y - 0.103 * hip * ramp(0.418, 0.889, y)
    r = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
    flares = bell((abs(z) - AX) / (0.602 if z < 0 else 0.533))
    x = section(d)[0] + (0.074 if z < 0 else 0.073) * flares
    x += 0.032 * bell((r - ARCH - 0.024) / 0.115) - 0.004 * bell((r - ARCH) / 0.024)
    # Round both shoulders over the tyre crown, past the rim face.
    x += 0.011 * bell((abs(z) - AX) / 0.298) * bell((r - ARCH - 0.01) / 0.087)
    x -= (0.044 if z > 0 else 0.027) * ramp(1.635, 1.96, abs(z))
    panel = ramp(1.113, 0.673, z) * ramp(-1.147, -0.704, z)
    ridge = 0.73 + 0.088 * hip
    x += 0.014 * bell((y - ridge) / 0.021) * panel - 0.006 * bell((y - ridge + 0.061) / 0.035) * panel
    # Deep draw on the door leading into the negative space of the scoop.
    reach = ramp(0.814, -0.55, z) * ramp(-0.902, -0.515, z)
    x -= 0.071 * reach * bell((y - 0.457 - 0.043 * hip) / 0.126)
    sill = 0.206 + 0.123 * ramp(0.911, -0.393, z) - 0.083 * ramp(-0.36, -0.941, z)
    x += 0.027 * panel * bell((y - sill) / 0.042)
    return x


def front(q, t, flank):
    yc, zc, ye, ze = nose(t)
    u = abs(q)
    x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.716, TOP, t)) * u**4 * (1 - u))
    y = mix(yc, ye, 0.46 * u * u + 0.54 * u**6)
    z = mix(zc, ze, 0.239 * u * u + 0.271 * u**6 + 0.49 * u**14)
    fade = ramp(0.47, 0.844, t) * ramp(TOP, 1.205, t)
    crease = 0.265 + 0.236 * ramp(0.55, TOP, t)
    # Two distinct channels leading away from the diamond emblem.
    y += (
        fade
        * ramp(1, 0.79, u)
        * (0.026 * bell((u - crease) / 0.043) - 0.012 * bell((u - crease - 0.077) / 0.058))
    )
    y += 0.019 * ramp(0.912, 1.112, t) * ramp(TOP, 1.239, t) * bell((u - 0.523) / 0.182)
    y += 0.057 * ramp(0.529, 1.094, t) * ramp(TOP, 1.256, t) * bell((u - 0.794) / 0.147) * ramp(1, 0.92, u)
    return x, y, z


def rear(q, t, flank):
    yc, zc, ye, ze = tail(t)
    u = abs(q)
    x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(0.891, DECK, t)) * u**5 * (1 - u))
    z = mix(zc, ze, 0.15 * u * u + 0.32 * u**7 + 0.53 * u**16)
    z -= 0.028 * ramp(0.379, 0.438, t) * ramp(0.594, 0.566, t) * ramp(0.354, 0.276, u)
    y = mix(yc, ye, u * u) + 0.027 * bell((u - 0.804) / 0.137) * ramp(0.849, 0.948, t) * ramp(
        DECK, 1.043, t
    ) * ramp(1, 0.929, u)
    return x, y, -z


# The separate quarter light ends just ahead of the flying buttress.
DOOR = chain(
    bezier((-0.303, 0.863), (-0.037, 0.843), (0.478, 0.813), (0.791, 0.814), 22),
    bezier((0.791, 0.814), (0.852, 0.814), (0.83, 0.829), (0.784, 0.851), 6),
    bezier((0.784, 0.851), (0.584, 0.949), (0.291, 1.082), (0.161, 1.105), 18),
    bezier((0.161, 1.105), (0.036, 1.134), (-0.179, 1.133), (-0.306, 1.119), 13),
    bezier((-0.306, 1.119), (-0.333, 1.116), (-0.339, 1.107), (-0.338, 1.081), 4),
    bezier((-0.338, 1.081), (-0.334, 0.969), (-0.331, 0.926), (-0.333, 0.889), 7),
    bezier((-0.333, 0.889), (-0.332, 0.87), (-0.327, 0.866), (-0.303, 0.863), 4),
)
QUARTER = chain(
    bezier((-0.381, 0.87), (-0.551, 0.881), (-0.711, 0.886), (-0.799, 0.9), 13),
    bezier((-0.799, 0.9), (-0.86, 0.908), (-0.831, 0.939), (-0.793, 0.964), 6),
    bezier((-0.793, 0.964), (-0.693, 1.041), (-0.498, 1.099), (-0.385, 1.109), 15),
    bezier((-0.385, 1.109), (-0.367, 1.109), (-0.366, 1.094), (-0.366, 1.074), 4),
    bezier((-0.366, 1.074), (-0.366, 0.981), (-0.36, 0.94), (-0.359, 0.891), 8),
    bezier((-0.359, 0.891), (-0.358, 0.876), (-0.361, 0.87), (-0.381, 0.87), 4),
)
SCOOP = chain(
    bezier((-0.391, 0.588), (-0.373, 0.536), (-0.568, 0.382), (-0.854, 0.263), 19),
    bezier((-0.854, 0.263), (-0.867, 0.252), (-0.875, 0.259), (-0.865, 0.281), 4),
    bezier((-0.865, 0.281), (-0.828, 0.367), (-0.768, 0.462), (-0.767, 0.487), 9),
    bezier((-0.767, 0.487), (-0.765, 0.524), (-0.871, 0.633), (-0.859, 0.659), 8),
    bezier((-0.859, 0.659), (-0.852, 0.688), (-0.422, 0.644), (-0.391, 0.588), 18),
)


def side_inlet(d, s):
    m = d.m
    c = (-0.697, 0.529)

    # Pull the throat inboard. Its forward edge feeds the deep door scallop.
    def at(z, y, h):
        x, y, z = d(z, y)
        return x + s * h, y, z

    def rim(key, rows):
        m.parts[key].grid([[at(z, y, h) for z, y in scale(SCOOP, k, c)] for k, h in rows], loop=True)

    rim('paint', [(1.021, -0.006), (1, 0), (0.972, 0.005), (0.937, 0.003), (0.911, -0.022), (0.822, -0.059)])
    rim('carbon', [(0.924, -0.012), (0.908, -0.015), (0.82, -0.064)])
    Die(m, lambda z, y: at(z, y, -0.059), -s).sheet(
        'vent', scale(SCOOP, 0.831, c), us=steps(-0.878, -0.417, 13), vs=steps(0.291, 0.673, 12)
    )
    # The painted blade has a narrow, raised return at the trailing corner.
    line = chain(
        bezier((-0.855, 0.284), (-0.817, 0.369), (-0.755, 0.469), (-0.755, 0.488), 10),
        bezier((-0.755, 0.488), (-0.753, 0.522), (-0.861, 0.639), (-0.848, 0.651), 9),
    )
    m.tube('paint', [at(z, y, 0.001) for z, y in line], 0.007, 8)


def mirror_pod(d, s):
    m = d.m
    axis = [
        d(0.731, 0.795),
        (s * 0.845, 0.837, 0.735),
        (s * 0.866, 0.868, 0.73),
        (s * 0.899, 0.89, 0.726),
        (s * 0.974, 0.914, 0.719),
    ]
    m.pod('black', d(0.721, 0.792, 0.002), (0.079, 0.055, 0.119), 0.76)
    m.tube('black', axis, 0.026, 10, 0.829)
    m.tube('carbon', [(x, y + 0.016, z) for x, y, z in axis], 0.009, 7, 0.65)
    ring = oval(0, 0, 1, 1, 0.626, 36)

    def lens(u, v, h=0):
        return s * (1.023 + 0.111 * u), 0.927 + 0.051 * v + 0.008 * u - 0.004 * u * u, 0.69 + 0.023 * u + h

    def shell(key, rows):
        m.parts[key].grid([[lens(k * u, k * v, h) for u, v in ring] for k, h in rows], loop=True)

    shell(
        'rubber',
        [
            (0.856, -0.015),
            (0.869, -0.03),
            (0.932, -0.034),
            (1, -0.023),
            (1.028, 0.003),
            (0.985, 0.033),
            (0.808, 0.06),
            (0.601, 0.073),
            (0.322, 0.082),
            (0.002, 0.086),
        ],
    )
    # Offset top and bottom arcs share a parting line. Both halves of the
    # shell close onto the same point behind the forward-facing cap.
    upper = [(u, v) for u, v in ring if v >= -0.00001]

    def cap(u, v, k, h):
        return lens(1.021 * k * u, -0.188 + 0.219 * (1 - k) + 1.238 * k * v, h)

    shell_rows = [
        (0.963, -0.024),
        (1, -0.016),
        (1.032, 0.009),
        (1.006, 0.034),
        (0.845, 0.063),
        (0.656, 0.078),
        (0.348, 0.087),
        (0.001, 0.09),
    ]
    rows = [[cap(u, v, k, h) for u, v in upper] for k, h in shell_rows]
    m.parts['paint'].grid(rows)
    m.strip('paint', rows[0], [lens(0.947 * u, 0.947 * v, -0.03) for u, v in upper])
    for i in [0, -1]:
        lip = [row[i] for row in rows]
        m.strip('paint', lip, [(x - s * 0.005 * upper[i][0], y - 0.005, z - 0.003) for x, y, z in lip])
    shell('black', [(0.899, -0.03), (0.85, -0.031), (0.83, -0.021)])
    edge = [lens(0.883 * u, 0.883 * v, -0.025) for u, v in ring]
    m.strip('wingglass', edge, [lens(0, 0, -0.025)] * len(edge), loop=True)


def graphics(d):
    m = d.m
    m.patch('decal__sticker', steps(-0.37, 0.37, 24), steps(0.37, 0.659, 14), lambda z, y: d(z, y, 0.005))
    for j in (0, 1):
        m.patch(
            'stripe__accent',
            steps(-0.915, 0.919, 48),
            steps(0, 1, 3),
            lambda z, v: d(
                z, 0.176 + 0.031 * j + (0.02 - 0.01 * j) * v + 0.038 * ramp(0.854, -0.683, z), 0.004
            ),
        )
        m.patch(
            'vinyl__accent',
            steps(0, 1, 48),
            steps(0, 1, 5),
            lambda t, v: d(
                0.826 - 1.179 * t,
                0.234 + 0.303 * t**1.45 + 0.066 * j + (0.052 - 0.021 * j) * v * min(1, 5 * t),
                0.0045,
            ),
        )


def doors(d, s, bounds):
    rim = chain(
        [bounds[0]], outline(-AX), [(z, FLOOR) for z in steps(-0.925, 0.925, 18)], outline(AX), bounds[1:]
    )
    front_seam = chain(
        bezier((0.805, 0.812), (0.849, 0.738), (0.841, 0.427), (0.823, 0.24), 15),
        bezier((0.823, 0.24), (0.819, 0.188), (0.813, 0.174), (0.771, 0.173), 7),
        bezier((0.771, 0.173), (0.263, 0.176), (-0.46, 0.203), (-0.775, 0.231), 26),
        bezier((-0.775, 0.231), (-0.824, 0.236), (-0.846, 0.246), (-0.851, 0.263), 4),
    )
    rear_seam = bezier((-0.54, 0.882), (-0.635, 0.799), (-0.659, 0.715), (-0.612, 0.66), 11)
    samples = [p for a in (-AX, AX) for delta in (0.013, 0.04, 0.081) for p in outline(a, delta)]
    for z in steps(-0.951, 0.944, 58):
        for offset in [-0.024, 0, 0.023]:
            samples.append((z, 0.73 + 0.088 * ramp(0.574, -1.275, z) + offset))
    gas = oval(-1.664, 0.768, 0.069, 0.067, 0.93, 32)
    d.sheet(
        'paint',
        rim,
        [DOOR, QUARTER, SCOOP] + ([gas] if s > 0 else []),
        steps(-1.919, 1.832, 83),
        sorted(
            steps(0.146, 0.747, 31)
            + steps(0.755, 0.916, 15)
            + steps(0.925, 1.131, 8)
            + [0.16, 0.18, 0.205, 0.24, 0.331]
        ),
        samples,
        cuts=[front_seam, rear_seam],
    )
    for path in [
        front_seam,
        rear_seam,
        bezier((1.828, 0.455), (1.772, 0.442), (1.745, 0.438), (1.714, 0.426), 7),
        bezier((-1.927, 0.568), (-1.817, 0.551), (-1.735, 0.531), (-1.68, 0.518), 11),
    ]:
        parting(d, path, 0.0023)
    if s > 0:
        d.bevel('seam', gas, [(1, -0.008), (1, 0.002), (0.948, 0.002), (0.934, -0.007)])
        d.sheet('paint', scale(gas, 0.95), us=steps(-1.734, -1.59, 7), vs=steps(0.698, 0.841, 7), depth=0.001)
    pane(d, DOOR, (0.129, 0.959), steps(-0.339, 0.829, 28), steps(0.816, 1.128, 13))
    pane(d, QUARTER, (-0.533, 0.958), steps(-0.823, -0.356, 14), steps(0.873, 1.109, 9))
    d.m.patch(
        'black',
        [-1, -0.79, 0.79, 1],
        steps(0, 1, 10),
        lambda q, v: d(-0.345 - 0.007 * v + 0.018 * q, 0.863 + 0.251 * v, 0.004 - 0.006 * q**8),
    )
    # Flush pull, release blade, repeater in the slim metal side script.
    handle = oval(-0.456, 0.747, 0.109, 0.029, 0.66, 32)
    d.bevel('seam', handle, [(1.052, -0.006), (1, 0.002), (0.86, 0.003), (0.31, 0.001), (0.01, 0.001)])
    d.bevel(
        'metal', scale(handle, 0.84), [(1, 0), (0.98, 0.007), (0.81, 0.009), (0.21, 0.009), (0.01, 0.009)]
    )
    d.cord('bright', [(-0.534, 0.751), (-0.477, 0.755), (-0.369, 0.753)], 0.009, 0.0026, 6)
    strip = oval(0.914, 0.659, 0.051, 0.008, 0.4, 20)
    d.bevel('bright', strip, [(1, -0.005), (1, 0.003), (0.1, 0.004)])
    d.cord('turnL' if s < 0 else 'turnR', [(0.872, 0.66), (0.955, 0.66)], 0.005, 0.004, 6)
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, 0.052 if a > 0 else 0.046, hem=0.008)
    side_inlet(d, s)
    mirror_pod(d, s)
    graphics(d)


def engine_cover(m, g, t, boundary):
    # A continuous, printable rear pane beneath a bank of five louvers.
    # The two side passages are separate ducts recessed between the bridges.
    glass = chain(
        bezier((-0.542, 0.045), (-0.577, 0.055), (-0.61, 0.606), (-0.561, 0.944), 16),
        bezier((-0.561, 0.944), (-0.551, 0.992), (0.551, 0.992), (0.561, 0.944), 24),
        bezier((0.561, 0.944), (0.61, 0.606), (0.577, 0.055), (0.542, 0.045), 16),
        bezier((0.542, 0.045), (0.506, 0.017), (-0.506, 0.017), (-0.542, 0.045), 22),
    )
    slot = chain(
        bezier((0.751, 0.108), (0.796, 0.143), (0.88, 0.238), (0.864, 0.366), 10),
        bezier((0.864, 0.366), (0.837, 0.558), (0.742, 0.827), (0.713, 0.851), 10),
        bezier((0.713, 0.851), (0.679, 0.866), (0.662, 0.194), (0.675, 0.124), 14),
        bezier((0.675, 0.124), (0.679, 0.087), (0.721, 0.089), (0.751, 0.108), 5),
    )
    g.sheet('paint', boundary, [glass, slot, mirror(slot)], steps(-0.995, 0.995, 50), steps(0.014, 0.991, 25))
    pane(g, glass, (0, 0.501), steps(-0.565, 0.565, 26), steps(0.038, 0.973, 18), True)
    for s in SIDES:
        entry = slot if s > 0 else mirror(slot)
        center = (s * 0.753, 0.413)
        g.bevel(
            'paint',
            entry,
            [(1.027, -0.007), (1, 0), (0.931, 0.009), (0.878, -0.002), (0.821, -0.029)],
            center,
        )
        g.bevel(
            'black',
            entry,
            [(0.884, -0.006), (0.856, -0.02), (0.657, -0.057), (0.284, -0.073), (0.006, -0.077)],
            center,
        )

        def ridge(q, v):
            return g(s * (0.623 + 0.049 * q), v, 0.039 * (1 - q * q) ** 2 * sin(pi * v) ** 2 - 0.001)

        m.patch('paint', steps(-1, 1, 10), steps(0.015, 0.998, 26), ridge)
        g.cord('black', [(s * 0.568, v) for v in steps(0.072, 0.935, 22)], 0.001, 0.004)
    g.sheet('vent', glass, us=steps(-0.54, 0.54, 16), vs=t, depth=-0.127)
    # Full aerofoil section, including the folded trailing lip. Air gaps
    # remain between the slats over the glazed cover.
    for j in range(5):
        v = 0.127 + j * 0.179

        def slat(q, a):
            dv, h = a
            u = q * (0.557 - 0.013 * (1 - v) ** 4)
            return g(u, v + dv + 0.015 * (1 - q * q), h + 0.006 * (1 - q * q))

        m.patch(
            'metal',
            steps(-1, 1, 27),
            [
                (-0.046, 0.018),
                (-0.055, 0.021),
                (-0.056, 0.029),
                (-0.051, 0.035),
                (-0.042, 0.036),
                (0.033, 0.021),
                (0.059, 0.011),
                (0.055, 0.003),
                (-0.046, 0.018),
            ],
            slat,
        )
        for s in SIDES:
            cap = [
                (-0.055, 0.021),
                (-0.051, 0.035),
                (0.033, 0.021),
                (0.059, 0.011),
                (0.055, 0.003),
                (-0.046, 0.018),
            ]
            m.strip('black', [slat(s, p) for p in cap], [slat(s, (0, 0.018))] * len(cap), loop=True)
    for s in SIDES:
        g.cord('black', [(0.544 * s, v) for v in steps(0.057, 0.939, 22)], 0.008, 0.021, 8)
    # Bulkhead behind the seats. The rear window remains clear of the headrests.
    m.box('rubber', (0, 0.526, -0.867), (1.453, 0.518, 0.089))
    m.box('black', (0, 0.828, -0.863), (1.319, 0.075, 0.137))


def greenhouse(m, f, b, w, r, g, flanks):
    rect, t, frows, brows, xs = panel_edges(f, b, w, r, g, flanks, doors, FLOOR, nose_rows, tail_rows)
    wind = oval(0, 0.497, 0.974, 0.482, 0.249, 88)
    w.sheet('paint', rect(t), [wind], steps(-0.986, 0.986, 35), steps(0.017, 0.983, 14))
    pane(w, wind, (0, 0.5), steps(-0.967, 0.967, 35), steps(0.025, 0.973, 15), False)
    wiper_well(m, f, w, TOP)
    r.sheet(
        'paint', rect(t), us=xs[1:-1:2], vs=t[1:-1:2], inlay=('roof', oval(0, 0.5, 0.884, 0.498, 0.148, 88))
    )
    for s in SIDES:
        r.cord('seam', [(s * 0.89, v) for v in t], 0.001, 0.003)
        m.patch(
            'stripe__accent', steps(0.101, 0.164, 4), steps(0, 1, 18), lambda x, v: r(s * x / 0.593, v, 0.003)
        )
    engine_cover(m, g, t, rect(t))
    return rect(frows), rect(brows), xs


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p, breadth, front, rear, front_roll=0.069)
    fedge, bedge, xs = greenhouse(m, f, b, w, r, g, flanks)
    hem = ends(m, f, b, fedge, bedge, nose_rows, tail_rows)
    # Recessed floor and wheel vaults leave the projecting kit surfaces free.
    m.box('rubber', (0, 0.183, 0), (1.28, 0.089, 3.83))
    # Close the floor below the carpet and the pedal box, including both
    # threshold channels. Leave space for the door intakes behind the seats.
    m.box('black', (0, 0.181, 0.018), (1.578, 0.081, 1.864))
    m.box('black', (0, 0.457, 1.255), (0.837, 0.34, 1.212))
    m.box('black', (0, 0.429, -1.386), (1.079, 0.412, 1.024))
    for d, s in [(f, 1), (b, -1)]:
        row = [d(q, FLOOR) for q in xs]
        m.strip('rubber', row, [(x, FLOOR + 0.002, s * 1.739) for x, y, _ in row])
    fittings(m, f, b, flanks, outline, hem, ARCH, FLOOR)
