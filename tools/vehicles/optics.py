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
        self.p=body.p
        self.m=body.m
        self.face=face

    def line(self,key,pts,d,r=.005,n=6):
        self.m.tube(key,[self.face(x,y,d) for x,y in pts],r,n)

    def bowl(self,points,s,finish='opal',d=.012,edge='metal'):
        """Concentric domed lens carrier and a bevel, following the bumper wrap."""
        curve=contour(points)
        a,b=(sum(x)/len(curve) for x in zip(*curve))
        def row(scale,h):
            return [self.face(s*(a+(x-a)*scale),b+(y-b)*scale,h) for x,y in curve]
        self.m.strip('rubber',row(1.033,-.004),row(1.027,d),loop=True)
        self.m.strip(edge,row(1.027,d),row(.973,d+.009),loop=True)
        self.m.parts[finish].grid([row(.974,d+.009),row(.815,d+.005),row(.54,d+.009),row(.003,d+.013)],loop=True)

    def ellipse(self,key,x,y,w,h,profile,n=28,sharp=1.):
        self.m.patch(key,steps(0,TAU,n)[:-1],profile,
            lambda a,t:self.face(x+w*t[0]*signed_cube(cos(a),sharp),y+h*t[0]*signed_cube(sin(a),sharp),t[1]),
            loop=True)

    def projector(self,x,y,r,d=.034):
        ring=lambda k,q:self.ellipse(k,x,y,r,r*.976,q)
        ring('black',[(1.09,d-.014),(1.04,d+.002),(.004,d+.002)])
        ring('mirror',[(1,d),(.962,d+.008),(.881,d+.009),(.749,d+.002)])
        ring('opal',[(.758,d+.004),(.561,d+.016),(.001,d+.019)])
        ring('lamp',[(.575,d+.016),(.49,d+.021),(.18,d+.026),(.001,d+.026)])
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


def compact(body,dir,face,patch,segment,rect,lip):
    p,m=body.p,body.m
    o=Optics(body,face)
    yaris=p.name=='yarix'
    plus=p.name=='volf'
    if dir>0:
        # Grilles are bounded by their own curved bezels. Lower splitters remain
        # independent parts so both kits can be fitted to each wheelbase.
        if yaris:
            o.bowl([(-.317,.609),(-.277,.546),(0,.516),(.277,.546),(.317,.609),(0,.627)],1,'vent',.008,'rubber')
            o.emblem(.606,.042,.06)
            lower=(.454,.359,.084)
        elif plus:
            o.bowl([(-.396,.752),(-.359,.596),(0,.58),(.359,.596),(.396,.752),(0,.746)],1,'vent',.009,'rubber')
            for y in [.61,.65,.69,.73]:
                segment('metal' if y==.73 else 'rubber',(-.366,y),(.366,y),.009,.034)
            o.emblem(.672,.052,.09)
            lower=(.465,.344,.113)
        else:
            o.bowl([(-.44,.725),(-.332,.61),(0,.576),(.332,.61),(.44,.725),(0,.7)],1,'vent',.009)
            for s in (-1,1):
                o.line('mirror',[(0,.623),(s*.148,.646),(s*.269,.699),(s*.42,.717)],.037,.012)
            o.emblem(.643,.051,.069)
            lower=(.527,.354,.099)
        w,y,h=lower
        o.ellipse('vent',0,y,w,h,[(1,.006),(.89,.017),(.63,.014),(.003,.018)],48,.45)
        o.ellipse('rubber',0,y,w,h,[(1.032,.002),(.999,.024),(.953,.02)],48,.45)
        for i in range(-2,3):
            a=w*(.946-i*i*.013)
            segment('rubber',(-a,y+i*h*.316),(a,y+i*h*.316),.008,.029)
        for s in [-1,1]:
            turn='turnL' if s<0 else 'turnR'
            if yaris:
                # Rounded triangular lamps and small upper grille.
                o.bowl([(.414,.531),(.511,.499),(.76,.524),(.808,.631),(.767,.741),
                        (.674,.759),(.514,.663)],s)
                o.projector(s*.643,.627,.101)
                o.ellipse('amber',s*.498,.56,.053,.033,[(1,.035),(.01,.046)],22)
                rect(turn,s*.498,.561,.059,.032,.048)
                o.line('mirror',[(s*.52,.607),(s*.571,.686),(s*.683,.74),(s*.758,.72)],.036)
                segment('rubber',(s*.332,.485),(s*.817,.463),.022,.018)
                o.ellipse('rubber',s*.654,.342,.127,.069,[(1,.009),(.826,.019),(.01,.016)],32,.64)
                o.projector(s*.669,.341,.045,.027)
            elif plus:
                o.bowl([(.39,.732),(.409,.616),(.535,.568),(.771,.567),(.832,.657),
                        (.805,.763),(.663,.782),(.536,.756)],s,'opal',.011,'black')
                o.projector(s*.684,.675,.089)
                o.projector(s*.496,.674,.062)
                o.line('amber',[(s*.443,.61),(s*.54,.591),(s*.67,.588),(s*.776,.59)],.04,.012)
                segment(turn,(s*.443,.611),(s*.559,.592),.009,.053)
                segment('rubber',(s*.274,.516),(s*.818,.513),.023,.017)
                o.bowl([(.512,.399),(.516,.272),(.779,.268),(.816,.414)],s,'vent',.006,'rubber')
                for j in range(3):
                    segment('rubber',(s*.534,.294+.043*j),(s*.788,.296+.043*j),.009,.027)
                o.projector(s*.705,.345,.056,.037)
            else:
                o.bowl([(.369,.649),(.434,.591),(.763,.565),(.846,.668),(.823,.771),
                        (.72,.764),(.549,.724)],s)
                o.projector(s*.684,.672,.078)
                o.projector(s*.526,.652,.055)
                o.line('mirror',[(s*.416,.616),(s*.566,.597),(s*.727,.594),(s*.791,.634)],.041,.007)
                o.line('amber',[(s*.79,.655),(s*.808,.708),(s*.803,.749)],.037,.02)
                segment(turn,(s*.798,.656),(s*.813,.703),.011,.057)
                o.bowl([(.58,.261),(.791,.259),(.803,.414),(.652,.379)],s,'rubber',.006,'metal')
                o.projector(s*.723,.328,.053)
            segment('front1__accent',(s*.854,.244),(s*.494,.207),.029,.054)
            for i in range(2):
                segment('front2__carbon',(s*.87,.204+i*.09),(s*.561,.176+i*.064),.022,.086)
        lip('front1__accent',.113,p.clearance-.017,.03)
        lip('front2__carbon',.165,p.clearance-.029,.075)
    else:
        o.emblem(.783 if not yaris else .759,.041,.064)
        rect('rubber',0,.482,.559,.176,.023)
        rect('metal',0,.482,.536,.16,.03)
        rect('plate',0,.482,.517,.146,.038,18)
        rect('metal' if not yaris else 'paint',0,.594,.583,.044,.032)
        for s in [-1,1]:
            turn='turnL' if s<0 else 'turnR'
            if yaris:
                o.bowl([(.557,.56),(.73,.521),(.846,.603),(.832,.859),(.777,.941),(.641,.889),
                        (.582,.766)],s,'ruby',.012,'lens')
                o.ruby(s*.719,.807,.093)
                o.ellipse('opal',s*.714,.674,.128,.044,[(1,.029),(.8,.041),(.003,.045)],32,.55)
                rect(turn,s*.768,.673,.093,.048,.052)
                rect('reverse',s*.658,.673,.069,.046,.05)
                segment('tail',(s*.626,.598),(s*.778,.604),.02,.046)
                segment('rubber',(s*.293,.436),(s*.841,.447),.023,.021)
            elif plus:
                o.bowl([(.304,.753),(.431,.659),(.706,.636),(.841,.714),(.817,.909),
                        (.671,.926),(.379,.872)],s,'ruby',.013,'lens')
                o.ruby(s*.693,.781,.122)
                o.ruby(s*.453,.777,.09)
                segment('seam',(s*.565,.678),(s*.565,.894),.006,.048)
                rect(turn,s*.693,.784,.091,.04,.049)
                rect('reverse',s*.453,.779,.063,.051,.049)
                segment('rubber',(s*.298,.49),(s*.812,.487),.023,.023)
            else:
                o.bowl([(.478,.706),(.563,.658),(.823,.673),(.849,.97),(.765,1.031),
                        (.656,.915)],s,'ruby',.013,'lens')
                o.ruby(s*.751,.912,.08)
                o.ruby(s*.697,.757,.077)
                o.line('opal',[(s*.521,.707),(s*.577,.743),(s*.602,.784)],.043,.028)
                rect('reverse',s*.559,.738,.056,.043,.064)
                segment(turn,(s*.718,.917),(s*.789,.917),.016,.05)
                o.line('tail',[(s*.606,.693),(s*.756,.695),(s*.817,.718),(s*.824,.916)],.041,.011)
            edge=[(s*.678,p.boot-.008),(s*.497,.922 if not yaris else .882),
                  (s*.373,.814),(s*.311,.613),(s*.307,.401),(s*.269,.369),(0,.363)]
            for a,b in zip(edge,edge[1:]):
                segment('seam',a,b,.0038,.008)
            segment('lamp',(s*.174,.57),(s*.109,.57),.005,.041)
            segment('ruby',(s*.566,.319),(s*.779,.329),.018,.026)
            segment('rear1__accent',(s*.818,.26),(s*.389,.204),.029,.043)
            for i in range(3):
                m.box('rear2__carbon',(s*(.27+i*.137),p.clearance+.016,-2.254),(.026,.138,.235))
            for x in (.34,.788):
                o.ellipse('black',s*x,.398,.014,.014,[(1,.017),(.002,.021)],14)
                o.ellipse('paint',s*x,.398,.011,.011,[(1,.021),(.01,.022)],14)
        tip=face(-.589,.214,.051)
        m.ring('metal',tip,[(.052,.059),(.051,-.026),(.042,-.03),(.041,.007)])
        m.ring('black',tip,[(.042,-.01),(.002,.009)])
        lip('rear1__accent',.101,p.clearance-.009,.033)
        lip('rear2__carbon',.127,p.clearance-.016,.074)
