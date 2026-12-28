// Offline studio thumbnail renderer. Decode the exact shipped GLB and the
// garage's procedural wheel meshes, then pass their geometry to Blender.
// Run: node --import tsx scripts/render-starter-models.mjs
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { decodeShell } from '../src/rendering/glb.ts'
import { previewWheelMesh } from '../src/rendering/wheels.ts'
import { refinedVehicleAsset } from '../src/rendering/refinedVehicleAsset.ts'
import { dimensions, wheelRadius, wheelSites, models, stock } from '../shared/catalog.ts'
const folder = mkdtempSync(join(tmpdir(), 'nightshift-preview-'))
const audit = !!process.env.NS_BODY_VIEWS
const lobby = process.argv.includes('--lobby')
const pick = process.argv.slice(2).filter(x=>x!=='--lobby')
const ids = lobby ? [0,1,2,3,4,5,6,10] : [7,8,9]
const shapes = ids.map(i=>models[i].shape).filter(k=>!pick.length||pick.includes(k))
if (pick.some(k=>!shapes.includes(k))) throw new Error('Unknown model for this preview set')
const out = resolve(process.env.NS_BODY_VIEWS || (lobby ? 'public/roster' : 'public/starters'))
mkdirSync(out,{recursive:true})
try {
 for (const id of ids) {
  const model=models[id], shape=model.shape, b=stock(id)
  if(!shapes.includes(shape)) continue
  const bytes=readFileSync(resolve('assets/models',shape+'.glb'))
  const asset=await decodeShell(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),shape)
  const enabled=new Set(['','wing'+b.wing,'hood'+b.hood,'body'+b.body,'front'+b.front,'rear'+b.rear,'skirts'+b.skirts])
  if (b.vinyl === 1 || b.vinyl === 2) enabled.add('vinyl')
  if (shape === 'kaddy') {
    enabled.add('slide')
    if (enabled.has('vinyl')) enabled.add('slideVinyl')
  }
  const body=refinedVehicleAsset(asset,shape)
    .filter(g=>enabled.has(g.name.includes('__')?g.name.split('__')[0]:''))
    .map(g=>({name:g.name.split('__').pop(),positions:[...g.positions],normals:[...g.normals],indices:[...g.indices]}))
  const wheels=previewWheelMesh(b).map(w=>({positions:w.pos,normals:w.norm,indices:w.idx,colors:w.col}))
  writeFileSync(join(folder,shape+'.json'),JSON.stringify({shape,model,paint:b.paint,accent:b.accent,roof:b.roof,dimensions:dimensions[shape],wheelRadius:wheelRadius(shape),wheelSites,body,wheels}))
 }
 execFileSync(process.env.BLENDER_BIN||'blender',['--background',...(lobby ? ['--threads','2'] : []),'--factory-startup','--python-exit-code','1','--python',resolve('tools/vehicles/preview.py'),'--',folder,audit ? out : folder],{stdio:'inherit',env:{...process.env,NS_LOBBY_PREVIEW:lobby?'1':''}})
 if (!audit) for(const shape of shapes)
  execFileSync('ffmpeg',['-loglevel','error','-y','-i',join(folder,shape+'.png'),'-c:v','libwebp','-quality','92',join(out,shape+'.webp')],{stdio:'inherit'})
} finally { rmSync(folder,{recursive:true,force:true}) }
