"""Model-specific front masks, rear signatures, diffusers and optional aero parts."""
from math import sin,cos,pi
from mesh import mix,ramp,steps,lerp
from surfaces import END


def trim(body):
    p,m=body.p,body.m
    mtr=p.name=='fastback'
    for direction in (-1,1):
        z=direction*END
        sill=p.clearance
        h=body.shoulder(z)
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

        m.patch('paint',steps(-1,1,36),steps(sill,h,21),lambda u,y:face(u*body.width(z,y),y))
        for s in [-1,1]:
            edge=[body.shoulder_point(s,z,t) for t in steps(0,1,8)]
            edge.extend([body.top(s*body.base(z)*t,z) for t in steps(1,0,16)[1:]])
            m.strip('paint',[(x,h,z) for x,y,z in edge],edge)
        def lip(key,depth,level,outer=0):
            def at(u,t):
                w=.865+outer
                return u*w,level+.024*u*u, direction*(END+t*depth-.065*(abs(u)**5))
            m.patch(key,steps(-1,1,34),[-1.,0.,1.],at)
            m.tube(key,[at(u,1) for u in steps(-1,1,27)],.02)
        lip('carbon',.047,sill+.017)
        if direction==1:
            # Air dam, intake ribs, front blades and projector lenses.
            level=.075 if p.name=='suv' else 0.
            box=.416 if p.tall else .453 if p.name!='sport' else .537
            bottom=sill+.065
            top=.447+level
            patch('vent',[(-box-.02,bottom),(box+.02,bottom),(box-.08,top),(-box+.08,top)],.012,22)
            for y in steps(bottom+.027,top-.017,5):
                w=box-.11*ramp(bottom,top,y)
                segment('rubber',(-w,y),(w,y),.009,.023)
            if p.name in ('fastback','suv','hatch','sedan'):
                rect('vent',0,top+.084,.84,.134,.013,18)
                for y in [top+.062,top+.12]:
                    segment('metal',(-.437,y),(.437,y),.007,.023)
            light=p.nose-.079
            for s in [-1,1]:
                patch('black',[(s*.552,bottom),(s*.827,bottom+.017),(s*.817,top+.024),(s*.626,top)],.015)
                for j in range(4):
                    y=bottom+.023+(top-bottom-.022)*j/4
                    segment('rubber',(s*(.596+j*.014),y),(s*.807,y+.019),.011)
                segment('metal',(s*.802,bottom+.003),(s*.553,bottom-.009),.008)
                strip=p.name=='sport' or p.name=='gt'
                a=light-.064 if not strip else light-.036
                b=light+.024
                patch('black',[(s*.344,a),(s*.822,a-.02),(s*.842,b+.047),(s*.432,b+.003)],.016)
                for j in range(2 if not strip else 3):
                    x=s*(.567+j*.104)
                    y=light-.019 if not strip else light-.005
                    if not strip:
                        m.ring('metal',face(x,y,.023),[(.039,0),(.037,.012),(.028,.012)],18)
                        m.ring('lamp',face(x,y,.024),[(.027,0),(.021,.009),(.001,.018)],18)
                if p.name=='suv':
                    patch('black',[(s*.48,.504),(s*.823,.48),(s*.84,.82),(s*.496,.816)],.018)
                    for y in [.551,.625,.699,.773]:
                        segment('lamp',(s*.61,y),(s*.788,y),.018,.038)
                    for j in range(6):
                        x=s*(.065+.067*j)
                        segment('metal',(x,.519),(x,.813),.018,.035)
                    rect('vent',0,.66,.91,.331,.024)
                    rect('rubber',s*.738,.264,.291,.173,.032)
                    rect('metal',s*.691,.299,.27,.038,.044)
                elif p.name=='hatch':
                    m.ring('black',face(s*.652,.632,.023),[(.127,0),(.106,.018),(.002,.021)],28)
                    m.ring('lamp',face(s*.652,.632,.043),[(.112,0),(.09,.002)],28)
                    m.ring('mirror',face(s*.652,.632,.039),[(.075,0),(.044,.012),(.002,.024)],28)
                    segment('lamp',(s*.724,.377),(s*.758,.377),.035,.046)
                elif mtr:
                    segment('lamp',(s*.449,b),(s*.82,b+.022),.017,.043)
                    segment('lamp',(s*.82,b+.022),(s*.814,a-.061),.018,.043)
                elif p.name=='sport':
                    patch('black',[(s*.48,.218),(s*.791,.187),(s*.826,.437),(s*.47,.36)],.041)
                    segment('accent',(s*.449,.256),(s*.776,.329),.018,.064)
                    for j in range(3):
                        segment('lamp',(s*(.416+.135*j),a+.03),(s*(.543+.133*j),b+.018),.015,.038)
                    segment('lamp',(s*.8,b+.06),(s*.74,a-.067),.012,.039)
                else:
                    segment('lamp',(s*.384,a+.007),(s*.78,a+.021),.012,.042)
                    segment('lamp',(s*.779,a+.017),(s*.825,b+.032),.013,.043)
                    if p.name in ('gt','hatch'):
                        segment('lamp',(s*.51,b-.005),(s*.754,b+.014),.013,.043)
                segment('turnL' if s<0 else 'turnR',(s*.814,a-.038),(s*.73,a-.035),.01,.035)
                segment('black',(s*.831,top-.06),(s*.832,bottom-.025),.018)
                segment('front1__accent',(s*.85,bottom-.057),(s*.492,top+.034),.035,.056)
                for j in range(2):
                    segment('front2__carbon',(s*.86,bottom+.131*j),(s*.657,bottom-.018+.099*j),.025,.102)
            for j in (-1,1):
                segment('metal',(j*.059,top+.147),(0,top+.083),.011,.041)
                segment('accent',(j*.03,top+.153),(0,top+.123),.008,.042)
            lip('front1__accent',.111,sill-.024,.042)
            lip('front2__carbon',.166,sill-.032,.082)
        else:
            y=p.boot-.177
            # Deep lamp housing and a tail strip with a different signature per car.
            for s in [-1,1]:
                patch('black',[(0,y-.079),(s*.747,y-.082),(s*.854,y+.119),(0,y+.069)],.011,24)
                patch('lens',[(0,y-.04),(s*.74,y-.041),(s*.825,y+.086),(0,y+.023)],.016,24)
                if p.name=='coupe':
                    segment('tail',(0,y-.033),(s*.415,y-.031),.011,.027)
                    for j in range(3):
                        x=.37+j*.123
                        patch('tail',[(s*x,y-.045),(s*(x+.052),y-.045),(s*(x+.194),y+.057+j*.009),(s*(x+.118),y+.054+j*.009)],.032,6)
                    segment('tail',(s*.353,y-.046),(s*.592,y-.046),.008,.028)
                elif p.tall:
                    segment('tail',(s*.764,y+.067),(s*.764,y-.149),.031,.029)
                    segment('tail',(s*.764,y+.065),(s*.442,y+.045),.022,.029)
                    segment('tail',(s*.683,y+.015),(s*.683,y-.106),.012,.032)
                    if p.name=='suv':
                        segment('tail',(0,y+.002),(s*.658,y+.002),.009,.021)
                elif mtr or p.name=='gt':
                    for x in [.504,.715]:
                        m.ring('black',face(s*x,y+.003,.021),[(.104,0),(.095,-.014),(.002,-.018)],24)
                        m.ring('tail',face(s*x,y+.003,.039),[(.085,0),(.079,-.006),(.057,-.006)],28)
                        m.ring('lens',face(s*x,y+.003,.038),[(.054,0),(.014,-.004)],20)
                    if mtr:
                        segment('tail',(s*.74,y+.114),(s*.444,y+.114),.009,.034)
                else:
                    segment('tail',(0,y+.007),(s*.782,y+.047),.012,.031)
                    segment('tail',(s*.454,y-.033),(s*.734,y-.013),.013,.03)
                    if p.name=='sport':
                        for j in range(4):
                            segment('tail',(s*(.468+.087*j),y-.051),(s*(.532+.087*j),y+.024),.012,.035)
                rect('reverse',s*.372,y-.023,.056,.018,.037)
                rect('turnL' if s<0 else 'turnR',s*.799,y-.057,.057,.026,.037)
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
                # Perforated diffuser and one or two rolled stainless exhaust tips per side.
                for j in range(3):
                    x=s*(.078+.135*j)
                    m.box('carbon',(x,sill+.034,-2.21),(.024,.148,.339))
                tube_count=2 if mtr or p.name=='sport' else 1
                for j in range(tube_count):
                    x=s*(.655+(j-.5)*.162) if tube_count==2 else .677*s
                    r=.068 if tube_count==2 else .091
                    tip=face(x,sill+.121,.061)
                    m.ring('black',tip,[(r*1.21,.04),(r*1.12,-.006),(.002,-.01)])
                    m.ring('metal',tip,[(r*1.04,.061),(r,-.026),(.926*r,-.031),(.884*r,-.031),(.84*r,.001)])
                    m.ring('carbon',tip,[(.835*r,-.008),(.76*r,.013),(.002,.014)])
                segment('rear1__accent',(s*.813,.407),(s*.483,.357),.03,.042)
                for j in range(3):
                    m.box('rear2__carbon',(s*(.36+j*.092),sill+.024,-2.279),(.035,.189,.295))
            rect('black',0,.482,.568,.207,.019)
            rect('metal',0,.482,.543,.172,.026)
            rect('black',0,.482,.532,.16,.032)
            rect('plate',0,.482,.517,.146,.038,20)
            segment('lamp',(-.095,.577),(.095,.577),.006,.028)
            lip('rear1__accent',.106,sill-.01,.052)
            lip('rear2__carbon',.127,sill-.019,.088)
    spoiler(body)


def spoiler(body):
    p,m=body.p,body.m
    for level in (1,2):
        key='wing'+str(level)+'__'
        width=.862 if level==1 else 1.045
        z=p.sail-.171 if p.tall else (-2.142 if p.name!='sport' else -2.059)
        height=p.height+.018 if p.tall else p.boot+.176+(level-1)*.152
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
            m.box(key+'carbon',(s*width,height-.031,z+.061),(.028,.105 if level==1 else .17,.284))
