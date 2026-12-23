"""Compare projected game glazing geometry before and after 0.22.0.
Run: blender --background --factory-startup --python tools/vehicles/assess-projections.py
"""
from pathlib import Path
import sys,json
sys.path.insert(0,str(Path(__file__).resolve().parent))
from profiles import profiles,starter_glazing
from surfaces import Body
data={}
for p in profiles[-3:]:
 a=starter_glazing[p.name]; B=Body(p,None)
 sx={'yarix':.86,'volf':.909,'verto':.915}[p.name]
 def model(old):
  def mid(u,t):
   if old:
    v=.032+.936*t; w=1-.045-.105*(v**10+(1-v)**10)
   else:
    w=1-a['jamb']-a['splay']*(t**8+(1-t)**8)
    lo=a['sill']+.037*abs(u)**6; hi=1-a['header']-.046*abs(u)**8;v=lo+(hi-lo)*t
   x,y,z=B.screen(True,w*u,v);return x*sx,y
  step=72; area=0
  for i in range(step):
   for j in range(step):
    uv=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
    pts=[mid(x/step*2-1,y/step) for x,y in uv]
    area+=abs(sum(x*b-y*a for (x,y),(a,b) in zip(pts,pts[1:]+pts[:1])))/2
  seat={'yarix':.826,'volf':.767,'verto':.814}[p.name] if old else a['mount']
  mount=B.window(1,seat,.114 if old else a['mountV'])
  return dict(height_mm=round(1000*(mid(0,1)[1]-mid(0,0)[1])),width_mm_at_half=round(2000*mid(1,.5)[0]),frontal_area_m2=round(area,5),mirror_setback_pc=round(100*(1.34-mount[2])/2.68,2))
 old,new=model(True),model(False);data[p.name]=dict(old=old,new=new,area_change_pc=round(100*(new['frontal_area_m2']/old['frontal_area_m2']-1),1))
print(json.dumps(data))
