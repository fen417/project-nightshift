import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, crossing } from '../shared/roads'
import { facilityAt, yardAt } from '../shared/curbs'
import { alleyMouth } from '../shared/serviceAlleys'
import { Batch } from '../src/rendering/geometry'
import { shoulder } from '../src/rendering/scenery/shoulder'
import type { GroundLight } from '../src/rendering/groundLight'
const light={spot(){},lamps:{add(){}}} as unknown as GroundLight

test('targeted verge LOD keeps the old Low shoulder intact and limits High replacement chunks',()=>{
  let palmChunks=0, firChunks=0, palms=0, firs=0
  for(const ri of [14,15]){
    for(let chunk=0;chunk<roads[ri].length;chunk+=128){
      const base=new Batch(), old=new Batch(), low=new Batch(), high=new Batch()
      for(let s=chunk;s<Math.min(roads[ri].length,chunk+128);s+=4)
        for(const side of [-1,1]){
          if(alleyMouth(ri,s,side,3)||crossing(roads[ri].at(s),4)||yardAt(ri,s,side)||facilityAt(ri,s,side,27))continue
          shoulder(old,new Batch(),light,ri,s,side)
          shoulder(base,new Batch(),light,ri,s,side,{low,high})
        }
      // No extra polygons in the old rendering tier, and identical authored
      // low geometry after partitioning, including material colours.
      assert.equal(base.idx.length+low.idx.length,old.idx.length)
      assert.equal(base.pos.length+low.pos.length,old.pos.length)
      assert.equal(base.col.length+low.col.length,old.col.length)
      assert.equal(!!low.idx.length,!!high.idx.length)
      if(!high.idx.length)continue
      assert.ok(high.pos.every(Number.isFinite))
      assert.ok(high.idx.length/3<6600)
      if(ri===14){palmChunks++;palms+=high.idx.length/3}
      else {firChunks++;firs+=high.idx.length/3}
    }
  }
  assert.ok(palmChunks>5&&palmChunks<=10)
  assert.ok(firChunks>5&&firChunks<=13)
  assert.ok(palms<45000 && firs<58000)
})
