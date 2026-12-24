"""Model-specific front masks, rear signatures, diffusers and optional aero parts."""
from math import sin,cos,pi,exp
from mesh import mix,ramp,steps,lerp
from surfaces import END
from optics import Optics
from panel_gaps import cut_skin
from city_series import compact


def trim(body):
    p,m=body.p,body.m
    mtr=p.name=='fastback'
    for direction in (-1,1):
        z=direction*END
        sill=p.clearance
        h=body.shoulder(z)
        if p.tall and direction<0:
            h=min(h,p.boot+.02-body.dip)
        def face(x,y,d=0):
            # The longitudinal rounding is applied to the whole shell after assembly.
            return x,y,z+direction*d
        def patch(key,xy,d=.01,n=8):
            a,b,c,e=xy
            def f(t,u):
                x,y=lerp(lerp(a,b,t),lerp(e,c,t),u)
                return face(x,y,d)
            m.patch(key,steps(0,1,n),[0,.24,.61,1.],f)
        def segment(key,a,b,r=.011,d=.023):
            m.tube(key,[face(*lerp(a,b,u),d) for u in steps(0,1,12)],r,7)
        def rect(key,x,y,w,b,d=.015,n=8):
            patch(key,[(x-w/2,y-b/2),(x+w/2,y-b/2),(x+w/2,y+b/2),(x-w/2,y+b/2)],d,n)

        # Apertures are registered by the optics builder while laying out the
        # original mask. Finally cut only these stock fascia skin faces.
        body.fascia_direction=direction
        body.fascia_apertures=[]
        fascia_start=len(m.parts['paint'].faces)
        levels=sorted(set(steps(sill,h,23)+[y for y in (.262,.359,.401,.484,.554,.59,.685,.762) if sill<y<h]))
        m.patch('paint',steps(-1,1,48),levels,lambda u,y:face(u*body.width(z,y),y))
        for s in [-1,1]:
            edge=[body.shoulder_point(s,z,t) for t in steps(0,1,8)]
            edge.extend([body.top(s*body.base(z)*t,z) for t in steps(1,0,16)[1:]])
            # Fill the top of the mask as a loft, maintaining the width of the
            # quarter panel even under a curved tailgate glass cutout.
            def fill(pt,t):
                y=mix(h,pt[1],t)
                x=pt[0]+s*(body.width(z,y)-body.width(z,body.shoulder(z)))*ramp(.72,.87,abs(pt[0]))
                return face(x,y)
            m.patch('paint',edge,steps(0,1,4),fill)
        fascia_end=len(m.parts['paint'].faces)
        def cut_apertures():
            cut_skin(m,'paint',fascia_start,fascia_end,body.fascia_apertures,
                     lambda q:(q[0],q[1]),lambda q,d:q)
        def lip(key,depth,level,outer=0):
            def at(u,t):
                w=.865+outer
                return u*w,level+.024*u*u, direction*(END+t*depth-.065*(abs(u)**5))
            m.patch(key,steps(-1,1,34),[-1.,0.,1.],at)
            m.tube(key,[at(u,1) for u in steps(-1,1,27)],.02)
            if '__' in key:
                # The added tray sits below the stock shell. A rolled return
                # from its upper surface laps behind the original valance.
                def flange(u,t):
                    foot=at(.841*u/(.865+outer),.412-.126*u*u)
                    shoulder=face(u*.838,sill+.054+.014*u*u,-.027)
                    x,y,z=lerp(foot,shoulder,t)
                    return x,y,z+direction*.008*sin(t*pi)
                m.patch(key,steps(-1,1,20),[0,.43,1],flange)
        if p.compact:
            compact(body,direction,face,segment,rect,lip)
            cut_apertures()
            continue
        lip('carbon',.027,sill+.017)
        if direction>0:
            # Shaped front shelf with a solid return and an inset plate mount.
            def chin(u,t):
                q=abs(u)
                height=.069+.043*ramp(.53,.839,q)-.031*exp(-((q-.414)/.121)**2)
                return face(u,sill+.018+height*t,(.01+(.048 if not p.tall else .034)*(1-t)**1.3)*(1-.98*ramp(.715,.873,q)))
            across=steps(-.864,.864,48)
            m.patch('paint',across,[0,.1,.32,.63,1],chin)
            m.tube('carbon',[chin(u,.044) for u in across],.015,7)
            for side in [-1,1]:
                pts=[chin(side*.864,t) for t in steps(0,1,7)]
                m.strip('paint',pts,[(side*.844,y,END-.065) for x,y,z in pts])
            m.strip('rubber',[chin(u,0) for u in across],[face(u,sill+.011,-.059) for u in across])
            mount=.39 if p.name in ('coupe','sport','gt') else .45
            if p.name=='suv': mount=.514
            rect('rubber',0,mount,.499,.147,.048,18)
            rect('metal',0,mount,.48,.131,.055,18)
            rect('frontplate',0,mount,.463,.12,.06,18)
            if p.name in ('coupe','sport','sedan','gt'):
                for s in [-1,1]:
                    segment('carbon',(s*.842,sill+.01),(s*.787,sill+.208),.018,.043)
                    segment('metal',(s*.829,sill+.014),(s*.757,sill+.017),.009,.065)
        else:
            for s in [-1,1]:
                segment('seam',(s*.36,.361),(s*.831,.389),.004,.023)
        if direction==1:
            front_mask(body,face,patch,segment,rect)
            lip('front1__accent',.111,sill-.024,.042)
            lip('front2__carbon',.166,sill-.032,.082)
        else:
            o=Optics(body,face)
            y=p.boot-.177
            # Deep lamp housing and a tail strip with a different signature per car.
            for s in [-1,1]:
                # The hatch gets a pair of round lamps. The wagon uses a
                # recessed vertical unit, with a polished bridge under the glass.
                if p.name=='hatch':
                    o.bowl([(.549,y-.117),(.63,y-.157),(.812,y-.123),(.849,y+.057),
                            (.769,y+.131),(.575,y+.083)],s,'lens',.009,'black')
                    o.ruby(s*.698,y-.009,.102)
                    segment('metal',(s*.045,y+.008),(s*.539,y+.048),.012,.022)
                    segment('tail',(s*.624,y+.087),(s*.787,y+.092),.01,.035)
                    segment('seam',(s*.531,y+.126),(s*.534,.581),.004,.006)
                    segment('seam',(s*.534,.581),(s*.428,.362),.004,.006)
                    segment('seam',(s*.428,.362),(0,.362),.004,.006)
                elif p.name=='suv':
                    o.bowl([(.579,y-.169),(.817,y-.184),(.848,y+.086),(.669,y+.111),
                            (.566,y+.067)],s,'lens',.01,'black')
                    segment('rubber',(0,y+.033),(s*.567,y+.036),.026,.012)
                    segment('metal',(0,y+.047),(s*.566,y+.051),.009,.035)
                    segment('tail',(s*.489,y+.017),(s*.774,y+.041),.014,.041)
                    segment('tail',(s*.775,y+.041),(s*.771,y-.133),.014,.041)
                    for i in range(3):
                        level=y-.119+i*.046
                        segment('ruby',(s*.629,level),(s*.742,level+.01),.015,.026)
                        segment('tail',(s*.631,level),(s*.733,level+.009),.007,.039)
                    segment('seam',(s*.562,p.boot-.027),(s*.551,.464),.005,.006)
                    segment('seam',(s*.551,.464),(s*.516,.424),.005,.006)
                    segment('seam',(s*.516,.424),(0,.424),.005,.006)
                elif p.name=='sedan':
                    o.bowl([(.331,y+.001),(.411,y-.057),(.74,y-.058),(.835,y+.062),
                            (.796,y+.106),(.536,y+.056)],s,'lens',.009,'metal')
                    o.line('ruby',[(s*.393,y-.034),(s*.713,y-.037),(s*.813,y+.052)],.027,.014)
                    segment('tail',(s*.365,y+.017),(s*.783,y+.081),.013,.035)
                    segment('tail',(s*.425,y-.029),(s*.731,y-.031),.009,.033)
                    segment('mirror',(0,y+.021),(s*.362,y+.02),.009,.015)
                    for j in range(4):
                        a=.506+j*.065
                        segment('tail',(s*a,y-.017),(s*(a+.041),y+.015),.007,.036)
                elif p.name=='gt':
                    o.bowl([(.337,y+.021),(.441,y-.103),(.736,y-.137),(.852,y+.022),
                            (.782,y+.134),(.487,y+.091)],s,'black',.005,'metal')
                    o.ruby(s*.496,y+.001,.079)
                    o.ruby(s*.71,y+.006,.101)
                    segment('ruby',(s*.221,y-.022),(s*.362,y+.018),.007,.019)
                else:
                    patch('black',[(0,y-.079),(s*.764,y-.082),(s*.854,y+.119),(0,y+.069)],.011,24)
                    patch('lens',[(0,y-.04),(s*.74,y-.041),(s*.825,y+.086),(0,y+.023)],.016,24)
                    if p.name=='coupe':
                        o.line('ruby',[(s*.396,y+.036),(s*.697,y+.073),(s*.828,y+.079)],.023,.016)
                        segment('tail',(0,y-.033),(s*.415,y-.031),.011,.027)
                        for j in range(3):
                            x=.37+j*.123
                            patch('tail',[(s*x,y-.045),(s*(x+.052),y-.045),(s*(x+.194),y+.057+j*.009),(s*(x+.118),y+.054+j*.009)],.032,6)
                        segment('tail',(s*.353,y-.046),(s*.592,y-.046),.008,.028)
                    elif mtr:
                        for j in range(3):
                            x=.452+j*.136
                            o.bowl([(x-.051,y-.063),(x+.033,y-.063),(x+.07,y+.084),(x-.024,y+.081)],s,'ruby',.019,'lens')
                            o.line('tail',[(s*(x-.021),y+.065),(s*(x+.054),y+.066),(s*(x+.022),y-.046),(s*(x-.037),y-.048)],.054,.011)
                    else:
                        segment('tail',(0,y+.007),(s*.782,y+.047),.012,.031)
                        segment('tail',(s*.454,y-.033),(s*.734,y-.013),.013,.03)
                        for j in range(4):
                            segment('tail',(s*(.468+.087*j),y-.051),(s*(.532+.087*j),y+.024),.012,.035)
                        for j in range(3):
                            a=.451+j*.118
                            o.line('ruby',[(s*a,y+.056),(s*(a+.068),y+.017),(s*(a+.113),y+.071)],.047,.011)
                ix=.644 if p.name=='suv' else .819 if p.name=='hatch' else .799
                rx=.651 if p.name=='suv' else .534 if p.name=='hatch' else .372
                rect('reverse',s*rx,y-.023,.056,.018,.048)
                rect('turnL' if s<0 else 'turnR',s*ix,y-.057,.043,.021,.044)
                segment('lens',(s*.58,.448),(s*.764,.456),.019,.029)
                segment('black',(s*.517,.424),(s*.764,.433),.007,.03)
                patch('rubber',[(0,sill),(s*.852,sill+.018),(s*.812,.385),(0,.332)],.014,22)
                if p.name=='suv':
                    patch('rubber',[(s*.492,.281),(s*.841,.262),(s*.851,.511),(s*.45,.413)],.024)
                    for j in range(3):
                        segment('metal',(s*(.64+j*.089),.394),(s*(.65+j*.088),.324),.011,.056)
                if p.name=='sport':
                    patch('vent',[(s*.331,.437),(s*.768,.407),(s*.847,.579),(s*.336,.563)],.032)
                    segment('tail',(s*.44,.522),(s*.744,.527),.009,.054)
                if p.name=='coupe':
                    segment('black',(s*.273,.412),(s*.548,.398),.009,.031)
                    segment('black',(s*.549,.397),(s*.796,.428),.007,.031)
                    segment('black',(s*.305,.865),(s*.803,.907),.008,.033)
                # Diffuser fins taper into the floor. On the street models a
                # bumper insert protects the two rolled, flattened tailpipes.
                if p.tall or p.name=='sedan':
                    key='metal' if p.name=='suv' else 'rubber'
                    line=.269 if p.name=='suv' else .225
                    segment(key,(0,line),(s*.528,line+.011),.021 if p.name=='suv' else .012,.032)
                    for j in range(3):
                        x=s*(.058+.142*j)
                        segment('metal' if p.name=='suv' else 'rubber',(x,line-.024),(x+.059*s,line+.042),.012,.041)
                else:
                    for j in range(3):
                        x=s*(.096+.122*j)
                        def fin(t,u):
                            z=mix(-2.041,-2.277,t)
                            return (x+s*.039*t,sill+.021-.032*t+u*(.039+.095*t),z)
                        m.patch('carbon',steps(0,1,6),[0,1],fin)
                        m.tube('carbon',[fin(t,0) for t in steps(0,1,6)],.011,5)
                        m.tube('metal',[fin(1,u) for u in [0,1]],.004,5)
                twin=mtr or p.name=='sport'
                for j in range(2 if twin else 1):
                    x=s*(.647+(j-.5)*.146) if twin else .658*s
                    r,ry,sharp={
                        'sedan':(.101,.043,.45),'suv':(.099,.052,.57),
                        'hatch':(.061,.061,.99),'coupe':(.092,.064,.72),
                        'gt':(.091,.069,.83),'sport':(.067,.057,.7),
                        'fastback':(.063,.063,1.),
                    }[p.name]
                    cy=sill+(.104 if not p.tall else .088)
                    o.ellipse('black',x,cy,r,ry,[(1.21,.008),(1.156,.029),(.001,.033)],24,sharp)
                    o.ellipse('metal',x,cy,r,ry,[(1.02,.027),(.981,.067),(.918,.07),(.854,.067),(.818,.044)],26,sharp)
                    o.ellipse('carbon',x,cy,r,ry,[(.841,.052),(.613,.048),(.008,.039)],22,sharp)
                segment('rear1__accent',(s*.813,.407),(s*.483,.357),.03,.042)
                for j in range(3):
                    m.box('rear2__carbon',(s*(.36+j*.092),sill+.024,-2.279),(.035,.151,.295))
            rect('black',0,.482,.568,.207,.019)
            rect('metal',0,.482,.543,.172,.026)
            rect('black',0,.482,.532,.16,.032)
            rect('plate',0,.482,.517,.146,.038,20)
            segment('lamp',(-.095,.577),(.095,.577),.006,.028)
            lip('rear1__accent',.106,sill-.01,.052)
            lip('rear2__carbon',.127,sill-.019,.088)
        cut_apertures()
    spoiler(body)


def front_mask(body,face,patch,segment,rect):
    p=body.p
    key=p.name
    o=Optics(body,face)
    base=p.clearance+.051
    # Each stamping has independent throat, inlet, lamp and running-light curves.
    w,mid,h,sharp={
        'coupe':(.451,.332,.141,.36),'hatch':(.459,.331,.104,.62),
        'fastback':(.526,.309,.091,.43),'sedan':(.418,.393,.175,.42),
        'suv':(.462,.368,.091,.35),'sport':(.369,.281,.116,.35),'gt':(.545,.348,.145,.53)
    }[key]
    o.intake_ellipse(0,mid,w,h,sharp,48)
    o.ellipse('metal' if key in ('sedan','gt') else 'rubber',0,mid,w,h,
              [(1.039,.004),(1.,.026),(.949,.019)],48,sharp)
    if key=='sedan':
        for x in steps(-.36,.36,15):
            dy=.147-.023*(x/.36)**4
            segment('metal',(x,mid-dy),(x*.92,mid+dy),.007,.029)
    elif key!='sport':
        for i in range(-2,3):
            width=w*(.928-.027*i*i)
            segment('metal' if key=='gt' else 'rubber',(-width,mid+i*h*.31),(width,mid+i*h*.31),.007,.029)
    if key=='fastback':
        o.bowl([(-.757,.739),(-.709,.562),(-.489,.496),(0,.489),(.489,.496),(.709,.562),(.757,.739),(0,.74)],1,'vent',.009,'metal')
        for h in [.562,.659]:
            segment('rubber',(-.45,h),(.45,h),.012,.034)
        o.emblem(.612,.056,.074)
    elif key in ('coupe','sedan','sport','gt'):
        a={'coupe':.365,'gt':.248,'sedan':.257,'sport':.187}[key]
        level=p.nose-.102
        o.bowl([(-a,level+.037),(-a*.69,level-.047),(0,level-.054),(a*.69,level-.047),
                (a,level+.037),(0,level+.024)],1,'vent',.008,'rubber')
        for s in [-1,1]:
            segment('metal',(s*.051,level-.014),(s*a*.926,level+.012),.006,.034)
        o.emblem(level,.052,.044)
    elif key=='suv':
        o.bowl([(-.451,.837),(-.404,.529),(.404,.529),(.451,.837)],1,'vent',.011)
        for x in steps(-.393,.393,10):
            segment('metal',(x*.948,.526),(x,.844),.022,.037)
        o.emblem(.693,.071,.081)
    elif key=='hatch':
        o.intake_ellipse(0,.593,.421,.123,.67,42)
        o.ellipse('mirror',0,.593,.421,.123,[(1.03,.011),(1,.032),(.962,.024)],42,.67)
        for y in [.54,.588,.636]:
            segment('rubber',(-.37,y),(.37,y),.011,.031)
        o.emblem(.618,.051)
    else:
        o.emblem(p.nose-.091,.039,.046)
    for s in [-1,1]:
        turn='turnL' if s<0 else 'turnR'
        def drl(coords,r=.011,d=.049,k='lamp'):
            o.line(k,[(x*s,y) for x,y in coords],d,r)
        if key=='coupe':
            o.bowl([(.303,.539),(.389,.506),(.754,.488),(.832,.587),(.78,.677),(.628,.656)],s,'black')
            for x,y,r in [(.503,.563,.042),(.652,.578,.059),(.762,.604,.037)]:
                o.projector(s*x,y,r)
            drl([(.338,.542),(.482,.517),(.745,.514),(.816,.589)])
            drl([(.479,.626),(.668,.663),(.767,.678)],.006,.035,'mirror')
            drl([(.697,.487),(.761,.488)],.009,.044,turn)
        elif key=='fastback':
            o.bowl([(.411,.655),(.474,.574),(.785,.563),(.852,.738),(.808,.779),(.566,.744)],s,'black',.029,'rubber')
            o.projector(s*.662,.659,.075,.054)
            for j in range(3):
                a=.448+j*.046
                drl([(a,.644),(a+.03,.711)],.009,.065)
            drl([(.444,.72),(.672,.752),(.816,.754),(.807,.581)],.013,.068)
            drl([(.649,.558),(.786,.562)],.008,.041,turn)
        elif key=='sedan':
            o.bowl([(.23,.646),(.458,.567),(.742,.569),(.841,.688),(.762,.741),(.427,.701)],s,'black')
            for i in range(3):
                o.projector(s*(.458+.125*i),.641+i*.009,.043+i*.003)
            drl([(.266,.643),(.461,.581),(.725,.585),(.816,.682)])
            drl([(.336,.644),(.468,.603),(.66,.606)],.005)
            drl([(.688,.712),(.798,.715)],.009,.039,turn)
        elif key=='hatch':
            o.ellipse('black',s*.641,.62,.173,.155,[(1,.016),(.98,.025),(.001,.026)],40,.91)
            o.ellipse('mirror',s*.641,.62,.17,.153,[(1,.017),(.958,.035),(.882,.03)],40)
            o.ellipse('lamp',s*.641,.62,.152,.132,[(1,.031),(.917,.039),(.867,.038)],40)
            o.projector(s*.645,.647,.083,.045)
            drl([(.536,.597),(.613,.573),(.742,.592)],.009,.063,'mirror')
            drl([(.595,.537),(.69,.537)],.012,.041,turn)
        elif key=='suv':
            o.bowl([(.492,.594),(.814,.568),(.854,.872),(.791,.927),(.491,.906)],s,'black',.02)
            for x in (.594,.737):
                o.projector(s*x,.805,.054,.047)
            for i in range(2):
                rect('opal',s*(.592+i*.14),.675,.109,.046,.041)
            drl([(.513,.89),(.784,.896),(.817,.865),(.793,.614),(.713,.614)],.018)
            drl([(.52,.612),(.677,.612)],.012,.051,turn)
        elif key=='gt':
            o.bowl([(.359,.511),(.441,.475),(.741,.516),(.845,.631),(.784,.687),(.602,.626)],s,'black')
            o.projector(s*.717,.596,.061)
            o.projector(s*.574,.554,.034)
            drl([(.378,.515),(.501,.497),(.718,.531),(.826,.627)])
            drl([(.448,.53),(.573,.591),(.773,.658)],.007)
            drl([(.662,.507),(.778,.531)],.008,.043,turn)
        else:
            o.bowl([(.24,.502),(.443,.443),(.76,.439),(.841,.602),(.712,.636),(.521,.569)],s,'black',.017)
            for j in range(3):
                x=.439+.11*j
                y=.497+.026*j
                o.projector(s*x,y,.029,.034)
                drl([(x-.051,y+.018),(x-.008,y+.051),(x+.048,y+.053)],.009,.056)
            drl([(.291,.508),(.49,.46),(.743,.454),(.812,.59)],.01)
            drl([(.577,.435),(.732,.437)],.01,.038,turn)
        # The outer inlets have metal returns, transverse vanes or ram-air strakes.
        if key=='hatch':
            o.ellipse('rubber',s*.688,.327,.115,.109,[(1,.006),(.86,.022),(.001,.024)],26,.73)
            o.projector(s*.688,.329,.059,.03)
        elif key=='suv':
            o.bowl([(.527,.286),(.815,.281),(.82,.506),(.576,.462)],s,'rubber')
            o.projector(s*.714,.397,.057)
            drl([(.493,.399),(.551,.304),(.816,.311)],.022,.049,'metal')
        elif key=='sport':
            o.bowl([(.414,.195),(.782,.167),(.833,.396),(.468,.353)],s,'vent',.019,'carbon')
            drl([(.388,.352),(.542,.284),(.799,.212)],.022,.052,'accent')
            drl([(.552,.282),(.756,.39)],.018,.052,'carbon')
        elif key=='gt':
            o.bowl([(.596,.222),(.775,.243),(.816,.482),(.706,.455)],s,'vent')
            drl([(.633,.244),(.729,.271),(.794,.451)],.013,.041,'metal')
        else:
            a=.535 if key=='fastback' else .513
            o.bowl([(a,base+.023),(.796,base+.032),(.818,.466),(a+.105,.448)],s,'vent')
            for j in range(4):
                y=base+.049+.046*j
                segment('metal' if key=='sedan' else 'rubber',(s*(a+.034+.019*j),y),(s*.79,y+.011),.01,.036)
            if key=='fastback':
                drl([(.583,.422),(.798,.432)],.012)
            else:
                drl([(.487,base+.019),(.598,.43),(.781,.452)],.012,.039,'metal')
        segment('front1__accent',(s*.849,base-.046),(s*.511,base+.087),.026,.063)
        for j in range(2):
            segment('front2__carbon',(s*.86,base+.127*j),(s*.657,base-.018+.099*j),.025,.102)


def spoiler(body):
    p,m=body.p,body.m
    for level in (1,2):
        key='wing'+str(level)+'__'
        width=.862 if level==1 else (.959 if p.tall else 1.045)
        z=p.sail-.171 if p.tall else (-2.142 if p.name!='sport' else -2.059)
        height=p.height+(.001 if level==1 else .032) if p.tall else p.boot+.176+(level-1)*.152
        def foil(x,t):
            return (x,height+.02*cos(t*pi)-.036*abs(x)**2,z+.124*t+.07*(x/width)**2)
        m.patch(key+'carbon',steps(-width,width,30),steps(-1,1,8),foil)
        m.tube(key+'carbon',[foil(x,-1) for x in steps(-width,width,26)],.017)
        m.tube(key+'metal',[foil(x,1) for x in steps(-width,width,26)],.011)
        for s in [-1,1]:
            root=.458*s
            x,y,bottom=body.top(root,z+.082)
            if p.tall:
                x,y,bottom=body.roof(.81*s,.032)
            target=foil(root,.22)
            m.strip(key+'carbon',[(x-.017,y-.004,bottom),(x-.017,y-.002,bottom+.136)],
                    [(root-.017,target[1],target[2]-.102),(root-.017,target[1],target[2]+.061)])
            m.tube(key+'metal',[(x,y,bottom+.114),target],.014)
            # Clip both corners of the end plate to follow the chord.
            span=.087 if level==1 else .148
            rail=[(-.071,-.43),(.157,-.45),(.196,.17),(.151,.43),(-.032,.47),(-.086,.096)]
            def fin(j,d):
                v,t=rail[j%len(rail)]
                return s*(width+d),height-.031+span*t,z+v
            for d in [-.011,.011]:
                for j in [1,3]:
                    m.strip(key+'carbon',[fin(0,d),fin(j,d)],[fin(j+2,d),fin(j+1,d)])
            m.strip(key+'carbon',[fin(j,-.011) for j in range(7)],[fin(j,.011) for j in range(7)])
