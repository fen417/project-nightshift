"""Trimmed parametric panels for the compact hatch.

Coordinates on each die are shared by the skin, aperture, glass and trim.
The constraint loops survive triangulation. Normals are derivatives of the
die, independent of the triangles where the openings meet the regular grid.
"""

from bisect import bisect_right
from math import cos, hypot, pi, sin

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from mesh import lerp, signed_cube, steps

TAU = 2 * pi


def curve(rows):
    """C1 section evaluator. Slope limits keep tight folds between the stations."""
    times = [r[0] for r in rows]
    pts = [r[1:] for r in rows]
    dif = [
        tuple((j - i) / (b - a) for i, j in zip(u, v)) for a, b, u, v in zip(times, times[1:], pts, pts[1:])
    ]
    slopes = [dif[0]]
    for a, b in zip(dif, dif[1:]):
        slopes.append(tuple(2 * i * j / (i + j) if i * j > 0 else 0.0 for i, j in zip(a, b)))
    slopes.append(dif[-1])

    def get(x):
        k = min(len(times) - 2, max(0, bisect_right(times, x) - 1))
        h = times[k + 1] - times[k]
        t = (x - times[k]) / h
        w = t * t * (3 - 2 * t)
        a, b = t * (1 - t) ** 2 * h, t * t * (t - 1) * h
        return tuple(
            p + (q - p) * w + a * m + b * n
            for p, q, m, n in zip(pts[k], pts[k + 1], slopes[k], slopes[k + 1])
        )

    return get


def bezier(a, b, c, d, n=10):
    return [
        tuple(
            x * (1 - t) ** 3 + 3 * y * t * (1 - t) ** 2 + 3 * z * t * t * (1 - t) + w * t**3
            for x, y, z, w in zip(a, b, c, d)
        )
        for t in steps(0, 1, n)
    ]


def chain(*curves):
    out = []
    for line in curves:
        for v in line:
            if not out or hypot(*(a - b for a, b in zip(out[-1], v))) > 1e-6:
                out.append(v)
    if len(out) > 1 and hypot(*(a - b for a, b in zip(out[0], out[-1]))) < 1e-6:
        out.pop()
    return out


def oval(x, y, w, h, power=0.85, n=40):
    return [
        (x + w * signed_cube(cos(t), power), y + h * signed_cube(sin(t), power))
        for t in steps(0, TAU, n)[:-1]
    ]


def scale(ring, k, center=None):
    c = center or tuple(sum(v) / len(ring) for v in zip(*ring))
    return [lerp(c, p, k) for p in ring]


def mirror(ring):
    return [(-u, v) for u, v in reversed(ring)]


def normal(fn, u, v):
    d = 0.00012
    a = Vector(fn(u + d, v)) - Vector(fn(u - d, v))
    b = Vector(fn(u, v + d)) - Vector(fn(u, v - d))
    return a.cross(b).normalized()


class Die:
    def __init__(self, m, fn, side=1):
        self.m = m
        self.fn = fn
        self.side = side

    def __call__(self, u, v, h=0.0):
        p = self.fn(u, v)
        if not h:
            return p
        return tuple(Vector(p) + normal(self.fn, u, v) * (h * self.side))

    def sheet(self, key, rim, holes=(), us=(), vs=(), extra=(), depth=0, inlay=None, cuts=()):
        """Crop in the plane of the die, then evaluate the smooth stamped form."""
        points = []
        faces = []
        for ring in [rim, *holes]:
            area = sum(x * t - y * s for (x, y), (s, t) in zip(ring, ring[1:] + ring[:1]))
            inds = list(range(len(points), len(points) + len(ring)))
            faces.append(inds if area > 0 else inds[::-1])
            points.extend(ring)
        edges = []
        for track in cuts:
            i = len(points)
            points.extend(track)
            edges.extend((j, j + 1) for j in range(i, len(points) - 1))
        if inlay:
            key2, path = inlay
            faces.append(list(range(len(points), len(points) + len(path))))
            points.extend(path)
        points.extend((u, v) for u in us for v in vs)
        points.extend(extra)
        verts, _, tris, _, _, sources = delaunay_2d_cdt(
            [Vector(p) for p in points], edges, faces, 1, 0.000005, True
        )
        shared = {}
        for tri, src in zip(tris, sources):
            inner = inlay and len(src) == 2 and 0 in src and len(faces) - 1 in src
            if not inner and (len(src) != 1 or src[0] != 0):
                continue
            mat = key2 if inner else key
            part = self.m.parts[mat]
            idx = shared.setdefault(mat, {})
            corners = []
            for j in tri:
                if j not in idx:
                    u, v = verts[j]
                    i = idx[j] = len(part.points)
                    part.points.append(self(u, v, depth))
                    part.hints[i] = normal(self.fn, u, v)
                corners.append(idx[j])
            part.faces.append(tuple(corners[:: self.side]))

    def bevel(self, key, ring, profile, center=None):
        self.m.parts[key].grid(
            [[self(u, v, h) for u, v in scale(ring, k, center)] for k, h in profile], loop=True
        )

    def cord(self, key, path, h, r, n=5, closed=False):
        pts = [self(x, y, h) for x, y in path]
        self.m.tube(key, pts + pts[:1] if closed else pts, r, n)

    def route(self, key, track, profile):
        """A pressed reveal of constant width through a sequence of bends."""
        rows = []
        for i, (u, v) in enumerate(track):
            a, b = track[max(0, i - 1)], track[min(len(track) - 1, i + 1)]
            dx, dy = b[0] - a[0], b[1] - a[1]
            k = 1 / max(0.00001, hypot(dx, dy))
            rows.append([self(u - dy * k * w, v + dx * k * w, h) for w, h in profile])
        self.m.parts[key].grid(rows)
