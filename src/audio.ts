import type {Car} from '../shared/physics'
import type {Weather} from '../shared/weather'
import {clamp,distance} from '../shared/roads'
import {settings} from './settings'
export class Sound{
 ctx=new AudioContext()
 mix=this.ctx.createDynamicsCompressor()
 buffer=this.ctx.createBuffer(1,this.ctx.sampleRate*3,this.ctx.sampleRate)
 wind=this.noise(320);rain=this.noise(5600);rubber=this.noise(1350)
 engine=this.ctx.createGain()
 voices:OscillatorNode[]=[]
 passer=this.tone(90,'sawtooth')
 pan=this.ctx.createStereoPanner()
 traffic=this.ctx.createGain()
 lastGear=0;impact=0;beat=-1;lastCue=-1
 constructor(){
 this.mix.connect(this.ctx.destination)
 const data=this.buffer.getChannelData(0)
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
 this.engine.connect(this.mix);this.engine.gain.value=this.traffic.gain.value=0
 this.voices=['sawtooth','triangle','sine','triangle','sine'].map((type,i)=>{
 const v=this.tone(50,type as OscillatorType)
 const g=this.ctx.createGain();g.gain.value=[.096,.23,.38,.089,.034][i];v.connect(g).connect(this.engine)
 return v
 })
 this.passer.connect(this.pan)
 this.pan.connect(this.traffic).connect(this.mix)
 }
 private tone(f:number,type:OscillatorType){
 const v=this.ctx.createOscillator()
 v.type=type;v.frequency.value=f;v.start();return v
 }
 private noise(f:number){
 const n=this.ctx.createBufferSource(),filter=this.ctx.createBiquadFilter(),gain=this.ctx.createGain()
 filter.type='bandpass';filter.frequency.value=f
 n.buffer=this.buffer;n.loop=true;n.connect(filter).connect(gain).connect(this.mix);gain.gain.value=0;n.start()
 return gain
 }
 cue(f=660,g=.14,life=.125,end=f*.66,type:OscillatorType='sine',vol=settings.ui){
 const v=this.tone(f,type),a=this.ctx.createGain(),t=this.ctx.currentTime
 v.frequency.exponentialRampToValueAtTime(end,t+life)
 a.gain.value=Math.max(.0001,g*vol)
 a.gain.exponentialRampToValueAtTime(.0001,t+life)
 v.connect(a).connect(this.mix);v.stop(t+life)
 }
 start(){
 this.lastGear=1;this.lastCue=-1;this.traffic.gain.value=0
 this.cue(47,.42,.67,163,'triangle',settings.engine)
 }
 silence(){this.ctx.suspend().catch(console.warn)}
 update(c:Car,others:Car[],w:Weather,gas:number,cabin:boolean,countdown:number){
 const smooth=(p:AudioParam,v:number,seconds=.048)=>p.setTargetAtTime(v,this.ctx.currentTime,seconds)
 const speed=Math.abs(c.speed),vol=settings.engine*(cabin?.7:1)
 if(c.gear!==this.lastGear){this.cue(139,.33,.14,43,'triangle',vol);this.lastGear=c.gear}
 if(c.impact>this.impact+.08)this.cue(110,.85,.29,21,'sawtooth',vol)
 this.impact=c.impact
 const rpm=c.rpm+countdown*gas*510
 const f=rpm/120*c.spec.cylinders
 const tones=[.5,1,.25,2.01,3.44+c.build.mods.turbo*.45]
 this.voices.forEach((v,i)=>smooth(v.frequency,tones[i]*f,.034))
 smooth(this.engine.gain,(.34+gas*.55+rpm/24000+c.build.mods.exhaust*.037)*vol)
 smooth(this.wind.gain,settings.world*(.054+speed*.013)*(cabin?.48:1))
 smooth(this.rain.gain,settings.world*(w.rain*.16+w.wet*speed*.002)*(cabin?.45:1))
 smooth(this.rubber.gain,(Math.max(c.slip-.23,0)*.34+(c.braking?.023:0)+.32*c.impact)*vol)
 const near=others.slice(1).sort((a,b)=>distance(c,a)-distance(c,b))[0]
 if(near){
 smooth(this.passer.frequency,49+Math.abs(near.speed)*2.6)
 smooth(this.pan.pan,clamp(((near.x-c.x)*Math.cos(c.yaw)-(near.z-c.z)*Math.sin(c.yaw))/8,-1,1))
 smooth(this.traffic.gain,settings.world*.68/(distance(c,near)+2))
 }
 const beat=Math.floor(this.ctx.currentTime*3.5)
 if(beat!==this.beat){
 this.beat=beat
 const note=[55,110,82.41,110,65.41,98,130.81,98,49,73.42,98,146.83,41.2,82.41,98,123.47][beat%16]
 const hz=note*(beat%2?4:1)
 this.cue(hz,beat%2?.17:.44,.49,hz,'triangle',settings.music)
 }
 const count=Math.ceil(countdown)
 if(count!==this.lastCue){this.lastCue=count;if(count>=0)this.cue(count?441:882,.34,.25,count?439:893)}
 }
 dispose(){this.ctx.close().catch(console.warn)}
}
