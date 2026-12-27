"""Yarix SCP-10. Five-door compact, original panels in vehicle coordinates.

The two end dies roll from the apron over the lamp shoulders. Their outside
curves are also the cutting boundaries of the flanks. A single wheel lip
drives the inner return, wheel-house liner, extensions and mud flaps.
"""

from functools import lru_cache
from math import cos, exp, hypot, pi, sin, sqrt

from die import Die, bezier, chain, curve, mirror, normal, oval, scale
from mathutils import Vector
from mesh import lerp, mix, ramp, steps

SZ = 2.37 / 2.68
R = 0.348
AX = 1.34
FLOOR = 0.166
TOP = 1.42
TAIL = 1.04

# height, half-breadth. Fold the sill back below the door hem.
section = curve(
    [
        (0.14, 0.801),
        (0.166, 0.844),
        (0.194, 0.881),
        (0.226, 0.898),
        (0.241, 0.903),
        (0.25, 0.915),
        (0.266, 0.919),
        (0.294, 0.918),
        (0.326, 0.915),
        (0.50, 0.935),
        (0.68, 0.942),
        (0.77, 0.934),
        (0.82, 0.923),
        (0.863, 0.901),
        (0.892, 0.875),
        (0.913, 0.858),
        (0.97, 0.841),
        (1.16, 0.792),
        (1.34, 0.729),
        (1.45, 0.66),
        (1.51, 0.55),
    ]
)
# station, centre elevation/depth, outside elevation/depth, lateral crown
bonnet = curve(
    [
        (0.14, 0.145, 2.033, 0.145, 1.77, -0.010),
        (0.166, 0.166, 2.071, 0.166, 1.77, -0.005),
        (0.19, 0.188, 2.095, 0.19, 1.77, -0.004),
        (0.22, 0.224, 2.102, 0.22, 1.77, 0.001),
        (0.26, 0.268, 2.092, 0.26, 1.77, 0.003),
        (0.33, 0.333, 2.105, 0.33, 1.77, 0.005),
        (0.355, 0.355, 2.116, 0.354, 1.77, 0.002),
        (0.365, 0.365, 2.130, 0.365, 1.77, 0.002),
        (0.41, 0.410, 2.148, 0.41, 1.77, 0.0),
        (0.49, 0.489, 2.153, 0.49, 1.77, 0.0),
        (0.536, 0.538, 2.139, 0.536, 1.77, 0.0),
        (0.552, 0.551, 2.119, 0.552, 1.77, 0.0),
        (0.565, 0.565, 2.107, 0.565, 1.77, 0.004),
        (0.62, 0.620, 2.087, 0.619, 1.77, 0.001),
        (0.68, 0.678, 2.043, 0.678, 1.77, 0.002),
        (0.73, 0.716, 1.980, 0.707, 1.766, 0.002),
        (0.79, 0.754, 1.883, 0.737, 1.723, 0.002),
        (0.87, 0.789, 1.767, 0.755, 1.642, 0.002),
        (0.96, 0.824, 1.636, 0.778, 1.534, 0.003),
        (1.09, 0.862, 1.478, 0.812, 1.386, 0.003),
        (1.23, 0.897, 1.307, 0.854, 1.236, 0.002),
        (1.36, 0.923, 1.157, 0.89, 1.134, 0.0),
        (TOP, 0.933, 1.085, 0.903, 1.085, 0.0),
    ]
)
hatch = curve(
    [
        (0.145, 0.145, 1.801, 0.145, 1.766, 0.0),
        (0.166, 0.166, 1.821, 0.166, 1.766, 0.0),
        (0.234, 0.234, 1.87, 0.234, 1.766, 0.0),
        (0.26, 0.26, 1.895, 0.26, 1.766, 0.0),
        (0.289, 0.289, 1.907, 0.289, 1.766, 0.0),
        (0.324, 0.324, 1.917, 0.324, 1.766, 0.0),
        (0.363, 0.363, 1.932, 0.363, 1.766, 0.0),
        (0.427, 0.427, 1.935, 0.427, 1.766, 0.0),
        (0.506, 0.506, 1.929, 0.506, 1.766, 0.0),
        (0.56, 0.56, 1.907, 0.56, 1.766, 0.0),
        (0.589, 0.589, 1.879, 0.589, 1.766, 0.0),
        (0.61, 0.61, 1.854, 0.61, 1.766, 0.0),
        (0.65, 0.65, 1.854, 0.65, 1.766, 0.0),
        (0.708, 0.708, 1.861, 0.708, 1.76, 0.001),
        (0.759, 0.759, 1.864, 0.757, 1.633, 0.002),
        (0.91, 0.912, 1.849, 0.914, 1.524, 0.004),
        (0.99, 0.993, 1.82, 0.993, 1.589, 0.002),
        (TAIL, 1.039, 1.78, 1.015, 1.622, 0.0),
    ]
)


def gaussian(x):
    return exp(-x * x)


def wheel_outline(a, extra=0):
    r = R + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.23)]
        + [(a - r * cos(t) / SZ, 0.292 + r * sin(t)) for t in steps(0, pi, 42)]
        + [(a + r / SZ, 0.23), (a + r / SZ, FLOOR)]
    )


def jig(m, p):
    def wind(q, v):
        # Also used by the wiper vertex shader.
        z = mix(p.screen, p.crown, v)
        width = mix(0.834 + 0.016 * gaussian(z + 0.55), p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        return (width * q, y + (1 - q * q) * mix(0.03, 0.045, v), z + 0.012 * (1 - q * q) * sin(pi * v))

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**4 - p.rear_drop * (1 - v) ** 3
        return (q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v))

    def breadth(z, y):
        # Swept shoulder rising to the rear, with a restrained reflected
        # highlight below the windows and a compound flare at each wheel.
        belt = 0.048 * (0.93 - z) * ramp(0.44, 0.77, y)
        d = y - belt
        x = section(d)[0]
        radius = hypot((abs(z) - AX) * SZ, max(y - 0.292, 0.0))
        x += 0.020 * gaussian((abs(z) - 1.27) / 0.44) * ramp(0.24, 0.52, y) * (1 - ramp(0.73, 0.93, y))
        x += (0.008 * gaussian((d - 0.817) / 0.044) - 0.003 * gaussian((d - 0.753) / 0.062)) * (
            1 - ramp(0.93, 1.435, z)
        )
        x += 0.006 * gaussian((d - 0.286) / 0.017)
        x -= 0.026 * gaussian((abs(z) - 1.784) / 0.16)
        x -= 0.067 * ramp(1.48, 1.81, -z) * (1 - ramp(0.266, 0.674, y) * 0.89)
        x -= 0.058 * ramp(1.54, 1.79, -z) * ramp(0.494, 0.824, y)
        x += 0.022 * gaussian((radius - 0.369) / 0.087)
        x -= 0.009 * (1 - ramp(0.36, 0.465, radius))
        return x - 0.008 * gaussian((abs(z) - 1.27) / 0.47) * gaussian((y - 0.654) / 0.12)

    def side(z, y):
        x = breadth(z, y)
        t = (z - p.sail) / (p.crown - p.sail)
        if t >= 1:
            x1, y1, _ = wind(1, (p.screen - z) / (p.screen - p.crown))
        elif t < 0:
            u = max(0.0, (z + 1.622) / (p.sail + 1.622))
            x1, y1 = mix(0.802, p.roof_width, u) + 0.019 * sin(pi * u), mix(1.015, roof(1, 0)[1], u)
        else:
            x1, y1, _ = roof(1, t)
        if p.sail - 0.148 <= z <= p.screen:
            x += (x1 - breadth(z, y1)) * ramp(y1 - 0.24, y1, y)
            x += (
                0.009
                * sin(pi * ramp(y1 - 0.154, y1, y))
                * ramp(0.0, 0.15, t + 0.13)
                * (1 - ramp(0.94, 1.08, t))
            )
        # The mirror mount at the foot of the A pillar is narrower than
        # the wing. Extend the correction onto the leading panel.
        if z > p.screen:
            x += (
                (wind(1, 0)[0] - breadth(p.screen, p.belt))
                * ramp(0.663, p.belt, y)
                * (1 - ramp(p.screen, 1.34, z))
            )
        elif z < -1.622:
            x += (0.802 - breadth(-1.622, 1.015)) * ramp(0.775, 1.015, y) * (1 - ramp(1.622, 1.754, -z))
        return (x, y, z)

    def front(q, t):
        yc, zc, ye, ze, bow = bonnet(t)
        u = abs(q)
        x = side(ze, ye)[0]
        f = 1 - ramp(0.771, 1.38, t)
        x *= q * (1 + f * (0.70 * u**3 + 0.30 * u**5) * (1 - u))
        a = 0.29 * u * u + 0.25 * u**5 + 0.46 * u**9
        z = mix(zc, ze, a)
        # A low, cambered centre sheet sweeps into the rolled wing, without
        # the two humps of the old generic bonnet. Only the outer edge turns.
        shoulder = ramp(0.62, 0.94, t) * (1 - ramp(1.12, TOP, t))
        y = mix(yc, ye, mix(u * u, 0.36 * u * u + 0.64 * u**7, shoulder)) + bow * sin(pi * u) ** 2
        z += 0.018 * (1 - u * u) * sin(pi * ramp(0.755, TOP, t))
        # Swage running from the inner headlamp corner to the A pillar.
        fold = 0.495 + 0.30 * ramp(0.63, 1.45, t)
        y += 0.0031 * gaussian((u - fold) / 0.098) * ramp(0.65, 0.89, t) * (1 - ramp(1.22, TOP, t))
        # Stamped front plate island with a dropped lower edge.
        z += 0.016 * (1 - ramp(0.274, 0.35, u)) * ramp(0.337, 0.378, t) * (1 - ramp(0.52, 0.553, t))
        return (x, y, z)

    def rear(q, t):
        yc, zc, ye, ze, bow = hatch(t)
        u = abs(q)
        f = 1 - ramp(0.907, TAIL, t)
        x = side(-ze, ye)[0] * q * (1 + f * (0.52 * u**3 + 0.48 * u**5) * (1 - u))
        a = 0.29 * u * u + 0.44 * u**6 + 0.27 * u**14
        z = mix(zc, ze, a)
        # Around the bumper corner and in the registration recess.
        z -= 0.041 * (1 - ramp(0.285, 0.346, u)) * ramp(0.286, 0.337, t) * (1 - ramp(0.456, 0.517, t))
        z -= 0.011 * u**3 * (1 - u) * ramp(0.41, 0.63, t)
        return (x, mix(yc, ye, u * u) + bow * sin(pi * u) ** 2, -z)

    def rear_screen(q, v):
        y = mix(1.015, roof(1, 0)[1], v)
        z = mix(-1.622, p.sail, v)
        return (
            side(z, y)[0] * q,
            y + (1 - q * q) * mix(0.024, 0.045, v),
            z
            - (1 - (0.29 * q * q + 0.44 * q**6 + 0.27 * q**14)) * 0.158 * (1 - v)
            - 0.046 * (1 - q * q) * sin(pi * v),
        )

    def rolled(fn):
        # Match the last transverse tangent to the local fender plane.
        # The correction vanishes on the seam but its derivative cancels
        # the component normal to the side. Using the same basis on all
        # five panels keeps their shared edges coincident in three axes.
        @lru_cache(maxsize=4096)
        def correction(t):
            end = Vector(fn(1, t))
            n = normal(side, end.z, end.y)
            tangent = (Vector(fn(1.0004, t)) - Vector(fn(0.9996, t))) / 0.0008
            return n * n.dot(tangent)

        def sample(q, t):
            x, y, z = fn(q, t)
            u = abs(q)
            if u <= 0.82 or u == 1:
                return x, y, z
            a, b, c = correction(t) * ((1 - u) * ((u - 0.82) / 0.18) ** 3)
            return (x + (a if q > 0 else -a), y + b, z + c)

        return sample

    return (
        Die(m, rolled(front)),
        Die(m, rolled(rear), -1),
        Die(m, rolled(wind)),
        Die(m, rolled(roof), -1),
        Die(m, rolled(rear_screen), -1),
        [Die(m, lambda z, y, s=s: (s * side(z, y)[0], y, z), -s) for s in (-1, 1)],
    )


FRONT_PANE = chain(
    bezier((-0.168, 0.944), (0.135, 0.924), (0.677, 0.88), (0.899, 0.881)),
    bezier((0.899, 0.881), (0.978, 0.882), (0.950, 0.927), (0.903, 0.958), 6),
    bezier((0.903, 0.958), (0.685, 1.119), (0.437, 1.253), (0.24, 1.313), 14),
    bezier((0.24, 1.313), (0.098, 1.356), (-0.041, 1.372), (-0.168, 1.367)),
    bezier((-0.168, 1.367), (-0.206, 1.367), (-0.199, 1.332), (-0.199, 1.295), 4),
    bezier((-0.199, 1.295), (-0.195, 1.21), (-0.193, 1.062), (-0.19, 0.97), 6),
    bezier((-0.19, 0.97), (-0.19, 0.953), (-0.183, 0.945), (-0.168, 0.944), 4),
)
BACK_PANE = chain(
    bezier((-0.326, 0.953), (-0.551, 0.968), (-0.904, 0.996), (-1.014, 1.011), 12),
    bezier((-1.014, 1.011), (-1.137, 1.026), (-1.199, 1.079), (-1.196, 1.187)),
    bezier((-1.196, 1.187), (-1.193, 1.289), (-1.133, 1.339), (-1.023, 1.356)),
    bezier((-1.023, 1.356), (-0.822, 1.386), (-0.555, 1.383), (-0.343, 1.376)),
    bezier((-0.343, 1.376), (-0.307, 1.376), (-0.309, 1.367), (-0.308, 1.315), 5),
    bezier((-0.308, 1.315), (-0.306, 1.21), (-0.302, 1.06), (-0.299, 1.0), 6),
    bezier((-0.299, 1.0), (-0.297, 0.971), (-0.301, 0.951), (-0.326, 0.953), 5),
)


def pane(d, ring, c, sx, sy, framed=True):
    # Rolled body -> EPDM gasket -> ceramic border -> clear opening.
    if framed:
        d.bevel('paint', ring, [(1.012, -0.002), (1, 0.0), (0.995, -0.001), (0.99, -0.009)], c)
        d.bevel('rubber', ring, [(0.998, -0.002), (0.987, 0.001), (0.972, -0.002), (0.97, -0.014)], c)
        d.bevel('black', ring, [(0.98, -0.009), (0.942, -0.010), (0.94, -0.011)], c)
        d.sheet('tint', scale(ring, 0.946, c), us=sx, vs=sy, depth=-0.011)
    else:
        d.bevel('rubber', ring, [(1.012, -0.003), (1, 0.003), (0.988, 0.004), (0.973, 0)], c)
        d.bevel('black', ring, [(0.977, 0.001), (0.911, 0.001), (0.904, -0.001)], c)
        d.sheet('tint', scale(ring, 0.914, c), us=sx, vs=sy)


def parting(d, line, w=0.0028):
    # Maintain a sub-millimetre chord error even on the folded sill.
    line = [
        p
        for a, b in zip(line, line[1:])
        for p in [lerp(a, b, t) for t in steps(0, 1, 1 + int(hypot(a[0] - b[0], a[1] - b[1]) / 0.016))[:-1]]
    ] + line[-1:]
    # Two returned edges, then the dark paint break between them.
    for a in (-1, 1):
        d.route('paint', line, [(a * k * w, h) for k, h in [(2.2, -0.0008), (1.2, 0.0011), (0.72, 0.0005)]])
    d.route('seam', line, [(-w, 0.0021), (w, 0.0021)])


def handle(d, z, y, lock):
    recess = oval(z, y - 0.007, 0.116, 0.043, 0.9, 32)
    d.bevel('paint', recess, [(1.08, -0.002), (1, 0.002), (0.86, 0.003), (0.72, -0.009)])
    d.bevel('rubber', recess, [(0.84, 0.0015), (0.71, 0.003), (0.05, 0.004)])
    d.bevel('black', recess, [(0.6, 0.004), (0.01, 0.005)])
    blade = oval(z, y + 0.007, 0.109, 0.024, 0.61, 32)
    d.bevel('seam', blade, [(1, 0.002), (0.985, 0.016), (0.9, 0.02)])
    d.bevel('paint', blade, [(0.964, 0.016), (0.93, 0.026), (0.78, 0.031), (0.02, 0.033)])
    if lock:
        for k, r, h in [('rubber', 0.012, 0.009), ('metal', 0.009, 0.011)]:
            d.bevel(k, oval(z + 0.080, y - 0.025, r, r * SZ, 1, 12), [(1, 0.002), (0.85, h), (0.01, h)])
        d.cord('black', [(z + 0.075, y - 0.025), (z + 0.085, y - 0.025)], 0.011, 0.0016)


def flange(d, s, a):
    m = d.m
    edge = wheel_outline(a)
    lip = [d(z, y) for z, y in edge]
    surround = [d(z, y, 0.003) for z, y in wheel_outline(a, 0.008)]
    inset = [(x - s * 0.019, y, z) for x, y, z in lip]
    m.parts['paint'].grid([[d(z, y, -0.001) for z, y in wheel_outline(a, 0.021)], surround, lip, inset])
    # Recess beyond the tire envelope, deep enough to hide the road from
    # side cameras, no grey void behind the suspension.
    # A fully steered tyre sweeps further inboard at the front axle.
    well = 0.457 if a > 0 else 0.55
    inner = [(s * well, y, z) for _, y, z in lip]
    m.parts['rubber'].grid([inset, [(s * 0.827, y + 0.009, z) for _, y, z in lip], inner])
    m.strip('black', inner, [(s * well, 0.174, a)] * len(inner))
    for dz in (-R / SZ, R / SZ):
        m.box('rubber', (s * 0.698, 0.191, a + dz), (0.29, 0.045, 0.021))
    m.box('black', (s * (well - 0.021), 0.410, a), (0.041, 0.456, 0.684))


def flank(d, s, bounds):
    bottom = chain(
        [(bounds[0][0], FLOOR)],
        wheel_outline(-AX),
        [(z, FLOOR) for z in steps(-0.915, 0.915, 12)],
        wheel_outline(AX),
        [(1.77, FLOOR)],
    )
    rim = chain(bottom, bounds[1:], bounds[:1])
    # Filler door sits flush on the driver's rear corner.
    fuel = oval(-1.396, 0.812, 0.093, 0.082, 1, 36)
    extra = [(z, y) for a in (-AX, AX) for e in (0.019, 0.058, 0.108) for z, y in wheel_outline(a, e)]
    y = sorted(
        set(
            steps(0.18, 0.74, 18)
            + steps(0.743, 0.978, 18)
            + steps(0.99, 1.46, 15)
            + [0.238, 0.25, 0.266, 0.277, 0.286, 0.298, 0.315]
        )
    )
    front = chain(
        bezier((0.901, 0.904), (0.941, 0.732), (0.908, 0.459), (0.871, 0.301), 18),
        bezier((0.871, 0.301), (0.852, 0.229), (0.813, 0.219), (0.732, 0.219), 7),
        bezier((0.732, 0.219), (0.24, 0.219), (-0.326, 0.219), (-0.709, 0.22), 26),
        bezier((-0.709, 0.22), (-0.818, 0.221), (-0.831, 0.25), (-0.861, 0.341), 7),
        bezier((-0.861, 0.341), (-0.952, 0.614), (-1.271, 0.719), (-1.284, 1.018), 21),
        bezier((-1.284, 1.018), (-1.318, 1.319), (-1.225, 1.385), (-0.993, 1.403), 15),
        bezier((-0.993, 1.403), (-0.272, 1.45), (0.064, 1.417), (0.285, 1.353), 20),
        bezier((0.285, 1.353), (0.538, 1.27), (0.863, 1.065), (1.044, 0.911), 20),
        bezier((1.044, 0.911), (1.052, 0.887), (0.959, 0.89), (0.901, 0.904), 6),
    )
    centre = bezier((-0.182, 0.219), (-0.238, 0.681), (-0.236, 1.08), (-0.253, 1.423), 64)
    d.sheet(
        'paint',
        rim,
        [FRONT_PANE, BACK_PANE] + ([fuel] if s < 0 else []),
        steps(-1.74, 1.74, 78),
        y,
        extra,
        cuts=[front + front[:1], centre],
    )
    if s < 0:
        d.bevel('seam', fuel, [(1.02, -0.002), (1, 0.001), (0.93, 0.001), (0.92, -0.006)])
        d.bevel('paint', fuel, [(0.96, -0.002), (0.94, 0), (0.77, 0.001), (0.02, 0.001)])
    for ring, c in [(FRONT_PANE, (0.27, 1.108)), (BACK_PANE, (-0.705, 1.175))]:
        pane(d, ring, c, steps(-1.20, 0.96, 42), steps(0.907, 1.38, 10))
    for a in [-AX, AX]:
        flange(d, s, a)
    parting(d, front + front[:1])
    parting(d, centre)
    handle(d, -0.083, 0.762, s < 0)
    handle(d, -1.04, 0.84, False)
    # Fender repeater, moulded rubber foot and clear oval lens.
    for key, k, h in [
        ('rubber', 1.0, 0.004),
        ('opal', 0.9, 0.008),
        ('turnL' if s < 0 else 'turnR', 0.71, 0.011),
    ]:
        d.bevel(
            key,
            oval(1.359, 0.741, 0.047 * k, 0.015 * k, 0.84, 18),
            [(1, 0.002), (0.81, h), (0.01, h + 0.002)],
        )
    parting(d, bezier((1.77, 0.554), (1.72, 0.568), (1.652, 0.559), (1.61, 0.553), 9))
    parting(d, bezier((-1.762, 0.61), (-1.707, 0.616), (-1.656, 0.567), (-1.606, 0.55), 9))
    # Triangular sail trim, swept stalk and rounded black mirror housing.
    triangle = chain(
        bezier((0.67, 0.897), (0.737, 0.884), (0.908, 0.874), (0.977, 0.89)),
        bezier((0.977, 0.89), (0.858, 0.996), (0.766, 1.041), (0.705, 1.064)),
        bezier((0.705, 1.064), (0.692, 1.05), (0.673, 0.939), (0.67, 0.897)),
    )
    d.bevel('rubber', triangle, [(1, -0.023), (0.96, 0.006), (0.05, 0.008)])
    m = d.m
    m.tube(
        'black', [d(0.8, 0.927, -0.016), (s * 0.893, 0.92, 0.79), (s * 0.989, 0.95, 0.773)], 0.043, 14, 0.67
    )

    def case(q, v, h=0):
        return (s * (1.029 + 0.126 * q), 0.968 + v * 0.065 + 0.012 * q, 0.748 + 0.036 * q + h)

    path = oval(0, 0, 1, 1, 0.70, 36)
    m.parts['black'].grid(
        [
            [case(q * k, v * k, h) for q, v in path]
            for k, h in [
                (0.01, 0.10),
                (0.52, 0.089),
                (0.83, 0.067),
                (0.972, 0.038),
                (1, 0.003),
                (0.999, -0.031),
                (0.944, -0.043),
                (0.89, -0.041),
                (0.87, -0.029),
            ]
        ],
        loop=True,
    )
    m.parts['wingglass'].grid(
        [
            [case(q * k, v * k, -0.035 - 0.004 * (1 - k * k)) for q, v in path]
            for k in [0.91, 0.75, 0.5, 0.01]
        ],
        loop=True,
    )


def glass(m, p, f, b, w, r, g, flanks):
    # Shared boundary points for the seven sheets. Domain positions differ,
    # but every cut terminates on exactly the same 3D vertex.
    xs = sorted(steps(-1, 1, 60) + [s * u for s in (-1, 1) for u in [0.918, 0.952, 0.98, 0.992]])
    t = steps(0, 1, 30)
    frows = sorted(
        set(
            steps(FLOOR, TOP, 66)
            + [
                0.19,
                0.22,
                0.26,
                0.33,
                0.355,
                0.365,
                0.41,
                0.49,
                0.536,
                0.552,
                0.565,
                0.62,
                0.68,
                0.73,
                0.79,
                0.87,
                0.96,
                1.09,
                1.23,
                1.36,
            ]
        )
    )
    brows = sorted(
        set(
            steps(FLOOR, TAIL, 50)
            + [
                0.234,
                0.26,
                0.289,
                0.324,
                0.363,
                0.427,
                0.506,
                0.56,
                0.589,
                0.61,
                0.65,
                0.708,
                0.759,
                0.91,
                0.99,
            ]
        )
    )

    def rect(ys):
        return chain(
            [(x, ys[0]) for x in xs],
            [(1, y) for y in ys],
            [(x, ys[-1]) for x in reversed(xs)],
            [(-1, y) for y in reversed(ys)],
        )

    def boundary(d, ys):
        return [(z, y) for x, y, z in [d(1, t) for t in ys]]

    bounds = chain(
        boundary(b, brows)[:1],
        boundary(f, frows),
        boundary(w, t),
        [(z, y) for x, y, z in [r(1, k) for k in reversed(t)]],
        boundary(g, t[::-1]),
        boundary(b, brows[::-1]),
    )
    for d, s in zip(flanks, [-1, 1]):
        flank(d, s, bounds)
    for d, edge in [(w, oval(0, 0.501, 0.962, 0.464, 0.247, 84)), (g, oval(0, 0.5, 0.99, 0.488, 0.33, 82))]:
        d.sheet('paint', rect(t), [edge], steps(-0.986, 0.986, 36), steps(0.02, 0.98, 13))
        pane(d, edge, (0, 0.5), steps(-0.94, 0.94, 32), steps(0.03, 0.97, 16), False)
    r.sheet('roof', rect(t), us=xs[1:-1], vs=t[1:-1])
    for s in [-1, 1]:
        # Rubber drip-rail on each side, running continuously to the spoiler.
        r.cord('rubber', [(s * 0.925, v) for v in t], 0.001, 0.008, 8)
    for k in range(9):
        g.cord('metal', [(q, 0.17 + 0.078 * k) for q in steps(-0.82, 0.82, 18)], -0.001, 0.00074, 3)
    # Brake light, hinge cap and rear wiper follow the tail glass.
    m.patch('rubber', steps(-0.218, 0.218, 20), [0.837, 0.918, 0.973], lambda q, t: g(q, t, -0.013))
    m.patch('tail', steps(-0.18, 0.18, 20), [0.874, 0.899, 0.918], lambda q, t: g(q, t, -0.004))
    z = g(0.042, 0.115, 0.018)
    m.pod('black', z, (0.067, 0.05, 0.044), 0.77)
    m.tube(
        'rubber',
        [z, g(-0.049, 0.199, 0.033), g(-0.24, 0.218, 0.033), g(-0.358, 0.24, 0.023)],
        0.0125,
        7,
        0.65,
    )
    g.cord('black', [(k, 0.233 - 0.018 * k) for k in steps(-0.679, -0.067, 18)], 0.014, 0.01, 7)
    m.pod('rubber', r(0, 0.779, 0.015), (0.053, 0.038, 0.088))
    m.tube('black', [r(0, 0.779, 0.02), r(0, 0.689, 0.137), r(0, 0.561, 0.296)], 0.004, 7)
    return rect(frows), rect(brows)


HEAD = chain(
    bezier((0.443, 0.558), (0.511, 0.547), (0.744, 0.547), (0.813, 0.565), 14),
    bezier((0.813, 0.565), (0.901, 0.58), (0.920, 0.652), (0.873, 0.737), 10),
    bezier((0.873, 0.737), (0.84, 0.8), (0.773, 0.861), (0.704, 0.859), 12),
    bezier((0.704, 0.859), (0.582, 0.854), (0.465, 0.689), (0.434, 0.585), 16),
    bezier((0.434, 0.585), (0.429, 0.569), (0.432, 0.56), (0.443, 0.558), 5),
)
TAIL_LENS = chain(
    bezier((0.614, 0.716), (0.737, 0.708), (0.885, 0.713), (0.96, 0.763)),
    bezier((0.96, 0.763), (0.995, 0.793), (0.991, 0.905), (0.961, 0.943)),
    bezier((0.961, 0.943), (0.927, 0.983), (0.72, 0.987), (0.644, 0.962)),
    bezier((0.644, 0.962), (0.573, 0.936), (0.577, 0.858), (0.585, 0.754)),
    bezier((0.585, 0.754), (0.586, 0.731), (0.592, 0.718), (0.614, 0.716), 5),
)
SLOT = chain(
    bezier((0, 0.534), (0.076, 0.555), (0.221, 0.557), (0.359, 0.556)),
    bezier((0.359, 0.556), (0.39, 0.556), (0.377, 0.629), (0.357, 0.65)),
    bezier((0.357, 0.65), (0.336, 0.674), (0.108, 0.671), (0, 0.63), 14),
)
INTAKE = chain(
    bezier((0, 0.206), (0.25, 0.206), (0.409, 0.211), (0.455, 0.233), 14),
    bezier((0.455, 0.233), (0.502, 0.254), (0.511, 0.308), (0.481, 0.317)),
    bezier((0.481, 0.317), (0.441, 0.325), (0.123, 0.319), (0, 0.317), 14),
)


def badge(d, u, v):
    # NIGHTSHIFT compass inside an oval chrome shield.
    frame = oval(u, v, 0.058, 0.042, 0.97, 36)
    d.bevel('seam', frame, [(1, 0), (0.99, 0.012), (0.01, 0.013)])
    d.bevel('mirror', frame, [(1, 0.009), (0.968, 0.017), (0.88, 0.018), (0.86, 0.014)])
    # Raised diagonal bridge between two narrow, forward-raked strokes.
    d.bevel('bright', frame, [(0.966, 0.017), (0.911, 0.019), (0.876, 0.018)])
    d.cord(
        'bright',
        [
            (u - d.side * q, v + t)
            for q, t in [
                (-0.024, -0.02),
                (-0.016, 0.02),
                (-0.012, 0.02),
                (0.012, -0.02),
                (0.016, -0.02),
                (0.024, 0.02),
            ]
        ],
        0.019,
        0.0046,
        9,
    )


def headlight(f, s):
    m = f.m
    turn = 'turnL' if s < 0 else 'turnR'

    # Build in the lamp's local coordinates. A fixed axial shift inside the
    # bucket keeps the reflector from folding on the rolled leading edge.
    def at(q, t, h=0):
        x, y, z = f(s * q, t)
        return (x, y + h * 0.407, z + h)

    def rim(key, outline, profile, c=None):
        m.parts[key].grid([[at(u, v, h) for u, v in scale(outline, k, c)] for k, h in profile], loop=True)

    center = (0.66, 0.679)
    rim('paint', HEAD, [(1.026, -0.004), (1, 0), (0.994, -0.004), (0.988, -0.018)], center)
    rim('black', HEAD, [(1, -0.009), (0.984, 0.002), (0.925, 0.002), (0.865, -0.071), (0.01, -0.085)], center)
    rim('bright', HEAD, [(0.954, -0.003), (0.93, 0), (0.902, -0.003), (0.834, -0.044), (0.7, -0.061)], center)
    rim('bright', HEAD, [(0.84, -0.052), (0.69, -0.059), (0.01, -0.079)], center)
    rim('bright', HEAD, [(0.921, -0.009), (0.90, -0.005), (0.88, -0.015)], center)
    reflector = oval(0.602, 0.658, 0.139, 0.117, 0.9, 48)
    rim('mirror', reflector, [(1.02, -0.045), (1, -0.014), (0.941, -0.011), (0.90, -0.022)])
    # Fluted parabolic bowl. Adjacent azimuth sectors have slightly
    # different tangents. The bulb is seated back from the lens.
    for k in range(24):

        def flute(a, r):
            return at(
                0.602 + 0.137 * r * cos(a),
                0.658 + 0.115 * r * sin(a),
                -0.073 + 0.065 * r * r + 0.0023 * sin(24 * a) * r,
            )

        m.patch(
            'bright', steps(pi * k / 12, pi * (k + 1) / 12, 3), [0.22, 0.42, 0.60, 0.75, 0.86, 0.938], flute
        )
    # Fluted collector and convex cap. Keep only the filament emissive.
    rim('mirror', reflector, [(0.49, -0.052), (0.438, -0.036), (0.389, -0.02), (0.27, -0.017)])
    rim('bright', reflector, [(0.417, -0.031), (0.396, -0.025), (0.377, -0.019), (0.286, -0.018)])
    rim('opal', reflector, [(0.273, -0.015), (0.238, -0.013), (0.18, -0.008)])
    rim('mirror', reflector, [(0.32, -0.021), (0.243, -0.015), (0.155, -0.009), (0.01, -0.008)])
    rim('lamp', reflector, [(0.164, -0.011), (0.154, -0.007), (0.09, -0.004), (0.001, -0.003)])
    # Stamped ribs just above the parabolic dish. The upper edge is a
    # continuation of the reflector, not a second concentric light ring.
    for i in range(-5, 6):
        u = 0.693 + i * 0.013
        m.tube(
            'bright',
            [
                at(u, y, -0.028 - 0.007 * sin(pi * t))
                for t, y in zip(steps(0, 1, 6), steps(0.75 + 0.002 * i, 0.821 - 0.0016 * i * i, 6))
            ],
            0.0031,
            6,
        )
    for i in range(9):
        u = 0.513 + i * 0.022
        m.tube('bright', [at(u, y, -0.017) for y in steps(0.576, 0.619, 4)], 0.0014, 4)
    # A clear fluted corner reflector and a separate amber signal capsule.
    signal = oval(0.777, 0.661, 0.069, 0.095, 0.77, 32)
    rim('metal', signal, [(1, -0.055), (0.97, -0.018), (0.84, -0.015), (0.56, -0.035), (0.01, -0.04)])
    rim(turn, signal, [(0.59, -0.033), (0.49, -0.019), (0.001, -0.014)])
    for j in range(-5, 6):
        h = 0.083 * sqrt(1 - (j / 6) ** 2)
        m.tube('bright', [at(0.777 + j * 0.010, 0.664 + y, -0.009) for y in steps(-h, h, 8)], 0.0021, 5)
    rim('bright', HEAD, [(0.967, -0.003), (0.952, 0.002), (0.935, 0.003)], center)
    rim(
        'opticglass',
        HEAD,
        [
            (0.982, 0.002),
            (0.94, 0.007),
            (0.86, 0.011),
            (0.69, 0.015),
            (0.46, 0.018),
            (0.16, 0.02),
            (0.001, 0.02),
        ],
        center,
    )


def tail_light(d, s):
    ring = TAIL_LENS if s > 0 else mirror(TAIL_LENS)
    c = (s * 0.788, 0.84)
    d.bevel('paint', ring, [(1.025, -0.004), (1, 0.0), (0.992, -0.026)], c)
    d.bevel('rubber', ring, [(1, -0.013), (1, 0.001), (0.959, 0.005), (0.92, -0.026), (0.01, -0.03)], c)
    d.bevel('lens', ring, [(0.97, 0.002), (0.944, 0.008), (0.89, 0.009), (0.53, 0.008), (0.01, 0.01)], c)
    # Split lens on the same curved housing. Clip each horizontal rib to
    # the polyline of the cover to follow its tapered outer edge.
    boundary = scale(TAIL_LENS, 0.918, (0.788, 0.84))

    def span(y):
        xs = [
            mix(x, a, (y - t) / (b - t))
            for (x, t), (a, b) in zip(boundary, boundary[1:] + boundary[:1])
            if min(t, b) <= y < max(t, b)
        ]
        return (min(xs), max(xs))

    def patch(key, ys, lo, hi, offset):
        def at(t, y):
            x = mix(*span(y), t)
            return d(s * x, y, offset + 0.002 * sin(pi * t))

        d.m.patch(key, steps(lo, hi, 18), ys, at)

    patch('ruby', steps(0.735, 0.869, 10), 0, 1, 0.012)
    patch('opal', steps(0.87, 0.958, 9), 0, 1, 0.0125)

    # One broad incandescent reflector under a ruby cover, with a
    # continuous perimeter instead of the steps of a row of LED bars.
    def core(a, r):
        y = 0.802 + 0.055 * r * sin(a)
        x = mix(*span(y), 0.474 + 0.409 * r * cos(a))
        return d(s * x, y, 0.015 + 0.004 * (1 - r * r))

    d.m.patch('tail', steps(0, 2 * pi, 36)[:-1], [0.003, 0.28, 0.63, 0.89, 1], core, loop=True)
    for y in [0.757, 0.776, 0.796, 0.817, 0.838, 0.857]:
        d.cord('ruby', [(s * q, y) for q in steps(*span(y), 20)], 0.0198, 0.0014, 4)
    for i in range(22):
        x = 0.621 + 0.014 * i
        inner = max(0.747, 0.795 - 0.047 * min(1.0, (0.954 - x) / 0.074))
        d.cord('ruby', [(s * x, y) for y in steps(inner, 0.867, 6)], 0.0196, 0.0013, 4)
    for j in range(4):
        y = 0.882 + 0.016 * j
        patch('reverse', [y, y + 0.009], 0.044, 0.391, 0.015)
        patch('turnL' if s < 0 else 'turnR', [y, y + 0.010], 0.46, 0.94, 0.015)
    d.bevel(
        'opticglass', ring, [(0.969, 0.005), (0.925, 0.023), (0.67, 0.027), (0.42, 0.028), (0.01, 0.028)], c
    )
    d.cord('lens', [(s * q, 0.87) for q in steps(*span(0.87), 19)], 0.022, 0.0036)


def grille(m, f, rim, top):
    c = (0, 0.601 if top else 0.264)
    f.bevel('paint', rim, [(1.021, -0.003), (1, 0), (0.974, -0.011)], c)

    # Recess parallel to the chassis. This keeps the bumper roll out of
    # the intake even where the normal turns towards the ground.
    def at(x, y, h):
        u, v, z = f(x, y)
        return u, v, z + h

    m.parts['rubber'].grid(
        [
            [at(q, t, h) for q, t in scale(rim, k, c)]
            for k, h in [(1, -0.004), (0.978, 0.001), (0.945, -0.015), (0.918, -0.068)]
        ],
        loop=True,
    )
    m.parts['black'].grid(
        [[at(q, t, -0.064) for q, t in scale(rim, k, c)] for k in [0.94, 0.6, 0.3, 0.01]], loop=True
    )
    if top:
        # Moulded honeycomb, each wall shared with its neighbour.
        for i in range(27):
            x = (i - 13) * 0.0255
            for j in range(4):
                y = 0.567 + j * 0.022 + 0.011 * (i % 2)
                if y > 0.617 + 0.044 * ramp(0, 0.172, abs(x)):
                    continue
                path = [
                    at(x + dx, y + dy, -0.012)
                    for dx, dy in [(-0.0085, -0.011), (0.0085, -0.011), (0.017, 0), (0.0085, 0.011)]
                ]
                m.tube('lattice', path, 0.0028, 5)
    else:
        for i in range(-9, 10):
            x = i * 0.048
            m.tube('lattice', [at(x, y, -0.030) for y in steps(0.213, 0.314, 7)], 0.006, 5, 0.65)
        for y in [0.238, 0.264, 0.291]:
            m.tube('lattice', [at(x, y, -0.022) for x in steps(-0.47, 0.47, 40)], 0.005, 5)


def plate(m, d, front):
    y = 0.448 if front else 0.401
    w, h = (0.463, 0.12) if front else (0.517, 0.146)
    s = 1 if front else -1
    z = 2.18 if front else -1.91
    m.pod('black', (0, y, z - s * 0.015), (w + 0.042, h + 0.029, 0.048), 0.26, 32, 10)
    m.patch(
        'frontplate' if front else 'plate',
        [-w / 2, w / 2],
        [-h / 2, h / 2],
        lambda x, v: (x, y + v, z + s * 0.011),
    )
    for i in (-1, 1):
        m.pod('metal', (i * (w * 0.5 + 0.009), y, z + s * 0.009), (0.009, 0.009, 0.005), 0.85, 10, 4)


def ends(m, f, b, w, fedge, bedge):
    slot = chain(SLOT, mirror(SLOT))
    intake = chain(INTAKE, mirror(INTAKE))
    line = bezier((0.704, 0.859), (0.743, 1.037), (0.848, 1.293), (0.922, TOP - 0.029), 28)
    # Trace the inner arc from the bottom corner to the apex of each lens.
    head_cut = chain([HEAD[0]], HEAD[:36:-1], line)
    hem = chain([(0, 0.63)], SLOT[10:][::-1], head_cut)
    split = chain(mirror(hem), hem, [(q, TOP - 0.029) for q in steps(0.922, -0.922, 56)])
    # Classify metal by a constrained seam. Shared normals along this cut
    # avoid a stripe through the reflection on a stock bonnet.
    xs = sorted(
        set(
            steps(-0.986, 0.986, 50)
            + [
                s * k
                for s in (-1, 1)
                for k in [0.272, 0.286, 0.30, 0.315, 0.335, 0.35, 0.918, 0.96, 0.978, 0.993]
            ]
        )
    )
    ys = sorted(
        set(
            steps(0.178, 1.408, 58)
            + [
                0.19,
                0.22,
                0.26,
                0.33,
                0.355,
                0.365,
                0.41,
                0.49,
                0.536,
                0.552,
                0.565,
                0.62,
                0.68,
                0.73,
                0.79,
                0.87,
                0.96,
                1.09,
                1.23,
                1.36,
            ]
        )
    )
    f.sheet(
        'paint',
        fedge,
        [HEAD, mirror(HEAD), slot, intake],
        xs,
        ys,
        inlay=('hood', split),
        cuts=[[(q, 0.554) for q in steps(-1, 1, 44)]],
    )
    # Scuttle faces the driver. A recessed plastic channel links the
    # windscreen gasket to the two wiper pivots and the fresh air slots.
    m.patch('rubber', steps(-0.922, 0.922, 48), [TOP - 0.028, TOP - 0.014, TOP], lambda q, t: f(q, t, 0.003))
    m.patch(
        'black',
        steps(-0.913, 0.913, 48),
        [0.0, 0.018, 0.035, 0.057],
        lambda q, t: w(q, t * (1 - 0.88 * q**8), 0.0035),
    )
    w.cord('rubber', [(q, 0.053 * (1 - 0.88 * q**8)) for q in steps(-0.913, 0.913, 56)], 0.004, 0.004, 7)
    for i in range(-17, 18):
        q = i * 0.019
        w.cord('rubber', [(q, 0.002), (q, 0.042)], 0.005, 0.0037, 4)
    b.sheet(
        'paint',
        bedge,
        [TAIL_LENS, mirror(TAIL_LENS)],
        xs,
        sorted(
            set(
                steps(0.175, 1.035, 40)
                + [
                    0.234,
                    0.26,
                    0.289,
                    0.324,
                    0.363,
                    0.427,
                    0.506,
                    0.56,
                    0.589,
                    0.61,
                    0.65,
                    0.708,
                    0.759,
                    0.91,
                    0.99,
                ]
            )
        ),
    )
    for s in [-1, 1]:
        headlight(f, s)
        tail_light(b, s)
        parting(f, [(s * u, v) for u, v in line])
        parting(f, [(s * 0.376, 0.556), (s * 0.44, 0.556)])
        parting(f, bezier((s * 0.44, 0.556), (s * 0.61, 0.542), (s * 0.802, 0.553), (s, 0.554), 16))
        parting(f, bezier((s * 0.375, 0.555), (s * 0.36, 0.421), (s * 0.347, 0.352), (s * 0.267, 0.352)))
        parting(f, bezier((s * 0.315, 0.354), (s * 0.557, 0.355), (s * 0.763, 0.355), (s, 0.354), 20))
        parting(
            b,
            chain(
                bezier((s * 0.567, 1.039), (s * 0.571, 0.934), (s * 0.547, 0.771), (s * 0.542, 0.67), 13),
                bezier((s * 0.542, 0.67), (s * 0.539, 0.591), (s * 0.482, 0.591), (s * 0.377, 0.591)),
                [(s * 0.377, 0.591), (0, 0.591)],
            ),
        )
        parting(b, bezier((s * 0.546, 0.692), (s * 0.796, 0.701), (s * 0.86, 0.693), (s, 0.61), 18))
        parting(b, bezier((0, 0.289), (s * 0.58, 0.289), (s * 0.78, 0.288), (s, 0.289), 20))
        f.cord('seam', oval(s * 0.58, 0.454, 0.042, 0.033, 1, 24), 0.002, 0.002, 5, True)
        # Washer nozzles.
        m.pod('rubber', f(s * 0.395, 1.277, 0.003), (0.03, 0.011, 0.019), 0.63, 10, 5)
    grille(m, f, slot, True)
    grille(m, f, intake, False)
    parting(f, [(q, TOP - 0.029) for q in steps(-0.922, 0.922, 56)])
    badge(f, 0, 0.684)
    badge(b, 0, 0.924)
    b.bevel('rubber', oval(0, 0.713, 0.028, 0.027, 1, 20), [(1, 0.003), (0.84, 0.016), (0.01, 0.016)])
    b.bevel('metal', oval(0, 0.713, 0.017, 0.016, 1, 20), [(1, 0.014), (0.8, 0.019), (0.01, 0.019)])
    b.cord('black', [(-0.009, 0.713), (0.009, 0.713)], 0.019, 0.002)
    plate(m, f, True)
    plate(m, b, False)
    return split, xs, ys


def floorpan(m, f, b):
    for d, s in [(f, 1), (b, -1)]:
        row = [
            d(q, FLOOR)
            for q in sorted(steps(-1, 1, 60) + [s * u for s in (-1, 1) for u in [0.918, 0.952, 0.98, 0.992]])
        ]
        m.strip('rubber', row, [(x, FLOOR + 0.004, 1.747 * s) for x, y, z in row])
    m.box('rubber', (0, 0.209, 0), (0.902, 0.082, 3.54))
    m.box('black', (0, 0.208, 0), (1.704, 0.082, 1.891))
    m.box('rubber', (0, 0.40, 1.26), (0.904, 0.431, 1.147))
    m.box('black', (0, 0.282, -1.454), (1.078, 0.219, 0.628))
    m.ring(
        'metal',
        (-0.469, 0.213, -1.78),
        [(0.037, 0.11), (0.038, -0.121), (0.035, -0.139), (0.031, -0.143)],
        22,
    )
    m.ring('black', (-0.469, 0.213, -1.78), [(0.031, -0.143), (0.03, -0.118), (0.001, -0.092)], 22)


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p)
    fedge, bedge = glass(m, p, f, b, w, r, g, flanks)
    bonnet_cut = ends(m, f, b, w, fedge, bedge)
    floorpan(m, f, b)
    from scp10_kits import aero, install

    install(m, p, f, b, r, flanks, wheel_outline, bonnet_cut)
    aero(m, f, b, flanks, wheel_outline)
