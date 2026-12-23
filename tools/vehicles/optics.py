"""Recessed light assemblies, cooling inlets and stamped badges in bumper coordinates."""
from math import cos, sin, pi
from mesh import steps, signed_cube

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
    def __init__(self,body,face):
        self.body=body
        self.p=body.p
        self.m=body.m
        self.face=face

    def line(self,key,pts,d,r=.005,n=6):
        self.m.tube(key,[self.face(x,y,d) for x,y in pts],r,n)

    def bowl(self,points,s,finish='opal',d=.012,edge='metal',samples=5):
        """Concentric domed lens carrier and a bevel, following the bumper wrap."""
        curve=contour(points,samples)
        a,b=(sum(x)/len(curve) for x in zip(*curve))
        def row(scale,h):
            return [self.face(s*(a+(x-a)*scale),b+(y-b)*scale,h) for x,y in curve]
        self.m.strip('rubber',row(1.033,-.004),row(1.027,d),loop=True)
        self.m.strip(edge,row(1.027,d),row(.973,d+.009),loop=True)
        rings=[row(.974,d+.009),row(.815,d+.005),row(.54,d+.009),row(.003,d+.013)]
        if max(abs(x) for x,y in curve)>.875 and self.p.compact:
            rings=[row(t,d+.009+.004*(1-t)) for t in [.975,.912,.837,.752,.671,.58,.483,.351,.19,.003]]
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
        ring('black',[(1.09,d-.014),(1.04,d+.002),(.004,d+.002)])
        ring('mirror',[(1,d),(.962,d+.008),(.881,d+.009),(.749,d+.002)])
        ring('opal',[(.758,d+.004),(.561,d+.016),(.001,d+.019)])
        ring('lamp',[(.461,d+.016),(.414,d+.021),(.18,d+.026),(.001,d+.026)])
        # Cut facets on the lower silvered reflector.
        for a in steps(3.41,5.92,9):
            self.line('mirror',[(x+r*t*cos(a),y+r*t*sin(a)) for t in [.62,.84]],d+.011,.0019,4)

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
