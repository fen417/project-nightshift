import { fitBumperTips } from './bumperFit'
import { dimensions, highRoof, models, wheelRadius, type Build } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import { Batch, RGB, type Point } from './geometry'
import type { VehicleAsset } from './glb'
import { surface } from './trimGeometry'

type Part = VehicleAsset[number] & { kind: number; color: number }
type Axis = 0 | 1 | 2
const tau = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b-a)*t
const limit = (x: number) => Math.max(0, Math.min(1,x))
const smooth = (x:number) => { const t=limit(x); return t*t*(3-2*t) }
const signed = (x:number,p:number) => Math.sign(x)*Math.abs(x)**p
const graphite = 0x202831, black = 0x10141b, steel = 0x87959d

// Query the actual coachwork rather than a universal rectangular template.
// Each projection uses a small regular grid of triangle references, built
// lazily once per shared GLB. Interpolate positions, not mesh bounding boxes.
type Cell = number[]
type Projection = { cells: Map<string,Cell>; source: VehicleAsset }
const locators = new WeakMap<VehicleAsset,Map<Axis,Projection>>()
function locator(asset:VehicleAsset|undefined, axis:Axis) {
  if(!asset) return undefined
  const a=((axis+1)%3) as Axis,b=((axis+2)%3) as Axis
  let axes=locators.get(asset)
  if(!axes)locators.set(asset,axes=new Map())
  let projection=axes.get(axis)
  if(!projection){
    const cells=new Map<string,Cell>()
    const source=asset.filter(part=>['paint','hood','black','rubber','roof'].includes(part.name))
    projection={cells,source}; axes.set(axis,projection)
    for(let g=0;g<source.length;g++){
      const {positions:p,indices}=source[g]
      for(let i=0;i<indices.length;i+=3){
        const x=indices[i]*3,y=indices[i+1]*3,z=indices[i+2]*3
        // Exclude triangles edge-on to the projection instead of populating
        // the grid with the entire side of the vehicle for every axis.
        if(Math.abs((p[y+a]-p[x+a])*(p[z+b]-p[x+b])-(p[y+b]-p[x+b])*(p[z+a]-p[x+a]))<1e-10)continue
        const a0=Math.floor(Math.min(p[x+a],p[y+a],p[z+a])*10),a1=Math.floor(Math.max(p[x+a],p[y+a],p[z+a])*10)
        const b0=Math.floor(Math.min(p[x+b],p[y+b],p[z+b])*10),b1=Math.floor(Math.max(p[x+b],p[y+b],p[z+b])*10)
        // Every cell stores only an integer face reference, not copied
        // vertices. The immutable GLB's backing array remains shared.
        const ref=g*1_000_000+i
        for(let u=a0;u<=a1;u++)for(let v=b0;v<=b1;v++){
          const key=u+','+v,cell=cells.get(key)
          if(cell)cell.push(ref);else cells.set(key,[ref])
        }
      }
    }
  }
  const {source,cells}=projection
  return (u:number,v:number,s=1)=>{
    let best=-Infinity
    for(const ref of cells.get(Math.floor(u*10)+','+Math.floor(v*10))??[]){
      const g=Math.floor(ref/1_000_000),i=ref%1_000_000,{positions:p,indices}=source[g]
      const j=indices[i]*3,k=indices[i+1]*3,l=indices[i+2]*3
      const x=p[k+a]-p[j+a],y=p[k+b]-p[j+b],z=p[l+a]-p[j+a],w=p[l+b]-p[j+b]
      const det=x*w-y*z
      if(Math.abs(det)<1e-10)continue
      const h=((u-p[j+a])*w-(v-p[j+b])*z)/det,f=(x*(v-p[j+b])-y*(u-p[j+a]))/det
      if(h>=-1e-5&&f>=-1e-5&&h+f<=1.00001)
        best=Math.max(best,s*(p[j+axis]+h*(p[k+axis]-p[j+axis])+f*(p[l+axis]-p[j+axis])))
    }
    return Number.isFinite(best)?s*best:undefined
  }
}

// A rounded loft with continuous normals along both section and span. The
// ring is ordered outward; reverse a mirrored surface as necessary.
function loft(g:Batch,n:number,m:number,center:(v:number)=>Point,at:(u:number,v:number)=>Point,color:number,kind:number) {
  const start=g.pos.length/3, ix=g.idx.length
  surface(g,n,m,at,color,kind,true)
  let test=0
  for(let j=0;j<=m;j++) for(let i=0;i<n;i++){
    const k=(start+j*n+i)*3,c=center(j/m)
    for(let d=0;d<3;d++)test+=g.norm[k+d]*(g.pos[k+d]-c[d])
  }
  if(test<0){
    for(let i=start*3;i<g.norm.length;i++)g.norm[i]*=-1
    for(let i=ix;i<g.idx.length;i+=3)[g.idx[i+1],g.idx[i+2]]=[g.idx[i+2],g.idx[i+1]]
  }
  // Seal both tips with their adjacent ring, not a rectangular cap.
  for(const end of [0,m]){
    const k=start+end*n
    for(let i=1;i<n-1;i++){
      if((end===0)===(test>0))g.idx.push(k,k+i+1,k+i)
      else g.idx.push(k,k+i,k+i+1)
    }
  }
}
export const bodyBaseSelection = (k:'hood'|'wing'|'front'|'rear'|'skirts'|'body', id:number) =>
  id>(k==='body'?1:2)?0:id

export function bodyTuningParts(b:Build,asset?:VehicleAsset,detail=true):Part[]{
  if(b.hood<3&&b.wing<3&&b.front<3&&b.rear<3&&b.skirts<3&&b.body<2)return []
  const shape=models[b.id].shape,p=profiles[shape],radius=wheelRadius(shape),run=1.015/dimensions[shape][1]
  const painted=RGB(b.paint),accent=RGB(b.accent),tall=highRoof(shape)
  const parts:Part[]=[]
  const samples=detail?18:10,rings=detail?10:8
  const top=(b.hood>=3||b.wing>=3)?locator(asset,1):undefined
  const flank=(b.skirts>=3||b.body>=2)?locator(asset,0):undefined
  const bumper=(b.front>=3||b.rear>=3)?locator(asset,2):undefined
  const skinY=(x:number,z:number)=>{
    const exact=top?.(z,x)
    if(exact!==undefined)return exact
    const t=limit((z-p.screen)/(p.front_end-p.screen))
    return mix(p.belt,p.nose,t*(.68+.32*t))+.03*(1-(x/.84)**2)
  }
  const sideX=(s:number,y:number,z:number)=>{
    const exact=flank?.(y,z,s)
    return exact===undefined?s*(.92+p.haunch*Math.exp(-(((Math.abs(z)-1.34)/.54)**2))-.045*(1-smooth((y-p.clearance)/.25))):exact
  }
  const endZ=(s:number,x:number,y:number)=>{
    const exact=bumper?.(x,y,s)
    const u=Math.abs(x)/.906
    const fit=s*( (s>0?p.front_end:p.rear_end) -p.roundness*(.32*u*u+.47*u**5+.21*u**12)-.044*(1-smooth((y-p.clearance)/.155)) )
    // At an intake hole, a ray can hit the opposite end; use local profile.
    if(exact===undefined || s*exact<1.55)return fit
    // Wrap around the actual stamped corner without following individual
    // grille slats or extrapolating a rectangular tray out past the wing.
    return fit+Math.max(-.055,Math.min(.055,exact-fit))*.85
  }
  const add=(name:string,color:number,kind:number,fn:(g:Batch)=>void)=>{
    const g=new Batch();fn(g)
    parts.push({ name:'coachkit-'+name,color,kind,positions:Float32Array.from(g.pos),normals:Float32Array.from(g.norm),indices:Uint16Array.from(g.idx) })
  }
  // Each aerofoil bows over the deck, with actual stanchions attached below.
  if(b.wing>=3){
    const w=b.wing-3
    const span=[.77,.88,.84,.91,.76,.86][w]??.8
    const chord=([.19,.28,.34,.29,.25,.36][w]??.23)*(tall?.84:1)
    const rise=([.026,.10,.205,.30,.085,.245][w]??.11)*(tall?.46:1)
    const swept=[.055,.08,.035,.12,.145,.10][w]??.05
    const baseZ=tall?p.sail+.035:-p.rear_end+.235
    const baseY=(x:number,z:number)=>tall
      ? (top?.(z,x)??p.height-.085)
      : (top?.(z,x)??p.boot+.016)
    const anchor=(x:number)=>baseY(x,baseZ+.076)
    const bladeY=Math.max(anchor(0),anchor(span*.55),anchor(-span*.55))+rise
    const center=(v:number):Point=>{
      const u=2*v-1,x=span*(tall?.83:1)*u
      return [x,bladeY+(tall?.013:.022)*Math.abs(u)**2,baseZ-swept*u*u]
    }
    add('wing-'+w,w===0||w===4?painted:graphite,w===0||w===4?1:14,g=>{
      loft(g,rings,samples,center,(u,v)=>{
        const c=center(v),t=tau*u,tip=.68+.32*Math.sin(Math.PI*v)**.4
        const z=.5*chord*Math.cos(t)*tip,y=.024*Math.sin(t)*(1+.34*Math.cos(t))
        return [c[0],c[1]+y+z*(w===3?.24:.13),c[2]+z]
      },0,0)
    })
    for(const s of [-1,1]){
      const x=s*span*(tall?.83:1)*.63, c=center((s*.63+1)/2),y=anchor(x)
      // Seat the entire pad on the sampled deck, even on a raked hatch.
      if(detail)add('wing-foot-'+s,black,0,g=>{
        const seat=(t:number):Point=>{
          const z=baseZ+.076+.148*(t-.5)
          return [x,baseY(x,z)+.002,z]
        }
        loft(g,10,8,seat,(u,t)=>{
          const [, ,z]=seat(t),angle=tau*u
          const px=x+.048*signed(Math.cos(angle),.56)*(.74+.26*Math.sin(t*Math.PI))
          return [px,baseY(px,z)+.002+.008*signed(Math.sin(angle),.55),z]
        },0,0)
      })
      // Smooth pedestal blends into its mounting pad and follows the blade.
      add('wing-mount-'+s, w===0||w===4?painted:graphite,w===0||w===4?1:14,g=>{
        const mid=(t:number):Point=>[x+s*(tall?.016:.025)*t,mix(y-.013,c[1]-.004,t),mix(baseZ+.076,c[2],t)]
        loft(g,rings,8,mid,(u,t)=>{
          const a=mid(t),k=tau*u,flare=1+.6*(1-t)**4+.42*t**4
          return [a[0]+(tall?.019:.026)*flare*signed(Math.cos(k),.68),a[1],a[2]+(tall?.043:.046)*flare*signed(Math.sin(k),.55)]
        },0,0)
      })
      if(w===2||w===3||w===5)add('endplate-'+s,w===3?accent:graphite,w===3?1:14,g=>{
        const c=center(s===1?1:0)
        // Streamlined motorsport end plate: flat faces, narrow rolled bevel
        // and a low leading edge rising into a clipped trailing shoulder.
        // The longitudinal silhouette is a tapered wedge, not an oval disc.
        const mid=(t:number):Point=>[c[0]+s*.002,c[1]+.006+(t-.5)*.021,c[2]+chord*.57*(t*2-1)]
        loft(g,12,12,mid,(u,t)=>{
          const a=mid(t),q=tau*u
          const bevel=.20+.80*smooth(Math.min(t,1-t)/.12)
          const h=(tall?.043:.058)*(0.77+.23*t)*bevel
          const taper=(tall?.0065:.009)*bevel
          return [a[0]+taper*signed(Math.cos(q),.34),a[1]+h*signed(Math.sin(q),.28),a[2]]
        },0,0)
      })
    }
    if(w===5)add('wing-secondary',graphite,14,g=>{
      const mid=(t:number):Point=>{const a=center(t);return [a[0]*.92,a[1]-(tall?.047:.085),a[2]-.045]}
      loft(g,rings,samples,mid,(u,t)=>{const a=mid(t),q=tau*u;return [a[0],a[1]+.015*Math.sin(q),a[2]+.12*Math.cos(q)]},0,0)
    })
  }

  // Fitted replacement valances retain stock collision hulls, lamps and plates.
  // Six profiles: subtle lip, sculpted chin, time attack, scoop, splitter, GT.
  for(const s of [1,-1]){
    const id=(s>0?b.front:b.rear)-3;if(id<0)continue
    const depth=[.06,.10,.137,.10,.16,.115][id]??.08
    const width=[.82,.88,.91,.89,.94,.86][id]??.88
    const thick=[.025,.055,.038,.094,.029,.064][id]??.04
    // A smooth reference curve through the fascia avoids kinks over vents.
    // Evaluate the expensive projection only once per rail station.
    const rail=Array.from({length:25},(_,i)=>{
      const x=(i/12-1)*Math.min(width,.858)
      return endZ(s,x,p.clearance+thick+.028)
    })
    const sweep=(x:number)=>{
      const f=limit(.5+x/(2*Math.min(width,.858)))*24,i=Math.min(23,Math.floor(f))
      const smoothZ=(k:number)=>(rail[Math.max(0,k-1)]+2*rail[k]+rail[Math.min(24,k+1)])*.25
      return mix(smoothZ(i),smoothZ(i+1),f-i)-s*Math.max(0,Math.abs(x)-.858)*.92
    }
    const color=id===1||id===3||id===5?painted:graphite
    const kind=color===painted?1:14
    const local=(v:number)=>{
      const t=v*2-1,a=Math.abs(t),x=t*width
      const lip=[.025*a**3,.080*a**3,.025*(1-a)**2,.095*a*a,.063*a**4,.046*(1-a*a)][id]??0
      const y=p.clearance+thick+.014+lip
      const lead=[0,.025*a*a,.045*(1-a*a),-.015*(1-a),.035*(1-a**4),.029*a][id]??0
      const z=sweep(x)+s*(depth*.12+.006+lead*(1-.35*a))
      return [x,y,z] as Point
    }
    // Shape the complete lip, corner ducts and fins around the lower
    // projectors before computing normals. Keep the bottom edge unchanged.
    const fogFloor = s < 0 ? 0 : shape === 'volf' ? .274 : shape === 'kaddy' ? .275 : shape === 'verto' ? .286 :
      shape === 'suv' ? .329 : shape === 'hatch' ? .261 : 0
    const fit = (point:Point):Point => {
      if (!fogFloor) return point
      const [x,y,z] = point
      const room = fogFloor - p.clearance
      const start = p.clearance + .54*room
      if (y <= start) return point
      const rise = (y-start)/(.46*room)
      const shoulder = smooth((Math.abs(x)-.39)/.22)
      return [x, mix(y, start+.46*room*rise/Math.hypot(1,rise), shoulder), z]
    }
    const valance = (g:Batch,n:number,m:number,center:(v:number)=>Point,at:(u:number,v:number)=>Point) =>
      loft(g,n,m,v=>fit(center(v)),(u,v)=>fit(at(u,v)),0,0)
    add((s>0?'front':'rear')+'-valance-'+id,color,kind,g=>{
      valance(g,rings,samples,local,(u,v)=>{
        const a=local(v),q=tau*u,t=Math.abs(v*2-1),tip=.57+.43*Math.sin(Math.PI*v)**.5
        const front=depth*(1-.46*t*t)*tip
        return [a[0],a[1]+thick*.41*signed(Math.sin(q),.42)*tip,a[2]+s*(front*signed(Math.cos(q),.58)-.055*t**6-.035*Math.max(0,-Math.cos(q)))]
      })
    })
    // The deeper valances add integrated corner returns and a dark duct
    // throat, instead of just scaling the same flat lip in six colours.
    if(id===1||id===3||id===5)for(const side of [-1,1]){
      const duct=(t:number):Point=>{
        const x=side*mix(.53,Math.min(.866,width),t),a=Math.abs(x/width),v=(1+a)/2
        const y=local(v)[1]+thick*.22+.011*smooth(t)
        return [x,y,sweep(x)+s*(.017-.036*t**4)]
      }
      add('valance-corner-'+s+'-'+side,painted,1,g=>{
        valance(g,rings,12,duct,(u,t)=>{
          const a=duct(t),q=tau*u,f=.17+.83*smooth(Math.min(t,1-t)/.21)
          return [a[0],a[1]+.025*f*signed(Math.sin(q),.38),a[2]+s*.023*f*signed(Math.cos(q),.48)]
        })
      })
      // Styled inset visible just above the return. The darkened throat
      // remains below headlights/plate and follows their original sweep.
      if(id===3||id===5)add('valance-throat-'+s+'-'+side,black,0,g=>{
        const mid=(t:number):Point=>{
          const a=duct(t)
          return [a[0],a[1]+.033,a[2]+s*.020]
        }
        valance(g,8,10,mid,(u,t)=>{
          const a=mid(t),q=tau*u,f=.16+.84*smooth(Math.min(t,1-t)/.15)
          return [a[0],a[1]+.017*f*signed(Math.sin(q),.35),a[2]+.009*f*signed(Math.cos(q),.45)]
        })
      })
    }
    if(id===2||id===4||id===5){
      const count=s>0?(id===4?2:1):(id===4?4:3)
      for(let j=0;j<count;j++){
        const x=s>0?.65+j*.15:.23+j*.18
        for(const side of [-1,1])add('aero-strake-'+s+'-'+j+'-'+side,graphite,14,g=>{
          const z=sweep(side*x)
          const mid=(t:number):Point=>[side*x*(.94+.06*t),p.clearance+.07+.038*Math.sin(Math.PI*t),z+s*mix(-.092,depth*.83,t)]
          valance(g,8,8,mid,(u,t)=>{const a=mid(t),q=tau*u,f=.33+.67*Math.sin(Math.PI*t)**.45;return [a[0]+.012*Math.cos(q),a[1]+.063*f*Math.sin(q),a[2]]})
        })
      }
    }
  }
  if(b.skirts>=3){
    const id=b.skirts-3
    const extent=1.34-(radius+p.gap+.025)*run
    for(const s of [-1,1]){
      const drop=[.023,.035,.05,.038,.028,.054][id]??.03
      const spread=[.033,.05,.06,.047,.061,.071][id]??.04
      const center=(t:number):Point=>{
        const z=extent*(t*2-1),y=p.clearance+.063+.022*Math.abs(2*t-1)**4
        return [sideX(s,y,z)+s*(spread*.31-.014*(2*t-1)**6),y,z]
      }
      add('sill-'+id+'-'+s,id===0||id===3||id===5?painted:graphite,id===0||id===3||id===5?1:14,g=>{
        loft(g,rings,samples,center,(u,t)=>{
          const a=center(t),q=tau*u,f=.23+.77*Math.sin(Math.PI*t)**.42
          return [a[0]+s*(spread*f*signed(Math.cos(q),.7)-.023*Math.max(0,-Math.cos(q))),a[1]+drop*f*signed(Math.sin(q),.73),a[2]]
        },0,0)
      })
      if(id===2||id===4||id===5)add('sill-edge-'+s,accent,1,g=>{
        const mid=(t:number):Point=>{const a=center(t),f=Math.sin(Math.PI*t)**.5;return [a[0]+s*spread*.91*f,a[1]-drop*.55,a[2]]}
        loft(g,8,samples,mid,(u,t)=>{const a=mid(t),q=tau*u,f=.2+.8*Math.sin(Math.PI*t)**.5;return [a[0]+.012*f*Math.cos(q),a[1]+.011*f*Math.sin(q),a[2]]},0,0)
      })
    }
  }

  // Real arch-mounted add-on flares, outside the tyre opening. Their inner
  // edge seats inside the stock lip and the outer shoulder returns to paint.
  if(b.body>=2){
    const id=b.body-2, opening=radius+p.gap
    const band=[.061,.084,.103,.074,.095][id]??.065, depth=[.029,.047,.062,.038,.06][id]??.035
    const c=id===1||id===3?graphite:painted
    for(const s of [-1,1])for(const axle of [-1.34,1.34]){
      add('arch-'+id+'-'+s+'-'+axle,c,c===painted?1:14,g=>{
        const arc=(t:number,r:number):[number,number]=>{
          const a=Math.PI*limit((t-.12)/.76)
          const drop=(radius-p.clearance-.07)*(1-smooth(Math.min(t,1-t)/.12))
          return [radius+r*Math.sin(a)-drop,axle-r*run*Math.cos(a)]
        }
        const mid=(t:number):Point=>{
          const [y,z]=arc(t,opening+band*.56)
          return [sideX(s,y,z)+s*depth*.23,y,z]
        }
        loft(g,rings,detail?30:16,mid,(u,t)=>{
          const q=tau*u,r=opening+band*(.55+.48*Math.cos(q))
          const [y,z]=arc(t,r),x=sideX(s,y,z)
          const f=.13+.87*smooth(Math.min(t,1-t)/.19)
          return [x+s*(depth*f*Math.sin(q)-.008),y,z]
        },0,0)
      })
      if(id===3||id===4)add('arch-fasteners-'+s+'-'+axle,steel,13,g=>{
        for(let j=1;j<7;j++){
          const a=j*Math.PI/7,r=opening+band*.67,y=radius+r*Math.sin(a),z=axle-r*run*Math.cos(a)
          // Place bolt heads on the outside of the flare and push the
          // stud through the rolled edge rather than floating over its tips.
          const f=.13+.87*smooth((.12+.76*Math.min(j,7-j)/7)/.19)
          const x=sideX(s,y,z)+s*(depth*f*Math.sqrt(1-.25**2)-.008)
          const mid=(t:number):Point=>[x+s*(t-.72)*.027,y,z]
          loft(g,8,2,mid,(u,t)=>{const p=mid(t),q=tau*u,f=t===.5?1:.62;return [p[0],p[1]+.010*f*Math.cos(q),p[2]+.010*f*Math.sin(q)]},0,0)
        }
      })
    }
  }

  if(b.hood>=3){
    const id=b.hood-3
    const length=p.front_end-p.screen
    const z0=p.screen+length*.23,z1=p.screen+length*.745
    // Raised, tapered hood pressings follow the actual bonnet even on short
    // hatchbacks; louvers use a dark recessed-looking insert + rolled blade.
    const pad=(name:string,x0:number,half:number,a:number,d:number,height:number,color:number,kind:number,bar=false)=>{
      add(name,color,kind,g=>{
        // Side Vents sit on top of the channel pressing, not underneath.
        const mount=(x:number,z:number)=>{
          const f=.13+.87*Math.sin(Math.PI*limit((z-z0)/(z1-z0)))**.55
          const channel=bar&&id===3?.027*Math.sqrt(Math.max(0,f*f-((x-x0)/.132)**2)):0
          return skinY(x,z)+channel
        }
        const mid=(t:number):Point=>{const z=mix(a,d,t);return [x0,mount(x0,z)+.001,z]}
        loft(g,rings,bar?10:samples,mid,(u,t)=>{
          const v=mid(t),q=tau*u,f=bar?.20+.80*smooth(Math.min(t,1-t)/.18):.13+.87*Math.sin(Math.PI*t)**.55
          const x=v[0]+half*f*(bar?signed(Math.cos(q),.38):Math.cos(q))
          const raised=bar&&kind===14?.009*f*(1-t):0
          return [x,mount(x,v[2])+.001+raised+height*f*(bar?signed(Math.sin(q),.42):Math.sin(q)),v[2]]
        },0,0)
      })
    }
    if(id===0||id===2||id===4)
      pad('hood-power-'+id,0,id===2?.285:.23,z0,z1,id===2?.071:id===4?.036:.045,id===4?graphite:painted,id===4?14:1)
    if(id===1||id===2||id===3||id===4)
      for(const s of [-1,1]){
        const x=s*(id===3?.49:.39)
        if(id===3)pad('hood-channel-'+s,x,.132,z0,z1,.027,painted,1)
        for(let j=0,n=id===4?5:id===2?3:4;j<n;j++){
          const z=mix(z0,z1,.10+.78*j/(n-1)),d=length*.038
          pad('hood-vent-'+s+'-'+j,x,id===3?.106:.118,z-d,z+d,.006,black,0,true)
          pad('hood-louver-'+s+'-'+j,x,id===3?.11:.124,z,z+d,.012,graphite,14,true)
        }
      }
  }
  for(const part of parts) if(/^coachkit-(front-valance|rear-valance|valance-|aero-strake)/.test(part.name))
    fitBumperTips(shape,part.positions,part.normals)
  return parts
}
export function appendBodyTuning(batch:Batch,b:Build,far=false){
  for(const part of bodyTuningParts(b,undefined,!far)){
    const offset=batch.pos.length/3
    for(let i=0;i<part.positions.length;i+=3){
      batch.pos.push(part.positions[i],part.positions[i+1],part.positions[i+2])
      batch.norm.push(part.normals[i],part.normals[i+1],part.normals[i+2])
      batch.uv.push(0,0)
      batch.col.push((part.color>>16)/255,((part.color>>8)&255)/255,(part.color&255)/255,part.kind)
    }
    for(const i of part.indices)batch.idx.push(i+offset)
  }
}
