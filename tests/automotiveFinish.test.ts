import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { models, stock } from '../shared/catalog'
import { decodeShell } from '../src/rendering/glb'
import { facadeWindows, wallSegments, skylineMap } from '../src/rendering/skylineBake'
import { directions, probeLeft, probeSouth, probeSpan, skylinePages, bakeSurface } from '../src/rendering/surfaceBake'

test('facade metadata is packed behind the original skyline, follows the actual nearest wall and excludes masonry', () => {
  const n = 32, k = 12, step = probeSpan / n
  const x = probeLeft + (k + .5) * step, z = probeSouth + (k + .5) * step
  const walls: number[] = [], facades: number[] = []
  const wall = (distance: number, kind: number) => {
    const pos = [x+distance,0,z-8,x+distance,0,z+8,x+distance,18,z+8,x+distance,18,z-8]
    const col = Array.from({length:4}, () => [.27,.31,.37,kind]).flat()
    wallSegments(pos,col,walls,facades)
  }
  wall(10,33) // windowed actual material
  wall(17,32) // solid facade behind it
  assert.equal(facades[0], .82); assert.equal(facades[1], 0)
  assert.equal(facadeWindows(54), 1)
  assert.equal(facadeWindows(55), 0)
  const original = skylineMap(n,new Float32Array(walls))
  const packed = skylineMap(n,new Float32Array(walls),new Float32Array(facades))
  const page = n*n*4*directions, i = 4*(k*n+k)
  assert.equal(packed.length, page*skylinePages)
  assert.deepEqual(packed.subarray(0,page),original)
  assert.ok(Math.abs(packed[page+i]/255*95-10)<.42)
  assert.ok(Math.abs(packed[page+i+1]-128)<=1)
  assert.equal(packed[page+i+2],255)
  assert.equal(packed[page+i+3],Math.round(255*.82))
  const opposite = i+directions/2*n*n*4
  assert.equal(packed[page+opposite],0)
  const baked = bakeSurface({size:0,cells:n,lamps:new Float32Array(),walls:new Float32Array(walls),facades:new Float32Array(facades)})
  assert.deepEqual(baked.skyline,packed)
})

test('every catalog car has real paint, glazing, lamp and trim surfaces for the shared finish', async () => {
  assert.equal(models.length,10)
  for (let id=0;id<models.length;id++) {
    const shape=models[id].shape
    const bytes=await readFile(new URL('../assets/models/'+shape+'.glb',import.meta.url))
    const groups=await decodeShell(Uint8Array.from(bytes).buffer,shape)
    const names=new Set(groups.map(g=>g.name))
    for (const name of ['paint','tint','lamp','tail','vent','metal']) assert.ok(names.has(name),shape+': '+name)
    for(const finish of [0,1,2]) {
      const actual={...stock(id),finish}
      assert.equal(actual.id,id)
      assert.equal(actual.paint,models[id].paint)
      assert.ok(groups.filter(g=>g.name==='paint'||g.name==='tint').every(g=>g.positions.length===g.normals.length))
    }
  }
})
