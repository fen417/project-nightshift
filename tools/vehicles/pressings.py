"""Panel transitions, hardware and trim fitted to the formed shell."""
from math import cos, sin, pi
from mesh import steps, ramp, mix, signed_cube
from surfaces import END, WHEEL


def handles(body,s):
    p,m=body.p,body.m
    for index,z0 in enumerate([body.post+.174,body.jamb+.224] if p.four else [-.574]):
        level=body.shoulder(z0)-(.076 if p.four else .059)
        if p.name=='sport':
            level+=.025
        if p.name=='yarix':
            level-=.027
        length=.089 if p.name=='yarix' else .099
        def handle(u,v,d):
            z=z0+u*length
            y=level+v*.031-.004*u
            return body.sill(s,z,y,d)
        def pocket(angle,r):
            return handle(signed_cube(cos(angle),.74)*r[0],signed_cube(sin(angle),.74)*r[0],r[1])
        around=steps(0,2*pi,16)[:-1]
        m.patch('paint',around,[(1.21,.002),(1.06,.009),(.97,.007)],pocket,loop=True)
        m.patch('rubber',around,[(.99,.006),(.8,.005),(.01,.006)],pocket,loop=True)
        if p.exotic:
            m.patch('metal',around,[(.942,.006),(.88,.015),(.8,.016),(.001,.013)],pocket,loop=True)
        else:
            # Standoffs, rolled grip and a separate lock cylinder.
            def grip(t,a):
                u=signed_cube(sin(a),.63)
                d=.011+.021*(1-t**4)
                return handle(t*.901,.5*u+.093,d+.009*signed_cube(cos(a),.66))
            m.patch('paint' if p.compact or p.name in ('hatch','suv') else 'metal',
                    steps(0,2*pi,8)[:-1],steps(-1,1,10),lambda a,t:grip(t,a),loop=True)
            m.tube('mirror' if p.name in ('sedan','volf','suv') else 'paint',
                   [grip(t,.707) for t in steps(-.84,.81,9)],.0033,5)
            if not index:
                m.pod('metal',handle(-.688,.02,.039),(.009,.015,.016),.81,9,4)
                m.tube('black',[handle(-.691,v,.044) for v in (-.096,.123)],.002,4)


def seams(body,s):
    p,m=body.p,body.m
    for direction in (-1,1):
        # Follow the wing from its wheel opening to the lamp, wrapping the
        # bumper shut-line neatly underneath the outboard corner.
        front=direction>0
        height={
            'yarix':(.549,.674),'volf':(.542,.762),'verto':(.549,.669),
            'gt':(.48,.559),'sport':(.433,.584),'suv':(.563,.671),
            'fastback':(.537,.582),'hatch':(.484,.579),
        }.get(p.name,(.47,.606))[int(not front)]
        def join(t):
            y=height-.043*(1-t)**2
            a=body.base_radius+.021
            start=WHEEL+body.arch_scale*max(0,a*a-max(0,height-.043-p.wheel)**2)**.5
            return body.sill(s,direction*mix(start,END,t),y,.004)
        m.tube('seam',[join(t) for t in steps(0,1,15)],.0029,5)
        if not p.compact and p.name not in ('hatch','suv'):
            z0=1.83 if front else -1.851
            y0=height+(.048 if front else -.044)
            def side_light(t,v):
                z=z0+direction*(.012+(.196 if front else .162)*t)
                y=y0+(.032 if not front else -.017)*t+.017*v*(.24+.76*sin(pi*t)**.56)
                return body.sill(s,z,y,.008)
            m.patch('amber' if front else 'ruby',steps(0,1,11),[-1,0,1],side_light)
            m.tube('rubber',[side_light(t,-1) for t in steps(0,1,11)],.005,5)
            m.tube('metal' if front else 'tail',[side_light(t,.63) for t in steps(0,1,11)],.003,5)
    for z0 in [-WHEEL,WHEEL]:
        # Radiused inner return and shield lip. The painted rolled edge covers
        # the black liner completely except for a thin dark line.
        edge=body.opening(s,z0)
        gutter=[(x-s*.019,y,z) for x,y,z in edge]
        m.strip('rubber',gutter,[(x-s*.016,y-.006,z) for x,y,z in gutter])
        if p.compact:
            m.tube('rubber',gutter,.008,6)
    if p.compact:
        a=WHEEL-body.base_radius*body.arch_scale-.019
        def rolled(z,t):
            return body.sill(s,z,p.clearance+.009+.069*t,.006+.021*sin(t*pi))
        m.patch('paint',steps(-a,a,23),[0,.139,.551,.889,1],rolled)
        m.tube('rubber',[rolled(z,.106) for z in steps(-a,a,22)],.01)
    if p.tall:
        # Recessed side trim and a continuous door channel cap.
        z0={'yarix':-1.071,'volf':-1.24,'verto':-1.819,'hatch':-1.502,'suv':-1.747}[p.name]
        run=steps(z0,p.screen-.196,26)
        m.tube('paint',[body.shoulder_point(s,z,.819) for z in run],.006,5)


def cowl(body):
    m,p=body.m,body.p
    def section(x,t):
        z=p.screen+.007+(.068-.041*(x/.8)**2)*t
        return body.top(x,z,.006+.004*sin(t*pi))
    m.patch('rubber',steps(-.776,.776,40),[0,.28,.74,1],section)
    m.tube('seam',[section(x,.977) for x in steps(-.776,.776,37)],.004,5)
    for s in (-1,1):
        for x in steps(.195,.594,12):
            m.strip('black',[section(s*x,.29),section(s*(x+.014),.29)],
                    [(a,b+.004,c) for a,b,c in [section(s*x,.828),section(s*(x+.014),.828)]])
        x,y,z=body.top(s*.434,p.screen+.138)
        m.pod('rubber',(x,y+.005,z),(.032,.018,.033),.62,10,4)
        if p.compact:
            # Fitted interior windshield trim behind the glass.
            m.tube('black',[(x-s*.021,y,z-.012) for x,y,z in
                            [body.screen(True,s,v) for v in steps(0,.976,16)]],.021,6)
        # Two rubber rivet bosses at the root of each blade shroud.
        for x in [.106,.692]:
            m.pod('black',section(s*x,.38),(.024,.012,.022),.69,8,4)

def sculpture(body,s):
    p,m=body.p,body.m
    if p.name in ('gt','sport','fastback','coupe'):
        # A raised die surrounding the recessed intake. Aperture and vanes
        # use the same curved side section as the underlying door.
        rear=p.name=='sport'
        def mouth(t,u,h=0):
            if rear:
                y=.318+.324*u+.035*t
                z=mix(-.863+.108*u,-.657+.441*u-.042*(1-u)**2,t)
            elif p.name=='gt':
                y=.522+.165*u+.026*t-.044*(1-u)*(1-t)
                z=mix(.397+.09*u,.795,t)
            elif p.name=='coupe':
                y=.562+.117*u+.021*t
                z=mix(.495+.085*u,.759+.048*u,t)
            else:
                y=.513+.191*u+.022*t
                z=mix(.443+.05*u,.771+.024*u,t)
            return body.sill(s,z,y,.009+h)
        def outline(a,r,h):
            return mouth(.5+.504*r*signed_cube(cos(a),.44),.5+.497*r*signed_cube(sin(a),.44),h)
        angles=steps(0,2*pi,30)[:-1]
        for mat,rings in [
            ('paint',[(1.26,-.003),(1.14,.027),(1.057,.033),(1.01,.036)]),
            ('carbon',[(1.014,.036),(.956,.026),(.914,.008)]),
            ('vent',[(.915,.008),(.806,.005),(.51,.004),(.003,.004)])
        ]:
            m.patch(mat,angles,rings,lambda a,q:outline(a,*q),loop=True)
        vertical=p.name in ('fastback','coupe')
        for u in [.239,.498,.757]:
            def blade(t,w):
                if vertical: return mouth(u-.11+.199*t+.054*w,t,w*.016+.013)
                return mouth(t,u+.088*w,.012+w*.013)
            ts=steps(.046,.957,10)
            m.patch('accent' if rear else 'metal',ts,[0,.79,1.],blade)
            m.tube('carbon' if rear else 'mirror',[blade(t,.881) for t in ts],.005,5)
        if rear:
            m.tube('paint',[mouth(1.024,1.,.027),body.sill(s,.193,.665,.026),body.sill(s,.741,.674,.006)],.01,6)
    if p.name=='suv':
        for z in steps(-.779,.79,13):
            m.tube('metal',[(s*.959,.255,z),(s*1.014,.255,z)],.006,5)
        m.tube('metal',[(s*1.019,.225,z) for z in steps(-.867,.83,8)],.013,6)
    if p.name=='hatch':
        for j in range(2):
            m.tube('black',[body.window(s,.125+.018*j-.024*v,v,.022) for v in steps(.193,.67,10)],.009,6)
    if p.name in ('gt','sport','coupe','fastback'):
        def fin(t,v):
            z=mix(.679,.989,t)
            if p.name=='sport': z=-z
            level=p.clearance+.013+.126*t*t
            return body.sill(s,z,level+.028*v,.044-.022*t+v*.011)
        m.patch('carbon',steps(0,1,11),[0,.51,1],fin)
    if p.name=='sedan':
        m.tube('metal',[body.top(s*u,-2.198,.007) for u in steps(0,.728,14)],.009,6)
    if p.name=='yarix':
        # Small pressed radius around the flush bumper and licence opening.
        def cheek(t,y):
            h=.388+y*(.072+.021*t)
            return s*mix(.251,.335,t),h,-END-(.013+.017*(1-t)**2)
        m.patch('paint',steps(0,1,6),steps(-1,1,6),cheek)
        m.tube('rubber',[cheek(.129,y) for y in steps(-.863,.897,6)],.006,5)
        m.pod('black',(s*.286,.409,-END-.021),(.027,.088,.031),.58,12,5)
        m.tube('paint',[body.sill(s,z,.56+.044*ramp(.761,-.972,z),.005)
                        for z in steps(-.761,.846,18)],.004,6)
    if p.name in ('volf','verto'):
        m.tube('black',[(s*x,body.plate+.093,-END-.036) for x in steps(.034,.261,8)],.008,5)
    if p.name=='verto':
        m.tube('ruby',[(s*x,.482,-END-.026) for x in steps(.668,.792,11)],.005,6)


def pressings(body):
    cowl(body)
    for s in [-1,1]:
        handles(body,s)
        seams(body,s)
        sculpture(body,s)
