"""Individual city car fascia stampings. All dimensions precede Body.form()."""
from math import pi, sin, cos
from mesh import steps, mix, ramp, lerp
from optics import Optics
from surfaces import END
import yarix
import verto
import volf_series


def compact(body,direction,face,segment,rect,lip):
    p,m=body.p,body.m
    small=p.name=='yarix'
    plus=p.name=='volf'
    def wrapped(x,y,d):
        """Continue the lens carrier around the corner on the return of the wing."""
        s=1 if x>=0 else -1
        if p.name=='verto' and direction>0:
            # Higher bonnet lip meets the original pre-facelift lamp carriers.
            y+=.038*ramp(.43,.75,y)
        w=body.width(direction*END,y)
        u=abs(x)
        turn=ramp(.768,w,u)
        if u<w:
            return face(x+s*.68*d*turn,y,d*(1+.56*turn))
        z=direction*(END-(u-w))
        return body.sill(s,z+direction*d*1.56*(1-ramp(w,w+.109,u)),y,.68*d)
    o=Optics(body,wrapped)
    def line(key,pts,d,r=.004):
        # Subdivide long spans to match the forming tool instead of bridging
        # the hollow in the tailgate or intersecting a lamp at the corner.
        path=[]
        for a,b in zip(pts,pts[1:]):
            n=max(1,int(max(abs(a[0]-b[0]),abs(a[1]-b[1]))/.042+.9))
            path.extend(lerp(a,b,t) for t in steps(0,1,n)[:-1])
        o.line(key,path+[pts[-1]],d,r,5)
    front=direction>0
    plate={'yarix':.463,'volf':.504,'verto':.419}[p.name] if front else body.plate
    w=.463 if front else .517
    h=.12 if front else .146
    # Rolled surround with painted recess and stepped stainless mount.
    for mat,pad,d in [('paint',.049,.005),('black',.024,.019),('metal',.012,.026)]:
        rect(mat,0,plate,w+pad,h+pad*.84,d,18)
    rect('frontplate' if front else 'plate',0,plate,w,h,.031,18)
    if front:
        lip('front1__accent',.087,p.clearance-.018,.026)
        lip('front2__carbon',.136,p.clearance-.031,.056)
        # The lower bumper rolls into a black valance. Its ends are capped.
        def edge(x,t):
            y=p.clearance+.007+.021*x*x
            rise=(.07+.021*ramp(.479,.837,abs(x)))*t
            return face(x,y+rise,.002+.031*(1-t)**2*(1-ramp(.762,.878,abs(x))))
        m.patch('paint',steps(-.879,.879,42),[0,.16,.54,1],edge)
        m.tube('rubber',[edge(x,0) for x in steps(-.859,.859,39)],.012)
        if small:
            yarix.nose_grilles(body,o,face)
        elif plus:
            volf_series.grille(o,line,segment)
        else:
            verto.grille(o,line)
        for s in [-1,1]:
            turn='turnL' if s<0 else 'turnR'
            if small:
                yarix.front_lamp(body,s)
                yarix.front_bumper(body,s,wrapped)
            elif plus:
                volf_series.head(o,s,line,segment,turn)
            else:
                verto.headlamp(o,line,s,turn)
            segment('front1__accent',(s*.854,.244),(s*.494,.207),.024,.054)
            for i in range(2):
                segment('front2__carbon',(s*.87,.204+i*.09),(s*.561,.176+i*.064),.022,.086)
        return

    # A different tailgate aperture and number plate position for each body.
    emblem={'yarix':.866,'volf':.857,'verto':.898}[p.name]
    o.emblem(.992 if plus else emblem,.025,.065 if plus else .056)
    if small:
        o.ellipse('black',0,.657,.028,.039,[(1,.003),(.84,.017),(.004,.021)],20,.754)
        o.ellipse('mirror',0,.668,.016,.016,[(1,.017),(.01,.023)],16)
    elif not plus:
        rect('paint',0,plate+.107,.68,.035,.037,23)
        segment('mirror',(-.311,plate+.091),(.311,plate+.091),.004,.048)
    def optic(x,y,r,inner,mode):
        o.ellipse('lens',x,y,r,r,[(1.04,.015),(.96,.022),(.006,.023)],28)
        o.ellipse('opal' if plus else 'metal',x,y,r,r,[(.974,.023),(.892,.031),(.03,.029)],28)
        o.ellipse('tail',x,y,r,r,[(.886,.031),(.752,.034),(.659,.031)],28)
        o.ellipse(inner,x,y,r,r,[(.639,.032),(.491,.038),(.004,.039)],24)
        o.ellipse(mode,x,y,r*.327,r*.332,[(1,.041),(.003,.043)],16)
        for angle in steps(0,2*pi,14)[:-1]:
            o.ellipse('ruby',x+cos(angle)*r*.766,y+sin(angle)*r*.766,r*.049,r*.054,[(1,.032),(.01,.036)],6)
    for s in [-1,1]:
        turn='turnL' if s<0 else 'turnR'
        if small:
            edge=yarix.rear_lamp(body,s,o,line)
        elif plus:
            edge=volf_series.rear(o,s,line,turn)
        else:
            edge=verto.tail(o,line,s,turn)
        line('seam',[(s*x,y) for x,y in edge],.008,.0041)
        segment('lamp',(s*.173,plate+.083),(s*.122,plate+.083),.004,.036)
        if not small:
            y=.314 if plus else .486
            line('black',[(s*.624,y),(s*.823,y+.011)],.014,.02)
            line('ruby',[(s*.627,y),(s*.821,y+.012)],.022,.015)
            for x in (.344,.785):
                o.ellipse('seam',s*x,.398,.015,.014,[(1,.009),(.725,.012)],14)
        segment('rear1__accent',(s*.818,.26),(s*.389,.204),.025,.033)
        for i in range(3):
            m.box('rear2__carbon',(s*(.27+i*.137),p.clearance+.016,-2.254),(.026,.138,.235))
    if plus:
        m.patch('rubber',steps(-.866,.866,38),[0,.33,.72,1],
                lambda x,t:face(x,p.clearance+t*(.12+.017*x*x),.009))
    m.tube('rubber',[face(x,p.clearance+.012+.012*x*x,.007) for x in steps(-.862,.862,31)],.014,6)
    tip=face(-.589,p.clearance+.041,.016)
    m.ring('metal',tip,[(.043,.036),(.042,-.017),(.035,-.021),(.034,.007)])
    m.ring('black',tip,[(.035,-.017),(.002,.009)])
    lip('rear1__accent',.101,p.clearance-.009,.033)
    lip('rear2__carbon',.127,p.clearance-.016,.074)
