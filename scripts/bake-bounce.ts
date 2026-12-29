// Diffuse one-bounce transport for street lights, emissive strips and signs.
// Build only. Integrate illuminated wall and ground patches into three
// terrain-relative probe layers. Geometry and colours come from the same
// city build as the skyline maps.
import { ground } from '../shared/roads'
import { roofLeft, roofBottom, lightSpan } from '../shared/shelter'
import { FootprintGrid } from '../src/rendering/spatialVisibility'
import { lampColour } from '../src/rendering/nightPhotometry'

const side=512, step=lightSpan/side
const layers=[.8,5,12]
type Segment={x:number;z:number;dx:number;dz:number;h:number;base:number;rgb:number}
type Lamp={x:number;y:number;z:number;power:number;r:number;g:number;b:number;reach:number}

export function bakeBounce(walls:Float32Array, sources:Float32Array) {
  const size=side*side
  const accum=new Float32Array(size*layers.length*7)
  const pixels=new Uint8Array(size*layers.length*8)
  const terrain=new Float32Array(size)
  const barriers=new FootprintGrid<Segment>(24), fixtures=new FootprintGrid<Lamp>(24)
  const surfaces:Segment[]=[]
  const channel=(rgb:number,k:number)=>(((rgb>>k)&255)/255)**2
  for(let i=0;i<walls.length;i+=6){
    const x=walls[i],z=walls[i+1],X=walls[i+2],Z=walls[i+3]
    const s={x,z,dx:X-x,dz:Z-z,h:walls[i+4],base:ground((x+X)/2,(z+Z)/2),rgb:walls[i+5]}
    if(Math.hypot(s.dx,s.dz)<2)continue
    surfaces.push(s)
    barriers.insert(s,Math.min(x,X)-26,Math.min(z,Z)-26,Math.max(x,X)+26,Math.max(z,Z)+26)
  }
  for(let j=0;j<sources.length;j+=6){
    const x=sources[j],y=sources[j+1],z=sources[j+2],street=sources[j+5]<0
    const c=lampColour(sources[j+5],true)
    const a=Math.sqrt(Math.max(.06,4*sources[j+3]*sources[j+4]))
    const reach=street?26:Math.min(24,12+4*a)
    fixtures.insert({x,y,z,r:channel(c,16),g:channel(c,8),b:channel(c,0),
      reach,power:street?3.75*a:Math.min(3.1,1.15*a)},x-reach,z-reach,x+reach,z+reach)
  }
  for(let j=0;j<size;j++)terrain[j]=ground(roofLeft+(j%side+.5)*step,roofBottom+(Math.floor(j/side)+.5)*step)
  function blocked(near:readonly Segment[],x:number,y:number,z:number,dx:number,dy:number,dz:number){
    for(const s of near){
      const d=dx*s.dz-dz*s.dx
      if(Math.abs(d)<1e-6)continue
      const f=((s.x-x)*s.dz-(s.z-z)*s.dx)/d
      if(f<.008||f>.992)continue
      const u=((s.x-x)*dz-(s.z-z)*dx)/d
      if(u>=0&&u<=1&&y+dy*f>s.base-.4&&y+dy*f<s.base+s.h)return true
    }
    return false
  }
  let patches=0
  function scatter(x:number,y:number,z:number,nx:number,ny:number,nz:number,area:number,r:number,g:number,b:number){
    const near=barriers.at(x,z)
    let red=0,green=0,blue=0
    for(const f of fixtures.at(x,z)){
      const dx=f.x-x,dy=f.y-y,dz=f.z-z
      const len2=dx*dx+dy*dy+dz*dz
      const cosine=dx*nx+dy*ny+dz*nz
      if(len2>f.reach*f.reach||cosine<=0||blocked(near,x,y,z,dx,dy,dz)) continue
      const flux=cosine/Math.sqrt(len2)*f.power*(1-len2/(f.reach*f.reach))**2/(1+.062*len2)
      red+=flux*f.r*r;green+=flux*f.g*g;blue+=flux*f.b*b
    }
    const lum=red*.2126+green*.7152+blue*.0722
    if(lum<.0001)return
    patches++
    const col=Math.floor((x-roofLeft)/step),row=Math.floor((z-roofBottom)/step)
    for(let j=Math.max(0,row-3);j<=Math.min(side-1,row+3);j++){
      const dz=roofBottom+(j+.5)*step-z
      for(let i=Math.max(0,col-3);i<=Math.min(side-1,col+3);i++){
        const dx=roofLeft+(i+.5)*step-x, cell=j*side+i
        for(let layer=0;layer<3;layer++){
          const dy=terrain[cell]+layers[layer]-y
          const len2=dx*dx+dy*dy+dz*dz, facing=nx*dx+ny*dy+nz*dz
          if(facing<=0||len2>400||blocked(near,x,y,z,dx,dy,dz))continue
          const inv=1/Math.sqrt(len2+.25)
          const form=facing*inv*(1-len2/400)**2*area/(Math.PI*len2+area)
          const k=(cell+layer*size)*7
          accum[k]+=form*red;accum[k+1]+=form*green;accum[k+2]+=form*blue
          accum[k+3]-=form*lum*dx*inv;accum[k+4]-=form*lum*dy*inv;accum[k+5]-=form*lum*dz*inv
          accum[k+6]+=form*lum
        }
      }
    }
  }
  // A regular grid of dark diffuse asphalt patches also covers mountain
  // roads and the port where there are few large vertical building shells.
  for(let z=roofBottom+2;z<roofBottom+lightSpan;z+=4)
    for(let x=roofLeft+2;x<roofLeft+lightSpan;x+=4)
      if(fixtures.at(x,z).length)scatter(x,ground(x,z)+.055,z,0,1,0,16,.102,.108,.12)
  for(const s of surfaces){
    const len=Math.hypot(s.dx,s.dz),count=Math.ceil(len/3.5)
    const nx=-s.dz/len,nz=s.dx/len
    for(let i=0;i<count;i++){
      const x=s.x+s.dx*(i+.5)/count,z=s.z+s.dz*(i+.5)/count
      for(let h=0;h<Math.min(s.h,16);h+=3.5){
        const dh=Math.min(s.h-h,3.5)
        for(const sign of [-1,1]){
          scatter(x+nx*.12*sign,s.base+h+dh/2,z+nz*.12*sign,nx*sign,0,nz*sign,len*dh/count,
            .08+.62*channel(s.rgb,16),.08+.62*channel(s.rgb,8),.08+.62*channel(s.rgb,0))
        }
      }
    }
  }
  const byte=(v:number)=>Math.round(255*Math.min(1,Math.max(0,v)))
  let lit=0,peak=0
  for(let j=0;j<size*3;j++){
    const k=j*7, i=(j+Math.floor(j/side)*side)*4, d=i+side*4
    const lum=accum[k+6]
    if(lum>.0001)lit++
    peak=Math.max(peak,lum)
    for(let c=0;c<3;c++){
      pixels[i+c]=byte(Math.sqrt(accum[k+c]/.5))
      pixels[d+c]=byte(.5+.5*accum[k+3+c]/Math.max(.0001,lum))
    }
    pixels[i+3]=byte((terrain[j%size]+16)/144)
    pixels[d+3]=byte(Math.sqrt(lum/.5))
  }
  if(!lit||!Number.isFinite(peak))throw Error('empty indirect probe bake')
  return {pixels,lit,peak,patches}
}
