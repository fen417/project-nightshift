"""NIGHTSHIFT original display interiors. Run Blender 5.3 -b -t 6 -P tools/scenery/shop_interiors.py.
Cycles lights, prop meshes and shelves are offline only. FFmpeg packs opaque WebP.
Slot 15 is reserved for the live market fruit stand in shopWindows.ts.
"""
import bpy
import random
import math
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'assets/materials/shop-interiors.webp'
rooms = ['coffee', 'books', 'garage', 'records', 'bakery', 'gifts', 'noodles', 'tailor',
         'cinema', 'grocer', 'industrial', 'plants', 'hotel', 'lighting', 'trattoria']


def build(i, name, path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 768, 288
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(path)
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    camera = bpy.data.cameras.new('Shop')
    camera.lens = 29
    obj = bpy.data.objects.new('Camera', camera)
    scene.collection.objects.link(obj)
    scene.camera = obj
    obj.location = (0, -6.6, 1.68)
    obj.rotation_euler.x = math.pi / 2
    rng = random.Random(4700 + i)
    rnd, pick = rng.uniform, rng.choice
    dark, brass, ivory, oak = '151c23', 'c59152', 'fae8ba', '925638'
    accent = ['29484a', '8e4733', '126178', '934d66', '965331', '266566', 'be3526', '58657a',
              '982039', '387054', '5c7284', '357255', '72472d', '243344', '694124'][i]
    light = ['ffbb72', 'ffce98', '92dcff', 'ffa0ad', 'ffb755', 'a9f6ed', 'ff8e58', 'd0daff',
             'ffc16e', 'ffe7ac', '97c8ff', 'dfffae', 'ffcb80', 'fff3da', 'ffbf67'][i]
    palette = [dark, oak, ivory, 'a33225', '425865', accent, 'd39854', 'b7b995', '394e35']
    verts, faces, indices, mats = [], [], [], {}

    def rgb(c):
        return tuple((int(c[j:j+2], 16) / 255) ** 2.2 for j in (0, 2, 4))

    def material(c):
        if c not in mats:
            m = bpy.data.materials.new(c)
            m.use_nodes = True
            bs = m.node_tree.nodes.get('Principled BSDF')
            bs.inputs['Base Color'].default_value = (*rgb(c.lstrip('#')), 1)
            bs.inputs['Roughness'].default_value = .3 if c in (brass, dark) else .63
            if c == brass:
                bs.inputs['Metallic'].default_value = .74
            if c.startswith('#'):
                bs.inputs['Emission Color'].default_value = (*rgb(c[1:]), 1)
                bs.inputs['Emission Strength'].default_value = 6
            mats[c] = (len(mats), m)
        return mats[c][0]

    def face(ids, c):
        faces.append(ids)
        indices.append(material(c))

    def solid(x, y, z, w, d, h, c, sides=4, taper=1):
        k = len(verts)
        for j, size in enumerate((1, taper)):
            for t in range(sides):
                a = 2 * math.pi * (t + .5) / sides
                r = size * (.70710678 if sides == 4 else .5)
                verts.append((x + r*w*math.cos(a), y + r*d*math.sin(a), z + (j-.5)*h))
        face(tuple(reversed(range(k, k+sides))), c)
        face(tuple(range(k+sides, k+2*sides)), c)
        for t in range(sides):
            a, b = k+t, k+(t+1)%sides
            face((a, b, b+sides, a+sides), c)

    def lamp(x, y, z, power, size, c=light):
        data = bpy.data.lights.new('Fixture', 'AREA')
        data.energy, data.size, data.color = power, size, rgb(c)
        emitter = bpy.data.objects.new('Fixture', data)
        scene.collection.objects.link(emitter)
        emitter.location = (x, y, z)

    solid(0, 1.86, 1.75, 12, .16, 3.8, accent)
    solid(0, -.4, -.1, 12, 6, .2, dark)
    solid(0, -.4, 3.57, 12, 6, .16, dark)
    for side in (-1, 1):
        solid(side*4.45, -.4, 1.75, .17, 6, 3.8, oak)
    for j in range(41):
        solid((j-20)*.22, 1.74, 1.75, .046, .08, 3.5, dark if i % 2 else oak)
    for x in (-3, 0, 3):
        lamp(x, .52, 3.36, 112, 1.25)
        solid(x, .41, 3.43, 2.69, .09, .045, '#'+light)
    lamp(0, -2.1, 3.15, 96, 3.6, 'afccff')
    for j in range(-2, 3):
        x = j*1.68
        solid(x, 1.6, 1.6, 1.53, .15, 3.09, dark if j%2 else accent)
        solid(x, 1.51, 3.03, 1.56, .41, .084, brass)
        for s in (-1, 1):
            solid(x+.78*s, 1.45, 1.65, .064, .31, 2.91, oak)
        if name == 'lighting':
            for n in range(3):
                xx = x + (n-1)*.47
                drop = rnd(.5,2)
                solid(xx, .91, 3.42-drop/2, .015, .015, drop, brass)
                solid(xx, .91, 3.42-drop, .39, .39, .31, pick([accent,brass,ivory]), 16, .28)
                solid(xx, .91, 3.23-drop, .25, .25, .11, '#'+pick([light,'ffd461','aadbff']), 16)
            continue
        if name == 'hotel' and j:
            for n in range(7):
                xx = x + (n-3)*.19
                length = rnd(.41,1.9)
                solid(xx, .83, 3.53-length/2, .019, .019, length, brass)
                solid(xx, .83, 3.50-length, .068, .068, .44, '#ffd593', 8)
            solid(x, .75, .35, 1.25, .61, .59, oak)
            solid(x, .71, .67, 1.3, .66, .07, ivory)
            continue
        if name == 'cinema' and j%2:
            for n in range(11):
                solid(x+(n-5)*.14, 1.47, 1.6, .11, .12, 2.8, accent, 10)
            continue
        if name in ('cinema', 'hotel') or (not j and name in ('coffee', 'noodles', 'bakery', 'trattoria')):
            solid(x, 1.36, 1.92, 1.31, .18, 1.66, brass)
            solid(x, 1.24, 1.92, 1.25, .08, 1.59, accent if name == 'hotel' else dark)
            if name == 'hotel':
                for n in range(7):
                    solid(x+(n-3)*.13, 1.17, 1.91, .039, .03, 1.23-abs(n-3)*.3, '#ffba60')
            else:
                solid(x, 1.18, 2.43, .72, .04, .1, '#'+light)
                for n in range(7):
                    solid(x-.14, 1.18, 2.18-n*.13, rnd(.38,.77), .04, .028, ivory)
                    solid(x+.4, 1.18, 2.18-n*.13, .11, .04, .038, brass)
                if name == 'cinema':
                    solid(x, .95, 1.01, 1.55, .62, .12, brass)
                    solid(x-.46, .9, 1.23, .41, .21, .32, dark)
            continue
        if name == 'tailor':
            solid(x, 1.13, 2.56, 1.54, .06, .06, brass)
            for n in range(7):
                xx = x+(n-3)*.19
                solid(xx, 1.13, 2.39, .023, .04, .34, brass)
                solid(xx, 1.1, 1.73, .17, .66, rnd(.96,1.3), pick(palette), 8, .65)
            continue
        for n in range(4):
            z = .71+n*.56
            solid(x, 1.33, z, 1.49, .49, .066, oak)
            if n%2 == 1:
                solid(x, 1.18, z+.5, 1.38, .05, .02, '#'+light)
            units = 19 if name == 'books' else 4 if name in ('plants','records','garage','industrial') else 8
            for m in range(units):
                xx = x+((m+.5)/units-.5)*1.42
                h, c = rnd(.16,.41), pick(palette)
                if name == 'plants':
                    solid(xx, 1.31, z+.124, .17, .17, .18, c, 9, 1.22)
                    for _ in range(7):
                        solid(xx+rnd(-.09,.09), 1.28+rnd(-.1,.1), z+.295, .096, .08, rnd(.15,.36), pick(['43722f','80b638','b0bf4d']), 6, .11)
                elif name in ('trattoria','coffee','noodles','grocer'):
                    solid(xx, 1.28, z+.16, .12, .12, .25, c, 10)
                    solid(xx, 1.28, z+.31, .11, .11, .1, c, 10, .39)
                    solid(xx, 1.28, z+.15, .123, .123, .086, ivory, 10)
                elif name == 'bakery':
                    solid(xx, 1.25, z+.123, .17, .33, .18, pick([oak,brass,'e68826']), 10, .6)
                else:
                    w = 1.29/units
                    solid(xx, 1.29, z+.034+h/2, w, .26, h, c)
                    solid(xx, 1.15, z+h*.7, w*.81, .02, .028, pick(palette))
    if name not in ('garage','industrial','plants','tailor'):
        solid(0, -.57, .52, 7.56, .76, .95, accent)
        solid(0, -.59, 1.04, 7.74, .92, .09, dark)
        solid(0, -.99, .93, 7.48, .04, .027, '#'+light)
        for j in range(-20,21):
            solid(j*.18, -.98, .42, .048, .064, .81, oak)
        for x in (-2.91, -1.45, 0, 1.45, 2.91):
            if name not in ('hotel', 'lighting'):
                solid(x, -.68, 1.19, .19, .19, .21, ivory, 12, 1.3)
            length = rnd(.57,1.27) if name in ('lighting','hotel') else .82
            solid(x, -.85, 3.5-length/2, .025, .025, length, dark)
            solid(x, -.85, 3.5-length, .53, .53, .28, brass if i%2 else dark, 24, .33)
            solid(x, -.85, 3.31-length, .27, .27, .14, '#'+light, 16)
            lamp(x, -.85, 3.19-length, 29, .28)
    mesh = bpy.data.meshes.new('Display')
    mesh.from_pydata(verts, [], faces)
    for _, mat in mats.values():
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index', indices)
    scene.collection.objects.link(bpy.data.objects.new(name, mesh))
    bpy.ops.render.render(write_still=True)


with tempfile.TemporaryDirectory() as temp:
    for idx, room in enumerate(rooms):
        build(idx, room, Path(temp) / f'{idx:02}.png')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(Path(temp) / '%02d.png'),
                    '-vf', 'scale=512:128:flags=lanczos,tile=4x4', '-frames:v', '1', '-c:v', 'libwebp',
                    '-quality', '94', str(OUTPUT)], check=True)
