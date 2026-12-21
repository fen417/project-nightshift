"""Individual city car fascia stampings. All dimensions precede Body.form()."""
from math import pi, sin, cos
from mesh import steps, mix, ramp, lerp
from optics import Optics
from surfaces import END


def compact(body,direction,face,segment,rect,lip):
    p,m=body.p,body.m
    small=p.name=='yarix'
    plus=p.name=='volf'
    def wrapped(x,y,d):
        """Continue the lens carrier around the corner on the return of the wing."""
        s=1 if x>=0 else -1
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
    plate={'yarix':.463,'volf':.477,'verto':.419}[p.name] if front else body.plate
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
            # Soft double arch with the emblem in a dip above the grille.
            for s in [-1,1]:
                def grille(u,v):
                    y=.564+.019*ramp(0,.128,u)+.073*v
                    return face(s*u,y,.013)
                xs=steps(0,.36,15)
                m.patch('vent',xs,[0,.36,.65,1],grille)
                for t in [0,1]:
                    m.tube('metal',[grille(x,t) for x in xs],.006)
                line('paint',[(0,.684),(s*.132,.69),(s*.396,.664)],.004,.006)
                line('seam',[(s*.36,.579),(s*.407,.579),(s*.439,.582)],.012)
            o.emblem(.684,.025,.046)
            o.bowl([(-.437,.359),(-.372,.258),(0,.245),(.372,.258),(.437,.359),(0,.36)],1,'vent',.006,'rubber')
        elif plus:
            # Black three-bar grille, wide at the upper edge.
            o.bowl([(-.416,.728),(-.323,.57),(0,.559),(.323,.57),(.416,.728),(0,.732)],1,'black',.007,'rubber')
            for j in range(3):
                y=.585+.057*j
                a=.325+j*.031
                line('metal',[(-a,y+.01),(0,y),(a,y+.01)],.028,.012)
                line('mirror',[(-a,y+.013),(0,y+.003),(a,y+.013)],.035,.0031)
            o.emblem(.649,.052,.089)
            o.bowl([(-.442,.403),(-.495,.251),(0,.236),(.495,.251),(.442,.403),(0,.403)],1,'vent',.008,'rubber')
            for j in range(4):
                segment('rubber',(-.466+j*.011,.263+j*.035),(.466-j*.011,.263+j*.035),.007,.031)
        else:
            # Shallow V, a painted bridge below it and a bonnet scallop.
            o.bowl([(-.562,.685),(-.514,.61),(0,.56),(.514,.61),(.562,.685),(0,.63)],1,'vent',.009,'rubber')
            for s in (-1,1):
                line('paint',[(0,.575),(s*.121,.593),(s*.509,.623),(s*.546,.646)],.029,.017)
                line('mirror',[(0,.562),(s*.113,.577),(s*.533,.609)],.038,.004)
                line('seam',[(0,.755),(s*.092,.747),(s*.163,.717),(s*.461,.73),(s*.626,.739)],.007)
            o.emblem(.652,.047,.081)
            o.bowl([(-.481,.343),(-.411,.228),(0,.211),(.411,.228),(.481,.343),(0,.348)],1,'vent',.006,'rubber')
        for s in [-1,1]:
            turn='turnL' if s<0 else 'turnR'
            if small:
                # A single broad silver reflector and separate outer indicator.
                o.bowl([(.441,.561),(.516,.558),(.768,.562),(.873,.594),(.91,.649),
                        (.803,.684),(.648,.678),(.514,.631)],s,'metal',.009,'rubber')
                o.ellipse('mirror',s*.637,.623,.127,.068,[(1,.025),(.84,.021),(.001,.019)],26,.87)
                o.projector(s*.633,.615,.065,.023)
                o.bowl([(.78,.572),(.836,.582),(.888,.609),(.855,.646),(.812,.637)],s,'amber',.015,'opal')
                line(turn,[(s*.808,.594),(s*.858,.604),(s*.859,.635)],.032,.011)
                line('metal',[(s*.485,.576),(s*.572,.574),(s*.763,.576)],.029,.006)
                line('seam',[(s*.293,.368),(s*.629,.366),(s*.868,.387),(s*1.036,.401)],.008)
                o.ellipse('paint',s*.647,.313,.109,.043,[(1,.003),(.768,.014),(.01,.011)],24,.58)
                o.ellipse('metal',s*.602,.472,.027,.026,[(1,.009),(.91,.01)],18)
            elif plus:
                o.bowl([(.4,.571),(.498,.565),(.72,.571),(.865,.604),(.933,.69),
                        (.825,.718),(.654,.708),(.487,.691)],s,'metal',.009,'black')
                o.projector(s*.715,.647,.072,.023)
                o.projector(s*.526,.63,.054,.021)
                line('mirror',[(s*.406,.579),(s*.592,.579),(s*.763,.589),(s*.871,.624)],.027,.005)
                line(turn,[(s*.626,.581),(s*.741,.589),(s*.856,.616)],.036,.0075)
                line('rubber',[(s*.323,.478),(s*.388,.484),(s*.756,.501),(s*.882,.501),(s*.975,.497)],.021,.032)
                o.bowl([(.497,.392),(.543,.264),(.78,.273),(.844,.403)],s,'vent',.005,'rubber')
                for j in range(3):
                    segment('rubber',(s*(.535-.009*j),.288+.041*j),(s*.793,.291+.042*j),.007,.026)
                o.projector(s*.72,.336,.047,.029)
            else:
                # Small main lamps sit low in tall swept outer clear housings.
                o.bowl([(.593,.569),(.763,.586),(.877,.613),(.964,.708),(.888,.757),
                        (.798,.76),(.73,.727),(.655,.663)],s,'metal',.009,'black')
                o.projector(s*.766,.652,.071,.024)
                o.projector(s*.657,.614,.04,.025)
                line('mirror',[(s*.612,.58),(s*.733,.601),(s*.837,.622),(s*.91,.663)],.027,.006)
                o.ellipse('opal',s*.815,.722,.065,.025,[(1,.019),(.69,.026),(.005,.026)],19,.72)
                line(turn,[(s*.786,.721),(s*.852,.726)],.034,.009)
                o.bowl([(.539,.351),(.586,.248),(.809,.26),(.844,.367)],s,'vent',.006,'rubber')
                o.projector(s*.727,.311,.043,.027)
            segment('front1__accent',(s*.854,.244),(s*.494,.207),.024,.054)
            for i in range(2):
                segment('front2__carbon',(s*.87,.204+i*.09),(s*.561,.176+i*.064),.022,.086)
        return

    # A different tailgate aperture and number plate position for each body.
    emblem={'yarix':.866,'volf':.857,'verto':.898}[p.name]
    o.emblem(emblem,.025,.065 if plus else .056)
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
            o.bowl([(.539,.723),(.681,.716),(.855,.724),(.994,.806),(.985,.903),
                    (.861,.92),(.613,.913),(.559,.875)],s,'ruby',.009,'lens')
            o.bowl([(.549,.839),(.708,.856),(.858,.86),(.973,.876),(.942,.902),
                    (.811,.908),(.631,.902),(.572,.885)],s,'opal',.016,'lens')
            line('tail',[(s*.602,.754),(s*.757,.752),(s*.849,.764),(s*.933,.8)],.026,.014)
            line(turn,[(s*.596,.866),(s*.694,.873)],.037,.013)
            line('reverse',[(s*.744,.878),(s*.832,.882)],.037,.015)
            edge=[(.571,.945),(.54,.866),(.521,.735),(.517,.623),(.498,.589),(.461,.574),(0,.573)]
            line('seam',[(s*.525,.674),(s*.743,.678),(s*.858,.681),(s*1.066,.671)],.012)
            line('rubber',[(s*.299,.347),(s*.494,.336),(s*.83,.351),(s*.917,.357)],.006,.004)
        elif plus:
            o.bowl([(.362,.77),(.524,.771),(.798,.788),(.964,.814),(1.01,.936),
                    (.907,.974),(.754,.963),(.502,.928),(.409,.888)],s,'lens',.008,'rubber')
            optic(s*.709,.874,.088,'opal',turn)
            optic(s*.486,.85,.068,'opal','reverse')
            edge=[(.584,1.038),(.583,.931),(.582,.766),(.567,.574),(.54,.535),(.49,.521),(0,.517)]
            line('black',[(s*.583,.938),(s*.582,.769)],.029,.005)
            line('lens',[(s*.814,.816),(s*.892,.831),(s*.958,.851)],.024,.013)
            line('seam',[(s*.581,.762),(s*.844,.771),(s*.927,.772)],.01)
        else:
            o.bowl([(.653,.683),(.745,.69),(.898,.71),(1.009,.876),(.977,1.005),
                    (.882,1.054),(.806,1.044),(.754,.968)],s,'metal',.011,'black')
            optic(s*.807,.883,.081,'ruby','tail')
            o.ellipse('ruby',s*.802,.764,.083,.045,[(1,.021),(.834,.034),(.01,.035)],24,.76)
            o.ellipse('reverse',s*.811,.748,.052,.019,[(1,.036),(.01,.039)],20,.72)
            o.ellipse('lens',s*.846,.996,.059,.039,[(1,.025),(.871,.032),(.001,.033)],23)
            line(turn,[(s*.824,.99),(s*.866,1.001)],.04,.012)
            line('tail',[(s*.89,.745),(s*.931,.818),(s*.96,.923)],.031,.011)
            edge=[(.763,1.081),(.718,.972),(.68,.853),(.622,.659),(.588,.547),(.536,.503),(.451,.492),(0,.492)]
            line('seam',[(s*.631,.664),(s*.755,.669),(s*.865,.682),(s*.999,.703)],.01)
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
