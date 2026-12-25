import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { readFile } from 'node:fs/promises'
import { models, stock, type VinylLayer } from '../shared/catalog'
import { readLayers, newLayer, effectivePlacement, snapshot, applyDesign, MAX_VINYL_LAYERS, vinylSurfaces } from '../shared/garageStudio'
import { raceBuild, validRaceBuild } from '../shared/buildCodec'
import { stickerUvRect } from '../shared/stickerAtlas'
import { decodeShell } from '../src/rendering/glb'
import { refineCoachwork } from '../src/rendering/coachworkFinish'
import { film } from '../src/rendering/studioTrim'
import { trafficShell } from '../src/rendering/trafficShell'
const legacy: VinylLayer = { motif: 5, color: '#d5eeb1', slide: 2, rise: -1, size: 2, angle: -3 }
test('legacy layers retain exact encoding; placement, mirror and selected sticker round trip canonically', () => {
  assert.deepEqual(readLayers([legacy]), [legacy])
  assert.deepEqual(effectivePlacement(legacy), {u:.16,v:-.16,scale:1.16,angle:-30})
  const layers = Array.from({length:MAX_VINYL_LAYERS},(_,i)=>({
    ...newLayer(i),surface:vinylSurfaces[i%vinylSurfaces.length],
    placement:{u:-.95+i*.15,v:.625,scale:1.2,angle:19.5}, decal:i%3+1,
    ...(i%2 ? {mirror:true} : {}),
  }))
  const b=stock(0)
  b.layers=readLayers([legacy,...layers.slice(1)])
  assert.equal(b.layers.length,12)
  assert.ok(validRaceBuild(b,0))
  assert.deepEqual(raceBuild(b,0),b)
  const c=stock(0)
  applyDesign(c,snapshot(b))
  assert.deepEqual(c.layers,b.layers)
  const bad=readLayers([{...legacy,surface:'windshield', placement:{u:1e9,v:-1e9,scale:0,angle:Infinity},decal:-1,mirror:'true'}])[0]
  assert.equal(bad.surface,undefined)
  assert.deepEqual(bad.placement,{u:1,v:-1,scale:.15,angle:0})
  assert.equal(bad.decal,undefined)
  assert.equal(bad.mirror,undefined)
})
test('each real shape supports single/bilateral side, hood, roof and rear decals with atlas UVs and clipping', async () => {
  for (const [id,m] of models.entries()) {
    const bytes=await readFile(new URL('../assets/models/'+m.shape+'.glb', import.meta.url))
    const raw=await decodeShell(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset+bytes.byteLength) as ArrayBuffer,m.shape)
    const source=refineCoachwork(raw,m.shape).filter(p=>['paint','hood','roof','accent','hood0__hood'].includes(p.name))
    const car=stock(id)
    const centers:Record<string,number>={}
    for (const surface of vinylSurfaces) {
      const l:VinylLayer={...newLayer(0),surface,placement:{u:0,v:0,scale:1,angle:0},decal:3}
      const f=film(source,car,l,0), x=f.positions.filter((_,j)=>j%3===0)
      assert.ok(f.indices.length>9 && f.positions.every(Number.isFinite),m.shape+' '+surface)
      assert.ok(f.indices.every(ix=>ix<f.positions.length/3))
      assert.equal(f.kind,22.25)
      const rect=stickerUvRect(l.decal!)!
      assert.equal(f.uvs?.length,f.positions.length/3*2)
      assert.ok(f.uvs?.every((n,j)=>n>=rect[j%2]-1e-6 && n<=rect[j%2]+rect[2+j%2]+1e-6))
      if(surface==='both')assert.ok(Math.min(...x)<-.6&&Math.max(...x)>.6)
      if(surface==='left')assert.ok(Math.max(...x)<-.55)
      if(surface==='right')assert.ok(Math.min(...x)>.55)
      if(surface==='hood'||surface==='roof')assert.ok(f.normals.filter((_,i)=>i%3===1).every(a=>a>=-1e-5))
      if(surface==='rear')assert.ok(f.normals.filter((_,i)=>i%3===2).every(a=>a<=1e-5))
      const mirrored=film(source,car,{...l,mirror:true},0)
      assert.notDeepEqual(mirrored.uvs,f.uvs)
      // A generated sticker includes asymmetric text. Verify texture right/up
      // against the actual left-handed camera view, not merely nonempty UVs.
      // Both sides are checked individually for bilateral layers.
      for(const zone of surface==='both' ? ['left','right'] : [surface]){
        const eye = zone==='left' ? new Vector3(-10,0,0) : zone==='right' ? new Vector3(10,0,0)
          : zone==='rear' ? new Vector3(0,0,-10) : new Vector3(0,10,0)
        const up = zone==='hood' || zone==='roof' ? new Vector3(0,0,1) : Vector3.Up()
        const view = Matrix.LookAtLH(eye,Vector3.Zero(),up)
        const correlation=(part:typeof f, screenAxis:'x'|'y', uvAxis:number)=>{
          let sx=0,sy=0,sxy=0,n=0
          for(let j=0;j<part.positions.length;j+=3){
            const [x,y,z] = part.positions.subarray(j,j+3)
            if(surface==='both' && (zone==='left' ? x>=0 : x<=0))continue
            const v = Vector3.TransformCoordinates(new Vector3(x,y,z),view)[screenAxis]
            const uv = part.uvs![2*j/3+uvAxis]
            sx+=v;sy+=uv;sxy+=v*uv;n++
          }
          return sxy/n-sx*sy/(n*n)
        }
        assert.ok(correlation(f,'x',0)>0,m.shape+' '+zone+' unmirrored readable text')
        assert.ok(correlation(f,'y',1)>0,m.shape+' '+zone+' upright text')
        assert.ok(correlation(mirrored,'x',0)<0,m.shape+' '+zone+' deliberate mirror')
        assert.ok(correlation(mirrored,'y',1)>0,m.shape+' '+zone+' mirror retains upright text')
      }
      const edge=film(source,car,{...l,placement:{u:1,v:1,scale:2.3,angle:45}},11)
      assert.ok(edge.indices.every(ix=>ix<edge.positions.length/3)&&edge.positions.every(Number.isFinite))
      const middle=surface==='left'||surface==='both'||surface==='right'?2:0
      centers[surface]=f.positions.filter((_,j)=>j%3===middle).reduce((a,b)=>a+b,0)/(f.positions.length/3)
      const moved=film(source,car,{...l,placement:{u:.35,v:0,scale:1,angle:25}},0)
      const mid=moved.positions.filter((_,j)=>j%3===middle).reduce((a,b)=>a+b,0)/(moved.positions.length/3)
      assert.ok(mid>centers[surface]+.05,m.shape+' '+surface+' movement')
    }
    car.layers=[{...newLayer(0),decal:3,surface:'both'}]
    for(const far of [false,true]){
      const proxy=trafficShell(car,far).body
      assert.ok(proxy.col.some((n,i)=>i%4===3&&n===22.25),m.shape+' fallback '+far)
      assert.equal(proxy.uv.length,proxy.pos.length/3*2)
      assert.ok(proxy.idx.every(j=>j<proxy.pos.length/3))
    }
  }
})
