"""Oria LX. Four-door saloon, separate boot, long daylight opening and bright lower rails.

Metres before the catalogue's width/length scaling. The original axle centres,
suspension and windscreen remain the datums for the new sheet metal.
"""

from math import cos, hypot, pi, sin

from coupe_kits import aero, aprons, build_wing
from die import bezier, chain, curve, oval, pane, parting, scale
from fastback import bell, jig
from hatch_kits import arch, bonnet_kit, skirt
from hatch_parts import arch_liner, panel_edges, wiper_well
from mesh import mix, ramp, steps
from oria_faces import bonnet, stern

SZ = 1.046
AX, TYRE, ARCH = 1.34, 0.34, 0.402
FLOOR, TOP, DECK = 0.154, 1.42, 1.185
SIDES = (-1, 1)

# Each station gives the height and overhang at the centre and at the wing.
# Put the headlamps on the upright return below the twin bonnet swages.
nose_rows = [
    (0.107, 0.107, 2.045, 0.107, 1.812),
    (FLOOR, FLOOR, 2.135, FLOOR, 1.897),
    (0.18, 0.18, 2.181, 0.18, 1.919),
    (0.216, 0.216, 2.168, 0.216, 1.922),
    (0.33, 0.33, 2.186, 0.33, 1.914),
    (0.465, 0.465, 2.209, 0.465, 1.899),
    (0.515, 0.515, 2.203, 0.515, 1.89),
    (0.565, 0.565, 2.192, 0.565, 1.872),
    (0.653, 0.653, 2.165, 0.653, 1.841),
    (0.731, 0.731, 2.132, 0.731, 1.79),
    (0.763, 0.763, 2.098, 0.768, 1.737),
    (0.802, 0.785, 2.051, 0.798, 1.683),
    (0.908, 0.816, 1.897, 0.843, 1.578),
    (1.04, 0.854, 1.687, 0.869, 1.444),
    (1.229, 0.903, 1.364, 0.899, 1.225),
    (TOP, 0.943, 1.078, 0.913, 1.078),
]
tail_rows = [
    (0.108, 0.108, 2.065, 0.108, 1.951),
    (FLOOR, FLOOR, 2.178, FLOOR, 1.997),
    (0.196, 0.196, 2.231, 0.196, 2.035),
    (0.278, 0.278, 2.256, 0.278, 2.046),
    (0.337, 0.337, 2.264, 0.337, 2.049),
    (0.407, 0.407, 2.272, 0.407, 2.048),
    (0.533, 0.533, 2.287, 0.533, 2.04),
    (0.592, 0.592, 2.281, 0.592, 2.026),
    (0.643, 0.643, 2.245, 0.643, 2.013),
    (0.692, 0.692, 2.231, 0.692, 1.998),
    (0.841, 0.841, 2.219, 0.841, 1.956),
    (0.897, 0.897, 2.212, 0.897, 1.917),
    (0.936, 0.936, 2.185, 0.929, 1.87),
    (0.963, 0.952, 2.139, 0.94, 1.803),
    (1.058, 0.948, 2.006, 0.936, 1.714),
    (1.129, 0.958, 1.784, 0.941, 1.624),
    (DECK, 0.966, 1.548, 0.936, 1.548),
]
nose, tail = curve(nose_rows), curve(tail_rows)
section = curve([
    (0.095, 0.754), (0.141, 0.813), (0.154, 0.854), (0.175, 0.879),
    (0.213, 0.887), (0.247, 0.893), (0.271, 0.884), (0.318, 0.879),
    (0.464, 0.896), (0.629, 0.908), (0.703, 0.912), (0.755, 0.921),
    (0.796, 0.911), (0.853, 0.884), (0.896, 0.844), (0.925, 0.819),
    (1.052, 0.786), (1.229, 0.738), (1.366, 0.693), (1.48, 0.622),
])


def outline(a, extra=0):
    r = ARCH + extra
    return (
        [(a - r / SZ, FLOOR), (a - r / SZ, 0.222)]
        + [(a - r * cos(t) / SZ, TYRE + r * sin(t)) for t in steps(0, pi, 44)]
        + [(a + r / SZ, 0.222), (a + r / SZ, FLOOR)]
    )


def breadth(z, y):
    # A fine rising belt and a second, much softer reflection low on the doors.
    rise = ramp(1.55, -1.75, z)
    u = y - 0.044 * rise * ramp(0.25, 0.74, y) * ramp(1.013, 0.815, y)
    radius = hypot((abs(z) - AX) * SZ, max(0, y - TYRE))
    shoulder = bell((abs(z) - AX) / 0.52) * ramp(0.18, 0.66, y) * ramp(1, 0.745, y)
    x = section(u)[0] + (0.033 if z < 0 else 0.029) * shoulder
    x += 0.043 * bell((radius - 0.422) / 0.116) - 0.007 * bell((radius - 0.398) / 0.031)
    x += 0.0034 * bell((u - 0.752) / 0.026) + 0.008 * bell((u - 0.247) / 0.031)
    x += 0.013 * bell((y - 0.46 - 0.064 * bell((z + 0.16) / 0.99)) / 0.081) * bell(z / 1.25)
    return x - 0.051 * ramp(1.67, 2.083, abs(z))


def front(q, t, flank):
    yc, zc, ye, ze = nose(t)
    u = abs(q)
    x = flank(ze, ye)[0] * q * (1 + (1 - ramp(0.792, TOP, t)) * u**3 * (1 - u))
    y = mix(yc, ye, u * u)
    z = mix(zc, ze, 0.21 * u**2 + 0.36 * u**5 + 0.43 * u**11)
    line = 0.334 + 0.252 * ramp(0.592, TOP, t)
    lift = ramp(0.701, 0.984, t) * ramp(TOP, 1.248, t) * ramp(1, 0.853, u)
    y += lift * (0.026 * bell((u - line) / 0.091) - 0.012 * bell((u - line - 0.097) / 0.087))
    y += 0.018 * lift * bell((u - 0.834) / 0.157)
    z += 0.019 * bell((u - 0.579) / 0.075) * ramp(0.148, 0.239, t) * ramp(0.529, 0.417, t)
    return x, y, z


def rear(q, t, flank):
    yc, zc, ye, ze = tail(t)
    u = abs(q)
    x = flank(-ze, ye)[0] * q * (1 + (1 - ramp(0.866, DECK, t)) * u**3 * (1 - u))
    y = mix(yc, ye, u * u)
    y += 0.011 * bell((u - 0.73) / 0.178) * bell((t - 1.024) / 0.157)
    z = mix(zc, ze, 0.156 * u**2 + 0.288 * u**6 + 0.556 * u**12)
    edge = 0.396 + 0.23 * (t - 0.45)
    z -= 0.079 * ramp(edge, edge - 0.064, u) * ramp(0.327, 0.375, t) * ramp(0.565, 0.527, t)
    return x, y, -z


# Three separate openings per side. The bright outer moulding follows the
# whole greenhouse, leaving the central and rear division bars in black.
DOOR = chain(
    bezier((0.913, 0.914), (0.609, 0.915), (0.168, 0.916), (-0.084, 0.918), 24),
    bezier((-0.084, 0.918), (-0.111, 1.068), (-0.128, 1.247), (-0.129, 1.343), 14),
    bezier((-0.129, 1.343), (0.056, 1.342), (0.238, 1.327), (0.336, 1.292), 12),
    bezier((0.336, 1.292), (0.488, 1.236), (0.729, 1.044), (0.903, 0.947), 18),
    bezier((0.903, 0.947), (0.933, 0.93), (0.94, 0.914), (0.913, 0.914), 5),
)
REAR = chain(
    bezier((-0.176, 0.919), (-0.436, 0.921), (-0.711, 0.925), (-0.951, 0.928), 19),
    bezier((-0.951, 0.928), (-0.896, 1.051), (-0.832, 1.178), (-0.791, 1.291), 13),
    bezier((-0.791, 1.291), (-0.62, 1.333), (-0.398, 1.345), (-0.224, 1.344), 15),
    bezier((-0.224, 1.344), (-0.222, 1.205), (-0.198, 1.059), (-0.176, 0.919), 13),
)
QUARTER = chain(
    bezier((-0.983, 0.928), (-1.085, 0.93), (-1.197, 0.935), (-1.233, 0.943), 8),
    bezier((-1.233, 0.943), (-1.291, 0.952), (-1.303, 0.998), (-1.256, 1.044), 8),
    bezier((-1.256, 1.044), (-1.141, 1.157), (-0.974, 1.244), (-0.824, 1.282), 14),
    bezier((-0.824, 1.282), (-0.863, 1.166), (-0.938, 1.036), (-0.983, 0.928), 12),
)


def handle(d, z, y, driver):
    # A two-piece pull with a finger cup pressed into the door skin.
    bowl = oval(z, y, 0.089, 0.042, 0.86, 32)
    d.bevel('paint', bowl, [(1, 0), (0.943, 0.001), (0.83, -0.009), (0.52, -0.013), (0.004, -0.015)])
    for mat, a, b in [('bright', -0.67, 1.54), ('black', 1.54, 5.613)]:
        def grip(t, v):
            w = 1 - 0.39 * abs(t) ** 4
            return d(z + 0.112 * t, y + 0.017 * w * cos(v) - 0.002 * t,
                     0.032 - 0.024 * t**6 + 0.016 * w * sin(v))

        d.m.patch(mat, steps(a, b, 9), steps(-1, 1, 18), lambda v, t: grip(t, v))
    cap = oval(z - 0.094, y, 0.017, 0.016, 0.55, 16)
    d.bevel('metal', cap, [(1, 0), (1, 0.03), (0.93, 0.034), (0.01, 0.035)])
    if driver:
        d.cord('seam', [(z - 0.094, y - 0.006), (z - 0.094, y + 0.006)], 0.036, 0.0014)


def mirrors(d, s):
    m = d.m
    mount = oval(0.66, 0.881, 0.067, 0.023, 0.58, 24)
    d.bevel('black', mount, [(1, -0.009), (1, 0.012), (0.84, 0.021), (0.01, 0.024)])
    m.parts['black'].grid([
        [(s * (x + 0.024 * u), y + 0.022 * u, z + v * 0.048) for u, v in oval(0, 0, 1, 1, 0.61, 14)]
        for x, y, z in [(0.845, 0.875, 0.666), (0.909, 0.902, 0.652),
                        (0.957, 0.965, 0.612), (0.995, 0.986, 0.592)]
    ], loop=True)

    def at(u, v, h):
        return s * (1.022 + 0.113 * u), 1.006 + 0.066 * v + 0.007 * u, 0.586 + 0.032 * u + h

    ring = oval(0, 0, 1, 1, 0.715, 36)
    for key, profile in [
        ('black', [(0.875, -0.034), (0.897, -0.046), (0.964, -0.042), (1, -0.023),
                   (1, 0.006), (0.916, 0.044), (0.712, 0.066), (0.372, 0.08), (0.003, 0.084)]),
        ('wingglass', [(0.891, -0.036), (0.672, -0.039), (0.37, -0.042), (0.001, -0.043)]),
        ('metal', [(0.977, -0.041), (0.963, -0.044), (0.934, -0.045)]),
    ]:
        m.parts[key].grid([[at(u * k, v * k, h) for u, v in ring] for k, h in profile], loop=True)
    cap = [(0.991, -0.036), (1.015, -0.03), (1.019, 0.003), (0.948, 0.046),
           (0.739, 0.068), (0.411, 0.082), (0.007, 0.087)]
    m.parts['paint'].grid([[at(u * k, v * k, h) for u, v in ring[:19]] for k, h in cap])
    guide = [at(u, -0.106, h) for u, h in [(-0.36, 0.08), (0, 0.085), (0.38, 0.082),
                                          (0.726, 0.067), (0.93, 0.045), (1, 0.011), (1, -0.018)]]
    m.tube('bright', guide, 0.007, 7)
    m.tube('turnL' if s < 0 else 'turnR', [(x + s * 0.002, y, z + 0.004) for x, y, z in guide], 0.005, 6)


def graphics(d):
    d.m.patch('decal__sticker', steps(-0.375, 0.375, 18), steps(0.401, 0.705, 12),
              lambda z, y: d(z, y, 0.005))
    for j in range(2):
        d.m.patch('stripe__accent', steps(-0.924, 0.924, 42), steps(0, 1, 3),
                  lambda z, v, j=j: d(z, 0.295 + 0.031 * j + (0.019 - 0.008 * j) * v
                                      + 0.031 * ramp(0.89, -0.912, z), 0.0036))
        d.m.patch('vinyl__accent', steps(0, 1, 40), steps(0, 1, 4),
                  lambda t, v, j=j: d(0.916 - 1.831 * t,
                                      0.342 + 0.299 * t**2.35 + 0.071 * j
                                      + (0.054 - 0.031 * j) * v * min(1, 6 * t), 0.004))


def windows(d):
    for path, centre, width in [(DOOR, (0.266, 1.09), 24), (REAR, (-0.55, 1.099), 21),
                                (QUARTER, (-1.042, 1.074), 12)]:
        pane(d, path, centre, steps(min(z for z, y in path), max(z for z, y in path), width),
             steps(0.924, 1.343, 12))
    for a, b, low, high, w in [(-0.13, -0.177, 0.917, 1.344, 0.05), (-0.967, -0.808, 0.928, 1.287, 0.019)]:
        def post(v):
            return mix(a, b, v) - 0.008 * sin(pi * v), mix(low, high, v)
        d.m.patch('black', [-1, -0.9, 0.9, 1], steps(0, 1, 15),
                  lambda t, v: d(post(v)[0] + t * w, post(v)[1], 0.004 - 0.004 * t**8))
        if w > 0.04:
            d.cord('seam', [post(v) for v in steps(0, 1, 14)], 0.004, 0.0028)
    frame = chain(
        bezier((0.912, 0.908), (0.195, 0.91), (-1.015, 0.912), (-1.236, 0.937), 46),
        bezier((-1.236, 0.937), (-1.303, 0.946), (-1.308, 1.003), (-1.26, 1.05), 9),
        bezier((-1.26, 1.05), (-0.984, 1.314), (-0.588, 1.357), (-0.17, 1.35), 32),
        bezier((-0.17, 1.35), (0.056, 1.349), (0.237, 1.336), (0.337, 1.3), 14),
        bezier((0.337, 1.3), (0.491, 1.244), (0.729, 1.053), (0.907, 0.953), 18),
        bezier((0.907, 0.953), (0.941, 0.932), (0.95, 0.908), (0.912, 0.908), 7),
    )
    d.cord('black', frame, 0, 0.011, 7, True)
    d.cord('bright', frame, 0.007, 0.0064, 7, True)


def doors(d, s, bounds):
    bottom = chain([bounds[0]], outline(-AX), [(z, FLOOR) for z in steps(-0.927, 0.927, 15)], outline(AX))
    rim = chain(bottom, bounds[1:], bounds[:1])
    sill = chain(
        bezier((-1.111, 0.925), (-1.077, 0.814), (-0.971, 0.743), (-0.921, 0.508), 16),
        bezier((-0.921, 0.508), (-0.893, 0.377), (-0.875, 0.269), (-0.81, 0.266), 9),
        bezier((-0.81, 0.266), (-0.264, 0.267), (0.466, 0.257), (0.672, 0.256), 34),
        bezier((0.672, 0.256), (0.764, 0.255), (0.764, 0.316), (0.779, 0.418), 8),
        bezier((0.779, 0.418), (0.79, 0.501), (0.811, 0.841), (0.758, 0.909), 16),
    )
    division = bezier((-0.135, 0.912), (-0.101, 0.681), (-0.075, 0.539), (-0.097, 0.26), 27)
    fuel = oval(-1.746, 0.759, 0.092, 0.087, 0.474, 32)
    handles = [(0.042, 0.816), (-0.824, 0.833)]
    cups = [oval(z, y, 0.089, 0.042, 0.86, 32) for z, y in handles]
    samples = [point for a in (-AX, AX) for delta in (0.012, 0.043, 0.084) for point in outline(a, delta)]
    # Run complete longitudinal rows through the swage. Transverse grid
    # intersections at different heights produce a saw-tooth specular line.
    samples += [(z, y + 0.044 * ramp(1.55, -1.75, z)) for z in steps(-1.991, 1.827, 100)
                for y in (0.688, 0.714, 0.729, 0.739, 0.748, 0.755, 0.764, 0.779, 0.798, 0.816, 0.834)]
    d.sheet('paint', rim, [DOOR, REAR, QUARTER, *cups] + ([fuel] if s < 0 else []),
            steps(-2.027, 1.878, 76), sorted(steps(0.16, 0.681, 20) + steps(0.888, 1.391, 16)
                                             + [0.18, 0.228, 0.244, 0.249, 0.268]),
            samples, cuts=[sill, division])
    if s < 0:
        d.bevel('seam', fuel, [(1, -0.004), (1, 0.001), (0.946, 0.001), (0.921, -0.007)])
        d.bevel('paint', fuel, [(0.958, -0.004), (0.945, 0.001), (0.917, 0.001)])
        d.sheet('paint', scale(fuel, 0.922), us=steps(-1.84, -1.65, 9), vs=steps(0.674, 0.84, 9), depth=0.001)
    for path in [sill, division, bezier((1.89, 0.515), (1.81, 0.517), (1.738, 0.531), (1.674, 0.561), 9),
                 bezier((-2.015, 0.628), (-1.919, 0.61), (-1.772, 0.594), (-1.624, 0.616), 9)]:
        parting(d, path, 0.0028)
    windows(d)
    for a in (-AX, AX):
        arch_liner(d, s, a, outline, ARCH, SZ, 0.042)
    for z, y in handles:
        handle(d, z, y, s < 0 and z > 0)
    for mat, z, y in [('amber', 1.783, 0.455), ('ruby', -1.894, 0.56)]:
        ring = oval(z, y, 0.066, 0.014, 0.5, 20)
        d.bevel('metal', ring, [(1.04, -0.003), (1, 0.004), (0.8, 0.005)])
        d.bevel(mat, ring, [(0.87, 0.004), (0.76, 0.007), (0.01, 0.008)])
    rail = [(z, 0.228 + 0.012 * ramp(0.875, -0.89, z)) for z in steps(-0.915, 0.908, 42)]
    d.route('black', rail, [(-0.015, 0), (-0.012, 0.005), (0.012, 0.005), (0.015, 0)])
    d.route('bright', rail, [(-0.009, 0.005), (-0.006, 0.008), (0.006, 0.008), (0.009, 0.005)])
    mirrors(d, s)
    graphics(d)


def greenhouse(m, f, b, w, r, g, flanks):
    rect, t, frows, brows, xs = panel_edges(f, b, w, r, g, flanks, doors, FLOOR, nose_rows, tail_rows)
    for d, ring in [(w, oval(0, 0.493, 0.943, 0.477, 0.249, 80)), (g, oval(0, 0.503, 0.879, 0.463, 0.31, 76))]:
        d.sheet('paint', rect(t), [ring], steps(-0.983, 0.983, 36), steps(0.021, 0.987, 13))
        pane(d, ring, (0, 0.5), steps(-0.939, 0.939, 28), steps(0.031, 0.969, 14), False)
    r.sheet('paint', rect(t), us=xs[1:-1:2], vs=t[1:-1:2],
            inlay=('roof', oval(0, 0.5, 0.889, 0.498, 0.14, 80)))
    for s in SIDES:
        r.cord('rubber', [(s * 0.892, v) for v in t], 0.001, 0.003)
        m.patch('stripe__accent', steps(0.101, 0.164, 3), steps(0, 1, 18),
                lambda x, u, s=s: r(s * x / 0.694, u, 0.003))
    wiper_well(m, f, w, TOP)
    # Ceramic upper band, brake repeater, heated backlight and a swept aerial.
    bar = oval(0, 0.906, 0.236, 0.051, 0.43, 40)
    g.bevel('black', bar, [(1, -0.022), (0.976, 0.002), (0.704, 0.005), (0.01, 0.005)])
    g.bevel('lens', bar, [(0.947, 0.001), (0.88, 0.006), (0.384, 0.006), (0.01, 0.006)])
    g.cord('tail', [(u, 0.906) for u in steps(-0.193, 0.193, 14)], 0.007, 0.007, 7)
    for v in steps(0.163, 0.818, 10):
        g.cord('metal', [(u, v) for u in steps(-0.739, 0.739, 16)], -0.0012, 0.00075, 4)
    fin = oval(0, 0, 1, 1, 0.864, 20)
    m.parts['paint'].grid([
        [r(u * width, loc + length * v, h) for u, v in fin]
        for width, loc, length, h in [(0.062, 0.21, 0.092, -0.005), (0.061, 0.21, 0.092, 0.006),
                                      (0.047, 0.21, 0.087, 0.014), (0.034, 0.191, 0.065, 0.037),
                                      (0.021, 0.161, 0.039, 0.068), (0.012, 0.143, 0.024, 0.079),
                                      (0.002, 0.141, 0.003, 0.08)]
    ], loop=True)
    return rect(frows), rect(brows), xs


def underbody(m, f, b, flanks, xs):
    m.box('rubber', (0, 0.179, 0), (0.86, 0.07, 3.869))
    m.box('black', (0, 0.19, 0), (1.721, 0.082, 1.905))
    m.box('black', (0, 0.381, 1.423), (0.855, 0.441, 1.058))
    # Close off the engine bay and boot behind the two cabin bulkheads.
    m.box('black', (0, 0.371, -1.607), (1.089, 0.392, 0.646))
    for d, s in [(f, 1), (b, -1)]:
        row = [d(q, FLOOR) for q in xs]
        m.strip('rubber', row, [(x, FLOOR + 0.002, s * 1.739) for x, y, z in row])
        aprons(m, d, s, FLOOR, -0.07, (0.671, 0.132, 0.189))
    for d, s in zip(flanks, SIDES):
        for a in (-AX, AX):
            arch(m, d, s, a, outline, ARCH)
        skirt(m, d, s, FLOOR)


def build(p, m):
    f, b, w, r, g, flanks = jig(m, p, breadth, front, rear, front_roll=0.15)
    fedge, bedge, xs = greenhouse(m, f, b, w, r, g, flanks)
    cut = bonnet(m, f, fedge, nose_rows)
    stern(m, b, bedge, tail_rows)
    underbody(m, f, b, flanks, xs)
    bonnet_kit(m, f, cut, tall=True)
    for k, spec in enumerate([
        (0.896, 0.216, 1.219, 0.072, 0.164, 'carbon'),
        (0.823, 0.182, 1.113, 0.061, 0.156, 'carbon'),
        (0.777, 0.127, 1.024, 0.051, 0.244, 'paint'),
        (0.801, 0.194, 1.088, 0.099, 0.195, 'paint'),
        (0.885, 0.22, 1.15, 0.054, 0.204, 'carbon'),
        (0.942, 0.249, 1.261, 0.068, 0.21, 'carbon'),
        (0.782, 0.156, 1.068, 0.089, 0.21, 'paint'),
        (0.961, 0.283, 1.316, 0.065, 0.216, 'carbon'),
    ], 1):
        build_wing(m, b, k, *spec, base=-2.146, foot_z=-2.006)
    aero(m, f, b, outline, -0.07)
