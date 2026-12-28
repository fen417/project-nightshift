"""Fitted-panel hardware. All dimensions are in metres in the local car frame."""

from functools import lru_cache
from math import cos, pi, sin

from die import Die, chain, oval, parting, scale
from mesh import steps


def arch_liner(d, s, a, outline, radius, length_scale, relief=0.0, hem=0.018):
    m = d.m
    lip = [d(z, y) for z, y in outline(a)]
    inset = [(x - s * hem, y, z) for x, y, z in lip]
    m.parts['paint'].grid(
        [
            [d(z, y, -0.002) for z, y in outline(a, 0.024)],
            [d(z, y, 0.0035) for z, y in outline(a, 0.009)],
            lip,
            inset,
        ]
    )
    bore = 0.436 if a > 0 else 0.553
    # The inside shoulder of a wide, steered tyre sweeps higher than the
    # stationary tread when lowered. Vault only the inner liner, keeping the
    # exposed lip, both ends and the outside panel exactly where they were.
    axle_y = max(y for _, y, _ in lip) - radius
    vault = [(y + relief * max(0, (y - axle_y) / radius), z) for _, y, z in lip]
    deep = [(s * bore, y, z) for y, z in vault]
    m.parts['rubber'].grid([inset, [(s * 0.855, y + 0.007, z) for y, z in vault], deep])
    m.strip('black', deep, [(s * bore, 0.192, a)] * len(deep))
    m.box('black', (s * (bore - 0.021), 0.406, a), (0.041, 0.47, 0.675))
    for dz in [-radius / length_scale, radius / length_scale]:
        m.box('rubber', (s * 0.702, 0.184, a + dz), (0.321, 0.036, 0.018))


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


def panel_edges(f, b, w, r, g, flanks, doors, floor, nose_rows, tail_rows):
    """Side panels and end caps share every point along their common edge."""
    xs = sorted(steps(-1, 1, 62) + [s * u for s in [-1, 1] for u in [0.922, 0.955, 0.982, 0.991]])
    t = steps(0, 1, 32)

    def rows(sections):
        return sorted(set(steps(floor, sections[-1][0], 60) + [x[0] for x in sections[1:]]))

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
    return rect, t, frows, brows, xs


def axial(d, sign=1):
    """Build a lamp recess along the sightline, avoiding pinched corners
    where the surface normal turns into the outside edge of the bumper."""

    def at(u, t, h=0):
        x, y, z = d(sign * u, t)
        return x, y + (0.345 * h if d.side > 0 else 0), z + d.side * h

    def rim(key, ring, rows, c=None):
        d.m.parts[key].grid([[at(x, v, h) for x, v in scale(ring, k, c)] for k, h in rows], loop=True)

    return at, rim


def pocket(d, s, ring, c, xs, ys):
    at, rim = axial(d, s)
    rim('paint', ring, [(1.013, -0.005), (1, 0), (0.976, -0.014)], c)
    rim('black', ring, [(1, -0.014), (0.99, 0.002), (0.95, 0.003), (0.923, -0.047)], c)
    inner = scale(ring, 0.962, c)
    for key, h in [('black', -0.041), ('opticglass', 0.004)]:
        Die(d.m, lambda u, t, at=at, h=h: at(u, t, h), s * d.side).sheet(key, inner, us=xs, vs=ys)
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


def reflectors(f, s, bowls):
    m = f.m
    point, dish = circular_optics(f, s)
    # Two differently sized bowls in one continuous chrome mask.
    for i, (u, t, rx, ry) in enumerate(bowls):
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


def plate(m, front, y, w, h, z):
    s = 1 if front else -1
    m.pod('black', (0, y, z - s * 0.015), (w + 0.045, h + 0.025, 0.056), 0.246, 32, 10)
    m.patch(
        'frontplate' if front else 'plate',
        [-w / 2, w / 2],
        [-h / 2, h / 2],
        lambda x, t: (x, y + t, z + s * 0.014),
    )
    for a in (-1, 1):
        m.pod('metal', (a * (w / 2 + 0.009), y, z + s * 0.011), (0.01, 0.01, 0.005), 0.97, 10, 4)


def wiper_well(m, f, w, top):
    # Perforated wiper well and the flexible seal at the base of the glass.
    m.patch('rubber', steps(-0.922, 0.922, 48), [top - 0.028, top - 0.014, top], lambda q, t: f(q, t, 0.003))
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
    parting(f, [(q, top - 0.029) for q in steps(-0.922, 0.922, 56)])
