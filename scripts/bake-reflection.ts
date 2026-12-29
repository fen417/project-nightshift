import { ground } from '../shared/roads'
import { roofLeft, roofBottom, lightSpan } from '../shared/shelter'
import { lampColour } from '../src/rendering/nightPhotometry'
import { FootprintGrid } from '../src/rendering/spatialVisibility'

// Horizon strip for near-field specular. Unlike the diffuse bounce map this
// retains the azimuth, elevation and extent of individual luminous panels.
export function bakeReflections(walls: Float32Array, lamps: Float32Array, axes: number[]) {
  const side=256, step=lightSpan/side, bins=24, range=63
  const pages=side*side*bins, field=new Float32Array(pages*5)
  const height=new Float32Array(side*side)
  const occluders=new FootprintGrid<number>(32)
  for(let k=0;k<walls.length;k+=6){
    const x=walls[k],z=walls[k+1],u=walls[k+2],v=walls[k+3]
    occluders.insert(k,Math.min(x,u)-range,Math.min(z,v)-range,Math.max(x,u)+range,Math.max(z,v)+range)
  }
  for(let i=0;i<height.length;i++)height[i]=ground(roofLeft+(i%side+.5)*step,roofBottom+(Math.floor(i/side)+.5)*step)+1.1
  function hidden(x:number,z:number,dx:number,dz:number,dy:number){
    for(const k of occluders.at(x,z)){
      const sx=walls[k]-x,sz=walls[k+1]-z,wx=walls[k+2]-walls[k],wz=walls[k+3]-walls[k+1]
      const det=dx*wz-dz*wx
      if(Math.abs(det)<.00001)continue
      const t=(sx*wz-sz*wx)/det
      if(t<.016 || t>.984 || dy*t+1.1> walls[k+4])continue
      const u=(sx*dz-sz*dx)/det
      if(u>=0 && u<=1)return true
    }
    return false
  }
  for(let i=0;i<lamps.length;i+=6){
    const x=lamps[i],y=lamps[i+1],z=lamps[i+2],half=lamps[i+3],r=lamps[i+4]
    const rgb=lampColour(lamps[i+5],true)
    const n=axes.length>i/3+1 ? Math.min(7,1+2*Math.floor(half/2)) : 1
    const intensity=Math.min(4.5,Math.sqrt(half*r*4))*(lamps[i+5]<0?2.2:1.2)/n
    for(let j=0;j<n;j++){
      const offset=((j+.5)*2/n-1)*half
      const X=x+(axes[i/3]??0)*offset,Z=z+(axes[i/3+1]??0)*offset
      const cx=Math.floor((X-roofLeft)/step),cz=Math.floor((Z-roofBottom)/step)
      for(let v=Math.max(0,cz-5);v<=Math.min(side-1,cz+5);v++)
        for(let u=Math.max(0,cx-5);u<=Math.min(side-1,cx+5);u++){
          const ox=roofLeft+(u+.5)*step,oz=roofBottom+(v+.5)*step
          const dx=X-ox,dz=Z-oz,dy=y-height[u+v*side],dist=Math.hypot(dx,dz)
          if(dist>=range||dy< -2||hidden(ox,oz,dx,dz,dy))continue
          const power=intensity*(1-dist/range)**2/(1+.0016*(dist*dist+dy*dy))
          const bin=Math.atan2(dz,dx)*bins/(2*Math.PI)+bins
          const elevation=dy/Math.max(.3,Math.hypot(dist,dy))
          for(let b=Math.floor(bin)-1;b<=Math.floor(bin)+2;b++){
            const w=power*Math.max(0,1-Math.abs(b-bin)*.72)
            const p=b%bins,k=((Math.floor(p/6)*side+v)*side*6+(p%6)*side+u)*5
            field[k]+=w*((rgb>>16)/255)**2
            field[k+1]+=w*(((rgb>>8)&255)/255)**2
            field[k+2]+=w*((rgb&255)/255)**2
            field[k+3]+=w*elevation
            field[k+4]+=w
          }
        }
    }
  }
  const pixels=new Uint8Array(pages*4)
  let lit=0
  for(let i=0;i<pages;i++){
    const k=i*5,w=field[k+4]
    if(w<.001)continue
    lit++
    for(let c=0;c<3;c++)pixels[i*4+c]=Math.round(255*Math.sqrt(field[k+c]/(1+field[k+c])))
    // Premultiply elevation by encoded peak to avoid dragging bright bands
    // downwards where the next angular sample contains no light.
    pixels[i*4+3]=Math.round(Math.max(0,field[k+3]/w)*Math.max(pixels[i*4],pixels[i*4+1],pixels[i*4+2]))
  }
  if(!lit)throw Error('empty district reflection field')
  return {pixels,lit}
}
