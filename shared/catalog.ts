export interface Model {
 name:string; shape:'coupe'|'fastback'|'hatch'|'gt'|'sedan'|'sport'|'suv'; paint:string; price:number; rep:number
 kg:number; hp:number; nm:number; max:number; drive:'RWD'|'FWD'|'AWD'; grip:number; brake:number; spring:number; drag:number; gears:number[]; cylinders:number
}
export const models:Model[]=[
 {name:'Sora R',shape:'coupe',paint:'#d7e5ef',price:0,rep:0,kg:1280,hp:265,nm:325,max:235,drive:'RWD',grip:1.15,brake:12,spring:33,drag:.44,gears:[3.6,2.3,1.65,1.26,1,.83],cylinders:6}
]
export const parts={engine:'Мотор',turbo:'Турбина',intake:'Впуск',exhaust:'Выпуск',gearbox:'Коробка',springs:'Подвеска',tires:'Шины',brakes:'Тормоза',diff:'Дифференциал',weight:'Облегчение'}
export type Upgrade=keyof typeof parts
export type Wear=[number,number,number,number]
export interface Build{ id:number; paint:string; accent:string; wing:number; rims:number; hood:number; body:number; vinyl:number; neon:number; tint:number; height:number; ratio:number; mods:Record<Upgrade,number>; wear:Wear }
export function stock(id=0):Build{return {id,paint:models[id].paint,accent:'#162139',wing:id===0?1:0,rims:0,hood:0,body:0,vinyl:0,neon:0,tint:1,height:0,ratio:1,mods:Object.fromEntries(Object.keys(parts).map(k=>[k,0])) as Build['mods'],wear:[0,0,0,0]}}
export function tune(b:Build):Model{
 const m=models[b.id],u=b.mods,power=1+.07*u.engine+.085*u.turbo+.022*u.intake+.026*u.exhaust
 return {...m,kg:m.kg*(1-.042*u.weight),hp:Math.round(m.hp*power),nm:m.nm*power,max:m.max*(1+.34*(power-1)+.025*u.gearbox)/b.ratio,gears:m.gears.map(g=>g*b.ratio),grip:m.grip+.065*u.tires+.016*u.diff,brake:m.brake+1.8*u.brakes,spring:m.spring+3*u.springs}
}

