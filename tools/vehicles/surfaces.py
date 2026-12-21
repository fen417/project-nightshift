"""Parametric fenders, aperture, bonnet, greenhouse and door skins."""
from math import cos, sin, pi, sqrt, exp
from mesh import ramp, steps, mix

WHEEL = 1.34
END = 2.235


class Body:
    def __init__(self, model, shell):
        self.p = model
        self.m = shell
        self.base_radius = .405 if model.name != 'suv' else .427

    def deck(self,z):
        p=self.p
        h=p.belt + .018*ramp(p.screen,p.back,z)
        h=mix(h,p.nose,ramp(p.screen+.04,END,z))
        h=mix(h,p.boot,ramp(p.back,-END,z))
        return h

    def arch(self,z):
        return abs(abs(z)-WHEEL)

    def shoulder(self,z):
        return max(self.deck(z)-.07,.758+.032*ramp(.54,.07,self.arch(z)))*ramp(END+.1,1.861,abs(z))+(self.deck(z)-.07)*(1-ramp(END+.1,1.861,abs(z)))

    def width(self,z,y):
        p=self.p
        dist=self.arch(z)
        swell=p.haunch*exp(-((dist/.46)**2))*(1.08 if z<0 else .95)
        end=ramp(1.9,END,abs(z))
        level=(y-p.clearance)/(self.shoulder(z)-p.clearance)
        lower=(1-ramp(0,.262,level))*(.043+end*.026)
        valley=p.undercut*(1-ramp(.46,1.08,abs(z)))*exp(-((level-.5)/.285)**2)
        crease=.013*exp(-((level-.885)/.083)**2)
        return .923+swell-end*.045+crease-lower-valley+.019*cos((level-.39)*pi)*ramp(1.65,2.23,abs(z))

    def sill(self,s,z,y,out=0):
        return (s*(self.width(z,y)+out),y,z)

    def shoulder_point(self,s,z,t):
        y=self.shoulder(z)
        w=self.width(z,y)
        # Crown is far more rounded than the small concave return at the rail.
        swell=(.031 if self.p.exotic else .024)*exp(-((self.arch(z)/.58)**2))
        return (s*mix(w,self.base(z),t**1.48),mix(y,self.deck(z),1-(1-t)**2)+(.015+swell)*sin(t*pi),z)

    def base(self,z):
        return (.81 if not self.p.tall else .834)+.016*exp(-((z+.55)**2))-.025*ramp(1.4,END,abs(z))

    def top(self,x,z,rise=0):
        p=self.p
        width=self.base(z)
        u=x/width
        crown=.03*(1-u*u)
        t=ramp(p.screen,p.screen+.27,z)*ramp(END,END-.28,z)
        channel=exp(-(((abs(u)-(.55+.095*(z-1)))/.077)**2))
        h=self.deck(z)+crown+t*(channel*.014-.009*exp(-(((abs(u)-.72)/.11)**2)))+rise
        if p.name=='fastback':
            h+=.085*t*exp(-((u/.54)**6))
        if p.name=='sport' and z<p.back:
            h+=.041*ramp(p.back,-2.01,z)*exp(-((u/.71)**6))*ramp(-END,-2.,z)
        return (x,h,z)

    def opening(self,s,center,r=None):
        r=r or self.base_radius
        bottom=self.p.clearance
        pairs=[(center-r,bottom),(center-r,.34)]
        pairs.extend((center-r*cos(a),.34+r*sin(a)) for a in steps(0,pi,36)[1:])
        pairs.append((center+r,bottom))
        return [self.sill(s,z,y) for z,y in pairs]

    def flanks(self):
        p,m=self.p,self.m
        first,second=self.opening(1,-WHEEL),self.opening(1,WHEEL)
        def span(a,b,n):
            return [(0,p.clearance,z) for z in steps(a,b,n)]
        rows=(span(-END,first[0][2],9)[:-1]+first+
              span(first[-1][2],second[0][2],36)[1:-1]+second+
              span(second[-1][2],END,9)[1:])
        # The outside is continuous, including the quarter-panel along each wheel cutout.
        for side in [-1,1]:
            m.patch('paint',rows,[0,.052,.12,.19,.31,.43,.58,.72,.82,.864,.902,.939,.975,1.],
                    lambda a,t:self.sill(side,a[2],mix(a[1],self.shoulder(a[2]),t)))
            js=sorted(set([a[2] for a in rows]+[p.screen,p.back]))
            m.patch('paint',js,[0,.09,.2,.35,.53,.75,.91,1],lambda z,t:self.shoulder_point(side,z,t))
            for center in (-WHEEL,WHEEL):
                edge=self.opening(side,center)
                rim=self.opening(side,center,self.base_radius+.033)
                m.patch('paint',list(zip(edge,rim)),[0,.14,.72,1.],
                        lambda pair,t:(mix(pair[0][0],pair[1][0],t)+side*.011*sin(t*pi),mix(pair[0][1],pair[1][1],t),mix(pair[0][2],pair[1][2],t)))
                m.strip('black',edge,[(side*.592,y,z) for x,y,z in edge])
                m.strip('rubber',[(side*.592,y,z) for x,y,z in edge],[(side*.584,.38,center)]*len(edge))
                widened=self.opening(side,center,self.base_radius+.069)
                for j,(a,b,offset) in enumerate([(edge,rim,.067),(rim,widened,.067)]):
                    inner=[(x+side*(.014 if not j else offset),y,z) for x,y,z in a]
                    outer=[(x+side*(offset if not j else .005),y,z) for x,y,z in b]
                    m.strip('body1__accent' if not j else 'body1__paint',inner,outer)
                if p.name=='suv':
                    m.tube('rubber',rim,.023,8)
            self.door(side)
        m.box('black',(0,p.clearance+.036,0),(1.222,.07,4.26))
        m.box('black',(0,p.clearance+.046,0),(1.799,.079,1.85))
        for end in [-1,1]:
            m.box('black',(0,p.clearance+.047,end*1.953),(1.707,.092,.364))

    def door(self,s):
        m,p=self.m,self.p
        z1=.809 if p.four else .878
        z0=-.86 if p.four else -.809
        for z in ([z0,-.166,z1] if p.four else [z0,z1]):
            bottom=p.clearance+.095
            seam=[self.sill(s,z-.04*ramp(.67,.26,h),h,.002) for h in steps(bottom,self.shoulder(z),18)]
            seam.extend(self.shoulder_point(s,z,t) for t in [.17,.32,.53,.75,1.])
            m.tube('seam',seam,.004,5)
        m.tube('seam',[self.sill(s,z,p.clearance+.097,.002) for z in steps(z0-.04,z1-.04,32)],.004,5)
        for z in ([-.657,-.051] if p.four else [-.589]):
            y=self.shoulder(z)-.068
            x=s*(self.width(z,y)+.007)
            m.pod('black',(x,y,z),(.025,.041,.191),.49,12,5)
            m.pod('metal',(x+s*.012,y+.004,z),(.022,.021,.164),.52,12,4)
        m.patch('rubber',steps(-.932,.932,12),[0,.5,1.],lambda z,t:self.sill(s,z,p.clearance+t*.043,.022))
        for j in [1,2]:
            pts=steps(-.936,.936,22)
            def skirt(z,t):
                lift=(.081 if j==1 else .161)*ramp(.32,.945,-z)
                h=p.clearance+.008+t*(.054+lift)
                return self.sill(s,z,h,(.065 if j==1 else .084)*(1-t*.89))
            m.patch('skirts'+str(j)+'__accent',pts,[0,.35,.81,1],skirt)
            m.tube('skirts'+str(j)+'__metal',[skirt(z,.04) for z in pts],.009,5)
        if p.exotic:
            m.patch('vent',steps(0,1,8),steps(.28,.713,10),
                    lambda t,h:self.sill(s,mix(-.81,-.63+(h-.28)*.78,t),h,.007))
        if p.name=='fastback':
            for z in [.492,.583,.674]:
                m.patch('black',[0,.6,1],steps(.527,.69,8),
                        lambda t,h:self.sill(s,z+(h-.54)*.31+.053*t,h,.007))
        m.patch('decal__sticker',steps(-.407,.407,32),steps(.369,.66,12),lambda z,h:self.sill(s,z,h,.017))
        for j in range(3):
            m.patch('vinyl__accent',steps(0,1,7),steps(.283,.72,19),
                    lambda t,h:self.sill(s,-.79+.254*j+.895*(h-.28)+.159*t,h,.01))
        for j in range(2):
            m.patch('stripe__accent',steps(-.862,.849,42),[0,.5,1],
                    lambda z,t:self.sill(s,z,.281+.084*j+.048*t+.068*ramp(-.37,-.97,z),.011))

    def upper(self):
        m,p=self.m,self.p
        # Hood and luggage lid stop at the edge of the glass. The cabin is open inside.
        for a,b,key in [(-END,p.back,'paint'),(p.screen,END,'hood')]:
            m.patch(key,steps(-1,1,32),steps(a,b,19),lambda u,z:self.top(u*self.base(z),z))
            for s in [-1,1]:
                m.tube('seam',[self.top(s*(self.base(z)-.01),z,.002) for z in steps(a,b,32)],.004,5)
                m.patch('stripe__accent',steps(.15,.245,4),steps(a,b,22),lambda u,z:self.top(s*u,z,.004))
        if p.name=='sport':
            for i in range(6):
                z=-1.487-.089*i
                m.patch('carbon',steps(-.462,.462,14),[0,1],lambda x,t:self.top(x,z-.053*t,.011+.012*t))
        for s in [-1,1]:
            for j in range(6):
                z=p.screen+.197+.079*j
                m.patch('hood2__vent',steps(.255,.476,8),[0.,1.],lambda x,t:self.top(s*x,z+.052*t,.009))
                m.patch('hood2__carbon',steps(.25,.483,8),[0.,1.],lambda x,t:self.top(s*x,z+.024*t,.011+.023*t))

    def window(self,s,u,v,extrude=0):
        p=self.p
        z=mix(mix(p.back,p.screen,u),mix(p.sail,p.crown,u),v)
        x=mix(self.base(z),p.roof_width,v)+.026*sin(pi*v)+extrude
        lift=.035 if p.tall else (.087 if p.exotic else .076)
        y=mix(self.deck(mix(p.back,p.screen,u)),p.height-.063+.027*sin(pi*u),v)+lift*sin(pi*v)
        return s*x,y,z

    def screen(self,front,u,v):
        p=self.p
        x,y,z=self.window(1,int(front),v)
        f=(1-u*u)
        return x*u,y+f*mix(.03,.045,v),z+(.07 if front else -.084)*f*sin(v*pi)

    def roof(self,u,v,rise=0):
        x,y,z=self.window(1,v,1)
        return x*u,y+.045*(1-u*u)+rise,z

    def cabin(self):
        p,m=self.p,self.m
        m.patch('roof',steps(-1,1,20),steps(0,1,16),self.roof)
        for s in [-1,1]:
            m.patch('stripe__accent',steps(.15,.245,4),steps(0,1,16),lambda x,u:self.roof(s*x/p.roof_width,u,.004))
            sides=steps(0,1,24)
            height=steps(0,1,12)
            m.patch('tint',sides,height,lambda u,v:self.window(s,u,v))
            c=.068 if p.tall else .16 if p.name=='sport' else .117
            for j,(left,right) in enumerate([(0,c),(.965,1)]):
                def pillar(t,v):
                    u=mix(left,right,t)
                    if j==0:
                        u+=t*(.126*(1-v)**2+.071*v**4)
                    else:
                        u-=(1-t)*(.028*(1-v)**2+.046*v**6)
                    return self.window(s,u,v,.012*(1 if u>.01 and u<.99 else .2))
                m.patch('paint',steps(0,1,7),height,pillar)
                m.tube('black',[pillar(1-j,v) for v in height],.013,6)
            if p.four:
                er=(.596 if p.tall else .54)
                for u0 in ([.23,er] if p.tall else [er]):
                    m.patch('black',steps(u0-.021,u0+.021,3),height,lambda u,v:self.window(s,u,v,.009))
            elif p.name!='sport':
                m.tube('black',[self.window(s,.297-.07*v,v,.005) for v in height],.017,7)
            # Gaskets separate the body, doors, pillars and roof.
            m.tube('black',[self.window(s,u,.022,.004) for u in sides],.015,7)
            if p.name in ('sedan','gt','suv'):
                m.tube('metal',[self.window(s,u,.008,.005) for u in sides],.008,6)
            m.tube('paint',[self.window(s,u,1) for u in sides],.024,10)
            m.tube('black',[self.window(s,u,.942,.006) for u in sides],.012)
            if p.name=='suv':
                m.tube('metal',[(s*.624,self.roof(.81,t)[1]+.039,self.roof(.81,t)[2]) for t in steps(.031,.96,16)],.033,9)
                m.box('rubber',(s*.956,.206,-.024),(.132,.09,1.761))
            if p.name=='sport':
                m.tube('paint',[(s*mix(.591,.764,t),mix(1.177,.866,t),mix(-.526,-1.768,t)) for t in steps(0,1,17)],.068,9)
            # Aerodynamic mirror and wrap-around indicator.
            x,y,z=self.window(s,.889,.123)
            m.tube('black',[(x,y,z),(s*.918,y+.014,z+.028),(s*1.005,y+.084,z+.021)],.033,9)
            m.pod('accent',(s*1.028,y+.088,z+.026),(.225,.108,.165),.655)
            m.pod('mirror',(s*1.033,y+.089,z-.046),(.181,.076,.015),.59,14,6)
            m.tube('turnL' if s<0 else 'turnR',
                   [(s*1.136,y+.082,z+.02),(s*1.121,y+.083,z+.084),(s*1.042,y+.085,z+.106)],.008)
        for front in [False,True]:
            m.patch('tint',steps(-1,1,28),steps(0,1,16),lambda u,v:self.screen(front,u,v))
            for u in [-1,1]:
                m.tube('paint',[self.screen(front,u,v) for v in steps(0,1,20)],.032 if front else .046,9)
            for v in [0,1]:
                m.tube('black',[self.screen(front,u,v) for u in steps(-1,1,30)],.014,6)
