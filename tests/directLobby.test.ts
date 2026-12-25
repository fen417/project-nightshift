import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import R from '#rapier'
import type { Peer } from 'peerjs'
import { openDirect } from '../src/multiplayer/direct'
import { listing, validListing } from '../src/multiplayer/directory'
import { RaceHost, type Notice } from '../shared/host'
import { Link } from '../src/client'
import { autopilot } from '../shared/race'
import type { Transport } from '../src/multiplayer/transport'
import type { Lobby } from '../shared/network'
import { stock, models } from '../shared/catalog'
import { readLayers } from '../shared/garageStudio'
import { validLobby } from '../src/multiplayer/validation'
const sleep = (ms = 0) => new Promise<void>((ok) => setTimeout(ok, ms))
const waitFor = async (ok: () => boolean, timeout=4000) => {
  const until = performance.now() + timeout
  while (!ok()) {
    assert.ok(performance.now() < until, 'direct room did not deliver notice')
    await sleep(20)
  }
}
for (const native of [false, true])
  test(
    'actual direct room handlers: host, guest, AI, load barrier; negotiated RTC API adapter ' + native,
    async (t) => {
      await R.init()
      const peers = new Map<string, MockPeer>(),
        connections: MockConn[] = [], wire: unknown[] = []
      class MockConn extends EventEmitter {
        open = false
        label = ''
        serialization = 'json'
        metadata: unknown
        mate!: MockConn
        dataChannel = { bufferedAmount: 0, id: 1 }
        lane?: {
          readyState: string
          onopen?: () => void
          onmessage?: (e: { data: unknown }) => void
          onclose?: () => void
          send: (d: string | ArrayBuffer) => void
          close: () => void
        }
        nativeWrites = 0
        peerConnection = native
          ? {
              createDataChannel: (_name: string, options: RTCDataChannelInit) => {
                const self = this
                this.lane = {
                  ...options,
                  readyState: 'connecting',
                  send(d) {
                    self.nativeWrites++
                    queueMicrotask(() => self.mate.lane?.onmessage?.({ data: structuredClone(d) }))
                  },
                  close() {
                    this.readyState = 'closed'
                  },
                }
                if (this.mate.lane)
                  queueMicrotask(() => {
                    for (const dc of [this.lane!, this.mate.lane!]) {
                      dc.readyState = 'open'
                      dc.onopen?.()
                    }
                  })
                return Object.assign(this.lane, { bufferedAmount: 0 })
              },
            }
          : undefined
        constructor(readonly peer: string) {
          super()
        }
        send(data: unknown) {
          const copy = structuredClone(data)
          const bytes=new TextEncoder().encode(JSON.stringify(data)).byteLength
          assert.ok(bytes<16300,'PeerJS JSON channel would reject this packet: '+bytes)
          wire.push(copy)
          queueMicrotask(() => this.mate.emit('data', copy))
        }
        close() {
          if (!this.open) return
          this.open = this.mate.open = false
          this.emit('close')
          this.mate.emit('close')
        }
      }
      class MockPeer extends EventEmitter {
        open = true
        disconnected = false
        constructor(readonly id: string) {
          super()
          peers.set(id, this)
          queueMicrotask(() => this.emit('open'))
        }
        connect(id: string, opts: Pick<MockConn, 'label' | 'serialization' | 'metadata'>) {
          const a = new MockConn(id),
            b = new MockConn(this.id)
          Object.assign(a, opts)
          Object.assign(b, opts)
          a.mate = b
          b.mate = a
          connections.push(a)
          queueMicrotask(() => {
            peers.get(id)!.emit('connection', b)
            a.open = b.open = true
            b.emit('open')
            a.emit('open')
          })
          return a
        }
        destroy() {
          peers.delete(this.id)
        }
      }
      const guestTune = stock(6)
      guestTune.paint='#11cc55'; guestTune.mods.engine=2; guestTune.plate='GUEST6'
      const open = (code: string, model: number, log: { body: Notice; self: string; room: string }[]) =>
        openDirect(
          { code, model, ...(code ? { garage:[guestTune] } : {}), name: code ? 'Ночной гость' : 'Хозяин', event: 0, server: '' },
          {
            receive(room, self, body) {
              log.push({ room, self, body: structuredClone(body) })
            },
            recovering() {},
            disconnected() {},
          },
          (id) => new MockPeer(id) as unknown as Peer,
        )
      const a: { body: Notice; self: string; room: string }[] = [],
        b: typeof a = []
      let host: Transport | undefined, guest: Transport | undefined
      const grid = (log: typeof a) => log.filter((n) => n.body.type === 'grid').at(-1)!.body.body as Lobby
      try {
        host = await open('', 0, a)
        guest = await open(a[0].room, 8, b)
        if (native) await waitFor(() => guest!.diagnostics?.().lane === 'rtc-fresh')
        assert.equal(host.diagnostics?.().lane, native ? 'rtc-fresh' : 'rtc-ordered')
        assert.equal(grid(b).owner, a[0].self)
        assert.equal(grid(a).racers.length, 2)
        assert.deepEqual(grid(b).racers.map(d => d.name), ['Хозяин', 'Ночной гость'])
        host.ready()
        await waitFor(() => grid(b).racers[0].ready)
        const oldRevision = grid(b).revision
        guest.changeModel(7)
        await waitFor(() => grid(b).revision !== oldRevision)
        assert.deepEqual(grid(a).racers.map(d=>d.ready),[true,false])
        assert.deepEqual(grid(b).racers.map(d=>d.ready),[true,false])
        // A delayed packet from the last configuration must not mark a seat ready.
        connections[0].send({ type: 'ready', body: { revision: oldRevision, ready: true } })
        await sleep()
        assert.deepEqual(grid(a).racers.map(d=>d.ready),[true,false])
        host.ready()
        await waitFor(()=>!grid(b).racers[0].ready)
        guest.ready()
        await waitFor(() => grid(a).racers[1].ready)
        host.changeModel(1)
        await waitFor(() => grid(b).racers[0].model === 1)
        assert.deepEqual(grid(a).racers.map(d=>d.ready),[false,true])
        assert.deepEqual(grid(b).racers.map(d=>d.ready),[false,true])
        host.changeModel(0)
        guest.changeModel(7)
        host.setEvent(12)
        host.setBots(4)
        await sleep()
        assert.equal(grid(a).racers[1].model, 7)
        assert.equal(grid(b).event, 12)
        assert.equal(grid(b).racers.length, 6)
        const picks = (l: typeof a) =>
          grid(l)
            .racers.filter((d) => d.bot)
            .map((d) => d.model)
        const middle = picks(a)
        assert.deepEqual(middle.slice().sort(), [0, 1, 2, 3])
        assert.deepEqual(picks(b), middle)
        host.changeModel(7)
        await sleep()
        const low = picks(a)
        assert.deepEqual(picks(b), low)
        assert.ok(low.every((id) => id === 7 || id === 8))
        guest.changeModel(6)
        await sleep()
        assert.equal(grid(a).racers[1].model, 6)
        assert.deepEqual(picks(b), picks(a))
        assert.equal(new Set(picks(a)).size, 4)
        guest.changeModel(7)
        await sleep()
        assert.deepEqual(picks(a), low)
        host.changeModel(0)
        await sleep()
        assert.deepEqual(picks(b), middle)
        const visible = listing(a[0].room, grid(b))
        assert.ok(validListing(visible))
        assert.equal(visible.players, 6)
        assert.equal(visible.event, 12)
        connections[0].send({ type: 'bots', body: 0 })
        connections[0].send({ type: 'event', body: 0 })
        connections[0].send({ type: 'model', body: { id: a[0].self, model: 3 } })
        await sleep()
        assert.equal(grid(a).event, 12)
        assert.equal(grid(a).racers[0].model, 0)
        host.ready()
        await waitFor(() => grid(b).racers[0].ready)
        const staleReady = grid(b).revision
        host.setCommonCar(true)
        await waitFor(() => grid(b).commonCar === true)
        assert.ok(grid(b).racers.every(d => d.model === 0))
        assert.ok(grid(b).racers.slice(0,2).every(d => !d.ready))
        const equalBuild = stock(6)
        equalBuild.paint = '#ff0077'
        equalBuild.mods.engine = 3
        equalBuild.neon = 4
        equalBuild.plate = 'EQUAL16'
        host.changeModel({model: 6, build: equalBuild})
        await waitFor(() => grid(b).racers[0].build?.mods.engine === 3 && grid(b).racers[1].build?.mods.engine===2)
        assert.ok(validLobby(grid(b),b[0].self))
        assert.deepEqual(grid(b).racers.map(d=>d.build),[equalBuild,guestTune,undefined,undefined,undefined,undefined])
        guest.changeModel(1)
        guest.setCommonCar(false)
        connections[0].send({type:'common-car',body:false})
        connections[0].send({type:'ready',body:{revision:staleReady,ready:true}})
        await sleep()
        assert.ok(grid(b).commonCar)
        assert.ok(grid(a).racers.every(d=>d.model===6))
        assert.ok(grid(a).racers.slice(0,2).every(d=>!d.ready))
        host.setCommonCar(false)
        await waitFor(() => !grid(b).commonCar)
        assert.equal(grid(b).racers[0].model,0)
        assert.equal(grid(b).racers[1].model,7)
        assert.deepEqual(picks(b),middle)
        if (native) {
          host.setCommonCar(true)
          host.changeModel({model:6,build:equalBuild})
          await waitFor(()=>grid(b).racers.every(d=>d.model===6))
        }
        host.ready()
        guest.ready()
        await waitFor(() => a.some((n) => n.body.type === 'frame' && !!n.body.body.loading))
        assert.ok(a.some((n) => n.body.type === 'start'))
        assert.ok(b.some((n) => n.body.type === 'start'))
        for (const log of [a, b]) {
          const start = log.find((n) => n.body.type === 'start')!.body.body as Lobby
          assert.ok(validLobby(start, log[0].self))
          if (native) assert.deepEqual(start.racers.map(d => d.build),[equalBuild,guestTune,undefined,undefined,undefined,undefined])
          assert.deepEqual(
            start.racers.filter((d) => d.bot).map((d) => d.model),
            native ? [6,6,6,6] : middle,
          )
        }
        assert.ok(a.some((n) => n.body.type === 'frame' && n.body.body.loading))
        host.loaded()
        await waitFor(() => b.some((n) => n.body.type === 'frame' && n.body.body.loaded === 1))
        assert.ok(b.some((n) => n.body.type === 'frame' && n.body.body.loading && n.body.body.loaded === 1))
        guest.loaded()
        await waitFor(() =>
          a.some((n) => n.body.type === 'frame' && !n.body.body.loading && n.body.body.countdown < 4),
        )
        assert.ok(a.some((n) => n.body.type === 'frame' && !n.body.body.loading && n.body.body.countdown < 4))
        if (native) {
          const conn = connections[0]
          await waitFor(
            () =>
              conn.mate.nativeWrites > 0 &&
              b.some((n) => n.body.type === 'frame' && n.body.body.countdown < 3.91),
          )
          guest.drive({ gas: 0.8, brake: 0, steer: 0.4, hand: false, seq: 99, sent: 12345 })
          await waitFor(() => b.some((n) => n.body.type === 'frame' && n.body.body.states[1].sent === 12345))
          conn.lane?.onclose?.()
          await waitFor(
            () =>
              host!.diagnostics?.().lane === 'rtc-ordered' && guest!.diagnostics?.().lane === 'rtc-ordered',
          )
          guest.drive({ gas: 0.5, brake: 0, steer: 0, hand: false, seq: 100, sent: 12346 })
          await waitFor(() => b.some((n) => n.body.type === 'frame' && n.body.body.states[1].sent === 12346))
        }
      } finally {
        guest?.close()
        host?.close()
      }

      if(!native){
        // Entire maximum-size workshop is delivered only over the data
        // channel, and all six maximum-layer pilots get an intact start.
        const logs: (typeof a)[] = Array.from({length:6},()=>[])
        const books = logs.map((_,seat)=>models.map((_,id)=>{
          const b=stock(id)
          b.paint='#'+String(seat+1).repeat(6)
          b.plate='ABCD1234'
          b.rims=12;b.neon=42;b.hood=7;b.aero=5
          b.mods.engine=seat%4
          b.gearing=b.gearing.map(()=>1.0999999999999999)
          b.layers=readLayers(Array.from({length:12},()=>({
            motif:19,color:'#cccccc',slide:-4,rise:-2,size:3,angle:-3,surface:'right',decal:34,mirror:true,
            placement:{u:-.999,v:-.999,angle:-179.999,scale:2.299},
          })))
          return b
        }))
        const opened: Transport[]=[]
        const make=(id:string)=>new MockPeer(id) as unknown as Peer
        try{
          for(let i=0;i<6;i++){
            const room=i?logs[0][0].room:''
            const requested={ code:room, model:6, build:books[i][6], garage:books[i], name:'漢'.repeat(18), event:0, server:'' }
            opened.push(await openDirect(requested,{
              receive(room,self,body){logs[i].push({room,self,body:structuredClone(body)})},
              recovering(){},disconnected(){},
            },make))
          }
          for(const log of logs){
            assert.equal(grid(log).racers.length,6)
            assert.deepEqual(grid(log).racers.map(d=>d.build),books.map(b=>b[6]))
          }
          assert.ok(connections.every(c=>Object.keys(c.metadata as object).sort().join(',')==='fresh,join'))
          assert.ok(wire.some(m=>m && (m as any).type==='lobby-part'))
          for(const tr of opened) tr.ready()
          await waitFor(()=>logs.every(log=>log.some(n=>n.body.type==='start')))
          for(const log of logs){
            const start=log.find(n=>n.body.type==='start')!.body.body as Lobby
            assert.ok(validLobby(start,log[0].self))
            assert.deepEqual(start.racers.map(d=>d.build),books.map(b=>b[6]))
          }
        }finally{for(const tr of opened)tr.close()}

        // Malformed and partially completed handshakes cannot occupy a
        // seat; pending timers get cleared on rejection, limit or expiry.
        const pendingLog:typeof a=[]
        const anchor=await open('',0,pendingLog)
        const address=pendingLog[0].self
        const attack=(id:string)=>new MockPeer(id).connect(address,{label:'nightshift-2',serialization:'json',metadata:{fresh:grid(pendingLog).courseVersion,join:1}})
        try{
          const over=attack('driver-AAAAAAA2')
          await waitFor(()=>over.open)
          over.send({type:'join', body:{model:0,count:11}})
          await waitFor(()=>!over.open)
          const duplicate=attack('driver-AAAAAAA3')
          await waitFor(()=>duplicate.open)
          duplicate.send({type:'join',body:{model:0,count:2}})
          duplicate.send({type:'join-build',body:stock(0)})
          duplicate.send({type:'join-build',body:stock(0)})
          await waitFor(()=>!duplicate.open)
          const malformed=attack('driver-AAAAAAA4')
          await waitFor(()=>malformed.open)
          malformed.send({type:'join',body:{model:0,count:1}})
          malformed.send({type:'join-build',body:{...stock(0),wear:[1,0,0,0]}})
          await waitFor(()=>!malformed.open)
          // The production timer is 10s; accelerate only that timer in this
          // isolated test without affecting normal network or wait clocks.
          const realSetTimeout=globalThis.setTimeout
          const mocked=t.mock.method(globalThis,'setTimeout',((f:any,n?:number,...args:any[])=>realSetTimeout(f,n===10000?25:n,...args)) as typeof setTimeout)
          const incomplete=attack('driver-AAAAAAA5')
          await waitFor(()=>incomplete.open)
          incomplete.send({type:'join',body:{model:0,count:2}})
          incomplete.send({type:'join-build',body:stock(0)})
          await waitFor(()=>!incomplete.open)
          mocked.mock.restore()
          assert.equal(grid(pendingLog).racers.length,1)
        }finally{anchor.close()}

        // Run two complete actual physics races via the production direct
        // ordered handlers (in-process signaling/RTC adapter). Accelerate
        // measured host wall-clock only to keep the test short; no teleport,
        // run completion, fabricated podium or direct authority inputs.
        const realAdvance=RaceHost.prototype.advance
        const speedup=t.mock.method(RaceHost.prototype,'advance',function(this:RaceHost,dt:number){
          return realAdvance.call(this,Math.min(.2,dt*5))
        })
        const seats=Array.from({length:2},(_,i)=>{
          const s={i,room:'',grid:undefined as Lobby|undefined,starts:0,ends:0,timer:undefined as ReturnType<typeof setInterval>|undefined,link:undefined as unknown as Link}
          s.link=new Link({
            grid(code,g){s.room=code;s.grid=g},start(){s.starts++},finish(){s.ends++;clearInterval(s.timer)},disconnected(){},
          })
          return s
        })
        try{
          for(const s of seats){
            const b=stock(6);b.paint=s.i?'#22cc55':'#dd1188';b.mods.engine=s.i+1
            const tr=await openDirect({code:s.i?seats[0].room:'',server:'',event:16,model:6,build:b,garage:[b]},s.link,make)
            const internal=s.link as unknown as {connection:Transport;mode:string}
            internal.connection=tr;internal.mode='direct'
          }
          const room=seats[0].room, owner=seats[0].link.self
          seats[0].link.setCommonCar(true)
          seats[0].link.setBots(1)
          await waitFor(()=>seats.every(s=>s.grid?.commonCar&&s.grid.racers.length===3))
          const original=structuredClone(seats[0].grid!)
          let old:Notice|undefined
          const realAutoTimeout=globalThis.setTimeout
          const autoTimer=t.mock.method(globalThis,'setTimeout',((f:any,n?:number,...args:any[])=>realAutoTimeout(f,n===20000?250:n,...args)) as typeof setTimeout)
          for(let round=1;round<=2;round++){
            for(const s of seats)s.link.ready()
            await waitFor(()=>seats.every(s=>s.starts===round&&s.link.loading))
            if(old){
              const latest=seats[1].link.latest
              seats[1].link.receive(room,seats[1].link.self,old)
              assert.equal(seats[1].link.latest,latest)
            }
            for(const s of seats){
              s.link.loaded()
              s.timer=setInterval(()=>{const g=s.link.s;if(g&&!s.link.loading&&!g.run!.done)s.link.predict(autopilot(g.player,g.run!,s.i,1))},10)
            }
            await waitFor(()=>seats.every(s=>s.ends===round),45000)
            assert.ok(seats.every(s=>!s.link.closed))
            old={type:'frame',body:structuredClone(seats[1].link.latest!)}
            assert.equal(old.body.race,round)
            if(round===1){
              seats[1].link.nextRace()
              await sleep(30)
              assert.ok(seats[1].link.s)
              seats[0].link.nextRace()
              await waitFor(()=>seats.every(s=>!s.link.s))
              for(const s of seats){
                assert.equal(s.room,room);assert.equal(s.grid!.owner,owner)
                assert.equal(s.grid!.event,original.event)
                assert.equal(s.grid!.commonCar,true)
                assert.deepEqual(s.grid!.racers.map(d=>d.build),original.racers.map(d=>d.build))
                assert.ok(s.grid!.racers.filter(d=>!d.bot).every(d=>!d.ready))
              }
            }else{
              // Host does nothing on round two: the authoritative timer
              // returns both unchanged seats to the lobby automatically.
              await waitFor(()=>seats.every(s=>!s.link.s))
              assert.ok(seats.every(s=>s.room===room && s.grid!.racers.filter(d=>!d.bot).every(d=>!d.ready)))
            }
          }
          autoTimer.mock.restore()
        }finally{
          for(const s of seats){clearInterval(s.timer);s.link.leave();s.link.s?.dispose()}
          speedup.mock.restore()
        }
      }
    },
  )
