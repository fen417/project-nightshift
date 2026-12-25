import test from 'node:test'
import assert from 'node:assert/strict'
import { LobbyParts, lobbyPackets, lobbyChunkLength, lobbyChunkLimit, lobbyPacketLimit, lobbyTotalLimit } from '../src/multiplayer/lobbyParts'
import { stock } from '../shared/catalog'
import { readLayers } from '../shared/garageStudio'
import { networkVersion, type Lobby } from '../shared/network'
import { validLobby } from '../src/multiplayer/validation'

const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).byteLength
const large = () => {
  const racers = Array.from({length:6},(_,i)=>{
    const b=stock(6)
    b.paint='#' + String(i+1).repeat(6)
    b.plate='ABCD1234'
    b.rims=12; b.neon=42; b.hood=7; b.wing=8; b.aero=5
    b.gearing=b.gearing.map(()=>1.0999999999999999)
    b.layers=readLayers(Array.from({length:12},()=>({
      motif:19,color:'#cccccc',slide:-4,rise:-2,size:3,angle:-3,surface:'right',decal:34,mirror:true,
      placement:{u:-.999,v:-.999,angle:-179.999,scale:2.299},
    })))
    return {model:6,id:'driver-ABCDEFG'+i,build:b,plate:b.plate,name:'漢'.repeat(18),ready:true}
  })
  return {type:'start' as const, body:{owner:racers[0].id,courseVersion:networkVersion,event:0,revision:5,racers,commonCar:true} as Lobby}
}

test('six maximum-layer Unicode-named drivers survive bounded packet fragmentation exactly',()=>{
  const n=large()
  assert.ok(validLobby(n.body,n.body.racers[5].id))
  assert.ok(bytes(n)>16300,'fixture exercises actual PeerJS JSON hard limit')
  assert.ok(bytes(n)<lobbyTotalLimit)
  const packets=lobbyPackets(n)!
  assert.ok(packets.length>1 && packets.length<=lobbyChunkLimit)
  assert.ok(packets.every(p=>bytes(p)<lobbyPacketLimit))
  const decoder=new LobbyParts(()=>assert.fail('unexpected timeout'))
  for(let i=0;i<packets.length-1;i++) assert.equal(decoder.consume(packets[i]),undefined)
  assert.deepEqual(decoder.consume(packets.at(-1)),n)
  const grid={type:'grid' as const,body:{...n.body,racers:n.body.racers.slice(0,1)}}
  assert.deepEqual(lobbyPackets(grid),[grid])
  assert.equal(decoder.consume(grid),grid)
  decoder.close()
})

test('malformed, duplicate, missing, oversized and interleaved lobby fragments never produce a notice',()=>{
  const n=large(), parts=lobbyPackets(n)!
  const d=new LobbyParts(()=>assert.fail('unexpected timeout'))
  assert.throws(()=>d.consume(parts[1]))
  assert.equal(d.consume(parts[0]),undefined)
  assert.throws(()=>d.consume(parts[0]))
  assert.equal(d.consume(parts[0]),undefined)
  assert.throws(()=>d.consume({type:'grid',body:n.body}))
  assert.throws(()=>d.consume({type:'lobby-part',body:{index:0,count:17,data:'a'.repeat(lobbyChunkLength)}}))
  assert.throws(()=>d.consume({type:'lobby-part',body:{index:0,count:2,data:'a'.repeat(lobbyChunkLength+1)}}))
  // Each piece is individually legal, but UTF-8 total exceeds 48 KB.
  for(let i=0;i<5;i++) assert.equal(d.consume({type:'lobby-part',body:{index:i,count:16,data:'漢'.repeat(lobbyChunkLength)}}),undefined)
  assert.throws(()=>d.consume({type:'lobby-part',body:{index:5,count:16,data:'漢'.repeat(lobbyChunkLength)}}))
  assert.equal(d.consume(parts[0]),undefined)
  d.close()
})

test('incomplete lobby transaction expires and cannot be resumed with a late packet',async()=>{
  let expired=false
  const d=new LobbyParts(()=>{expired=true},15)
  const parts=lobbyPackets(large())!
  assert.equal(d.consume(parts[0]),undefined)
  await new Promise(resolve=>setTimeout(resolve,35))
  assert.ok(expired)
  assert.throws(()=>d.consume(parts[1]))
  d.close()
})
