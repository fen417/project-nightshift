"""XP10-inspired pressings for the fictional five-door Yarix (local design, not OEM CAD)."""
from math import sin, pi
from mesh import steps, mix, ramp
from optics import Optics


def rear_return(v):
    # Narrow return of the hatch glazing seen from the side, behind the
    # painted C-post. It disappears into the sill and upper ceramic border.
    return .123 * ramp(.075,.23,v) * (1-ramp(.79,.965,v))


def nose_grilles(body,o,face):
    m=body.m
    for s in (-1,1):
        xs=steps(0,.382,26)
        def grate(x,t,d=.011):
            bottom=.568+.007*x
            top=.629+.027*sin(pi*x/.412)+.010*ramp(.18,.37,x)
            end=1-ramp(.343,.396,x)
            y=mix((top+bottom)*.5,bottom*(1-t)+top*t,end)
            return face(s*x,y,d)
        # Cut the actual upper slot through the front skin; retain the original
        # diamond grille and painted lip in front of its shadowed radiator.
        pts=[grate(x,.09,0)[:2] for x in xs]+[grate(x,.92,0)[:2] for x in reversed(xs)]
        opened=o.open_recess(pts)
        m.patch('black',xs,[0,.2,.55,.85,1],lambda x,t:grate(x,t,-.023 if opened else .009))
        if opened:
            for t in [.09,.92]:
                m.strip('rubber',[grate(x,t,.011) for x in xs],[grate(x,t,-.023) for x in xs])
        # Small dark diamond perforations under the body-colour bonnet lip,
        # not the bright parallel blades of the aftermarket sports bumpers.
        for i in range(18):
            x=.009+i*.0205
            for row in range(3):
                u=x+(row%2)*.008
                if u>.368: continue
                v=.23+row*.25
                m.tube('rubber',[grate(u+dx,v+dy) for dx,dy in [(-.009,0),(0,.12),(.009,0)]],.0028,4)
        m.tube('seam',[grate(x,.04) for x in xs],.004,5)
        m.tube('paint',[grate(x,1) for x in xs],.006,6)
    o.emblem(.658,.019,.043)
    # Central lower inlet, underneath the broad body-colour impact strip.
    o.bowl([(-.48,.350),(-.447,.270),(-.34,.247),(0,.243),(.34,.247),
            (.447,.270),(.48,.350),(0,.341)],1,'vent',.006,'rubber')


def front_bumper(body,s,wrapped):
    o=Optics(body,wrapped)
    o.line('seam',[(s*x,y) for x,y in [(.25,.365),(.48,.365),(.69,.369),(.85,.381),(.89,.381)]],.008,.0036)
    # Oval blind cover; on this early standard bumper it is body-coloured.
    o.ellipse('seam',s*.648,.311,.073,.042,[(1,.009),(.94,.010),(.04,.009)],26,.83)
    o.ellipse('paint',s*.648,.311,.07,.039,[(1,.011),(.82,.014),(.02,.015)],26,.83)
    o.ellipse('seam',s*.609,.462,.021,.02,[(1,.008),(.88,.01)],18)


def rear_lamp(body,s,o,line):
    # Amber/clear upper band and red bowl taper forward around the *side* of
    # the quarter. The vertical inner edge follows the tailgate jamb.
    edge=[(.548,.738),(.648,.726),(.838,.755),(.981,.791),(1.105,.861),
          (1.121,.924),(.982,.950),(.776,.952),(.594,.938),(.557,.907)]
    o.bowl(edge,s,'ruby',.010,'rubber')
    o.bowl([(.563,.857),(.736,.865),(.949,.885),(1.091,.893),(1.107,.926),
            (.972,.942),(.761,.940),(.597,.927),(.566,.905)],s,'opal',.021,'lens')
    for j in range(3):
        y=.759+.027*j
        line('tail',[(s*.59,y),(s*.735,y+.006),(s*.88,y+.018),(s*.984,y+.045)],.034,.0068)
    line('turnL' if s<0 else 'turnR',[(s*.626,.897),(s*.683,.906)],.045,.011)
    line('reverse',[(s*.757,.908),(s*.832,.91)],.043,.011)
    line('seam',[(s*.538,.697),(s*.741,.696),(s*.887,.705),(s*1.097,.735)],.008)
    line('rubber',[(s*.306,.337),(s*.604,.330),(s*.832,.349)],.006,.0036)
    return [(.556,.962),(.541,.890),(.529,.746),(.525,.631),(.506,.592),(.470,.573),(0,.572)]
