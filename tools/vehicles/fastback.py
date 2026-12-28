"""Shared screen, rail and glass edges for the fitted coupes.

Keep the moving wiper equation in windscreen.ts and the A-pillar on the
same surface. Each body builder supplies its own section and bumper dies.
"""

from math import exp, pi, sin

from die import Die, rolled_sheet, scale
from mesh import mix, ramp, steps

SIDES = (-1, 1)


def bell(x):
    return exp(-x * x)


def jig(m, p, breadth, front, rear, front_roll=0.22):
    def screen(q, v):
        # Identical to the moving wiper surface in windscreen.ts.
        z = mix(p.screen, p.crown, v)
        w = mix(0.81 + 0.016 * bell(z + 0.55), p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * sin(pi * v)
        return w * q, y + (1 - q * q) * mix(0.03, 0.045, v), z + 0.012 * (1 - q * q) * sin(pi * v)

    def roof(q, v):
        y = p.height - 0.036 - p.front_drop * v**3 - p.rear_drop * (1 - v) ** 3
        return q * p.roof_width, y + 0.045 * (1 - q * q), mix(p.sail, p.crown, v)

    def fastback(q, v):
        z = mix(p.back, p.sail, v)
        w = mix(0.802, p.roof_width, v) + 0.014 * sin(pi * v)
        y = mix(p.boot, roof(1, 0)[1], v) + 0.022 * sin(pi * v)
        return q * w, y + (1 - q * q) * mix(0.03, 0.045, v), z - 0.016 * (1 - q * q) * sin(pi * v)

    def flank(z, y):
        v = (z - p.sail) / (p.crown - p.sail)
        if v >= 1:
            target, h, end = screen(1, max(0, (p.screen - z) / (p.screen - p.crown)))
        elif v < 0:
            target, h, end = fastback(1, max(0, (z - p.back) / (p.sail - p.back)))
        else:
            target, h, end = roof(1, v)
        x = breadth(z, y)
        # Keep the low cowl of the mid-engine car from pulling the outer
        # wheel lip inboard. Blend the shoulder just below the screen.
        depth = mix(0.22, front_roll, ramp(p.crown, p.screen - 0.18, z))
        x += (target - breadth(end, h)) * ramp(h - depth, h, y) * (1 - ramp(0, 0.485, abs(end - z)))
        return x, y, z

    smooth = rolled_sheet(flank)
    return (
        Die(m, smooth(lambda q, t: front(q, t, flank))),
        Die(m, smooth(lambda q, t: rear(q, t, flank)), -1),
        Die(m, smooth(screen)),
        Die(m, smooth(roof), -1),
        Die(m, smooth(fastback), -1),
        [Die(m, lambda z, y, s=s: (s * flank(z, y)[0], y, z), -s) for s in SIDES],
    )


def intake(d, ring, c, depth):
    # Pull the aperture along the direction of flow. A normal offset at
    # the splitter would fold the grille through the lower painted lip.
    def throat(u, t, h):
        x, y, z = d(u, t)
        return x, y, z - h

    def rim(key, rows):
        d.m.parts[key].grid([[throat(u, t, h) for u, t in scale(ring, k, c)] for k, h in rows], loop=True)

    rim('paint', [(1, 0), (0.978, 0.003), (0.947, 0.014), (0.933, depth * 0.67)])
    rim('black', [(0.958, 0.015), (0.946, 0.009), (0.912, 0.012), (0.869, depth)])
    back = Die(d.m, lambda u, t: throat(u, t, depth))
    back.sheet(
        'vent',
        scale(ring, 0.869, c),
        us=steps(c[0] - 0.61, c[0] + 0.61, 36),
        vs=steps(c[1] - 0.168, c[1] + 0.168, 12),
    )
