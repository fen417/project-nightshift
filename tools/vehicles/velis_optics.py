"""Velis GT optical inserts, high stop light and the winged V.

Draw depth along the optical axis to avoid folding the lenses back into
the strongly swept corners of the front and rear dies. The clear shields
are separate from the light guides controlled by the game.
"""

from math import cos, pi, sin

from die import Die, bezier, chain, oval, scale
from hatch_parts import axial
from mesh import steps

HEAD = chain(
    bezier((0.355, 0.498), (0.36, 0.516), (0.474, 0.568), (0.58, 0.598), 11),
    bezier((0.58, 0.598), (0.718, 0.642), (0.825, 0.695), (0.907, 0.708), 12),
    bezier((0.907, 0.708), (0.953, 0.718), (0.949, 0.697), (0.919, 0.65), 6),
    bezier((0.919, 0.65), (0.873, 0.566), (0.818, 0.515), (0.744, 0.499), 10),
    bezier((0.744, 0.499), (0.671, 0.482), (0.571, 0.471), (0.494, 0.476), 10),
    bezier((0.494, 0.476), (0.407, 0.482), (0.348, 0.483), (0.355, 0.498), 6),
)

TAIL = chain(
    bezier((0.396, 0.728), (0.397, 0.826), (0.468, 0.848), (0.557, 0.855), 9),
    bezier((0.557, 0.855), (0.683, 0.864), (0.763, 0.876), (0.841, 0.853), 9),
    bezier((0.841, 0.853), (0.914, 0.83), (0.958, 0.782), (0.948, 0.729), 9),
    bezier((0.948, 0.729), (0.939, 0.665), (0.856, 0.617), (0.775, 0.612), 9),
    bezier((0.775, 0.612), (0.709, 0.608), (0.613, 0.607), (0.536, 0.614), 10),
    bezier((0.536, 0.614), (0.449, 0.623), (0.396, 0.661), (0.396, 0.728), 9),
)


def pocket(d, s, ring, c, xs, ys):
    at, rim = axial(d, s)
    rim('paint', ring, [(1.013, -0.005), (1, 0), (0.976, -0.014)], c)
    rim('black', ring, [(1, -0.014), (0.99, 0.002), (0.95, 0.003), (0.923, -0.047)], c)
    inner = scale(ring, 0.962, c)
    for key, h in [('black', -0.041), ('opticglass', 0.004)]:
        Die(d.m, lambda u, t, at=at, h=h: at(u, t, h), s * d.side).sheet(key, inner, us=xs, vs=ys)
    return at, rim


def headlamp(f, s):
    m = f.m
    at, rim = pocket(f, s, HEAD, (0.696, 0.574), steps(0.361, 0.937, 24), steps(0.483, 0.711, 10))
    # Two individual projector barrels, polished bezels and convex glass.
    for u, y, r in [(0.637, 0.563, 0.034), (0.776, 0.596, 0.041)]:
        eye = oval(u, y, r * 1.079, r, 1, 26)
        rim(
            'metal',
            eye,
            [(1.08, -0.04), (1.047, -0.012), (0.986, -0.009), (0.75, -0.009), (0.69, -0.034), (0.01, -0.034)],
        )
        rim('bright', eye, [(0.993, -0.009), (0.967, -0.006), (0.88, -0.006), (0.853, -0.011)])
        rim('black', eye, [(0.829, -0.008), (0.785, -0.016), (0.403, -0.027), (0.001, -0.028)])
        rim('opal', eye, [(0.574, -0.019), (0.46, -0.011), (0.238, -0.007), (0.005, -0.006)])
        rim('lamp', eye, [(0.423, -0.008), (0.328, -0.005), (0.08, -0.003), (0.002, -0.003)])
    guide = chain(
        bezier((0.392, 0.502), (0.498, 0.5), (0.687, 0.505), (0.769, 0.536), 17),
        bezier((0.769, 0.536), (0.833, 0.557), (0.877, 0.631), (0.914, 0.681), 11),
    )
    for key, h, r in [('metal', -0.019, 0.017), ('opal', -0.012, 0.012), ('lamp', -0.005, 0.007)]:
        m.tube(key, [at(u, y, h) for u, y in guide], r, 7)
    # Small facets in the inner point and a separate amber guide above.
    for i in range(3):
        x = 0.479 + 0.026 * i
        m.tube('metal', [at(x, 0.518, -0.018), at(x + 0.03, 0.533 + 0.007 * i, -0.013)], 0.0046, 5)
    turn = 'turnL' if s < 0 else 'turnR'
    m.tube(
        turn,
        [
            at(u, y, -0.006)
            for u, y in bezier((0.814, 0.647), (0.859, 0.671), (0.88, 0.678), (0.907, 0.69), 9)
        ],
        0.005,
        6,
    )


def rear_lights(b, s):
    m = b.m
    at, rim = pocket(b, s, TAIL, (0.663, 0.742), steps(0.403, 0.94, 24), steps(0.612, 0.859, 11))
    # Concentric jewel optics. The outer mould is wider in UV to account
    # for the roll of the quarter panel where it turns towards the wheel.
    for x, y, rx, ry in [(0.537, 0.751, 0.084, 0.078), (0.763, 0.756, 0.111, 0.091)]:
        eye = oval(x, y, rx, ry, 1, 34)
        rim('black', eye, [(1.155, -0.041), (1.089, -0.008), (0.98, -0.007), (0.851, -0.032)])
        rim(
            'lens',
            eye,
            [(1.01, -0.017), (1, -0.006), (0.912, -0.005), (0.61, -0.021), (0.408, -0.026), (0.001, -0.025)],
        )
        rim(
            'ruby', eye, [(0.982, -0.009), (0.949, -0.005), (0.853, -0.005), (0.702, -0.013), (0.403, -0.021)]
        )
        rim('tail', eye, [(0.916, -0.005), (0.868, -0.002), (0.776, -0.002), (0.739, -0.008)])
        rim('ruby', eye, [(0.509, -0.019), (0.469, -0.015), (0.401, -0.015), (0.372, -0.019)])
        rim('lens', eye, [(0.392, -0.019), (0.242, -0.011), (0.005, -0.009)])
        # Embossed prisms gather light inside the smooth outer guide.
        for a in steps(0, 2 * pi, 28)[:-1]:
            m.patch(
                'ruby',
                [0.548, 0.685, 0.77],
                [-0.053, 0, 0.053],
                lambda k, t, x=x, y=y, rx=rx, ry=ry, a=a: at(
                    x + rx * cos(a + t) * k,
                    y + ry * sin(a + t) * k,
                    -0.016 + 0.042 * (k - 0.548) - abs(t) * 0.054,
                ),
            )
    strip = oval(0.666, 0.64, 0.174, 0.018, 0.512, 28)
    rim('metal', strip, [(1.056, -0.028), (1, -0.008), (0.85, -0.007), (0.004, -0.012)])
    for key, x0, x1 in [('reverse', 0.511, 0.632), ('turnL' if s < 0 else 'turnR', 0.638, 0.823)]:
        m.patch(
            key,
            steps(x0, x1, 9),
            [-1, -0.76, 0.76, 1],
            lambda q, v: at(q, 0.641 + 0.009 * v, -0.004 - 0.003 * v**6),
        )


def emblem(d, y, width, height):
    # Each face of the plated V has its own slope so the two wings catch
    # a moving reflection as the car rolls under the garage strip lights.
    for s in (-1, 1):
        stations = [
            (0, -1, 0.17),
            (0.064, -0.875, 0.197),
            (0.219, -0.265, 0.687),
            (0.332, -0.12, 0.755),
            (0.817, 0.227, 0.797),
            (0.955, 0.52, 0.827),
            (1, 0.81, 0.844),
        ]

        def face(a, p, s=s):
            x, lo, hi = a
            v, h = p
            return d(s * width * x, y + height * (lo + (hi - lo) * v), h)

        d.m.patch(
            'black',
            stations,
            [(-0.099, -0.009), (-0.08, 0.007), (0.94, 0.009), (1.03, 0.006), (1.06, -0.009)],
            face,
        )
        d.m.patch(
            'metal', stations, [(0, 0.006), (0.09, 0.014), (0.431, 0.022), (0.964, 0.013), (1, 0.005)], face
        )
        d.m.patch('bright', stations, [(0.432, 0.0224), (0.774, 0.0174), (0.906, 0.015)], face)


def stop_light(m, r):
    # A compact faired brake repeater seated directly on the roof.
    y, z = r(0, 0.176)[1:]

    def shape(u, v, h):
        return 0.162 * u, y + 0.014 + 0.032 * v - 0.004 * u * u, z + h

    ring = oval(0, 0, 1, 1, 0.406, 28)
    m.parts['black'].grid(
        [
            [shape(u * w, v * k, h) for u, v in ring]
            for w, k, h in [
                (0.027, 0.047, -0.058),
                (0.945, 0.885, -0.058),
                (1, 1, -0.049),
                (0.951, 0.902, -0.021),
                (0.79, 0.604, 0.031),
                (0.44, 0.287, 0.072),
                (0.02, 0.02, 0.095),
            ]
        ],
        loop=True,
    )
    for key, w, k, h in [('lens', 0.81, 0.506, -0.061), ('tail', 0.719, 0.245, -0.064)]:
        m.patch(
            key,
            steps(-w, w, 14),
            [-1, -0.73, 0.73, 1],
            lambda u, v, k=k, h=h: shape(u, 0.107 + k * v, h + 0.002 * v**6),
        )
