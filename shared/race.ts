import type {Car,Input} from './physics'
import {angle,clamp,mod,ring,width} from './roads'
export const kinds={sprint:'Спринт',circuit:'Кольцо',time:'На время',drift:'Дрифт',checkpoint:'Контрольные точки',knockout:'Выбывание',trap:'Радары',highway:'Шоссе',duel:'Дуэль'}
export type Kind=keyof typeof kinds
export interface Event {title:string;kind:Kind;start:number;length:number;target:number;reward:number;area:number}
export const events:Event[]=[{title:'Первая смена',kind:'sprint',start:0,length:770,target:0,reward:3800,area:0},
 {title:'Нулевой меридиан',kind:'time',start:174,length:935,target:56,reward:3900,area:0},
 {title:'Пульс города',kind:'trap',start:14,length:664,target:73,reward:4200,area:0},
 {title:'Пятый тоннель',kind:'checkpoint',start:531,length:915,target:13,reward:4700,area:1},
 {title:'Вне эфира',kind:'circuit',start:677,length:ring.length,target:0,reward:6600,area:1},
 {title:'Скольжение',kind:'drift',start:845,length:679,target:380,reward:5500,area:1},
 {title:'На один вдох',kind:'highway',start:1084,length:1340,target:92,reward:6800,area:2},
 {title:'Глухая зона',kind:'knockout',start:1214,length:ring.length,target:0,reward:7400,area:2},
 {title:'Точка росы',kind:'time',start:1390,length:1100,target:49,reward:6300,area:2},
 {title:'Красный причал',kind:'sprint',start:1660,length:1240,target:0,reward:8200,area:3},
 {title:'Последний паром',kind:'trap',start:1810,length:1000,target:96,reward:7600,area:3},
 {title:'До рассвета',kind:'duel',start:2010,length:ring.length*2,target:0,reward:15800,area:3}]
export const districts=[
 {name:'Сити',rival:'Мика',car:1,bio:'Диспетчер ночной доставки. Любит поздно тормозить.',message:'Держись бирюзовых ворот. Выиграй два заезда в Сити, и я открою частоту Северной линии.'},
 {name:'Северная линия',rival:'Ян',car:2,bio:'Механик подземки. Проходит дуги в заносе.',message:'Кто-то глушит наш канал. Забери два сигнала на линии, пока передатчик ещё слышно.'},
 {name:'Сосновый кряж',rival:'Ида',car:5,bio:'Бывшая раллистка. Входит в поворот по внешней.',message:'Сигнал идёт от доков. На кряже туман, заходи шире. Две победы дадут код от портовой сети.'},
 {name:'Порт Оникс',rival:'Вега',car:6,bio:'Основатель лиги. Атакует на выходе из поворота.',message:'Город заговорит снова, если заберёшь оба заезда у порта. Потом мы с тобой. Два круга без остановки.'}
]
export function goal(e:Event){
 switch(e.kind){
 case 'drift':return 'Набери '+e.target+' очков в заносах и финишируй. На скорости коротко зажми ручник в повороте.'
 case 'checkpoint':return 'На старте '+e.target+' с. Каждые ворота дают ещё 3,35 с. Успей до нуля.'
 case 'trap':return 'Средняя скорость на воротах должна быть не ниже '+e.target+' км/ч.'
 case 'time':return 'Пройди все ворота за '+e.target+' с.'
 case 'knockout':return 'Каждые 21 с выбывает последний. Продержись до конца и финишируй.'
 case 'circuit':return 'Обойди трёх соперников за полный круг по Лиоре.'
 case 'duel':return 'Обойди Вегу за два круга. Победа вернёт эфир Лиоре.'
 case 'highway':return 'Финишируй первым со средней скоростью от '+e.target+' км/ч за всю дистанцию.'
 default:return 'Пройди все ворота и финишируй первым.'
 }
}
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
 if(this.done&&e.kind==='highway'&&e.length/this.time*3.6<e.target)this.failed=true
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

