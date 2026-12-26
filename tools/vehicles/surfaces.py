"""Parametric fenders, aperture, bonnet, greenhouse and door skins."""
from math import cos, sin, pi, sqrt, exp
from mesh import ramp, steps, mix, lerp, signed_cube
from profiles import glass, starter_glazing
from panel_gaps import channels, cut_skin, aperture, region

WHEEL = 1.34
END = 2.235


class Body:
    def __init__(self, model, shell):
        self.p = model
        self.m = shell
        self.base_radius = model.wheel + model.gap
        # Tyres stay circular after the different wheelbase scales in catalog.ts.
        length = dict(coupe=1., hatch=.872, sedan=1.046, fastback=1.084, gt=1.04,
                      sport=1.007, suv=1.079, yarix=2.37/2.68, volf=2.578/2.68, verto=2.75/2.68)
        self.arch_scale = 1.015/length[model.name]
        self.flute,self.rise,self.flare={
            'coupe':(.018,.102,.017),'hatch':(.009,.032,.014),'fastback':(.023,.047,.021),
            'sedan':(.016,.065,.012),'suv':(.024,.03,.021),'gt':(.028,.129,.02),
            'sport':(.041,.19,.026),'yarix':(.007,.033,.007),'volf':(.009,.03,.011),
            'verto':(.012,.06,.011),
        }[model.name]
        self.aperture=starter_glazing.get(model.name)
        self.post,self.jamb,self.dip=model.post,model.jamb,model.dip

    def form(self,x,y,z):
        """Fit a smooth, monotone bumper section outside the wheel envelope.

        A cubic displacement of a short tail can fold back through its wheel.
        Instead interpolate the remaining distance between fixed arch and
        formed end. Beyond the end keep the depth of the lens/trim unchanged.
        """
        p=self.p
        d=abs(z)
        front=z>0
        lock=WHEEL+self.base_radius*self.arch_scale
        lock-=.27*ramp(2*p.wheel+.018,2*p.wheel+.184,y)
        if d<=lock:
            return x,y,z
        v=min(1.,(d-lock)/(END-lock))
        u=min(1.,abs(x)/.906)
        h=y-p.clearance
        wraps=.32*u*u+.47*u**5+.21*u**12
        if front:
            rake={'yarix':.179,'volf':.108,'verto':.172,'suv':.047,'fastback':.058,
                  'gt':.122,'sport':.135}.get(p.name,.089)
            cut=rake*ramp(p.nose-.247,p.nose+.074,y)
            cut+=.053*(1-ramp(-.012,.154,h))+.009*exp(-((h-.171)/.092)**2)
            if p.compact:
                cut+=.017*ramp(.57,.855,abs(x))*ramp(.43,.61,y)
            elif not p.tall:
                cut+=.029*(1-ramp(.27,.453,y))*ramp(.63,.867,abs(x))
            # The crash rail defines the fullest section. Roll the wing
            # into the light surround, leaving a softer centre on the XP.
            if p.compact:
                rail={'yarix':.435,'volf':.49,'verto':.488}[p.name]
                cut-=.023*exp(-((y-rail)/.063)**2)*(.7+.3*u)
                cut+=.024*u**4*ramp(.43,.74,y)
            target=p.front_end-p.roundness*wraps-cut
        else:
            fall=.039*ramp(.39,.585,y)+.029*ramp(p.boot-.135,p.boot+.02,y)
            if not p.compact:
                fall+=.062*(1-ramp(.105,.439,y))*ramp(.34,.88,abs(x))
            corner={'yarix':.098,'volf':.148,'verto':.132}.get(p.name,.71*p.roundness)
            fall+=(.046 if p.tall else .064)*(1-ramp(-.034,.18,h))
            # Shallow full-width shelf above the bumper and inset plate well.
            fall+=.014*exp(-((y-(.538 if p.compact else .585))/.071)**2)
            fall+=.015*(1-ramp(.232,.34,abs(x)))*exp(-((y-self.plate)/.11)**6)
            target=p.rear_end-corner*wraps-fall
        # Seat the rear lighting stack closer to the body. Preserve the
        # lower diffuser, registration pad and full-depth spoiler mounts.
        if not front and d>END and abs(x)>.24 and y>.55 and y<p.boot+.028:
            d=END+(d-END)*(1-.38*ramp(.55,.673,y)*ramp(.24,.35,abs(x)))
        # Rational interpolation approaches the corners without inverting a
        # row of panels on the short hatchbacks.
        span=max(.034,target-lock)
        ratio=span/(END-lock)
        formed=lock+span*v/(1+(ratio-1)*(1-v))+max(0.,d-END)
        if front and p.compact:
            # Raised outer corners connect the upper light to the bonnet edge.
            rise=self.brow(x,y)*ramp(1.651,END,d)
            y+=rise
            formed-=.64*rise
        return x,y,formed if front else -formed

    def brow(self,x,y):
        p=self.p
        head={'yarix':.132,'volf':.052,'verto':.138}[p.name]
        return head*ramp(.39,.858,abs(x))*ramp(p.nose-.203,p.nose+.012,y)

    @property
    def plate(self):
        return self.p.plate

    def deck(self,z):
        p=self.p
        rise=max(0.,min(1.,(p.screen-z)/(p.screen-p.back)))
        h=p.belt+p.kick*(.48*rise+.52*ramp(.0,1.,rise))
        if z>p.screen:
            t=(z-p.screen)/(END-p.screen)
            # Match the three different bonnet profiles without moving
            # the glass foot, wheelbase, hinge or leading edge.
            bend={'yarix':.46,'volf':.21,'verto':-.08}.get(p.name,.32)
            h=mix(p.belt,p.nose,t*(1-bend+bend*t))
        if z<p.back:
            h=mix(h,p.boot,ramp(p.back,-END,z))
        return h

    def arch(self,z):
        return abs(abs(z)-WHEEL)

    def shoulder(self,z):
        p=self.p
        deck=self.deck(z)
        a=self.arch(z)
        # Clear the flared wheel lips even under the sloped nose of the Ion.
        h=max(deck-.065,2*p.wheel+p.gap+.068-.34*(a/self.arch_scale)**2)
        return mix(h,deck-.069,ramp(1.71,END,abs(z)))

    def width(self,z,y):
        p=self.p
        dist=self.arch(z)
        level=max(0.,min(1.,(y-p.clearance)/(self.shoulder(z)-p.clearance)))
        end=ramp(1.768,END,abs(z))
        swell=p.haunch*exp(-((dist/.524)**2))*(1.06 if z<0 else .94)
        rad=sqrt((dist/self.arch_scale)**2+max(0.,y-p.wheel)**2)
        swell+=.47*self.flare*exp(-((rad-self.base_radius-.021)/.069)**2)
        line=ramp(.95,-.998,z)
        if not p.tall:
            swell+=.016*line*exp(-((z+1.136)/.616)**2)*ramp(.35,.873,level)
        lower=(1-ramp(-.17,.331,level))*(.051+.009*end)
        # A gentle barrel section across both doors keeps strip light reflections
        # continuous. Die lines are shallow and terminate before reaching the lamps.
        gate=1-ramp(.772,1.53,abs(z))
        valley=p.undercut*gate*exp(-((level-.441)/.27)**2)
        shoulder=.833+.054*line
        edge=.004 if p.name=='yarix' else .007 if p.tall else .01
        crease=edge*(exp(-((level-shoulder)/.109)**2)-.52*exp(-((level-shoulder+.104)/.08)**2))
        bottom=.136+self.rise*line*line
        crease+=self.flute*(.53*exp(-((level-bottom)/.119)**2)-.47*exp(-((level-bottom-.154)/.14)**2))
        width=.909+(.009 if p.tall else .0)
        curve=(.018 if p.compact else .012)*sin((level-.04)*pi)
        raw=width+swell+crease*gate+curve-lower-valley
        if not p.compact:
            raw-=.087*end*(1-ramp(.075,.422,level))
        elif z<0:
            raw-=.052*end*(1-ramp(.04,.356,level))
        if p.tall:
            raw-=.029*ramp(.675,1.22,level)
        # The return accelerates into the corner. Match the fascia exactly at END.
        return mix(raw,.894-(.031 if p.compact else .062)*(1-level)**3-.009*level**5,end**1.74)

    def sill(self,s,z,y,out=0):
        return (s*(self.width(z,y)+out),y,z)

    def rocker_offset(self,z,y):
        """Pressed stock lower sill, blended into the quarter and door.
        Separate painted overlays used to intersect the skin along a
        centimetre-high shoulder and create jagged reflection boundaries.
        """
        p=self.p
        end=WHEEL-self.base_radius*self.arch_scale-.007
        fade=1-ramp(end-.20,end,abs(z))
        if p.compact:
            height=.075
            return .021*fade*sin(pi*ramp(p.clearance,p.clearance+height,y))
        height=.061+ramp(.25,end,-z)*self.rise*.68
        level=max(0.,min(1.,(y-p.clearance)/height))
        return (.053 if p.name in ('hatch','suv') else .060)*fade*(1-level)**2.15

    def rocker_regions(self):
        """Flush material boundary. There is only one surface under the
        rocker detail; even a 2 mm overlaid strip can z-fight on a curved sill."""
        p=self.p;end=WHEEL-self.base_radius*self.arch_scale-.007
        zs=steps(-end,end,30)
        def top(z):
            fade=1-ramp(end-.17,end,abs(z))
            height=(.061+ramp(.25,end,-z)*self.rise*.68) if p.name in ('hatch','suv') else .029
            return p.clearance+height*fade
        out=[]
        for z,k in zip(zs,zs[1:]):
            a,b=(z,p.clearance),(k,p.clearance)
            c,d=(k,top(k)),(z,top(z))
            for points in [(a,b,c),(a,c,d)]:
                r=region(points,[0.,0.,0.],'rubber')
                if r:out.append(r)
        return out

    def flank_point(self,s,z,y,out=0):
        return self.sill(s,z,y,self.rocker_offset(z,y)+out)

    def normal(self,a,b,c,side):
        # Cross product of two derivatives of the final formed surface.
        da=[b[i]-a[i] for i in range(3)];db=[c[i]-a[i] for i in range(3)]
        n=(da[1]*db[2]-da[2]*db[1],da[2]*db[0]-da[0]*db[2],da[0]*db[1]-da[1]*db[0])
        k=sqrt(sum(v*v for v in n)) or 1
        if n[0]*side<0:k=-k
        return tuple(v/k for v in n)

    def flank_normal(self,s,z,y):
        eps=.0007
        # One-sided derivative at the rolled shoulder and sill.
        lo=max(self.p.clearance,y-eps);hi=min(self.shoulder(z),y+eps)
        if hi-lo<1.e-7:lo,hi=y-eps,y+eps
        a=self.form(*self.flank_point(s,z,lo))
        b=self.form(*self.flank_point(s,z,hi))
        # Center the longitudinal derivative at the same height.
        c=self.form(*self.flank_point(s,min(END,z+eps),lo))
        if z>END-eps:
            a=self.form(*self.flank_point(s,z-eps,lo))
            b=self.form(*self.flank_point(s,z-eps,hi))
            c=self.form(*self.flank_point(s,z,lo))
        return self.normal(a,b,c,s)

    def shoulder_point(self,s,z,t):
        y=self.shoulder(z)
        w=self.width(z,y)
        swell=(.026 if self.p.exotic else .014)*exp(-((self.arch(z)/.51)**2))
        base=self.base(z);deck=self.deck(z)
        # Hermite slope correction at both joins: actual continuous sheet
        # tangents into the flank and top, not just shading over a ledge.
        dy0=2*(deck-y)+(.006+swell)*pi
        dwdy=min(0.,(w-self.width(z,y-.001))/.001)
        x=mix(w,base,t**1.68)+dwdy*dy0*t*(1-t)**2
        h=mix(y,deck,1-(1-t)**2)+(.006+swell)*sin(t*pi)
        dx1=-1.68*(w-base)
        dy1=-(.006+swell)*pi
        topSlope=(self.top(base,z)[1]-self.top(base-.001,z)[1])/.001
        h+=(topSlope*dx1-dy1)*t*t*(t-1)
        return s*x,h,z

    def shoulder_at(self,s,z,x):
        if abs(x)>=self.width(z,self.shoulder(z)):return self.shoulder_point(s,z,0.),0.
        if abs(x)<=self.base(z):return self.shoulder_point(s,z,1.),1.
        lo,hi=0.,1.
        for i in range(14):
            mid=(lo+hi)*.5
            if abs(self.shoulder_point(s,z,mid)[0])>abs(x):lo=mid
            else:hi=mid
        return self.shoulder_point(s,z,(lo+hi)*.5),(lo+hi)*.5

    def shoulder_normal(self,s,z,t):
        eps=.0008
        if t<.001:return self.flank_normal(s,z,self.shoulder(z))
        lo=max(0,t-eps);hi=min(1,t+eps)
        z0=min(z,END-eps)
        a=self.form(*self.shoulder_point(s,z0,lo))
        b=self.form(*self.shoulder_point(s,z0,hi))
        c=self.form(*self.shoulder_point(s,z0+eps,lo))
        n=self.normal(a,b,c,s)
        # The outer normal grows upward, even across a narrow saddle where
        # the cross product's x component tends to zero.
        return n if n[1]>=-.35 else tuple(-k for k in n)

    def base(self,z):
        return (.834 if self.p.tall else .81)+.016*exp(-((z+.55)**2))-.025*ramp(1.55,END,abs(z))

    def top(self,x,z,rise=0):
        p=self.p
        u=x/self.base(z)
        f=1-u*u
        crown=.03*f
        if z<=p.back:
            crown-=self.dip*f
        t=ramp(p.screen,p.screen+.28,z)*ramp(END,END-.218,z)
        ridge=.56+.122*(z-1.)
        rib=exp(-((abs(u)-ridge)/.096)**2)-.78*exp(-((abs(u)-ridge+.13)/.145)**2)
        h=self.deck(z)+crown+rise+t*(.005 if p.compact else .013 if p.tall else .021)*rib
        if p.name=='yarix':
            h+=.019*t*(1-u*u)**2
        elif p.name=='verto':
            ridge=.49+.24*ramp(p.screen,END,z)
            h+=t*(.014*exp(-((abs(u)-ridge)/.083)**2)-.007*exp(-((abs(u)-ridge+.10)/.135)**2))
        if p.name=='volf':
            # Paired bonnet pressings fade before the wiper plenum and fascia.
            # Unlike a uniformly inflated deck, this keeps both seams registered.
            station=ramp(p.screen+.018,p.screen+.27,z)*ramp(END-.015,END-.25,z)
            line=.62+.12*ramp(p.screen,END,z)
            h+=station*(.011*exp(-((abs(u)-line)/.115)**2)-.007*exp(-((abs(u)-line+.105)/.088)**2))
        if p.name in ('coupe','gt','sport'):
            h+=.038*t*exp(-(u/.403)**4)
        if p.name=='fastback':
            h+=.074*t*exp(-(u/.56)**6)
        if p.name=='sport' and z<p.back:
            h+=.039*ramp(p.back,-2.01,z)*exp(-((u/.71)**6))*ramp(-END,-2.,z)
        if p.name=='verto' and z>=p.screen:
            # Side corner ends behind the axle.  The scuttle bows forward in
            # the middle; carry the SAME edge into the physical bonnet mesh.
            t=min(1.,(z-p.screen)/(END-p.screen))
            z+=glass['vertoCowl']*f*(1-t)**2
        return x,h,z

    def top_station(self,x,z):
        # Verto has a developed, bowed cowl: recover the pre-form station
        # from its actual Z before reprojecting an edge cut onto the bonnet.
        if self.p.name!='verto' or z<self.p.screen:return z
        lo,hi=self.p.screen,END
        for _ in range(19):
            v=(lo+hi)*.5
            if self.top(x,v)[2]<z:lo=v
            else:hi=v
        return (lo+hi)*.5

    def top_surface(self,q):
        return self.top(q[0],self.top_station(q[0],q[2]))

    def top_normal(self,x,z):
        z=self.top_station(x,z)
        eps=.0008
        a=self.form(*self.top(x-eps,z))
        b=self.form(*self.top(x+eps,z))
        c=self.form(*self.top(x-eps,min(END,z+eps)))
        if z>END-eps:
            a=self.form(*self.top(x-eps,z-eps))
            b=self.form(*self.top(x+eps,z-eps))
            c=self.form(*self.top(x-eps,z))
        n=self.normal(a,b,c,1.)
        return n if n[1]>=0 else tuple(-k for k in n)

    def opening(self,s,center,r=None):
        r=r or self.base_radius
        bottom=self.p.clearance
        rz=r*self.arch_scale
        pairs=[(center-rz,bottom),(center-rz,self.p.wheel)]
        pairs.extend((center-rz*cos(a),self.p.wheel+r*sin(a)) for a in steps(0,pi,32)[1:])
        pairs.append((center+rz,bottom))
        return [self.sill(s,z,y) for z,y in pairs]

    def door_channels(self,s):
        """The original door shape controls become cuts in the painted skin."""
        p=self.p
        z1=.863 if p.compact else .807 if p.four else .858
        z0=-.867 if p.four else self.jamb
        back=self.jamb
        paths=[]
        shoulders=[]
        for z in ([z0,self.post,z1] if p.four else [z0,z1]):
            bottom=p.clearance+.097
            end=back if z==z0 else z
            def trace(h):
                if p.four and z==z0:
                    r=self.base_radius+.039
                    dz=sqrt(max(.0,r*r-max(.0,h-p.wheel)**2))*self.arch_scale
                    return max(mix(z0,end,ramp(.45,self.shoulder(end),h)),-WHEEL+dz+.01)
                return z-.04*ramp(.67,.26,h)
            paths.append([self.sill(s,trace(h),h) for h in steps(bottom,self.shoulder(end),20)])
            shoulders.append([self.shoulder_point(s,end,t) for t in [0,.15,.33,.55,.76,1.]])
        begin=max(z0,-WHEEL+(self.base_radius+.039)*self.arch_scale+.01) if p.four else z0-.04
        paths.append([self.sill(s,z,p.clearance+.097) for z in steps(begin,z1-.04,16)])
        # The bumper/quarter joint is part of the same stamped sheet, not a wire.
        for direction in (-1,1):
            height={
              'yarix':(.381,.674),'volf':(.524,.762),'verto':(.492,.669),
              'gt':(.48,.559),'sport':(.433,.584),'suv':(.563,.671),
              'fastback':(.537,.582),'hatch':(.484,.579),
            }.get(p.name,(.47,.606))[int(direction<0)]
            def join(t):
                y=height-.043*(1-t)**2
                a=self.base_radius+.021
                start=WHEEL+self.arch_scale*max(0,a*a-max(0,height-.043-p.wheel)**2)**.5
                return self.sill(s,direction*mix(start,END,t),y)
            paths.append([join(t) for t in steps(0,1,12)])
        return paths,shoulders

    def flanks(self):
        p,m=self.p,self.m
        # A single side chart, one rib per longitudinal station.
        # Previously the vertical arch walls repeated a Z with two different
        # floor heights, then m.patch joined their overlapping strips.
        # Cut the two actual outer arch openings out of the continuous skin.
        first,second=(self.opening(1,c,self.base_radius+.033) for c in (-WHEEL,WHEEL))
        rows=sorted(set(steps(-END,first[0][2],9)+
                        [q[2] for q in first]+steps(first[-1][2],second[0][2],36)+
                        [q[2] for q in second]+steps(second[-1][2],END,9)))
        for side in [-1,1]:
            skin=m.parts['paint']
            paths,shoulders=self.door_channels(side)
            start=len(skin.faces);vertex_start=len(skin.points)
            m.patch('paint',rows,[0,.041,.084,.136,.178,.236,.306,.386,.478,.575,.663,.734,.795,.841,.882,.921,.966,1.],
                    lambda z,t:self.flank_point(side,z,mix(p.clearance,self.shoulder(z),t)))
            side_chart=lambda q:(q[2],q[1])
            outer_arcs=[]
            for center in (-WHEEL,WHEEL):
                curve=[side_chart(q) for q in self.opening(side,center,self.base_radius+.033)]
                outer_arcs.extend(aperture(curve))
            surface=lambda q:self.flank_point(side,q[2],q[1])
            cut_skin(m,'paint',start,len(skin.faces),outer_arcs,side_chart,lambda q,d:q,surface)
            def inset_side(q,d):
                x,y,z=surface(q)
                return x-side*d,y,z
            cut_skin(m,'paint',start,len(skin.faces),channels(paths,side_chart),side_chart,inset_side,surface)
            rubber=m.parts['rubber'];r_start=len(rubber.points)
            cut_skin(m,'paint',start,len(skin.faces),self.rocker_regions(),side_chart,inset_side,surface)
            for i in range(r_start,len(rubber.points)):
                _,y,z=rubber.points[i]
                rubber.hints[i]=self.flank_normal(side,z,y)
            for i in range(vertex_start,len(skin.points)):
                x,y,z=skin.points[i]
                if abs(x-surface((x,y,z))[0])<.00035:
                    skin.hints[i]=self.flank_normal(side,z,y)
            js=sorted(set(rows+[p.screen,p.back]))
            start=len(skin.faces);vertex_start=len(skin.points)
            m.patch('paint',js,[0,.09,.2,.35,.53,.75,.91,1],lambda z,t:self.shoulder_point(side,z,t))
            shoulder_chart=lambda q:(q[2],q[0])
            def shoulder_surface(q):
                return self.shoulder_at(side,q[2],q[0])[0]
            def inset(q,d):
                (x,y,z),t=self.shoulder_at(side,q[2],q[0])
                angle=t*pi*.5
                return x-side*d*cos(angle),y-d*sin(angle),z
            cut_skin(m,'paint',start,len(skin.faces),channels(shoulders,shoulder_chart),shoulder_chart,inset,shoulder_surface)
            for i in range(vertex_start,len(skin.points)):
                x,y,z=skin.points[i]
                outer,t=self.shoulder_at(side,z,x)
                if abs(y-outer[1])<.00035:
                    skin.hints[i]=self.shoulder_normal(side,z,t)
            for center in (-WHEEL,WHEEL):
                edge=self.opening(side,center)
                rim=self.opening(side,center,self.base_radius+.033)
                # The outer rim is precisely the border of the cut skin.
                # Its roll fades with zero derivative; no overlapping paint
                # sheets or hard normal line under the reflector.
                def rolled(pair,t):
                    y=mix(pair[0][1],pair[1][1],t);z=mix(pair[0][2],pair[1][2],t)
                    return self.flank_point(side,z,y,.011*sin(t*pi)**2)
                m.patch('paint',list(zip(edge,rim)),[0,.14,.46,.72,1.],rolled)
                for i in range(len(skin.points)-len(rim),len(skin.points)):
                    x,y,z=skin.points[i]
                    skin.hints[i]=self.flank_normal(side,z,y)
                inner_x=.432 if center>0 else .584
                liner=[(side*inner_x,y,z) for x,y,z in edge]
                # Roll the liner in from the stamped lip. A second,
                # downward-facing return hides the inside of the engine bay.
                inner=[(x-side*.042,y+.009,z) for x,y,z in edge]
                lip=[(x-side*.028,y-.008,z) for x,y,z in edge]
                m.parts['rubber'].grid([edge,lip,inner])
                m.strip('black',inner,liner)
                m.strip('rubber',[(x-side*.018,y,z) for x,y,z in edge],
                        [(x-side*.022,y,z) for x,y,z in rim])
                m.strip('black',liner,[(side*(inner_x-.008),.38,center)]*len(edge))
                widened=self.opening(side,center,self.base_radius+.069)
                # Rolled extension with a return into the actual painted arch.
                def extension(pair,t):
                    a,b=pair
                    _,y,z=lerp(a,b,t)
                    return self.flank_point(side,z,y,-.006+.071*sin(pi*t)**.68)
                profile=list(zip(edge,widened))
                m.patch('body1__accent',profile,[0,.06,.17,.34,.5],extension)
                m.patch('body1__paint',profile,[.5,.67,.84,.95,1],extension)
                for pair in (profile[0],profile[-1]):
                    m.strip('body1__rubber',[extension(pair,t) for t in steps(0,1,8)],
                            [lerp(*pair,t) for t in steps(0,1,8)])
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
        m.box('black',(0,p.clearance+.036,0),(.852,.055,4.012))
        lip=WHEEL-self.base_radius*self.arch_scale
        m.box('black',(0,p.clearance+.046,0),(1.694,.072,2*lip-.014))
        for end in [-1,1]:
            inner=2*WHEEL-lip+.008
            m.box('black',(0,p.clearance+.05,end*(inner+2.065)/2),(1.517,.08,2.065-inner))
            # Close the underside of the wrap with a formed apron.
            m.patch('rubber',steps(-1,1,14),steps(inner,END,4),
                    lambda u,z:(self.width(end*z,p.clearance)*u,p.clearance+.003*(1-u*u),end*z))

    def door(self,s):
        m,p=self.m,self.p
        end=WHEEL-self.base_radius*self.arch_scale-.007
        # Stock rocker is a single stamped skin with a cut material band.
        for j in [1,2]:
            pts=steps(-end,end,22)
            def skirt(z,t):
                lift=(.062 if j==1 else .14)*ramp(.33,end,-z)
                h=p.clearance+t*(.057+lift)
                return self.sill(s,z,h,max((.066 if j==1 else .085)*(1-t*.94),self.rocker_offset(z,h)+.003))
            key='skirts'+str(j)+'__'
            m.patch(key+'accent',pts,[0,.18,.44,.72,.93,1],skirt)
            for z in (pts[0],pts[-1]):
                def seat(t):
                    x,y,_=skirt(z,t)
                    return self.flank_point(s,z,y,-.009)
                ts=[0,.18,.44,.72,.93,1]
                m.strip(key+'carbon',[skirt(z,t) for t in ts],[seat(t) for t in ts])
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
        m.patch('decal__sticker',steps(-.407,.407,16),steps(.369,.66,8),lambda z,h:self.sill(s,z,h,.017))
        for j in range(3):
            m.patch('vinyl__accent',steps(0,1,4),steps(.283,.72,15),
                    lambda t,h:self.sill(s,-.79+.254*j+.895*(h-.28)+.159*t,h,.01))
        for j in range(2):
            m.patch('stripe__accent',steps(-.862,.849,26),[0,.5,1],
                    lambda z,t:self.sill(s,z,.281+.084*j+.048*t+.068*ramp(-.37,-.97,z),.011))

    def upper(self):
        m,p=self.m,self.p
        # Hood and luggage lid stop at the edge of the glass. The cabin is open inside.
        for a,b,key in [(-END,p.back,'paint'),(p.screen,END,'hood')]:
            start=len(m.parts[key].faces);vertex_start=len(m.parts[key].points)
            m.patch(key,steps(-1,1,48 if key=='hood' else 32),steps(a,b,24 if key=='hood' else (5 if p.tall else 17)),lambda u,z:self.top(u*self.base(z),z))
            if not (p.tall and key=='paint'):
                paths=[]
                for s in [-1,1]:
                    def seam(z):
                        t=ramp(a,b,z)
                        if key=='paint':
                            x=mix(.655 if p.name=='sedan' else .684, self.base(b)-.057, t)
                        else:
                            x=self.base(z)-.018-(.116 if p.compact else .072)*t*t
                        return self.top(s*x,z)
                    paths.append([seam(z) for z in steps(a,b,23)])
                    m.patch('stripe__accent',steps(.15,.245,4),steps(a,b,22),lambda u,z:self.top(s*u,z,.004))
                project=lambda q:(q[0],q[2])
                def inset(q,d):
                    x,y,z=self.top_surface(q)
                    return x,y-d,z
                cut_skin(m,key,start,len(m.parts[key].faces),channels(paths,project,.0065,.0034,.0032),project,
                         inset,self.top_surface)
                if key=='hood':
                    # Rolled leading hem where the side cuts meet the fascia.
                    m.tube('seam',[self.top(x,END,.0007) for x in steps(-abs(paths[0][-1][0]),abs(paths[0][-1][0]),40)],.0028,5)
            top=m.parts[key]
            for i in range(vertex_start,len(top.points)):
                x,y,z=top.points[i]
                outer=self.top_surface((x,y,z))
                if abs(y-outer[1])<.00035:
                    top.hints[i]=self.top_normal(x,z)
        if p.name=='sport':
            for i in range(6):
                z=-1.487-.089*i
                m.patch('carbon',steps(-.462,.462,14),[0,1],lambda x,t:self.top(x,z-.053*t,.011+.012*t))
        for s in [-1,1]:
            for j in range(6):
                z=p.screen+.139+.073*j
                def blade(u,t):
                    x=.365+.115*u
                    return self.top(s*x,z+.046*t,.002+.024*(1-t)*(1-u**6))
                xs=steps(-1,1,12)
                m.patch('hood2__vent',xs,[0.,1.],lambda u,t:self.top(s*(.365+.115*u),z-.014+.056*t,.003))
                m.patch('hood2__carbon',xs,[0,.3,.85,1],blade)
                m.strip('hood2__black',[blade(u,0) for u in xs],[self.top(s*(.365+.115*u),z,.002) for u in xs])

    def window(self,s,u,v,extrude=0):
        p=self.p
        foot=mix(p.back,p.screen,u)
        z=mix(foot,mix(p.sail,p.crown,u),v)
        # The roof rise already bows the projected side wall out. The Plus has
        # a straighter section than the generic slab-sided van, measured in
        # BOTH end views of VW SSP 338 p.6. Same curve as LOD, lining and wiper.
        bow=glass['sideByShape'].get(p.name,glass['side'])
        x=mix(self.base(z),p.roof_width,v)+bow*sin(pi*v)+extrude
        # Independent fall at each end. The centre of the roof is almost level.
        top=p.height-.036-p.front_drop*u**p.roof_front_power-p.rear_drop*(1-u)**3
        y=mix(self.deck(foot),top,v)+p.lift*sin(pi*v)
        return s*x,y,z

    def screen(self,front,u,v):
        x,y,z=self.window(1,int(front),v)
        f=1-u*u
        bottom=.03 if front else .03-self.dip
        if front and self.p.name=='verto':
            z+=glass['vertoCowl']*f*(1-v)**2
        return x*u,y+f*mix(bottom,.045,v),z+(glass['front'] if front else -glass['rear'])*f*sin(v*pi)

    def roof(self,u,v,rise=0):
        x,y,z=self.window(1,v,1)
        return x*u,y+.045*(1-u*u)+rise,z

    def roof_edge(self,s,u,t):
        a=self.roof(s*.964,u)
        b=self.window(s,u,.945,.016)
        x,y,z=lerp(a,b,t)
        return x+s*.013*sin(t*pi),y+.014*sin(t*pi),z

    def cabin(self):
        p,m=self.p,self.m
        if p.name=='yarix':
            from yarix import rear_return
        m.patch('roof',steps(-1,1,20),steps(0,1,18),self.roof)
        sides=steps(0,1,28)
        height=steps(0,1,16)
        trim=steps(.012,.945,18)
        for s in [-1,1]:
            m.patch('stripe__accent',steps(.15,.245,4),steps(0,1,16),lambda x,u:self.roof(s*x/p.roof_width,u,.004))
            # Specify the corners of the side lights in metres. The rear
            # quarter-light of the MPV extends behind the second door.
            foot,header,fillet=p.quarter_base,p.quarter_head,p.fillet
            def rail(z,v,d):
                a=mix(p.back,p.sail,v)
                b=mix(p.screen,p.crown,v)
                return self.window(s,(z-a)/(b-a),v,d)
            def limit(v):
                return mix(foot,header,v)+fillet*(1-v)**8+fillet*v**9-.042*sin(pi*v)
            if p.name=='verto':
                # Cut the aperture into the glass mesh itself. The substantial
                # rear body panel and the interior jamb share this same contour.
                m.patch('tint',sides,height,lambda u,v:rail(mix(limit(v),mix(p.screen,p.crown,v),u),v,0))
            else:
                m.patch('tint',sides,height,lambda u,v:self.window(s,u,v))
            def pillar(t,v):
                a=mix(p.back,p.sail,v)
                if p.name=='yarix':
                    a+=rear_return(v)
                return rail(mix(a,limit(v),t),v,.003+.012*sin(t*pi*.82))
            def post(t,v):
                a=mix(p.screen,p.crown,v)
                inset=(self.aperture['post'] if self.aperture else .093)+.082*(1-v)**6+.085*v**8
                return rail(a-t*inset,v,.003+.011*sin(t*pi*.75))
            for edge in [pillar,post]:
                m.patch('paint',steps(0,1,8),height,edge)
                # Return each flange toward the glass. The gasket follows
                # the same curve and meets the waist and roof seals at both ends.
                def fold_back(v):
                    x,y,z=edge(1,v)
                    return x-s*.017,y,z
                m.strip('rubber',[edge(1,v) for v in trim],[fold_back(v) for v in trim])
                m.tube('black',[edge(1,v) for v in trim],.009,7)
            def divider(z,lean,w,material='black',distance=.013):
                def line(t,v):
                    return rail(z+lean*v+t*w,v,distance+.005*(1-t*t))
                m.patch(material,[-1,-.78,0,.78,1],trim,line)
                for t in (-1,1):
                    edge=[line(t,v) for v in trim]
                    m.strip('rubber',edge,[(x-s*.017,y,z) for x,y,z in edge])
                    if material=='black':
                        m.tube('rubber',edge,.004,5)
                m.tube('seam',[line(.03,v) for v in trim],.0042,5)
                if material=='paint':
                    for t in [-1,1]:
                        m.tube('black',[line(t,v) for v in trim],.011,5)
            if p.name=='yarix':
                m.tube('black',[rail(mix(p.back,p.sail,v)+rear_return(v),v,.010)
                                for v in steps(.08,.962,31)],.008,6)
            if p.four:
                divider(self.post,-.028 if p.name=='yarix' else -.076,.060 if p.name=='yarix' else .067 if p.tall else .055,'paint' if p.name=='yarix' else 'black')
                if p.name in ('verto','suv','hatch'):
                    divider(self.jamb,.112,.057 if p.name=='verto' else .044)
                elif p.name in ('volf','yarix'):
                    # The Plus rear-door quarter division leans back at its head.
                    divider(-.919,.096,.019) if p.name=='yarix' else divider(-1.018,-.039,.018)
                if p.name in ('volf','verto'):
                    # Fixed leading pane shares the slant of the screen pillar.
                    a,b=0.,1.
                    for _ in range(14):
                        v=(a+b)*.5
                        if mix(self.aperture['quarter'],p.crown-.062,v)<post(1,v)[2]:
                            a=v
                        else:
                            b=v
                    pts=[rail(mix(self.aperture['quarter'],p.crown-.062,v),v,.011) for v in steps(.014,a,13)]
                    m.tube('black',pts,.018,7)
                if p.name in ('yarix','volf'):
                    # Painted window frame between the rear door seal and glass.
                    m.tube('seam',[rail(limit(v)-.056,v,.018) for v in trim],.0038,5)
            elif p.name!='sport':
                divider(-.687,.106,.024)
            # Rubber and brightwork stop at the pillars instead of running
            # across the painted C-panel.
            def belt(u,v,d=.008):
                b=mix(p.screen,p.crown,v)
                end=b-(self.aperture['post'] if self.aperture else .093)-.082*(1-v)**6-.085*v**8
                return rail(mix(limit(v),end,u),v,d)
            for h in (.018,.943):
                m.patch('rubber',sides,[-1,0,1],
                        lambda u,t:belt(u,h+.017*t,.012-.006*t*t))
            m.tube('black',[belt(u,.018) for u in sides],.009,6)
            # Continuous roof ditch under the outer edge of the pressing.
            ditch=steps(.014,.986,28)
            m.patch('rubber',ditch,[-1,0,1],lambda u,t:self.roof(s*(.934+.012*t),u,.002-.001*t*t))
            if p.name in ('sedan','gt','suv','verto','volf'):
                m.tube('metal',[belt(u,.012,.017) for u in sides],.005,5)
            m.patch('paint',sides,steps(0,1,7),lambda u,t:self.roof_edge(s,u,t))
            m.tube('black',[belt(u,.943,.012) for u in sides],.008,6)
            if p.name in ('gt','sedan','fastback','volf'):
                m.tube('metal',[belt(u,.953,.023) for u in sides],.005,5)
            if p.name=='suv':
                m.tube('metal',[(s*.679,self.roof(.867,t)[1]+.039,self.roof(.867,t)[2]) for t in steps(.048,.929,16)],.026,9)
                for t in (.048,.929):
                    m.pod('metal',(s*.679,self.roof(.867,t)[1]+.039,self.roof(.867,t)[2]),(.058,.059,.069),.89,10,5)
                m.box('rubber',(s*.956,.206,-.024),(.132,.09,1.761))
            if p.name=='sport':
                # Buttresses from the roof to the engine bay.
                def bridge(t,h):
                    a=self.roof(s*(.84+.145*h),.007)
                    b=self.top(s*(.641+.123*h),-1.858+.051*h)
                    return (mix(a[0],b[0],t),mix(a[1],b[1],t)+.064*sin(pi*t)+.008,
                            mix(a[2],b[2],t))
                m.patch('paint',steps(0,1,20),steps(0,1,4),bridge)
                for h in [0,1]:
                    m.tube('paint',[bridge(t,h) for t in steps(0,1,21)],.024,7)
            self.mirror(s)
        for front in [False,True]:
            city_front=front and self.aperture
            if city_front:
                self.front_opening()
            else:
                m.patch('tint',steps(-1,1,30),height,lambda u,v:self.screen(front,u,v))
            for u in [-1,1]:
                # Blend the return of the pillar into the side pressing. The
                # flange lies over the ceramic border all the way to the sill.
                def fold(t,v):
                    s=1 if front else -1
                    f=(self.aperture['jamb']-.021 if city_front else .034) if front else .05
                    a=self.screen(front,u*(1-f),v)
                    span=mix(p.screen-p.back,p.crown-p.sail,v)
                    inset=(.069 if front else .089)/span
                    b=self.window(u,int(front)-s*inset,v,.017)
                    x,y,z=lerp(a,b,t)
                    bevel=sin(.72*pi*t)
                    section=(x+u*.013*bevel,y+.006*(1-t)+.011*bevel,
                             z+s*(.006*(1-t)+.023*bevel))
                    return lerp(section,self.roof_edge(u,int(front),t),ramp(.85,1,v))
                m.patch('paint',steps(0,1,7),height,fold)
                # Close the lower end into the shoulder, away from the glass.
                def root(t,h):
                    x,y,z=fold(t,0)
                    return x-u*.006*h,y-.032*h,z
                m.patch('paint',steps(0,1,7),[0,1],root)
                m.tube('rubber',[fold(0,v) for v in height],.004,5)
            if city_front: continue
            # Baked ceramic surround with radiused corners, flush against glass.
            def gasket(u,v):
                x,y,z=self.screen(front,u,v)
                return x,y+.002,z+(.004 if front else -.004)
            for u in [-1,1]:
                def frame(t,v):
                    w=(.045 if front else .075)+(.105 if p.tall else .073)*(v**10+(1-v)**10)
                    return gasket(u*(1-t*w),v)
                m.patch('black',[0,.5,1],height,frame)
            for v in [0,1]:
                across=steps(-.966 if front else -.951,.966 if front else .951,28)
                w=.032 if front else .05
                m.patch('black',across,[0,1],lambda u,t:gasket(u,v+(1-2*v)*w*t))
                m.tube('rubber',[gasket(u,v) for u in across],.008,6)

    def front_opening(self):
        # Partition one surface instead of drawing darker stickers over a full
        # glass mesh: the water pass and the cockpit only see the actual pane.
        # Three nested outlines share exactly the same underlying windshield.
        a,m=self.aperture,self.m
        us,vs=steps(-1,1,30),steps(0,1,16)
        def uv(u,t,layer):
            width=1-a['jamb']-a['splay']*(t**8+(1-t)**8)
            lo=a['sill']+.037*abs(u)**6
            hi=1-a['header']-.046*abs(u)**8
            if layer==2:return u,t
            if layer==1:
                width+=.021
                lo-=.035
                hi+=.026
            return u*width,mix(lo,hi,t)
        def at(u,v,layer):return self.screen(True,*uv(u,v,layer))
        m.patch('tint',us,vs,lambda u,v:at(u,v,0))
        for layer in (0,1):
            for u in (-1,1):
                m.patch('black' if layer==0 else 'paint',[0,1],vs,
                        lambda t,v:lerp(at(u,v,layer),at(u,v,layer+1),t))
            for v in (0,1):
                material='black' if layer==0 else 'rubber' if v==0 else 'roof'
                m.patch(material,us,[0,1],lambda u,t:lerp(at(u,v,layer),at(u,v,layer+1),t))
                if layer==1:
                    m.tube('rubber',[at(u,v,layer) for u in us],.0034,6)

    def mirror(self,s):
        p,m=self.p,self.m
        a=self.aperture
        seat=a['mount'] if a else .854
        x,y,z=self.window(s,seat,a['mountV'] if a else .114)
        h=a['rise'] if a else .097 if p.tall else .082
        casing='rubber' if p.name=='yarix' else 'paint' if p.tall or p.four else 'accent'
        pedestal=a and a['doorFoot']
        if pedestal:
            # Launch Corolla Verso: painted, tapered pedestal rooted BELOW
            # the belt. Do not hang the housing from its fixed quarter light.
            fy=self.deck(z)-pedestal
            def foot(t,ang):
                cx=mix(self.width(z,fy)-.011,.976,t)
                cy=mix(fy,y+h-.020,t)
                return (s*(cx+mix(.045,.029,t)*cos(ang)),cy+.012*cos(ang),
                        z+mix(.018,-.013,t)+mix(.075,.043,t)*sin(ang))
            circ=steps(0,2*pi,18)
            m.patch('rubber',[0,.08],circ,foot)
            m.patch('paint',[.08,.21,.6,1],circ,foot)
        elif a:
            # Bonded to the leading triangle of the Yaris and Golf door.
            def pad(u,t):
                v=mix(.016,a['mountV']+.13,t)
                half=mix(.044,.005,t)
                return self.window(s,seat+.014*t+half*u,v,.012+.014*(1-u*u))
            m.patch('rubber',steps(-1,1,6),steps(0,1,6),pad)
            for u in (-1,1):m.tube('rubber',[pad(u,t) for t in steps(0,1,6)],.006,5)
        else:
            m.pod('rubber',(x,y,z),(.066,.107,.137),.73,12,5)
        if not pedestal:
            m.tube('black',[(x,y,z),(s*.902,y+.008,z+.018),(s*.97,y+h-.016,z+.027)],.036,9)
        # Continuous return from the lens to the housing. Both use the same
        # tilted opening. The lip projects beyond the glass even when seen
        # across the cabin from the driver's side.
        sharp = .76 if p.name=='yarix' else .61 if p.tall else .71
        height = .048 if p.tall else .043
        twist = .031 if s<0 else .046
        def point(u,v,d):
            return (s*(1.028+(a['lens'] if a else .098)*u),y+h+height*v*(1-.083*u)+.006*u,
                    z-.053+d-twist*u*(1-ramp(.01,.159,d)))
        count=24
        def loft(key,sections,reverse=False,cap=None):
            def section(a,w,k,d):
                return point(w*signed_cube(cos(a),sharp),k*signed_cube(sin(a),sharp),d)
            angles=steps(0,(-s if reverse else s)*2*pi,count)[:-1]
            part=m.parts[key]
            part.grid([[section(a,*size) for a in angles] for size in sections],loop=True)
            if cap is not None:
                centre=len(part.points)
                first=centre-count
                part.points.append(point(0,0,cap))
                for i in range(count):
                    part.faces.append((first+i,first+(i+1)%count,centre))
        opening=(1,1,0)
        seam=(1.173,1.267,.016)
        loft('wingglass',[opening,(.66,.66,-.002)],True,-.003)
        loft('rubber',[opening,(1.025,1.052,-.008),(1.088,1.155,-.009),
                       (1.153,1.242,-.003),seam])
        shell=[seam,(1.18,1.307,.042),(1.123,1.242,.084),
               (.97,1.10,.113),(.716,.832,.134),(.355,.441,.149)]
        loft(casing,shell,cap=.154)
        if p.name not in ('yarix','verto'):
            # Verso and Yaris carry their side indicator on the fender.
            # Follow the shell out to the turn repeater, including its wrap
            # around the corner. Keep the light out of the mirror aperture.
            angle=-.105
            path=[point(w*signed_cube(cos(angle),sharp),k*signed_cube(sin(angle),sharp),d)
                  for w,k,d in shell[1:]]
            m.tube('opal',path,.0068,6)
            lit=[(x+s*.004*(1-t),y,z+.005*t) for (x,y,z),t in zip(path,steps(0,1,len(path)-1))]
            m.tube('turnL' if s<0 else 'turnR',lit,.0044,6)
