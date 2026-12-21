"""Parametric fenders, aperture, bonnet, greenhouse and door skins."""
from math import cos, sin, pi, sqrt, exp
from mesh import ramp, steps, mix

WHEEL = 1.34
END = 2.235


class Body:
    def __init__(self, model, shell):
        self.p = model
        self.m = shell
        self.base_radius = model.wheel + (.087 if model.name=='suv' else .065)
        # The wheelbase is scaled in the client, while the tyre keeps its
        # real diameter. Extra fore/aft space is needed on the short hatch.
        self.arch_scale = {'hatch':1.155,'yarix':1.152,'volf':1.056}.get(model.name,1.)
        self.flute,self.rise,self.flare={
            'coupe':(.034,.125,.022),'hatch':(.017,.031,.026),'fastback':(.041,.058,.029),
            'sedan':(.033,.091,.023),'suv':(.029,.019,.032),'gt':(.048,.145,.037),
            'sport':(.058,.208,.036),'yarix':(.018,.078,.013),'volf':(.022,.038,.014),
            'verto':(.026,.077,.015),
        }[model.name]

    def deck(self,z):
        p=self.p
        kick={'yarix':.099,'volf':.064,'verto':.144}.get(p.name,.018)
        h=p.belt + kick*ramp(p.screen,p.back,z)
        h=mix(h,p.nose,ramp(p.screen+.04,END,z))
        h=mix(h,p.boot,ramp(p.back,-END,z))
        return h

    def arch(self,z):
        return abs(abs(z)-WHEEL)

    def shoulder(self,z):
        return max(self.deck(z)-.07,2*self.p.wheel+.078+.032*ramp(.54,.07,self.arch(z)))*ramp(END+.1,1.861,abs(z))+(self.deck(z)-.07)*(1-ramp(END+.1,1.861,abs(z)))

    def width(self,z,y):
        p=self.p
        dist=self.arch(z)
        swell=p.haunch*exp(-((dist/.46)**2))*(1.08 if z<0 else .95)
        end=ramp(1.818,END,abs(z))
        level=(y-p.clearance)/(self.shoulder(z)-p.clearance)
        lower=(1-ramp(0,.262,level))*(.043+end*.026)
        valley=p.undercut*(1-ramp(.46,1.08,abs(z)))*exp(-((level-.5)/.285)**2)
        # Compound section. A narrow return below the belt, hollow doors and
        # an upswept lower fold catch three independent bands of reflected light.
        line=ramp(.87,-.967,z)
        contour=.814+.066*line
        crease=.012*exp(-((level-contour)/.068)**2)
        crease-=.008*exp(-((level-contour+.087)/.08)**2)
        bottom=.157+self.rise*line*line
        crease+=self.flute*(.54*exp(-((level-bottom)/.088)**2)-.74*exp(-((level-bottom-.147)/.138)**2))*(1.-ramp(.58,1.052,abs(z)))
        # Flared top of the wheel blister fades into an original-width jamb.
        rad=sqrt((dist/self.arch_scale)**2+max(0,y-p.wheel)**2)
        swell+=self.flare*exp(-((rad-self.base_radius-.028)/.072)**2)
        if not p.tall:
            swell+=.021*line*exp(-((z+1.156)/.531)**2)*ramp(.38,.857,level)
        tuck={'yarix':.089,'volf':.063,'verto':.055,'gt':.074,'sport':.072,'hatch':.062}.get(p.name,.048)
        arch=.029*sin(level*pi) if p.name=='yarix' else 0.
        crease*=1.-.91*ramp(.764,1.414,abs(z))
        return .923+swell-end*tuck+crease-lower-valley+arch+.019*cos((level-.39)*pi)*ramp(1.65,2.23,abs(z))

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
        ridge=.542+.158*(z-1)
        scallop=exp(-((abs(u)-ridge+.118)/.107)**2)
        h=self.deck(z)+crown+t*(channel*.014-.009*exp(-(((abs(u)-.72)/.11)**2)))+rise
        h+=t*(.014 if p.tall else .027)*(exp(-((abs(u)-ridge)/.056)**2)-.62*scallop)
        if p.name in ('coupe','gt','sport'):
            h+=.054*t*exp(-(u/.37)**4)
        if p.name=='fastback':
            h+=.085*t*exp(-((u/.54)**6))
        if p.name=='sport' and z<p.back:
            h+=.041*ramp(p.back,-2.01,z)*exp(-((u/.71)**6))*ramp(-END,-2.,z)
        return (x,h,z)

    def opening(self,s,center,r=None):
        r=r or self.base_radius
        bottom=self.p.clearance
        rz=r*self.arch_scale
        pairs=[(center-rz,bottom),(center-rz,self.p.wheel)]
        pairs.extend((center-rz*cos(a),self.p.wheel+r*sin(a)) for a in steps(0,pi,36)[1:])
        pairs.append((center+rz,bottom))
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
            m.patch('paint',rows,[0,.036,.086,.131,.167,.21,.253,.308,.369,.439,.52,.605,.689,.739,.785,.812,.841,.873,.903,.931,.969,1.],
                    lambda a,t:self.sill(side,a[2],mix(a[1],self.shoulder(a[2]),t)))
            js=sorted(set([a[2] for a in rows]+[p.screen,p.back]))
            m.patch('paint',js,[0,.09,.2,.35,.53,.75,.91,1],lambda z,t:self.shoulder_point(side,z,t))
            for center in (-WHEEL,WHEEL):
                edge=self.opening(side,center)
                rim=self.opening(side,center,self.base_radius+.033)
                m.patch('paint',list(zip(edge,rim)),[0,.14,.72,1.],
                        lambda pair,t:(mix(pair[0][0],pair[1][0],t)+side*.011*sin(t*pi),mix(pair[0][1],pair[1][1],t),mix(pair[0][2],pair[1][2],t)))
                inner_x=.432 if center>0 else .584
                liner=[(side*inner_x,y,z) for x,y,z in edge]
                m.strip('black',edge,liner)
                m.strip('rubber',[(x-side*.018,y,z) for x,y,z in edge],
                        [(x-side*.022,y,z) for x,y,z in rim])
                m.strip('rubber',liner,[(side*(inner_x-.008),.38,center)]*len(edge))
                widened=self.opening(side,center,self.base_radius+.069)
                for j,(a,b,offset) in enumerate([(edge,rim,.067),(rim,widened,.067)]):
                    inner=[(x+side*(.014 if not j else offset),y,z) for x,y,z in a]
                    outer=[(x+side*(offset if not j else .005),y,z) for x,y,z in b]
                    m.strip('body1__accent' if not j else 'body1__paint',inner,outer)
                if p.name in ('suv','hatch'):
                    # The sill cladding returns around the wheels in one piece.
                    band=list(zip(edge,rim,widened))
                    def trim(part,t):
                        a,b,c=part
                        h=.89 if p.name=='suv' else .58
                        return (mix(a[0],c[0],h*t)+side*(.012+.013*sin(t*pi)),
                                mix(a[1],c[1],h*t),mix(a[2],c[2],h*t))
                    m.patch('rubber',band,[0,.22,.75,1],trim)
                elif not p.compact:
                    m.tube('rubber',[(x-side*.009,y,z) for x,y,z in edge],.008,5)
            self.door(side)
        m.box('black',(0,p.clearance+.036,0),(.864,.07,4.26))
        lip=WHEEL-self.base_radius*self.arch_scale
        m.box('black',(0,p.clearance+.046,0),(1.799,.079,2*lip-.014))
        for end in [-1,1]:
            inner=2*WHEEL-lip+.008
            m.box('black',(0,p.clearance+.047,end*(inner+2.12)/2),(1.707,.092,2.12-inner))

    def door(self,s):
        m,p=self.m,self.p
        z1=.858 if p.compact else .809 if p.four else .878
        z0=-.867 if p.four else -.809
        post={'yarix':-.245,'verto':-.119,'volf':-.185}.get(p.name,-.128)
        back={'yarix':-1.199,'volf':-1.253,'verto':-1.202,'suv':-1.212,'sedan':-1.241,'hatch':-1.136}.get(p.name,z0)
        for z in ([z0,post,z1] if p.four else [z0,z1]):
            bottom=p.clearance+.095
            end=back if z==z0 else z
            def trace(h):
                if p.four and z==z0:
                    # Follow the leading quadrant of the rear tyre, then close over it.
                    r=self.base_radius+.039
                    dz=sqrt(max(.0,r*r-max(.0,h-p.wheel)**2))*self.arch_scale
                    return max(mix(z0,end,ramp(.45,self.shoulder(end),h)),-WHEEL+dz+.01)
                return z-.04*ramp(.67,.26,h)
            seam=[self.sill(s,trace(h),h,.004) for h in steps(bottom,self.shoulder(end),25)]
            seam.extend(self.shoulder_point(s,end,t) for t in [.17,.32,.53,.75,1.])
            m.tube('seam',seam,.0031,5)
        start=max(z0,-WHEEL+(self.base_radius+.039)*self.arch_scale+.01) if p.four else z0-.04
        m.tube('seam',[self.sill(s,z,p.clearance+.097,.003) for z in steps(start,z1-.04,32)],.004,5)
        for z in ([back+.214,post+.17] if p.four else [-.589]):
            y=self.shoulder(z)-(.039 if p.four else .068)
            x=s*(self.width(z,y)+.007)
            m.pod('black',(x,y,z),(.025,.041,.191),.49,12,5)
            m.pod('paint' if p.compact else 'metal',(x+s*.012,y+.004,z),(.029,.025,.164),.52,12,4)
            m.pod('mirror',(x+s*.024,y+.004,z+.056),(.009,.016,.019),.85,8,4)
        end=WHEEL-self.base_radius*self.arch_scale-.007
        if not p.compact:
            def sill(z,t):
                sweep=ramp(.25,end,-z)
                h=p.clearance+.005+(.056+sweep*self.rise*.68)*t
                return self.sill(s,z,h,.012+.064*(1-t)**1.2+.012*sin(t*pi))
            run=steps(-end,end,20)
            m.patch('paint' if p.name not in ('hatch','suv') else 'rubber',run,[0,.12,.46,.83,1],sill)
            m.tube('carbon',[sill(z,.068) for z in run],.015)
            if p.name in ('coupe','sport','gt','fastback'):
                m.tube('metal',[sill(z,.227) for z in run],.004,5)
        m.patch('rubber',steps(-end,end,12),[0,.5,1.],lambda z,t:self.sill(s,z,p.clearance+t*.043,.022))
        for j in [1,2]:
            pts=steps(-end,end,22)
            def skirt(z,t):
                lift=(.062 if j==1 else .14)*ramp(.33,end,-z)
                h=p.clearance+t*(.057+lift)
                return self.sill(s,z,h,(.066 if j==1 else .085)*(1-t*.94))
            key='skirts'+str(j)+'__'
            m.patch(key+'accent',pts,[0,.35,.81,1],skirt)
            m.strip(key+'carbon',[skirt(z,0) for z in pts],[(s*.81,p.clearance+.012,z) for z in pts])
            m.tube(key+'metal',[skirt(z,.08) for z in pts],.008,5)
            if j==2:
                rail=[(s*(.986+.028*ramp(.58,end,abs(z))),p.clearance-.016+.011*(z/end)**4,z) for z in pts]
                m.strip(key+'carbon',rail,[skirt(z,.34) for z in pts])
                m.tube(key+'accent',rail,.009,6)
                for i in range(3):
                    a=-end+.046+i*.085
                    m.strip(key+'carbon',[(s*.99,p.clearance-.012,a),(s*.99,p.clearance-.012,a+.062)],
                            [skirt(a+.048,.84),skirt(a+.096,.78)])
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
            m.patch(key,steps(-1,1,48 if key=='hood' else 32),steps(a,b,24 if key=='hood' else 19),lambda u,z:self.top(u*self.base(z),z))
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
        sweep={'yarix':.118,'volf':.062,'verto':.074,'hatch':.064,'gt':.055,'coupe':.056}.get(p.name,.027)
        if p.name=='yarix':
            lift=.077
            z-=.058*(1-u)*sin(pi*v)
        y=mix(self.deck(mix(p.back,p.screen,u)),p.height-.036-sweep*(1-sin(pi*u)),v)+lift*sin(pi*v)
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
            c={'yarix':.146,'volf':.125,'verto':.041,'suv':.072}.get(p.name,.068 if p.tall else .16 if p.name=='sport' else .117)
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
                # Place mullions in body coordinates so the B-pillar meets the door shut.
                def divider(z,lean,w):
                    def line(t,v):
                        a=mix(p.back,p.sail,v)
                        b=mix(p.screen,p.crown,v)
                        u=(z+lean*v+t*w-a)/(b-a)
                        return self.window(s,u,v,.01)
                    m.patch('black',[-1,-.15,.15,1],height,line)
                    m.tube('rubber',[line(.04,v) for v in height],.006,5)
                divider({'yarix':-.245,'verto':-.119,'volf':-.185}.get(p.name,-.128),-.074,.069 if p.tall else .056)
                if p.tall:
                    divider({'yarix':-1.199,'volf':-1.253,'verto':-1.202,'suv':-1.212}.get(p.name,-1.136),
                            .215 if p.name=='yarix' else .098,.063 if p.name in ('verto','suv') else .031)
                if p.name in ('volf','verto'):
                    # The fixed A-pillar window narrows to a point at its upper edge.
                    m.tube('black',[self.window(s,.833+.124*v,v,.011) for v in steps(.015,.882,14)],.022,8)
            elif p.name!='sport':
                m.tube('black',[self.window(s,.297-.07*v,v,.005) for v in height],.017,7)
            # Gaskets separate the body, doors, pillars and roof.
            m.tube('black',[self.window(s,u,.022,.004) for u in sides],.015,7)
            if p.name in ('sedan','gt','suv','verto','volf'):
                m.tube('metal',[self.window(s,u,.008,.005) for u in sides],.008,6)
            m.tube('paint',[self.window(s,u,1) for u in sides],.027,10)
            if p.name in ('gt','sedan','fastback','volf','verto'):
                m.tube('metal',[self.window(s,u,.969,.021) for u in sides],.006,6)
            for end in (0,1):
                m.pod('paint',self.window(s,end,1),(.071,.061,.077),.88,10,6)
            m.tube('black',[self.window(s,u,.942,.006) for u in sides],.012)
            if p.name=='suv':
                m.tube('metal',[(s*.624,self.roof(.81,t)[1]+.039,self.roof(.81,t)[2]) for t in steps(.031,.96,16)],.033,9)
                m.box('rubber',(s*.956,.206,-.024),(.132,.09,1.761))
            if p.name=='sport':
                m.tube('paint',[(s*mix(.591,.764,t),mix(1.177,.866,t),mix(-.526,-1.768,t)) for t in steps(0,1,17)],.068,9)
            # Aerodynamic mirror and wrap-around indicator.
            x,y,z=self.window(s,.819 if p.compact else .889,.123)
            m.tube('black',[(x,y,z),(s*.918,y+.014,z+.028),(s*1.005,y+.084,z+.021)],.033,9)
            m.pod('paint' if p.compact else 'accent',(s*1.028,y+.088,z+.026),(.225,.129 if p.compact else .108,.165),.655)
            # Bezel must clear the deepest point of the painted cap at the
            # driver's eye. The glass receives the corresponding rear-view crop.
            m.pod('rubber',(s*1.028,y+.088,z-.054),(.213,.112,.034),.63,16,6)
            m.pod('wingglass',(s*1.028,y+.088,z-.068),(.197,.092,.016),.61,18,7)
            m.tube('turnL' if s<0 else 'turnR',
                   [(s*1.136,y+.082,z+.02),(s*1.121,y+.083,z+.084),(s*1.042,y+.085,z+.106)],.008)
        for front in [False,True]:
            m.patch('tint',steps(-1,1,28),steps(0,1,16),lambda u,v:self.screen(front,u,v))
            for u in [-1,1]:
                m.tube('paint',[self.screen(front,u,v) for v in steps(0,1,20)],.032 if front else .046,9)
            for v in [0,1]:
                m.tube('black',[self.screen(front,u,v) for u in steps(-1,1,30)],.014,6)
