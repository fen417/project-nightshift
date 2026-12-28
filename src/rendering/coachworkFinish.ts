import glazing from '../../shared/glazing.json'
import profiles from '../../shared/bodyProfiles.json'
import { wheelRadius } from '../../shared/catalog'
import type { VehicleAsset } from './glb'

type Shape = keyof typeof profiles
const ease = (v: number) => { const t = Math.max(0, Math.min(1,v)); return t*t*(3-2*t) }
const ramp = (a:number,b:number,v:number)=>ease((v-a)/(b-a))
const gauss = (v:number) => Math.exp(-v*v)
const cache = new WeakMap<VehicleAsset, WeakRef<VehicleAsset>>()

// Body shop dies, not uniform scaling: shoulder crown, rocker return, hood bow.
// All skin and hardware share the same displacement field; even option pieces and
// keylines retain their fit. The moving wipers, glass area, plates and wheel
// attachment points are outside these die zones. Coordinates are pre-chassis scale.
export function refineCoachwork(asset:VehicleAsset, shape:Shape):VehicleAsset {
  const previous = cache.get(asset)?.deref()
  if(previous) return previous
  const p=profiles[shape]
  const family = {
    coupe:[.041,.032,.023,.024], gt:[.053,.043,.028,.028], sport:[.063,.052,.03,.024],
    fastback:[.053,.042,.025,.041], sedan:[.033,.028,.016,.018], hatch:[.031,.024,.014,.013],
    suv:[.052,.038,.022,.022], yarix:[.026,.025,.013,.014], volf:[.034,.03,.018,.017],
    verto:[.039,.031,.02,.019], kaddy:[.032,.021,.018,.013],
  }[shape]
  const wheel=wheelRadius(shape)
  const [hip, scallop, sill, bow]=family
  const width=(y:number,z:number)=>{
    const a=Math.abs(z), shoulder=p.belt-.04+(.065+.25*p.kick)*ramp(1,-1.18,z)
    const axle=Math.abs(a-1.34)
    const aboveArch=ramp(wheel+.16,wheel*2+.045,y)
    const door=1-ramp(.56,1.25,a)
    const yp=(y-p.clearance)/(shoulder-p.clearance)
    // Undercut comes out through the rolled foot, not an extra bright stripe.
    const press=door*(sill*gauss((yp-.12)/.18)-scallop*gauss((yp-(.40+.09*ramp(.82,-.8,z)))/.29))
    const quarter=hip*gauss(axle/.55)*gauss((yp-.82)/.39)*aboveArch*(z<0?1:.75)
    const upper=door*.010*gauss((yp-.9)/.21)
    return (press+quarter+upper)*ramp(p.clearance-.02,p.clearance+.07,y)*
      (1-ramp(shoulder+.006,shoulder+.095,y))*(1-ramp(1.73,2.04,a))
  }
  // A small continuous under-skin field (2-D LUT) supplies the same normal
  // derivatives to duplicate vertices on both sides of each exported seam.
  // Coordinates in metres; table exists only while the new geometry is built.
  const ny=65,nz=129,ymax=1.32,zmin=-2.45,zmax=2.45,dy=ymax/(ny-1),dz=(zmax-zmin)/(nz-1)
  const values=new Float32Array(ny*nz), gy=values.slice(),gz=values.slice()
  for(let i=0;i<ny;i++)for(let j=0;j<nz;j++)values[i*nz+j]=width(i*dy,zmin+j*dz)
  for(let i=1;i<ny-1;i++)for(let j=1;j<nz-1;j++){
    const k=i*nz+j;gy[k]=(values[k+nz]-values[k-nz])/(2*dy);gz[k]=(values[k+1]-values[k-1])/(2*dz)
  }
  // Hood: lift the outer rails and ease the centre into the cowl. The original
  // bonnet/screen seal, wipers and lamp aperture remain fixed at both ends.
  // Clear the slimmer deck of a Verto/Yarix rather than stamping a coupe bonnet on it.
  const hood=(x:number,y:number,z:number) => {
    // Leave the curved cowl/defroster contact line unpressed, not just its two side corners.
    const scuttle=p.screen+(shape==='verto'?glazing.vertoCowl*Math.max(0,1-(x/.834)**2):0)
    if(z<=scuttle+.10||z>=p.front_end-.09||Math.abs(x)>=.87)return 0
    const u=Math.min(1,(z-p.screen)/(p.front_end-p.screen))
    const bend=shape==='verto'?-.08:shape==='yarix'?.46:shape==='volf'?.21:.32
    const deck=p.belt+(p.nose-p.belt)*u*(1-bend+bend*u)
    const gate=ramp(scuttle+.10,scuttle+.26,z)*(1-ramp(p.front_end-.34,p.front_end-.09,z))*
      ramp(deck-.06,deck-.008,y)*(1-ramp(deck+.13,deck+.22,y))
    const rail=.46+.18*u
    return bow*gate*(gauss((Math.abs(x)-rail)/.16)-.36*gauss(x/.34))*(1-ramp(.72,.87,Math.abs(x)))
  }
  const result=asset.map(g=>{
    if(g.name==='tint'||g.name==='frontplate'||g.name==='plate'||g.name==='wingglass')return g
    const points=g.positions.slice(), normals=g.normals.slice()
    let changed=false
    for(let at=0;at<points.length;at+=3){
      const x=points[at],y=points[at+1],z=points[at+2], ax=Math.abs(x)
      let dx=0,dxx=0,dxy=0,dxz=0
      if(ax>.72&&y>0&&y<ymax&&z>zmin&&z<zmax){
        const fy=y/dy,fz=(z-zmin)/dz,i=Math.min(ny-2,Math.floor(fy)),j=Math.min(nz-2,Math.floor(fz))
        const k=i*nz+j, u=fy-i,v=fz-j, a=(1-u)*(1-v), b=(1-u)*v,c=u*(1-v),d=u*v
        const mix=(t:Float32Array)=>a*t[k]+b*t[k+1]+c*t[k+nz]+d*t[k+nz+1]
        const t=Math.min(1,(ax-.72)/.17), w=Math.sign(x)*t*t*(3-2*t)
        const val=mix(values); dx=w*val;dxx=6*t*(1-t)/.17*val;dxy=w*mix(gy);dxz=w*mix(gz)
      }
      const h=hood(x,y,z),eps=.001
      if(Math.abs(dx)+Math.abs(h)<1e-8)continue
      const hx=h?(hood(x+eps,y,z)-hood(x-eps,y,z))/(2*eps):0
      const hy=h?(hood(x,y+eps,z)-hood(x,y-eps,z))/(2*eps):0
      const hz=h?(hood(x,y,z+eps)-hood(x,y,z-eps))/(2*eps):0
      points[at]=x+dx;points[at+1]=y+h;changed=true
      // Inverse transpose of skinning Jacobian; preserve authored split normals.
      const nx=normals[at], nn=normals[at+1], det=(1+dxx)*(1+hy)-dxy*hx
      const xx=((1+hy)*nx-hx*nn)/det, yy=((1+dxx)*nn-dxy*nx)/det,zz=normals[at+2]-dxz*xx-hz*yy
      const inv=1/(Math.hypot(xx,yy,zz)||1)
      normals[at]=xx*inv;normals[at+1]=yy*inv;normals[at+2]=zz*inv
    }
    return changed?{...g,positions:points,normals}:g
  })
  // The die profile is the authoritative geometry. A subtle pressed-skin
  // optical crown is evaluated on its existing vertices, not a second mesh
  // or displacement: broad roof/boot sheets roll real light across the paint.
  // Position, topology, glass aperture, seals, body kit fit and pivots stay
  // exactly as the previous high-detail refinement produced them.
  const optical=result.map(g=>{
    if(!/(^|__)(paint|hood|roof|accent)$/.test(g.name))return g
    const normals=g.normals.slice(),pos=g.positions
    let changed=false
    for(let i=0;i<pos.length;i+=3){
      const x=pos[i],y=pos[i+1],z=pos[i+2],nx=normals[i],ny=normals[i+1],nz=normals[i+2]
      // Cylindrical transverse crown and a shallower longitudinal crown:
      // cover broad roof/bonnet sheets, feather away at the seal and shoulder.
      const upper=ramp(.54,.88,ny)*ramp(p.belt-.11,p.belt+.09,y)
      const rear=ramp(.48,.88,-nz)*ramp(p.clearance+.13,p.clearance+.30,y)*
        (1-ramp(p.belt+.09,p.belt+.33,y))*ramp(1.57,1.91,-z)
      const dx=.083*x*upper+.082*x*rear
      const dy=.064*(y-p.belt+.08)*rear
      const dz=.038*z*upper
      if(Math.abs(dx)+Math.abs(dy)+Math.abs(dz)<1e-8)continue
      // Keep the authored split-normal discontinuities at real panel edges.
      const projection=nx*dx+ny*dy+nz*dz
      const a=nx+dx-nx*projection,b=ny+dy-ny*projection,c=nz+dz-nz*projection
      const inv=1/(Math.hypot(a,b,c)||1)
      normals[i]=a*inv;normals[i+1]=b*inv;normals[i+2]=c*inv;changed=true
    }
    return changed?{...g,normals}:g
  })
  if(typeof WeakRef!=='undefined')cache.set(asset,new WeakRef(optical))
  return optical
}
