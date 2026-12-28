"""NIGHTSHIFT body exporter. Run via npm run models, only in a blank Blender subprocess."""
import bpy
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import Shell
from profiles import profiles
from surfaces import Body
from details import trim
from headlamps import install
from hardware import hardware
from pressings import pressings

if not bpy.app.background or bpy.data.filepath or '--factory-startup' not in sys.argv:
    raise RuntimeError('Requires a fresh background Blender launched with factory defaults.')

out, *names = sys.argv[sys.argv.index('--')+1:]
for profile in profiles:
    if names and profile.name not in names:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shell=Shell()
    fitted = profile.name in {'yarix', 'volf', 'verto', 'kaddy', 'coupe', 'gt', 'sport', 'sedan'}
    if fitted:
        if profile.name == 'coupe':
            from sora import build, SZ
            width = 1
        elif profile.name == 'gt':
            from velis import build, SZ
            width = 1.025
        elif profile.name == 'sport':
            from ion import build, SZ
            width = 1.08
        elif profile.name == 'sedan':
            from oria import build, SZ
            width = 0.984
        elif profile.name == 'verto':
            from ar10 import build, SZ
            width = 0.915
        elif profile.name == 'volf':
            from volf import build, SZ
            width = 0.909
        elif profile.name == 'kaddy':
            from kaddy import build, SZ
            width = 0.935
        else:
            from scp10 import build, SZ
            width = 0.86
        build(profile, shell)
    else:
        body=Body(profile,shell)
        body.flanks()
        body.upper()
        body.cabin()
        trim(body)
        hardware(body)
        pressings(body)
        # Apply one continuous end section to the metal, lamp pockets and trims.
        for part in shell.parts.values():
            part.points = [body.form(*point) for point in part.points]
        install(body)
    shell.build(profile.color)
    if fitted:
        from contact import bake
        bake(width, SZ)
    target=str(Path(out)/(profile.name+'.glb'))
    bpy.ops.export_scene.gltf(filepath=target,export_format='GLB',export_yup=True,
                              export_normals=True,export_attributes=fitted,export_texcoords=False,export_animations=False,
                              export_materials='EXPORT',export_cameras=False,export_lights=False)
    print('NIGHTSHIFT',profile.name,len(shell.parts),'groups',sum(len(p.faces) for p in shell.parts.values()),'faces')
