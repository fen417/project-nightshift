import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models } from '../shared/catalog'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'

type Part = VehicleAsset[number]
type XYZ = [number, number, number]
type Triangle = [XYZ, XYZ, XYZ]
const tris = (g: Part): Triangle[] => {
  const p = g.positions
  const v = (i: number): XYZ => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
  return Array.from({length:g.indices.length/3},(_,i)=>[v(g.indices[3*i]),v(g.indices[3*i+1]),v(g.indices[3*i+2])])
}
const midpoint = (t:Triangle):XYZ => [0,1,2].map(k=>(t[0][k]+t[1][k]+t[2][k])/3) as XYZ
/** Outermost visible stock paint in one axis chart; triangle interpolation,
 * not an AABB. This catches a black overlay laid on top of an intact body. */
class Chart {
  private cells = new Map<string,Triangle[]>()
  private a: number
  private b: number
  constructor(parts:Part[],private axis:number,private sign:number) {
    const [a,b]=[0,1,2].filter(i=>i!==axis)
    this.a=a;this.b=b
    for (const part of parts) for (const t of tris(part)) {
      if(t.every(p=>p[axis]*sign<0))continue
      const u=t.map(p=>p[a]*24),v=t.map(p=>p[b]*24)
      for(let x=Math.floor(Math.min(...u));x<=Math.floor(Math.max(...u));x++)
        for(let y=Math.floor(Math.min(...v));y<=Math.floor(Math.max(...v));y++){
          const key=x+':'+y,list=this.cells.get(key)??[]
          list.push(t);this.cells.set(key,list)
        }
    }
  }
  surface(p:XYZ){
    const a=this.a,b=this.b,x=p[a],y=p[b]
    let nearest=-Infinity
    for(const [v,w,q] of this.cells.get(Math.floor(x*24)+':'+Math.floor(y*24))??[]){
      const dx=w[a]-v[a],dy=w[b]-v[b],ex=q[a]-v[a],ey=q[b]-v[b]
      const den=dx*ey-dy*ex
      if(Math.abs(den)<1e-10)continue
      const u=((x-v[a])*ey-(y-v[b])*ex)/den,t=(dx*(y-v[b])-dy*(x-v[a]))/den
      if(u<1e-4||t<1e-4||u+t>1-1e-4)continue
      const z=(v[this.axis]+u*(w[this.axis]-v[this.axis])+t*(q[this.axis]-v[this.axis]))*this.sign
      if(z>0)nearest=Math.max(nearest,z)
    }
    return nearest
  }
}

test('all ten stock shells have true cut panel channels and open cooling wells, not dark stickers',async()=>{
  for(const {shape} of models) {
    const raw=await readFile(new URL('../assets/models/'+shape+'.glb',import.meta.url))
    const parts=await decodeShell(Uint8Array.from(raw).buffer,shape)
    const painted=parts.filter(p=>p.name==='paint'||p.name==='hood')
    const seam=parts.find(p=>p.name==='seam')!,vent=parts.find(p=>p.name==='vent')!
    const skin=new Chart(painted,0,1),nose=new Chart(painted,2,1)
    let openChannels=0,matchedDepth=0,wellTriangles=0
    for(const triangle of tris(seam)){
      const p=midpoint(triangle)
      if(p[0]<.78||Math.abs(p[2])>.86||p[1]<.28||p[1]>.84)continue
      // The actual dark floor replaces the outer painted skin in this ray.
      if(skin.surface(p)>=p[0]-.001)continue
      openChannels++
      // A 25mm step across the joint still strikes the outer stamped door,
      // measurably above the groove floor without increasing the envelope.
      for(const dz of [-.025,.025]) {
        const q:XYZ=[p[0],p[1],p[2]+dz]
        const d=skin.surface(q)-p[0]
        if(d>.0025&&d<.017){matchedDepth++;break}
      }
    }
    for(const triangle of tris(vent)){
      const p=midpoint(triangle)
      if(p[2]<1.7||Math.abs(p[0])>.67||p[1]<.20||p[1]>.8)continue
      if(nose.surface(p)<p[2]-.035)wellTriangles++
    }
    console.log(shape,{openChannels,matchedDepth,wellTriangles})
    assert.ok(openChannels>70,shape+' physically cut door seam')
    assert.ok(matchedDepth>25,shape+' recessed seam floor')
    assert.ok(wellTriangles>20,shape+' open cooling aperture')
  }
})
