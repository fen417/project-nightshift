"""Launch-generation compact van, checked against VW SSP 338 p.6 orthographic views.
Dimensions here are ours, not copied meshes. Applied only to the fictional Volf.
"""
def grille(o,line,segment):
    # Low, horizontal opening between the inner lamp tips. Three recessed
    # cooling bars, not a chrome shield or Mk VI / later facelift grille.
    o.bowl([(-.485,.744),(-.453,.686),(-.384,.596),(0,.592),(.384,.596),(.453,.686),(.485,.744),(0,.748)],1,'black',.009,'rubber')
    for i,(y,w) in enumerate([(.618,.389),(.666,.419),(.715,.453)]):
        pts=[(-w,y+.002),(-.18,y),(0,y-.001),(.18,y),(w,y+.002)]
        line('rubber',pts,.027,.010)
        if i:line('metal',[(x,y+.004) for x,y in pts],.032,.0035)
    o.emblem(.674,.052,.072) # retain Nightshift's own inset badge
    o.bowl([(-.371,.410),(-.456,.284),(-.420,.267),(0,.264),(.420,.267),(.456,.284),(.371,.410)],1,'vent',.008,'rubber')
    for y,w in [(.283,.408),(.315,.397),(.347,.380),(.379,.36)]:
        segment('rubber',(-w,y),(w,y),.005,.028)

def cheeks(o,s,line,segment):
    # The launch bumper has three separate cooling apertures interrupted
    # by painted webs (~75 mm), fogs in the two cheeks; no continuous LED bar.
    o.bowl([(.495,.402),(.488,.367),(.517,.270),(.766,.263),(.853,.278),(.865,.361),(.835,.407)],s,'vent',.007,'rubber')
    for i,(y,left,right) in enumerate([(.282,.533,.795),(.311,.523,.801),(.341,.511,.809),(.371,.510,.816)]):
        segment('rubber',(s*left,y),(s*.663,y+.002),.005,.014)
        segment('rubber',(s*.783,y+.002),(s*right,y+.003),.005,.014)
    o.projector(s*.723,.325,.042,-.003)
    line('seam',[(s*.25,.480),(s*.465,.486),(s*.703,.508),(s*.846,.521),(s*.889,.524)],.008,.0036)

def rear(o,s,line,turn):
    # Separate leaves at the moving tailgate shut-line: outer lamp wraps onto
    # the quarter; inner reversing/position lamp stays with the hatch.
    o.bowl([(.428,.858),(.478,.851),(.560,.851),(.620,.863),(.634,.990),(.609,1.008),
            (.477,1.014),(.422,.986)],s,'lens',.008,'lens')
    o.bowl([(.636,.860),(.732,.852),(.839,.865),(.994,.909),(1.026,1.000),
            (.952,1.038),(.795,1.037),(.644,1.003)],s,'lens',.009,'lens')
    # The outboard red diffusion chamber remains large enough for clipped HD
    # diffuser cuts. The circular optical centres themselves are clear.
    o.bowl([(.828,.874),(.909,.888),(1.001,.920),(1.011,.997),(.950,1.025),
            (.877,1.027),(.842,1.004),(.851,.948)],s,'ruby',.018,'lens')
    # In daylight the clear circular optics dominate over a dark red carrier.
    # Keep the lamp/indicator/reverse as separate live materials inside the rings.
    for x,y,r,mode in [(.751,.944,.089,turn),(.524,.930,.071,'reverse')]:
        x*=s
        o.ellipse('rubber',x,y,r,r,[(1.06,.016),(.986,.021)],28)
        o.ellipse('mirror',x,y,r,r,[(1,.021),(.916,.030),(.84,.026)],28)
        o.ellipse('opal',x,y,r,r,[(.85,.026),(.68,.034),(.61,.031)],28)
        o.ellipse('tail',x,y,r,r,[(.614,.032),(.54,.036)],28)
        o.ellipse('metal',x,y,r,r,[(.545,.035),(.326,.038),(.006,.039)],24)
        o.ellipse(mode,x,y,r*.259,r*.259,[(1,.041),(.003,.044)],16)

    line('seam',[(s*.633,1.013),(s*.631,.948),(s*.625,.860)],.027,.0055)
    line('lens',[(s*.818,.874),(s*.873,.886),(s*.971,.921)],.025,.009)
    return [(.638,1.070),(.631,.992),(.627,.858),(.609,.649),(.580,.638),(.504,.618),(0,.618)]
