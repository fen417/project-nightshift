import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models,stock,dimensions,wheelRadius } from '../shared/catalog'
import { options,variants } from '../shared/customization'
import { readCar } from '../shared/buildCodec'
import { decodeShell } from '../src/rendering/glb'
import { bodyBaseSelection,bodyTuningParts } from '../src/rendering/bodyTuning'
import { trafficShell } from '../src/rendering/trafficShell'
import profiles from '../shared/bodyProfiles.json'

test('0.33 coachwork: append-only, fitted option geometry on all ten shells and lower-detail fallback',async()=>{
  const keys=['hood','wing','front','rear','skirts','body'] as const
  assert.equal(options.wing[2],'Sprint')
  assert.equal(options.body[2],'Расширенные')
  for(const [id,{shape}] of models.entries()){
    const raw=await readFile(new URL('../assets/models/'+shape+'.glb',import.meta.url))
    const asset=await decodeShell(Uint8Array.from(raw).buffer,shape)
    const b=stock(id)
    for(const k of keys){
      const min=k==='body'?2:3
      const signatures=new Set<string>()
      for(let v=min;v<variants(id,k);v++){
        const build={...b,[k]:v}
        assert.equal(readCar(build)?.[k],v,shape+' '+k+' save/network')
        assert.equal(bodyBaseSelection(k,v),0)
        for(const [source,detail] of [[asset,true],[undefined,false]] as const){
          const parts=bodyTuningParts(build,source,detail)
          assert.ok(parts.length,shape+' '+k)
          for(const p of parts){
            assert.equal(p.positions.length,p.normals.length)
            assert.ok(p.indices.every(i=>i<p.positions.length/3))
            assert.ok(p.positions.every(Number.isFinite),p.name)
            for(let i=0;i<p.positions.length;i+=3){
              const [x,y,z]=p.positions.subarray(i,i+3)
              assert.ok(Math.abs(x)<1.12&&y>profiles[shape].clearance-.20&&y<profiles[shape].height+.6&&Math.abs(z)<2.65, shape+' '+p.name+' '+[x,y,z])
              const n=Math.hypot(...p.normals.subarray(i,i+3))
              assert.ok(n>.99&&n<1.01,p.name+' unit normal')
              if(p.name.startsWith('coachkit-arch-')&&!p.name.includes('fasteners')){
                const r=wheelRadius(shape), axle=z<0?-1.34:1.34
                const dist=Math.hypot((z-axle)*dimensions[shape][1]/1.015, Math.max(0,y-r))
                assert.ok(dist>=r+profiles[shape].gap-.003,shape+' wheel opening')
              }
            }
          }
          if(detail)signatures.add(parts.map(p=>Array.from(p.positions.slice(0,40)).join(',')).join(';'))
        }
      }
      assert.equal(signatures.size,variants(id,k)-min,shape+' distinct '+k)
    }
    const max={...b,hood:7,wing:8,front:8,rear:8,skirts:8,body:6}
    const selected=bodyTuningParts(max,asset,true)
    assert.ok(selected.reduce((n,p)=>n+p.indices.length/3,0)<20_000)
    for(const far of [true,false]){
      const {body}=trafficShell(max,far)
      assert.ok(body.pos.every(Number.isFinite))
      assert.ok(body.idx.every(i=>i<body.pos.length/3))
    }
  }
})
