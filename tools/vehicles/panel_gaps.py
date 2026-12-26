"""Cut body-skin polygons in a 2D surface chart, rather than laying black wire
on top of the body. Every groove has two painted bevels and a recessed floor.
Used only on the original stock skin (never the optional trim or the colliders).
"""
from math import hypot

EPS=1.e-9

def cross(a,b,c):
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])

def bounds(points):
    return (min(p[0] for p in points),min(p[1] for p in points),
            max(p[0] for p in points),max(p[1] for p in points))

def overlaps(a,b):
    return a[0]<=b[2]+EPS and a[2]>=b[0]-EPS and a[1]<=b[3]+EPS and a[3]>=b[1]-EPS

def dedup(poly):
    res=[]
    for p in poly:
        if not res or sum((p[i]-res[-1][i])**2 for i in range(3))>EPS**2:
            res.append(p)
    if len(res)>1 and sum((res[0][i]-res[-1][i])**2 for i in range(3))<=EPS**2:
        res.pop()
    return res

def split(poly,a,b,project):
    """Partition a 3D polygon without moving it; project only for the cut."""
    inside=[]; outside=[]
    for p,q in zip(poly,poly[1:]+poly[:1]):
        d,e=cross(a,b,project(p)),cross(a,b,project(q))
        if d>=-EPS: inside.append(p)
        if d<=EPS: outside.append(p)
        if d*e<-EPS*EPS:
            t=d/(d-e)
            point=tuple(p[i]+(q[i]-p[i])*t for i in range(3))
            inside.append(point);outside.append(point)
    return dedup(inside),dedup(outside)

def partition(poly,clip,project):
    inside=poly; outside=[]
    for a,b in zip(clip,clip[1:]+clip[:1]):
        if len(inside)<3: return [],[poly]
        inside,rest=split(inside,a,b,project)
        if len(rest)>=3: outside.append(rest)
    if len(inside)<3: return [],[poly]
    points=[project(p) for p in inside]
    area=abs(sum(x[0]*y[1]-x[1]*y[0] for x,y in zip(points,points[1:]+points[:1])))
    if area<1.e-10: return [],[poly]
    return inside,outside

def unit(x,y):
    d=hypot(x,y)
    return (x/d,y/d) if d>EPS else (0.,1.)

def region(points,heights,kind):
    points=list(points);heights=list(heights)
    area=cross(*points)
    if abs(area)<1.e-12:return None
    if area<0: points.reverse();heights.reverse()
    return (points,heights,kind,bounds(points))

def channels(paths,project,outer=.007,inner=.0036,depth=.0046):
    """Miter the 8–12 mm game-readable channel at every polyline joint.
    Triangles share the same depths at every edge, including the bevel-floor seam.
    """
    out=[]
    for path in paths:
        pts=[]
        for p in map(project,path):
            if not pts or hypot(p[0]-pts[-1][0],p[1]-pts[-1][1])>1.e-5:pts.append(p)
        if len(pts)<2:continue
        normals=[unit(-(b[1]-a[1]),b[0]-a[0]) for a,b in zip(pts,pts[1:])]
        joints=[normals[0]]
        for a,b in zip(normals,normals[1:]):
            m=unit(a[0]+b[0],a[1]+b[1])
            correction=max(.45,m[0]*b[0]+m[1]*b[1])
            joints.append((m[0]/correction,m[1]/correction))
        joints.append(normals[-1])
        edges=[]
        for p,n in zip(pts,joints):
            edges.append([(p[0]+n[0]*w,p[1]+n[1]*w) for w in [-outer,-inner,inner,outer]])
        depths=[0.,depth,depth,0.]
        for i,(a,b) in enumerate(zip(edges,edges[1:])):
            for k in range(3):
                typ='seam' if k==1 else 'skin'
                for points,hs in [
                    ([a[k],b[k],b[k+1]],[depths[k],depths[k],depths[k+1]]),
                    ([a[k],b[k+1],a[k+1]],[depths[k],depths[k+1],depths[k+1]])
                ]:
                    info=region(points,hs,typ)
                    if info:out.append(info)
    return out

def aperture(points):
    """Star-shaped aperture: triangulate the original OEM-style contour.
    The trim builder supplies a separate deep well, not a flat dark overlay."""
    # Common elliptical intake is convex; one polygon avoids a fan of cuts.
    turn=[cross(a,b,c) for a,b,c in zip(points,points[1:]+points[:1],points[2:]+points[:2])]
    if min(turn)>=-EPS or max(turn)<=EPS:
        if max(turn)<=EPS:points=list(reversed(points))
        return [(points,[], 'void',bounds(points))]
    centre=(sum(p[0] for p in points)/len(points),sum(p[1] for p in points)/len(points))
    return [r for a,b in zip(points,points[1:]+points[:1])
            if (r:=region((centre,a,b),(0,0,0),'void')) is not None]

def depth_at(p,clip,heights):
    a,b,c=clip
    scale=cross(a,b,c)
    return max(0.,min(max(heights),sum(v*weight for v,weight in zip(heights,
      [cross(p,b,c)/scale,cross(a,p,c)/scale,cross(a,b,p)/scale]))))

def cut_skin(shell,key,start,end,regions,project,shift,reproject=None):
    """Cut a range of skin faces. Outside vertices and authored topology are
    untouched; bevels share exact interpolated positions at their new boundary.
    """
    if not regions:return 0
    part=shell.parts[key]
    old=part.faces[:]
    old_flat=part.flat.copy()
    face_list=[]; flat=set()
    vertex_maps={}
    def append(dest,poly,is_flat=False):
        target=shell.parts[dest]
        index=vertex_maps.setdefault(dest,{})
        # Build only one table per material; this keeps neighbours welded.
        if not index:
            index.update({tuple(round(v,8) for v in p):i for i,p in enumerate(target.points)})
        ids=[]
        for p in poly:
            tag=tuple(round(v,8) for v in p)
            n=index.get(tag)
            if n is None:
                n=len(target.points);target.points.append(p);index[tag]=n
            if not ids or ids[-1]!=n:ids.append(n)
        if len(ids)>2 and ids[0]==ids[-1]:ids.pop()
        if len(set(ids))<3:return
        if dest==key:
            if is_flat:flat.add(len(face_list))
            face_list.append(tuple(ids))
        else:
            if is_flat:target.flat.add(len(target.faces))
            target.faces.append(tuple(ids))
    count=0
    for i,face in enumerate(old):
        if not (start<=i<end):
            if i in old_flat:flat.add(len(face_list))
            face_list.append(face);continue
        poly=[part.points[v] for v in face]
        bb=bounds([project(p) for p in poly])
        candidates=[reg for reg in regions if overlaps(bb,reg[3])]
        if not candidates:
            if i in old_flat:flat.add(len(face_list))
            face_list.append(face);continue
        remaining=[poly]; cuts=[]
        # Subtract each disjoint band, so they cannot stack or fight for depth.
        for clip,heights,kind,rb in candidates:
            next_rest=[]
            for p in remaining:
                if not overlaps(bounds([project(q) for q in p]),rb):
                    next_rest.append(p);continue
                inside,outside=partition(p,clip,project)
                next_rest.extend(outside)
                if inside:
                    count+=1
                    if kind!='void':
                        cuts.append((kind,[shift(q,depth_at(project(q),clip,heights)) for q in inside]))
            remaining=next_rest
        if not cuts and len(remaining)==1 and remaining[0] is poly:
            if i in old_flat:flat.add(len(face_list))
            face_list.append(face);continue
        for q in remaining:append(key,[reproject(p) for p in q] if reproject else q,i in old_flat)
        for kind,q in cuts:append(key if kind=='skin' else kind,q,i in old_flat)
    part.faces=face_list;part.flat=flat
    return count
