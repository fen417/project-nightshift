import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Controls } from '../src/input'
import { settings } from '../src/settings'

for(const touch of [false,true]) for(const fps of [100,60,30,20,15,10,5,4]){
  test(`timestamped ${touch?'touch':'keyboard'} controls at ${fps} FPS with up to 250ms between samples`,()=>{
    for(const length of [35,150,310])for(const phase of [1,6,9]){
      const c=new Controls()
      const buttons=['gas','brake','hand','nitro','right'] as const
      const at=200+phase
      let time=0,tick=0
      const totals={gas:0,brake:0,hand:0,nitro:0,steer:0}
      for(let f=1;time<950;f++){
        const now=f*1000/fps
        for(const key of buttons){
          const code=touch?key:settings.keys[key]
          if(time<at&&now>=at)c.press(code,touch,at)
        }
        for(const key of buttons){
          const code=touch?key:settings.keys[key]
          if(time<at+length&&now>=at+length)c.release(code,touch,at+length)
        }
        time=now
        let raw=c.sample()
        while(tick+10<=now){
          const v=c.steeringTick(raw,tick,tick+10)
          totals.gas+=10*v.gas;totals.brake+=10*v.brake;totals.hand+=10*+v.hand;totals.nitro+=10*Number(!!v.nitro);totals.steer+=10*v.steer/settings.sensitivity
          tick+=10
          if(c.consumed())raw=c.sample()
        }
      }
      for(const [key,t] of Object.entries(totals))assert.ok(Math.abs(t-length)<=10,key+' '+t+' vs '+length)
    }
  })
}
test('pad trigger and handbrake survive keyboard release; short shift retains one rising edge',()=>{
 const c=new Controls()
 c.gamepad=()=>({axes:[0],buttons:Array.from({length:8},(_,i)=>({value:i===7?.7:i===0?1:0}))} as unknown as Gamepad)
 c.press('KeyW',false,3);c.release('KeyW',false,18)
 c.press('KeyX',false,21);c.release('KeyX',false,24)
 let rises=0,held=false
 for(let t=0;t<100;t+=10){
  const v=c.steeringTick(c.sample(true),t,t+10)
  if(v.shift&&!held)rises++
  held=!!v.shift
  assert.ok(v.gas>.65&&v.hand)
  c.consumed()
 }
 assert.equal(rises,1)
})

test('a sub-tick switch pressed exactly at a fixed-step boundary is delivered once',()=>{
  for (const touch of [false,true]) {
    const c=new Controls()
    for(const key of ['hand','shiftUp'] as const) {
      c.press(touch?key:settings.keys[key],touch,20)
      c.release(touch?key:settings.keys[key],touch,22)
    }
    const values=Array.from({length:5},(_,i)=>c.steeringTick(c.sample(true),i*10,(i+1)*10))
    assert.deepEqual(values.map(v=>!!v.hand),[false,false,true,false,false])
    assert.deepEqual(values.map(v=>v.shift??0),[0,0,1,0,0])
  }
})
