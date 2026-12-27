"""Small surface construction kit for NIGHTSHIFT's editable Blender source models.

Measurements in metres, +Z along the bonnet, +Y up. Conversion into Blender space
is done once in build(). The Y-up GLB exporter performs the inverse operation.
"""
from collections import defaultdict
from math import cos, sin, pi
from mathutils import Vector
import bpy


def mix(a, b, t):
    return a + (b - a) * t


def lerp(a, b, t):
    return tuple(mix(x, y, t) for x, y in zip(a, b))


def ramp(a, b, x):
    t = max(0., min(1., (x - a) / (b - a)))
    return t*t*(3-2*t)


def steps(a, b, n):
    return [mix(a, b, i/n) for i in range(n+1)]


def ellipse(a):
    return cos(a), sin(a)


def signed_cube(x, exponent=.45):
    return abs(x)**exponent * (-1 if x < 0 else 1)


class Part:
    def __init__(self):
        self.points = []
        self.faces = []
        self.flat = set()
        self.hints = {}

    def grid(self, rows, flat=False, loop=False):
        ni, nj = len(rows), len(rows[0])
        start = len(self.points)
        for row in rows:
            assert len(row) == nj
            self.points.extend(row)
        for i in range(ni-1):
            for j in range(nj if loop else nj-1):
                a = start + i*nj+j
                b = start + i*nj+(j+1) % nj
                if flat:
                    self.flat.add(len(self.faces))
                self.faces.append((a, b, b+nj, a+nj))

    def build(self, name, tint):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x,-z,y) for x,y,z in self.points], [], self.faces)
        for poly in mesh.polygons:
            poly.use_smooth = poly.index not in self.flat
        mesh.validate()
        mesh.update()
        if self.hints:
            # A cut produces small irregular polygons. Retain the analytical
            # smooth outer-sheet normals independently of their tessellation;
            # recesses, trim and other corners still use authored face normals.
            normals=[]
            for loop,corner in zip(mesh.loops,mesh.corner_normals):
                hint=self.hints.get(loop.vertex_index)
                if hint is None:
                    normals.append((0.,0.,0.))
                    continue
                x,y,z=hint
                n=Vector((x,-z,y))
                if n.dot(corner.vector)<0:n=-n
                normals.append(tuple(n))
            mesh.normals_split_custom_set(normals)
        # Parts keep independent mesh names. A skirt and a door painted in
        # the same finish can share one material in the exported GLB.
        finish = name.split('__')[-1]
        mat = bpy.data.materials.get(finish)
        if mat is None:
            mat = bpy.data.materials.new(finish)
            mat.diffuse_color = (*tint,1.)
            mat.metallic = .66 if finish in {'metal','paint','hood','roof','mirror'} else .23
            mat.roughness = .2 if finish != 'black' else .62
            if mat.node_tree:
                shader=mat.node_tree.nodes.get('Principled BSDF')
                if shader:
                    shader.inputs['Base Color'].default_value=mat.diffuse_color
                    shader.inputs['Metallic'].default_value=mat.metallic
                    shader.inputs['Roughness'].default_value=mat.roughness
            mat.use_backface_culling = False
        mesh.materials.append(mat)
        ob = bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        return ob


class Shell:
    def __init__(self):
        self.parts = defaultdict(Part)

    def patch(self, key, us, vs, fn, **args):
        self.parts[key].grid([[fn(u,v) for u in us] for v in vs], **args)

    def strip(self, key, a, b, **args):
        self.parts[key].grid([a,b], **args)

    def box(self,key,center,size):
        x,y,z=center
        w,h,d=[.5*i for i in size]
        p=self.parts[key]
        a=[(x+w*s,y-h,z+t*d) for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        b=[(x+w*s,y+h,z+t*d) for s,t in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        p.grid([a,b],True,True)
        for row in [a,b]:
            p.grid([[row[0],row[1]],[row[3],row[2]]],True)

    def pod(self,key,center,size,sharp=.54,n=18,m=8):
        # Curved housings. A superellipse maintains a flat base without hard corners.
        x,y,z=center
        w,h,d=[.5*i for i in size]
        def f(a,b):
            u=signed_cube(cos(b),sharp)
            return (x+w*u*signed_cube(cos(a),sharp),y+h*signed_cube(sin(b),sharp),z+d*u*signed_cube(sin(a),sharp))
        self.patch(key,steps(0,2*pi,n)[:-1],steps(-.499*pi,.499*pi,m),f,loop=True)

    def tube(self,key,path,radius,n=6,ratio=1):
        # Parallel-transport frame avoids twisting around an arch or an A-pillar.
        rows=[]
        path=[Vector(p) for p in path]
        for i,point in enumerate(path):
            tangent=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            if not rows:
                u=tangent.orthogonal().normalized()
            v=tangent.cross(u).normalized()
            u=v.cross(tangent).normalized()
            rows.append([tuple(point+radius*(u*cos(a)+v*ratio*sin(a))) for a in steps(0,2*pi,n)[:-1]])
        self.parts[key].grid(rows,loop=True)

    def ring(self,key,center,profile,segments=28):
        x,y,z=center
        self.patch(key,steps(0,pi*2,segments)[:-1],profile,
                   lambda a,r:(x+cos(a)*r[0],y+sin(a)*r[0],z+r[1]),loop=True)

    def build(self,paint):
        colors={'paint':paint,'hood':paint,'roof':paint,'accent':(.063,.09,.14),
                'black':(.008,.012,.018),'rubber':(.022,.026,.032),'tint':(.014,.042,.07),
                'mirror':(.56,.66,.74),'metal':(.33,.4,.46),'bright':(.8,.82,.81),'lattice':(.12,.14,.16),'lamp':(.82,.95,1.),
                'opticglass':(.85,.93,1.),'opal':(.77,.86,.96),'ruby':(.71,.052,.098),'amber':(1.,.49,.035),
                'turnL':(1.,.39,.021),'turnR':(1.,.39,.021),'wingglass':(.6,.71,.81),
                'tail':(1.,.016,.012),'lens':(.18,.004,.005),'reverse':(.97,.98,1.)}
        for key,part in self.parts.items():
            part.build(key,colors.get(key.split('__')[-1],(.04,.05,.066)))
