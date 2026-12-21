"""NIGHTSHIFT body exporter. Run via npm run models, only in a blank Blender subprocess."""
import bpy
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mesh import Shell, ramp
from math import exp
from profiles import profiles
from surfaces import Body, END
from details import trim
from hardware import hardware

if not bpy.app.background or bpy.data.filepath or '--factory-startup' not in sys.argv:
    raise RuntimeError('Requires a fresh background Blender launched with factory defaults.')

out, *names = sys.argv[sys.argv.index('--')+1:]
for profile in profiles:
    if names and profile.name not in names:
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shell=Shell()
    body=Body(profile,shell)
    body.flanks()
    body.upper()
    body.cabin()
    trim(body)
    hardware(body)
    # Swept-in corners in plan view. All fascia details follow the same surface.
    for part in shell.parts.values():
        def round_end(x,y,z):
            k=ramp(1.766,END,abs(z))
            radius=profile.roundness
            h=max(0.,y-profile.clearance)
            # Bumper wraps around the fender and tucks back under the tail lamps.
            depth=(.025 if profile.tall else .054)*exp(-((h-.191)/.129)**2)
            if z<0:
                fold=.034*exp(-((h-.552)/.124)**2)-depth-.073*ramp(.62,.812,h)
                amount=radius*.744*(.37*x*x+.63*x**6)+fold
            else:
                fold=.064*ramp(.33,.56,h)-depth
                amount=radius*(.33*x*x+.67*x**4)+fold
                # Cut back the outer intake and shoulder at the leading edge.
                # This deformation also seats the bezels and lamps in the wing.
                span=abs(x)
                band=ramp(.09,.23,h)*(1-ramp(.42,.593,h))
                peak=.027 if profile.compact else .047
                amount+=peak*exp(-((span-.654)/.237)**4)*ramp(profile.nose-.23,profile.nose+.012,y)
                amount+=.074*ramp(.621,.92,span)
                amount-=.024*exp(-((span-.477)/.085)**2)*band
                amount+=.032*exp(-((span-.665)/.149)**4)*exp(-((h-.167)/.14)**4)
            if profile.name=='hatch':
                amount+=.078
            if profile.name=='suv' and z<0:
                amount+=.14*ramp(1.86,END,abs(z))
            if profile.name=='sport' and z>0:
                amount+=.039*ramp(.34,.79,abs(x))
            if profile.compact:
                # Keep axle centres fixed while shortening the rear overhang.
                # Front and rear bumpers have a different rollover at the belt.
                front,rear={'yarix':(.054,.366),'volf':(.034,.153),'verto':(.058,.209)}[profile.name]
                shift=front if z>0 else rear
                stretch=min(1.,max(0.,(abs(z)-1.71)/(END-1.71)))
                z+=(-1 if z>0 else 1)*shift*stretch
                amount+=.033*ramp(.42,.78,h) if z>0 else .043*ramp(.14,.51,h)
                if z<0:
                    # Limit the recess under the hatch and keep the glass tucked in.
                    amount-=fold
                    amount+=.023*exp(-((h-.484)/.18)**2)-depth+.034*ramp(.58,.91,h)
                if z>0:
                    amount+=.071*ramp(.435,.606,h) if profile.name=='yarix' else .029*ramp(.501,.66,h)
            # Round the vertical return too. With only a sweep in plan the
            # corner has a hard 90-degree edge when viewed along the flank.
            x*=1.-(.04 if z>0 else .026)*k*ramp(.726,.931,abs(x))
            return (x,y,z+k*amount if z<0 else z-k*amount)
        part.points=[round_end(*v) for v in part.points]
    shell.build(profile.color)
    target=str(Path(out)/(profile.name+'.glb'))
    bpy.ops.export_scene.gltf(filepath=target,export_format='GLB',export_yup=True,
                              export_normals=True,export_texcoords=False,export_animations=False,
                              export_materials='EXPORT',export_cameras=False,export_lights=False)
    print('NIGHTSHIFT',profile.name,len(shell.parts),'groups',sum(len(p.faces) for p in shell.parts.values()),'quads')
