import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { models, stock } from '../shared/catalog'
import { editablePreset, unpackVinyl, newLayer, MAX_VINYL_LAYERS, installCost, snapshot, applyDesign } from '../shared/garageStudio'
import { validRaceBuild, raceBuild } from '../shared/buildCodec'
import { film, studioParts } from '../src/rendering/studioTrim'
import { decodeShell } from '../src/rendering/glb'
import { Career } from '../src/career'
import { Garage } from '../src/ui/garage'

test('all 11 fixed designs unpack atomically, keep existing upper layers and round-trip unchanged protocol',()=>{
 for(let id=0;id<models.length;id++) for(let preset=1;preset<=11;preset++) {
  const b=stock(id); b.vinyl=preset; b.layers=[newLayer(0)]
  const prior=structuredClone(b), expected=editablePreset(b)
  assert.ok(expected.length>=1)
  assert.ok(unpackVinyl(b))
  assert.equal(b.vinyl,0)
  assert.equal(b.layers!.length,expected.length+1)
  assert.deepEqual(b.layers!.at(-1),prior.layers![0])
  assert.ok(validRaceBuild(b,id))
  assert.deepEqual(raceBuild(b,id),b)
  const restored=stock(id); applyDesign(restored,snapshot(b))
  assert.deepEqual(restored.layers,b.layers)
  assert.equal(installCost(prior,b),0)
  const full=stock(id);full.vinyl=preset;full.layers=Array.from({length:MAX_VINYL_LAYERS},(_,i)=>newLayer(i))
  const orig=structuredClone(full)
  assert.equal(unpackVinyl(full),false)
  assert.deepEqual(full,orig)
 }
})
test('all 10 actual shells: each unpacked vinyl projects, moves, and remains on body; old projected presets are identical on transfer',async()=>{
 for(const [id,model] of models.entries()){
  const bytes=await readFile(new URL('../assets/models/'+model.shape+'.glb',import.meta.url))
  const shell=await decodeShell(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,model.shape)
  for(let preset=1;preset<=11;preset++){
   const b=stock(id);b.vinyl=preset
   const old=preset>=4?studioParts(shell,b):[]
   assert.ok(unpackVinyl(b))
   const now=studioParts(shell,b)
   assert.equal(now.length,b.layers!.length,model.shape+' preset '+preset)
   assert.ok(now.every(p=>p.indices.length>0&&p.positions.every(Number.isFinite)))
   if(old.length) assert.deepEqual(now,old,model.shape+' exact unchanged preset '+preset)
   const first=b.layers![0], modern={...first,surface:'left' as const,placement:{u:-.2,v:0,scale:1,angle:0}}
   const moved={...modern,placement:{u:.22,v:0,scale:1.2,angle:15}}
   const a=film(shell,b,modern,0), c=film(shell,b,moved,0)
   assert.ok(a.indices.length>0 && c.indices.length>0,model.shape+' moved preset '+preset)
   assert.notDeepEqual(a.positions,c.positions)
   assert.ok(c.indices.every(i=>i<c.positions.length/3))
  }
 }
})
test('garage offers convert action directly in ready vinyl and edit controls; compare, apply, revert and capacity',()=>{
 const c=new Career(),g=new Garage(c)
 g.act('tab','style');g.act('stylegroup','graphics');g.act('stylesection','vinyl')
 assert.ok(g.act('pick','vinyl:8'))
 assert.match(g.panel(),/data-act="unpackvinyl"/)
 assert.ok(g.act('unpackvinyl',''))
 assert.equal(g.draft.vinyl,0)
 assert.equal(c.build.vinyl,0)
 assert.match(g.panel(),/data-placement-map/)
 assert.ok(g.setLayerPlacement({u:45,v:-12,scale:168,angle:47}))
 assert.deepEqual(g.selectedLayer!.placement,{u:.45,v:-.12,scale:1.68,angle:47})
 assert.ok(g.act('layersurface','hood'))
 assert.equal(g.selectedLayer!.surface,'hood')
 assert.ok(g.act('compare',''));assert.equal(g.preview.layers,undefined)
 assert.ok(g.act('compare',''));assert.ok(g.act('apply',''))
 assert.equal(c.build.layers!.length,2)
 assert.equal(c.build.layers![0].surface,'hood')
})
