"""Front tooling and rear clusters for the 2004 seven-seat Verto.

Lens controls run across the bumper then rearward on the wing. The high
outboard corner belongs to the side sheet, not a flat triangle on the nose.
"""


def grille(o,line):
    # Two nearly level openings; the small centre scallop follows the badge.
    for s in (-1,1):
        o.bowl([(.015,.680),(.105,.684),(.16,.703),(.492,.710),
                (.487,.648),(.154,.643),(.095,.627),(.016,.631)],s,'vent',.007,'black',3)
        o.bowl([(.018,.617),(.105,.624),(.158,.639),(.485,.642),
                (.471,.617),(.151,.610),(.092,.593),(.017,.596)],s,'black',.008,'rubber',3)
        line('paint',[(0,.629),(s*.071,.628),(s*.153,.647),(s*.478,.655)],.028,.012)
        line('seam',[(0,.724),(s*.096,.724),(s*.15,.743),(s*.509,.75)],.009,.003)
    o.emblem(.687,.041,.064)
    # Broad low intake, shallow-radius rolled corners and a real painted bridge.
    o.bowl([(-.493,.385),(-.441,.246),(-.367,.229),(.362,.229),
            (.442,.246),(.493,.385),(.417,.392),(-.417,.392)],1,'vent',.007,'black',3)


def headlamp(o,line,s,turn):
    # Flat bottom points inward; the upswept clear crest turns over the wing.
    o.bowl([(.506,.564),(.576,.562),(.789,.566),(.885,.58),(.990,.624),
            (1.125,.71),(1.252,.806),(1.205,.812),(.995,.765),
            (.828,.74),(.713,.722),(.593,.662)],s,'metal',.009,'black',4)
    # Pre-facelift optics: large outboard reflector and a smaller inboard bowl;
    # an amber bulb is visible through the otherwise clear outer lamp carrier.
    o.projector(s*.761,.626,.084,.026)
    o.projector(s*.596,.609,.050,.025)
    o.ellipse('opal',s*.843,.714,.041,.033,[(1,.025),(.69,.03),(.002,.033)],20,.83)
    o.ellipse(turn,s*.844,.714,.017,.014,[(1,.032),(.01,.037)],16)
    # Ribs in the translucent side return run across the surface, not on the door.
    for n in range(5):
        u=.973+.043*n
        y=.645+.029*n
        line('opal',[(s*u,y),(s*(u+.010),y+.044)],.031,.0026)
    # Small round lamp at the OUTER end of a broad horizontal black recess.
    o.bowl([(.534,.378),(.557,.279),(.786,.276),(.837,.294),
            (.845,.381),(.794,.389)],s,'black',.01,'rubber',3)
    for y in (.302,.337,.364):
        line('vent',[(s*.56,y),(s*.721,y+.002)],.025,.004)
    o.projector(s*.777,.336,.044,.031)


def tail(o,line,s,turn):
    # A flared clear cap extends along the quarter above a narrow vertical
    # red/reverse stack. It should not look like a diagonal hatchback light.
    o.bowl([(.692,.677),(.774,.67),(.899,.676),(.966,.821),
            (.995,.921),(1.132,.937),(1.168,.973),(1.088,1.043),
            (.934,1.069),(.806,1.048),(.748,.996)],s,'metal',.009,'black',4)
    o.bowl([(.758,.933),(.871,.934),(1.127,.944),(1.141,.971),
            (1.066,1.029),(.941,1.051),(.829,1.035),(.771,1.007)],s,'opal',.024,'mirror',4)
    o.ellipse(turn,s*.821,.987,.035,.026,[(1,.042),(.93,.046),(.01,.044)],21)
    o.ruby(s*.808,.867,.073)
    o.ellipse('ruby',s*.803,.746,.083,.049,[(1,.025),(.823,.036),(.01,.039)],23,.75)
    o.ellipse('reverse',s*.793,.742,.048,.027,[(1,.039),(.01,.046)],17,.8)
    line('tail',[(s*.918,.733),(s*.929,.817),(s*.946,.895)],.032,.008)
    line('seam',[(s*.694,.657),(s*.812,.658),(s*.907,.669),(s*.982,.686)],.008)
    return [(.757,1.051),(.72,.973),(.688,.824),(.655,.643),(.631,.549),
            (.571,.517),(.474,.509),(0,.509)]
