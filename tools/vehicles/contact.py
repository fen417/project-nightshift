"""Short-range occlusion for the shaded edges of the compact hatch.

Bake at model generation only. A stock panel cannot receive the shadow of
an unselected spoiler. Each accessory sees the stock car and its own parts.
The runtime multiplies the existing vertex colour during mesh assembly.
"""

from math import cos, pi, sin, sqrt

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SKIP = {'tint', 'opticglass', 'wingglass', 'lamp', 'reverse', 'turnL', 'turnR', 'tail', 'plate', 'frontplate'}
RECEIVERS = {'paint', 'roof', 'hood', 'metal', 'bright', 'opal', 'ruby', 'accent', 'carbon', 'lattice'}
# A low-discrepancy disk mapped to the cosine-weighted hemisphere.
SAMPLES = 32
RADIUS = 0.122
DIRECTIONS = tuple(
    (
        sqrt((i + 0.5) / SAMPLES) * cos(i * pi * (3 - sqrt(5))),
        sqrt((i + 0.5) / SAMPLES) * sin(i * pi * (3 - sqrt(5))),
        sqrt(1 - (i + 0.5) / SAMPLES),
    )
    for i in range(SAMPLES)
)


def scene(parts):
    pts, faces = [], []
    for _, mesh, coords in parts:
        start = len(pts)
        pts.extend(coords)
        faces.extend(tuple(start + i for i in face.vertices) for face in mesh.polygons)
    return BVHTree.FromPolygons(pts, faces)


def shadow(point, n, trees):
    # Source trim is double-sided. A thin flange must use the side facing
    # free space, independently of which way the modelling loop was wound.
    t = n.orthogonal().normalized()
    b = n.cross(t)
    best = SAMPLES
    for sign in [1, -1]:
        axis = n * sign
        start = point + axis * 0.0018
        value = 0.0
        for x, y, z in DIRECTIONS:
            ray = t * x + b * y + axis * z
            length = RADIUS
            for tree in trees:
                hit = tree.ray_cast(start, ray, length)[3]
                if hit is not None:
                    length = hit
            value += (1 - length / RADIUS) ** 2
            if value >= best:
                break
        best = min(value, best)
        if best < 0.1:
            break
    return best / SAMPLES


def bake(width, length):
    groups = {}
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        group, _, kind = obj.name.rpartition('__')
        if group.startswith(('decal', 'vinyl', 'stripe', 'bands', 'slideVinyl', 'slideStripe')) or kind in SKIP:
            continue
        mesh = obj.data
        points = [Vector((v.co.x * width, v.co.y * length, v.co.z)) for v in mesh.vertices]
        groups.setdefault(group, []).append((kind, mesh, points))
    base = scene(groups[''])
    bare = scene([p for p in groups[''] if p[0] != 'hood'])
    for name, parts in groups.items():
        # Cut-out panels replace the factory hood. Never shadow a replacement
        # with the otherwise coincident factory part.
        chassis = bare if name.startswith('hood') else base
        trees = (chassis, scene(parts)) if name else (base,)
        for kind, mesh, pts in parts:
            if kind not in RECEIVERS:
                continue
            samples = []
            for v, p in zip(mesh.vertices, pts):
                a, b, c = v.normal
                n = Vector((a / width, b / length, c)).normalized()
                samples.append(shadow(p, n, trees) if n.length_squared > 0.95 else 0.0)
            # Interpolate locally only. Never bleed across a grille opening
            # or transfer a shadow from one side of a panel gap to the other.
            weight = [1.0] * len(pts)
            smooth = samples.copy()
            for edge in mesh.edges:
                i, j = edge.vertices
                w = 0.41 * max(0, 1 - (pts[i] - pts[j]).length / 0.064)
                smooth[i] += samples[j] * w
                smooth[j] += samples[i] * w
                weight[i] += w
                weight[j] += w
            values = [1.0 - 0.60 * min(1, max(0, v / w - 0.008) * 1.3) for v, w in zip(smooth, weight)]
            contact = mesh.attributes.new(name='_CONTACT', type='FLOAT', domain='POINT')
            contact.data.foreach_set('value', values)
