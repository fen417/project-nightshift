import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models } from '../shared/catalog'
import { decodeShell } from '../src/rendering/glb'
import { refineCoachwork } from '../src/rendering/coachworkFinish'

test('formed coachwork: all stock GLBs, continuous trim fit, distinct profiles and original low buffers', async()=>{
  for(const model of models){
    const raw=await readFile(new URL('../assets/models/'+model.shape+'.glb',import.meta.url))
    const base=await decodeShell(Uint8Array.from(raw).buffer,model.shape)
    const stock=base.find(g=>g.name==='paint')!
    const old=stock.positions.slice()
    const hero=refineCoachwork(base,model.shape)
    assert.equal(refineCoachwork(base,model.shape),hero)
    assert.equal(hero.length,base.length)
    assert.deepEqual(stock.positions,old)
    let max=0,changed=0
    const seams=new Map<string,[number,number,number]>()
    for(let j=0;j<base.length;j++){
      const a=base[j],b=hero[j]
      assert.equal(a.name,b.name); assert.equal(a.indices,b.indices)
      if(['frontplate','plate','tint','wingglass'].includes(a.name)){assert.equal(a,b);continue}
      for(let i=0;i<a.positions.length;i+=3){
        const [x,y,z]=[a.positions[i],a.positions[i+1],a.positions[i+2]]
        const rx=b.positions[i],ry=b.positions[i+1],rz=b.positions[i+2]
        assert.equal(z,rz)
        const dx=rx-x,dy=ry-y,d=Math.hypot(dx,dy)
        assert.ok(d<.068 && Number.isFinite(d))
        if(d>1e-5){
          changed++;max=Math.max(max,d)
          const norm=Math.hypot(b.normals[i],b.normals[i+1],b.normals[i+2]);assert.ok(Math.abs(norm-1)<.002)
          const k=x+'|'+y+'|'+z, prev=seams.get(k)
          if(prev)assert.ok(rx===prev[0]&&ry===prev[1]&&rz===prev[2])
          else seams.set(k,[rx,ry,rz])
        }
      }
    }
    assert.ok(changed>3000 && max>.019,model.shape+' meaningful change '+changed+'/'+max)
  }
})