"""Shut lines, roof and glass hardware, side trim and raised model lettering."""
from math import sin, cos, pi
from mesh import steps, signed_cube, ramp, mix
from surfaces import END

# Single-line foundry alphabet. XY indices run from the bottom left of a 3x3 grid.
STAMPS={
    'A':'0367852 345', 'C':'8763012', 'E':'8763012 34', 'F':'03678 34',
    'G':'876301254', 'I':'678 741 012','K':'630 384 42','L':'63012',
    'N':'0364285','O':'036785210','P':'03678543','R':'03678543 42',
    'S':'876345210','T':'678 741','U':'6301258','V':'63158','X':'642 840',
    'Y':'648 41','Z':'6784012','8':'036785210 345','0':'036785210','1':'741 67',
}


def badge(body):
    p,m=body.p,body.m
    name={'yarix':'YARIX','volf':'VOLF','verto':'VERTO','coupe':'SORA','hatch':'PICO',
          'sedan':'ORIA','fastback':'V8','sport':'Z10','gt':'GT','suv':'TERRA'}[p.name]
    y={'yarix':.837,'volf':.699,'verto':.719,'suv':.715,'sedan':.645}.get(p.name,.616)
    x0=-.016*(len(name)-1)
    if p.compact:
        x0-={'yarix':.415,'volf':.425,'verto':.489}[p.name]
    for i,letter in enumerate(name):
        for stroke in STAMPS[letter].split():
            def at(j):
                u,v=j%3-1,j//3
                return (x0+.032*i+u*.011+.002*v,y+.016*v,-END-.015)
            line=[at(int(j)) for j in stroke]
            m.tube('seam',line,.0045,5)
            m.tube('opal',[(x,y+.001,z-.004) for x,y,z in line],.0032,6)


def rear_screen(body):
    m,p=body.m,body.p
    # Demister tracks and ceramic perimeter. Follow the actual curved screen.
    def point(u,v,h=.004):
        x,y,z=body.screen(False,u,v)
        return x,y+h*.58,z-h
    for v in steps(.144,.851,8 if p.tall else 6):
        m.tube('rubber',[point(u,v) for u in steps(-.932,.932,18)],.00145,4)
    for s in (-1,1):
        m.tube('black',[point(s*.94,v) for v in steps(.042,.96,13)],.007,5)
    m.tube('lens',[point(u,.909,.013) for u in steps(-.288,.288,15)],.021,7)
    m.tube('tail',[point(u,.909,.03) for u in steps(-.267,.267,15)],.009,7)
    if p.tall:
        m.pod('rubber',point(.03,.071,.017),(.061,.05,.047),.73,10,6)
        m.tube('rubber',[point(u,.071+.08*u,.035) for u in steps(.03,.5,8)],.011,6)
        m.tube('black',[point(u,.071+.08*u,.022) for u in steps(.172,.858,16)],.014,7)
        m.tube('metal',[point(u,.071+.08*u,.036) for u in steps(.29,.74,8)],.003,5)
        # Short integrated roof return with a black underside.
        def cap(u,t):
            x,y,z=body.roof(u,.003)
            depth=.103 if p.compact else .138
            return x,y+.007-.019*t*t,z-depth*t*(1.09-.31*u*u)
        m.patch('paint',steps(-1,1,24),steps(0,1,6),cap)
        m.tube('rubber',[cap(u,1) for u in steps(-1,1,24)],.011,7)
    x,y,z=body.roof(0,.93 if p.name=='yarix' else .127)
    m.pod('black',(0,y+.013,z),(.061,.041,.112),.78,14,5)
    if p.name in ('volf','verto','hatch'):
        m.tube('rubber',[(0,y+.023,z),(0,y+.046,z-.021),(0,y+.16,z-.196)],.006,6)
    elif p.name=='yarix':
        m.tube('rubber',[(0,y,z),(0,y+.04,z-.09),(0,y+.172,z-.551)],.005,6)
    else:
        m.pod('accent',(0,y+.042,z-.019),(.043,.081,.112),.85,12,5)


def hardware(body):
    p,m=body.p,body.m
    badge(body)
    rear_screen(body)
    for s in (-1,1):
        # Roof ditch trim and windscreen gasket ends.
        def rail(v,h):
            x,y,z=body.roof((.867 if p.name=='suv' else .908)*s,v)
            return x,y+h,z
        m.tube('rubber',[rail(u,.004) for u in steps(.015,.985,22)],.006,5)
        if p.name in ('verto','suv'):
            for u in [.075,.904]:
                m.pod('rubber',rail(u,.022),(.071,.062,.176),.62,12,6)
            if p.name=='verto':
                m.tube('metal',[rail(u,.061-.034*(2*u-1)**4) for u in steps(.056,.925,16)],.023,8)
        if p.name in ('suv','hatch'):
            m.tube('amber',[body.sill(s,u,body.shoulder(u)-.048,.006) for u in steps(1.725,1.83,5)],.013,7)
        if p.name=='verto':
            # Moulded turn-under below the two doors instead of bright side rubbing strips.
            for a,b in [(-.863,body.post-.013),(body.post+.012,.787)]:
                def lower(z,v):
                    z0=abs(z+.035)
                    y=.357+.014*(-z)+.094*ramp(.707,.894,z0)+.031*v
                    return body.sill(s,z,y,.001+.013*(1-v*v)*(.85+.15*v))
                m.patch('paint',steps(a,b,24),[-1,-.6,0,.65,1],lower)
        elif p.name in ('volf','hatch','suv'):
            key='rubber'
            h={'volf':.507,'suv':.394,'hatch':.351}[p.name]
            for a,b in [(-.857,body.post-.045),(body.post-.03,.797)]:
                def guard(z,v):
                    y=h+.035*ramp(.74,-.84,z)+(.029 if p.name=='volf' else .019 if p.compact else .028)*v
                    return body.sill(s,z,y,.006+.019*(1-v*v))
                m.patch(key,steps(a,b,23),[-1,-.7,0,.7,1],guard)
                if p.name=='suv':
                    m.tube('metal',[guard(z,-.74) for z in steps(a,b,21)],.005,5)
        elif p.name=='yarix':
            m.tube('paint',[body.sill(s,z,.281-.029*z,.008) for z in steps(-.831,.794,19)],.014,6)
        elif p.name=='sedan':
            m.tube('metal',[body.sill(s,z,.292+.023*z,.01) for z in steps(-.852,.841,23)],.009,7)
        if p.compact and p.name!='volf':
            # Launch Plus repeats in its mirror, unlike Yaris/Verso fenders.
            m.tube('turnL' if s<0 else 'turnR',[body.sill(s,u,body.shoulder(u)-.014,.012) for u in steps(.953,1.032,6)],.013,6)
        if s==(-1 if p.name in ('yarix','verto','gt','coupe','sport') else 1):
            r=.069 if p.exotic else .078
            sharp=.49 if p.name in ('volf','sedan','verto') else 1.
            z=-1.834 if p.name!='yarix' else -1.813
            y=body.shoulder(z)-.117
            m.tube('seam',[body.sill(s,z+r*signed_cube(cos(a),sharp),y+r*signed_cube(sin(a),sharp),.005)
                           for a in steps(0,2*pi,28)],.0037,5)
