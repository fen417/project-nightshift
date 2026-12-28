"""Render studio previews from the exact GLB decoder + stock game wheel data."""
import sys, json, math, os
from pathlib import Path
import bpy
from mathutils import Vector

source, output = (Path(x) for x in sys.argv[sys.argv.index('--')+1:])

def linear(c):
    return c/12.92 if c < .04045 else ((c+.055)/1.055)**2.4

def color(value):
    if isinstance(value, str):
        s=value.lstrip('#')
        value=int(s,16)
    if isinstance(value, int):
        return [((value>>i)&255)/255 for i in (16,8,0)]
    return value

def material(name,value,kind):
    mat=bpy.data.materials.get(name)
    if mat:return mat
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    rgb=[linear(x) for x in color(value)]
    node.inputs['Base Color'].default_value=(*rgb,1)
    mat.diffuse_color=(*rgb,1)
    metallic=.76 if kind=='paint' else .85 if kind=='metal' else .28 if kind=='lens' else .06
    rough=.23 if kind=='paint' else .24 if kind=='metal' else .24 if kind=='lens' else .55
    if kind=='glass':
        metallic=.16; rough=.15
    node.inputs['Metallic'].default_value=metallic
    node.inputs['Roughness'].default_value=rough
    if kind=='polycarbonate':
        node.inputs['Alpha'].default_value=.135
        node.inputs['Roughness'].default_value=.09
        node.inputs['Coat Weight'].default_value=.68
    if kind=='paint':
        node.inputs['Coat Weight'].default_value=.65
        node.inputs['Coat Roughness'].default_value=.15
    return mat

def to_blender(x,y,z):return (x,-z,y)
def mesh_object(name,positions,indices,transform,reverse=False):
    v=[transform(*positions[i:i+3]) for i in range(0,len(positions),3)]
    f=[tuple(indices[i:i+3][::-1] if reverse else indices[i:i+3]) for i in range(0,len(indices),3)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for p in mesh.polygons:p.use_smooth=True
    return obj

def aim(obj, target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

def area(name, position, watts, size, tint, target=(0,0,.75), y=None):
    light=bpy.data.lights.new(name,'AREA')
    light.energy=watts;light.color=tint;light.shape='RECTANGLE';light.size=size;light.size_y=y or size
    obj=bpy.data.objects.new(name,light);bpy.context.collection.objects.link(obj);obj.location=position;aim(obj,target)

palette={
 'plate':('#c3cbd9','lens'),'frontplate':('#c3cbd9','lens'),
 'opticglass':('#b7d9eb','polycarbonate'),
 'tint':('#172e46','glass'),'mirror':('#adb6c2','metal'),'wingglass':('#314457','glass'),
 'lamp':('#c6ecff','lens'),'tail':('#be081b','lens'),'reverse':('#d6e4ec','lens'),
 'turnL':('#e88308','lens'),'turnR':('#e88308','lens'),'lens':('#6a1222','lens'),
 'opal':('#c2d1d5','lens'),'ruby':('#b60d19','lens'),'amber':('#e9a341','lens'),
 'bright':('#e6e8e6','metal'),'lattice':('#606572','metal'),
 'metal':('#758297','metal'),'seam':('#060912','rubber'),'black':('#0b1019','rubber'),
 'carbon':('#151c26','rubber'),'rubber':('#111721','rubber'),'vent':('#151b2b','rubber'),
}

for src in sorted(source.glob('*.json')):
    shape=src.stem
    if not (source/(shape+'.json')).is_file():continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data=json.loads((source/(shape+'.json')).read_text())
    w,l=data['dimensions'];r=data['wheelRadius']
    for g in data['body']:
        name=g['name']
        obj=mesh_object(name,g['positions'],g['indices'],lambda x,y,z:to_blender(x*w,y,z*l))
        if name == 'accent' or (name == 'roof' and data.get('roof')):
            col,kind=data['accent'],'paint'
        elif name in ('paint','roof','hood'):
            col,kind=data['paint'],'paint'
        else:
            col,kind=palette.get(name,('#172333','rubber'))
        obj.data.materials.append(material('body-'+name,col,kind))
        normals=g.get('normals')
        if normals:
            # Normals need inverse transpose for the same chassis scaling.
            ns=[Vector(to_blender(normals[i]/w,normals[i+1],normals[i+2]/l)).normalized() for i in range(0,len(normals),3)]
            try:obj.data.normals_split_custom_set_from_vertices(ns)
            except (RuntimeError,ValueError):pass
    for x,z in data['wheelSites']:
        side=1 if x>0 else -1
        for i,g in enumerate(data['wheels']):
            obj=mesh_object('stock wheel '+str(x)+' '+str(z)+' '+str(i),g['positions'],g['indices'],
             lambda a,b,c:to_blender(x*w+a*side*w,r+b*r/.34,z*l+c*r/.34),side<0)
            keys={}
            for face in obj.data.polygons:
                j=face.vertices[0]*4
                rgba=g['colors'][j:j+4]
                mode=rgba[3];rgb=tuple(round(ch,4) for ch in rgba[:3]);key=(*rgb,mode)
                if key not in keys:
                    keys[key]=len(obj.data.materials)
                    obj.data.materials.append(material('wheel-'+str(key),rgb,'metal' if mode in (13,16,17,18) else 'rubber'))
                face.material_index=keys[key]
    if shape == 'sedan':
        # The game camera looks along +Z in a left-handed frame. Preserve the
        # LX lettering, fuel flap and offset wheel details in the studio.
        for obj in bpy.context.scene.objects:
            obj.scale.x = -1
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.018))
    floor=bpy.context.object
    floor.name='Studio floor'
    floor.data.materials.append(material('studio-floor','#172632','rubber'))
    scene=bpy.context.scene
    scene.world=bpy.data.worlds.new('Studio ambient')
    scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.13,.19,.26,1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.32
    area('Softbox main',(3.4,-4.4,5.1),1050,5.0,(.92,.96,1),y=3.0)
    area('Cyan fill',(-4,-1.6,2.5),800,4.5,(.25,.8,1),y=2.6)
    area('Rose rim',(0,4,4.2),1000,4.6,(.96,.23,.43),y=2.7)
    area('Top strip',(0,0,6.1),550,6,(.85,.9,1),y=1.8)
    camera=bpy.data.cameras.new('Starter preview');cam=bpy.data.objects.new('Starter preview',camera)
    bpy.context.collection.objects.link(cam)
    cam.location=(5.5,-7.4,3.4);aim(cam,(0,0,.72))
    camera.type='ORTHO';camera.ortho_scale=5.55
    scene.camera=cam
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=16
    scene.cycles.use_denoising=True
    scene.render.resolution_x=900;scene.render.resolution_y=600;scene.render.resolution_percentage=100
    if os.environ.get('NS_LOBBY_PREVIEW'):
        scene.cycles.samples=12
        scene.render.resolution_x=360;scene.render.resolution_y=240
    scene.render.image_settings.file_format='PNG'
    scene.render.film_transparent=False
    scene.view_settings.view_transform='AgX'
    audit=bool(os.environ.get('NS_BODY_VIEWS'))
    angles={'three-quarter':(5.5,-7.4,3.4),'front':(0,-9,.78),'side':(9,0,.78)} if audit else {'':(5.5,-7.4,3.4)}
    if audit:
        if shape in ('coupe', 'gt', 'sport', 'kaddy', 'sedan'):
            angles.update({'rear':(0,9,.78), 'cover':(5.5,7.4,1.1)})
        scene.cycles.samples=6
        scene.render.resolution_x=720;scene.render.resolution_y=480
        if shape == 'sedan':
            scene.render.resolution_x=1200;scene.render.resolution_y=800
            scene.cycles.samples=10
    for label,eye in angles.items():
        cam.location=eye;aim(cam,(0,0,.78 if label in ('front','side') else .72))
        name=shape+('-'+label if audit else '')+'.png'
        scene.render.filepath=str(output/name)
        bpy.ops.render.render(write_still=True)
    print('Rendered actual game mesh:', shape, flush=True)
