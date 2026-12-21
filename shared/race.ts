import type {Car,Input} from './physics'
import {angle,clamp,mod,ring,width} from './roads'
export const kinds={sprint:'Спринт',circuit:'Кольцо',time:'На время',drift:'Дрифт',checkpoint:'Контрольные точки',knockout:'Выбывание',trap:'Радары',highway:'Шоссе',duel:'Дуэль'}
export type Kind=keyof typeof kinds
export interface Event {title:string;kind:Kind;start:number;length:number;target:number;reward:number;area:number}
export const events:Event[]=[{title:'Первая смена',kind:'sprint',start:0,length:770,target:0,reward:3800,area:0}]
export class Run {
 time=0;gate=0;progress=0;score=0;done=false;failed=false;limit:number
 gates:number[];last=0;stall=0;position=1
 constructor(public event:Event){
 const n=Math.ceil(event.length/82)
 this.gates=Array.from({length:n},(_,i)=>event.length*(i+1)/n)
 this.limit=event.target
 }
 get next(){return this.gates[this.gate]??this.event.length}
 get respawn(){return ring.at(this.event.start+Math.max(0,this.last-3))}
 tick(car:Car,dt:number){
 if(this.done)return
 this.time+=dt
 const e=this.event,nearest=ring.nearest(car)
 const local=this.last+mod(nearest.s-e.start-this.last+ring.length/2,ring.length)-ring.length/2
 const forward=Math.cos(car.yaw-ring.at(nearest.s).yaw)*car.speed
 if(nearest.d<width+1){
 this.progress=clamp(local,this.last-20,this.next)
 if(e.kind==='drift'&&forward>6&&Math.abs(car.lateral)>2.3&&local>this.last-2)this.score+=Math.abs(car.lateral)*forward*dt*2
 if(local>=this.next&&local<this.next+6&&forward>0){
 this.last=this.next;this.gate++
 if(e.kind==='trap')this.score+=Math.max(0,car.speed*3.6)/this.gates.length
 if(e.kind==='checkpoint')this.limit+=3.35
 if(this.gate>=this.gates.length)this.done=true
 }
 }
 if(this.done&&['trap','drift'].includes(e.kind)&&this.score<e.target)this.failed=true
 if(['time','checkpoint'].includes(e.kind)&&this.time>this.limit)this.done=this.failed=true
 this.stall=forward<2?this.stall+dt:0
 }
}
export function autopilot(car:Car,run:Run,index:number,pace=1):Input{
 const road=ring.nearest(car),s=road.s,v=Math.abs(car.speed)
 const lane=[-3.7,2.8,-.6,1][index]??0
 const aim=ring.at(s+clamp(6+v*.42,7,25),lane)
 const error=angle(Math.atan2(aim.x-car.x,aim.z-car.z)-car.yaw)
 const steer=clamp((error-car.lateral/Math.max(10,v)*.22)*(.9+.00165*v*v),-1,1)
 let target=clamp(34+index*1.25+run.event.area*3,30,car.spec.max/3.6)*pace
 for(let i=0;i<7;i++){
 const at=s+i*13
 const curve=Math.abs(angle(ring.at(at+20).yaw-ring.at(at).yaw))/20
 target=Math.min(target,Math.sqrt(6.8*car.spec.grip/Math.max(.001,curve)+i*13*12)*Math.min(1,pace))
 }
 if(road.d>7)target*=.66
 return {gas:clamp((target-v)*.42)*Math.min(1,pace*.8),brake:clamp((v-target)*.28),hand:false,steer}
}

