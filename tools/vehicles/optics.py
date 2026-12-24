"""Recessed light assemblies, cooling inlets and stamped badges in bumper coordinates."""
from math import cos, sin, pi
from mesh import steps, signed_cube
from panel_gaps import aperture

TAU = 2*pi


def contour(points,n=6):
    """Closed Catmull-Rom edge through the design controls on the fascia."""
    path=[]
    for i,a in enumerate(points):
        b,c,d=(points[(i+j)%len(points)] for j in (1,2,3))
        for u in steps(0,1,n)[:-1]:
            path.append(tuple(.5*(2*x+(y-w)*u+(2*w-5*x+4*y-z)*u*u+
                                  (3*(x-y)+z-w)*u*u*u) for w,x,y,z in zip(a,b,c,d)))
    return path


class Optics:
    def __init__(self,body,face,recess=True):
        self.body=body
        self.p=body.p
        self.m=body.m
        self.face=face
        self.recess=recess

    def line(self,key,pts,d,r=.005,n=6):
        self.m.tube(key,[self.face(x,y,d) for x,y in pts],r,n)

    def open_recess(self,curve):
        # The cut must stay on the actual frontal mask (not a wrapped wing).
        # Curves beyond this safe footprint retain a pocket above the skin.
        if not self.recess or getattr(self.body,'fascia_direction',0)!=1:
            return False
        if max(abs(x) for x,y in curve)>.868 or min(y for x,y in curve)<self.p.clearance+.014:
            return False
        self.body.fascia_apertures.extend(aperture(list(curve)))
        return True

    def intake_ellipse(self,x,y,w,h,sharp=.52,n=36):
        curve=[(x+w*.945*signed_cube(cos(a),sharp),y+h*.945*signed_cube(sin(a),sharp))
               for a in steps(0,TAU,n)[:-1]]
        opened=self.open_recess(curve)
        inner=-.035 if opened else .012
        # Opening, inside wall, and matte radiator at the rear; slats remain
        # at the original plane, satisfying the old part/bumper envelope.
        self.ellipse('rubber',x,y,w,h,[(1.018,.003),(.97,.017),(.90,.004),(.79,inner)],n,sharp)
        self.ellipse('vent',x,y,w,h,[(.79,inner),(.68,inner-.007),(.001,inner-.012)],n,sharp)

    def bowl(self,points,s,finish='opal',d=.012,edge='metal',samples=5):
        """Rolled bezel and optically separate recessed chamber.
        Vents/lamp pockets safely inside the front mask cut its actual skin."""
        curve=contour(points,samples)
        a,b=(sum(x)/len(curve) for x in zip(*curve))
        def xy(scale):
            return [(s*(a+(x-a)*scale),b+(y-b)*scale) for x,y in curve]
        def row(scale,h):
            return [self.face(x,y,h) for x,y in xy(scale)]
        opened=finish in ('vent','metal','black') and self.open_recess(xy(.94))
        # A sealing lip lies outside the cut, then a painted or dark bezel
        # leads to a well. Emitters and projector components remain separate.
        self.m.strip('rubber',row(1.033,-.004),row(1.027,d),loop=True)
        self.m.strip(edge,row(1.027,d),row(.973,d+.009),loop=True)
        if opened:
            well=-.035 if finish=='vent' else max(-.025,d-.032)
            self.m.parts['rubber'].grid([row(.974,d+.009),row(.928,d+.002),
                                         row(.83,well+.011),row(.79,well)],loop=True)
            rings=[row(.79,well),row(.64,well-.003),row(.003,well-.005)]
        else:
            # A wrapped lens has no simple mask chart; form a shallow stepped
            # recessed reflector within its projected carrier instead.
            if finish in ('black','metal','vent'):
                base=max(.004,d-.003)
                rings=[row(.974,d+.009),row(.84,base),row(.57,base-.001),row(.003,base+.003)]
            else:
                rings=[row(.974,d+.009),row(.815,d+.005),row(.54,d+.009),row(.003,d+.013)]
            if max(abs(x) for x,y in curve)>.875 and self.p.compact:
                # Preserve the curved compact carrier's density around the wing.
                rings=[row(t,d+.005+.008*t*t) for t in [.975,.912,.837,.752,.671,.58,.483,.351,.19,.003]]
        self.m.parts[finish].grid(rings,loop=True)

    def ellipse(self,key,x,y,w,h,profile,n=28,sharp=1.):
        self.m.patch(key,steps(0,TAU,n)[:-1],profile,
            lambda a,t:self.face(x+w*t[0]*signed_cube(cos(a),sharp),y+h*t[0]*signed_cube(sin(a),sharp),t[1]),
            loop=True)

    def projector(self,x,y,r,d=.034):
        # A reflector is a circular component, even on a sharply raked housing.
        # Invert the wing lift locally before projecting each ring onto the shell.
        if self.p.compact and y>.48:
            height=y+self.body.brow(x,y)
            def point(a,t):
                u=x+r*t[0]*cos(a)
                v=height+r*t[0]*sin(a)
                lo,hi=v-.16,v
                for i in range(11):
                    mid=(lo+hi)*.5
                    if mid+self.body.brow(u,mid)>v:
                        hi=mid
                    else:
                        lo=mid
                return self.face(u,(lo+hi)*.5,t[1])
            def ring(k,q):
                self.m.patch(k,steps(0,TAU,28)[:-1],q,point,loop=True)
        else:
            def ring(k,q):
                self.ellipse(k,x,y,r,r*.976,q,24)
        # Deep black housing, a metal retaining ring and an inward-curving
        # specular reflector. A smaller convex emitter sits in the optic,
        # rather than painting the whole opal circle white.
        ring('black',[(1.13,d-.012),(1.09,d+.006),(1.022,d+.011),(.94,d-.006),(.004,d-.008)])
        ring('metal',[(1.045,d+.008),(.992,d+.014),(.925,d+.009)])
        ring('mirror',[(.943,d+.009),(.84,d+.004),(.745,d-.002),(.556,d-.005),(.41,d-.002)])
        ring('opal',[(.585,d+.004),(.468,d+.014),(.237,d+.021),(.001,d+.023)])
        ring('lamp',[(.282,d+.020),(.223,d+.024),(.109,d+.029),(.001,d+.031)])
        # Cut facets on the lower silvered reflector.
        for a in steps(3.41,5.92,9):
            self.line('mirror',[(x+r*t*cos(a),y+r*t*sin(a)) for t in [.64,.86]],d+.010,.0019,4)

    def ruby(self,x,y,r):
        ring=lambda k,q:self.ellipse(k,x,y,r,r,q,32)
        ring('lens',[(1.04,.022),(1,.036),(.84,.037),(.002,.034)])
        ring('ruby',[(.99,.036),(.91,.044),(.57,.042),(.47,.037)])
        ring('tail',[(.884,.044),(.814,.046),(.773,.044)])
        ring('opal',[(.476,.036),(.417,.041),(.001,.046)])
        for a in steps(0,TAU,15)[:-1]:
            self.ellipse('tail',x+r*.653*cos(a),y+r*.653*sin(a),r*.078,r*.078,[(1,.042),(.01,.049)],7)

    def emblem(self,y,d=.04,r=.056):
        """Inlaid night road, with a separate bezel and two polished strokes."""
        self.ellipse('black',0,y,r,r*.82,[(1.03,d-.015),(1.,d),(.01,d)])
        self.ellipse('mirror',0,y,r,r*.82,[(1,d),(.92,d+.006),(.842,d+.005)])
        for s in (-1,1):
            self.line('mirror',[(s*.67*r,y+.17*r),(s*.33*r,y-.21*r),(s*.07*r,y+.428*r)],d+.006,.005)
            self.line('metal',[(s*.23*r,y-.45*r),(0,y-.61*r)],d+.005,.003)
