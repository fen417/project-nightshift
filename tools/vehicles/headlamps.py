"""Headlamps in the formed fascia, in metres. Housing and cover share a die."""
from math import pi, cos, sin
from mesh import steps, mix, lerp
from optics import contour
from panel_gaps import aperture
from surfaces import END

# Outline on the undeformed mask, optical centres, indicator, light pipe.
# The upper edges roll back with the bonnet. All pixel colours and beam states
# still come from the vehicle shader, including the independent two indicators.
UNITS = {
    'yarix': (
        [(.478,.554),(.531,.517),(.722,.512),(.816,.537),(.843,.596),
         (.816,.665),(.737,.69),(.643,.686),(.555,.642)],
        [(.652,.597,.102,.07)], (.791,.572,.026), []),
    'volf': (
        [(.498,.635),(.551,.58),(.707,.56),(.828,.574),(.85,.676),
         (.81,.729),(.706,.729),(.582,.695)],
        [(.735,.644,.079,.07),(.615,.64,.047,.043)], (.543,.628,.017), []),
    'verto': (
        [(.514,.615),(.57,.561),(.732,.549),(.827,.565),(.842,.668),
         (.821,.768),(.76,.776),(.642,.714)],
        [(.725,.654,.083,.071),(.576,.624,.048,.039)], (.797,.713,.022), []),
    'hatch': (
        [(.646+.158*cos(t),.601+.144*sin(t)) for t in steps(0,2*pi,14)[:-1]],
        [(.646,.623,.084,.079)], (.646,.507,.023), []),
    'coupe': (
        [(.369,.542),(.457,.507),(.747,.493),(.827,.578),(.767,.655),(.61,.638)],
        [(.486,.554,.036,.031),(.615,.569,.055,.045),(.748,.581,.042,.043)],
        (.757,.529,.014), [(.422,.542),(.491,.523),(.685,.512),(.747,.515)]),
    'fastback': (
        [(.455,.628),(.512,.556),(.783,.546),(.839,.634),(.804,.757),(.577,.735)],
        [(.685,.648,.081,.077)], (.786,.596,.019),
        [(.495,.646),(.564,.71),(.787,.73),(.806,.673)]),
    'sedan': (
        [(.278,.642),(.443,.568),(.731,.552),(.833,.656),(.762,.718),(.484,.702)],
        [(.439,.639,.038,.036),(.557,.64,.048,.044),(.687,.643,.054,.048)],
        (.775,.657,.019), [(.322,.639),(.45,.588),(.705,.571),(.79,.613)]),
    'suv': (
        [(.5,.603),(.54,.586),(.785,.583),(.84,.626),(.835,.871),(.798,.909),(.55,.908),(.5,.872)],
        [(.585,.802,.064,.063),(.735,.804,.065,.064)], (.566,.666,.031),
        [(.517,.867),(.784,.878),(.802,.85),(.797,.65),(.75,.625),(.61,.626)]),
    'gt': (
        [(.333,.515),(.436,.47),(.706,.481),(.826,.573),(.778,.629),(.599,.605)],
        [(.497,.528,.034,.03),(.643,.548,.05,.044),(.751,.569,.035,.034)],
        (.418,.511,.013), [(.446,.491),(.684,.502),(.787,.553)]),
    'sport': (
        [(.237,.492),(.428,.426),(.727,.432),(.829,.554),(.746,.594),(.522,.555)],
        [(.426,.491,.034,.032),(.55,.501,.039,.035),(.68,.517,.048,.044)],
        (.758,.54,.016), [(.284,.492),(.432,.449),(.692,.453),(.764,.48)]),
}


def outline(name):
    return contour(UNITS[name][0], 5)


def openings(body):
    for side in (-1,1):
        body.fascia_apertures.extend(aperture([(side*x,y) for x,y in outline(body.p.name)]))


def install(body):
    # Depth is measured AFTER forming. A negative pre-form offset would
    # collapse almost to zero at the short, heavily raked outside corners.
    m=body.m
    name=body.p.name
    _,cores,signal,guide=UNITS[name]
    edge=outline(name)
    cx,cy=(sum(v)/len(edge) for v in zip(*edge))
    classic=name in ('yarix','verto','volf')
    for side in (-1,1):
        def at(x,y,d):
            u,v,z=body.form(x*side,y,END)
            return u,v,z+d
        def row(scale,d):
            return [at(mix(cx,x,scale),mix(cy,y,scale),d) for x,y in edge]
        def skin(key,profile):
            m.parts[key].grid([row(*q) for q in profile],loop=True)
        # Hem across the cut edge, compressed seal, smoked shadow gap,
        # metallised return and deep light-proof back panel.
        skin('paint',[(1.047,-.006),(1.032,.002),(1.009,.002),(1.,-.009)])
        skin('rubber',[(1.015,.003),(.985,.003),(.965,-.004),(.945,-.027)])
        skin('mirror' if classic or name=='hatch' else 'metal',
             [(.97,-.004),(.95,-.009),(.914,-.013),(.903,-.03)])
        skin('carbon' if classic else 'black',
             [(.944,-.022),(.917,-.061),(.885,-.093),(.62,-.102),(.31,-.102),(.001,-.102)])
        # Thin convex polycarbonate. Multiple rings follow the bumper curvature.
        skin('opticglass',[(.978,-.002),(.898,.002),(.735,.005),(.52,.008),(.26,.01),(.001,.011)])
        def ring(key,x,y,w,h,profile,n=28,flat=False):
            m.patch(key,steps(0,2*pi,n)[:-1],profile,
                lambda a,t:at(x+w*t[0]*cos(a),y+h*t[0]*sin(a),t[1]),loop=True,flat=flat)
        def pipe(key,points,r=.005,depth=-.018):
            path=[]
            for a,b in zip(points,points[1:]):
                path.extend(at(*lerp(a,b,t),depth) for t in steps(0,1,5)[:-1])
            path.append(at(*points[-1],depth))
            m.tube(key,path,r,6)
        for x,y,w,h in cores:
            # The reflector is faceted; its retaining ring and bulb are smooth.
            ring('black',x,y,w,h,[(.91,-.099),(1.075,-.037),(1,-.02),(.902,-.034)])
            ring('mirror',x,y,w,h,[(1.02,-.029),(.977,-.015),(.89,-.017),(.837,-.029)])
            ring('mirror' if classic else 'metal',x,y,w,h,
                 [(.87,-.024),(.761,-.046),(.614,-.063),(.34,-.077),(.02,-.081)],24,True)
            for i in range(12 if classic else 8):
                a=2*pi*i/(12 if classic else 8)
                def flute(t,k):
                    return at(x+w*t*cos(a+k),y+h*t*sin(a+k),-.077+.086*t*t)
                m.strip('opal',[flute(t,0) for t in (.39,.61,.83)],
                        [flute(t,.07) for t in (.39,.61,.83)])
            ring('black',x,y,w,h,[(.43,-.078),(.39,-.054),(.27,-.05),(.001,-.05)],18)
            ring('opal',x,y,w,h,[(.396,-.053),(.385,-.04),(.317,-.032),(.001,-.031)],20)
            ring('lamp',x,y,w,h,[(.287,-.036),(.218,-.024),(.092,-.018),(.001,-.017)],20)
        x,y,r=signal
        ring('mirror',x,y,r,r,[(1.13,-.091),(1.26,-.032),(1,-.026),(.79,-.048),(.001,-.057)],18)
        ring('turnL' if side<0 else 'turnR',x,y,r,r,[(.81,-.049),(.72,-.029),(.36,-.02),(.001,-.019)],16)
        if guide:
            pipe('metal',guide,.010,-.026)
            pipe('lamp',guide,.006,-.016)
        if name=='verto':
            # The side-facing prism bank rolls over the outer shoulder,
            # sharing its longitudinal stations with the front wing.
            def quarter(t,v):
                z=mix(END,1.723,t)
                y=body.shoulder(z)-.018+v*(.024+.024*sin(pi*t))
                x,y,z=body.form(*body.sill(side,z,y))
                return x+side*.003,y,z
            ts=steps(0,1,19)
            def corner(t,v):
                # Follow the curved fascia in its flat coordinates. A
                # straight chord in world space would disappear under paint.
                # Use the unformed shoulder height here. The brow rise
                # is applied exactly once by at(), as on the quarter.
                y=body.shoulder(END)-.018+v*.024
                px=mix(.838-.005*v,body.width(END,y),t)
                py=mix(.696+.037*v,y,t)
                u,h,w=at(px,py,.005+.004*sin(pi*t))
                return u+side*.003*t,h,w-.005*t**8
            m.patch('rubber',ts,[-1,0,1],quarter)
            m.patch('rubber',steps(0,1,8),[-1,0,1],corner)
            def diffuser(t,v):
                x,y,z=quarter(t,v*.81)
                return x+side*(.002+.005*sin(pi*t)*(1-v*v)),y,z
            m.patch('opticglass',ts,[-1,-.54,0,.54,1],diffuser)
            def return_lens(t,v):
                x,y,z=corner(t,v*.81)
                return x+side*.002*t,y,z+.002*(1-t)
            m.patch('opticglass',steps(0,1,8),[-1,0,1],return_lens)
            for v in (-.51,0,.51):
                m.tube('opal',[return_lens(t,v) for t in steps(.015,.994,8)],.0015,4)
            for t in steps(.16,.986,12):
                def prism(v):
                    x,y,z=quarter(t,v)
                    return x+side*.002,y,z
                m.tube('opal',[prism(v) for v in (-.64,0,.63)],.0018,4)
            pipe('metal',[(.523,.613),(.541,.598)],.004,-.01)
        if name=='hatch':
            ring('lamp',.646,.601,.158,.144,[(.845,-.02),(.824,-.012),(.779,-.016)],48)
        if name=='fastback':
            for x in (.52,.555,.59):
                pipe('lamp',[(x,.599),(x+.018,.671)],.006)
        if name=='suv':
            for j in range(4):
                x=.631+j*.035
                pipe('opal',[(x,.657),(x,.697)],.009)
        if classic:
            # Pressed horizontal prisms on the clear lower shelf.
            for j in range(3):
                x,y,w,h=cores[0]
                pipe('opal',[(x-.041,y-h+.006*j),(x+.043,y-h+.006*j)],.0018,-.017)
