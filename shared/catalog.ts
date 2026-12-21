export interface Model {
 name:string; shape:'coupe'|'fastback'|'hatch'|'gt'|'sedan'|'sport'|'suv'; paint:string; price:number; rep:number
 kg:number; hp:number; nm:number; max:number; drive:'RWD'|'FWD'|'AWD'; grip:number; brake:number; spring:number; drag:number; gears:number[]; cylinders:number
}
export const models:Model[]=[
 {name:'Sora R',shape:'coupe',paint:'#d7e5ef',price:0,rep:0,kg:1280,hp:265,nm:325,max:235,drive:'RWD',grip:1.15,brake:12,spring:33,drag:.44,gears:[3.6,2.3,1.65,1.26,1,.83],cylinders:6},
 {name:'Pico S',shape:'hatch',paint:'#34d6ca',price:5700,rep:0,kg:1050,hp:228,nm:269,max:211,drive:'FWD',grip:1.21,brake:12.2,spring:28,drag:.42,gears:[3.72,2.44,1.72,1.28,.99],cylinders:4},
 {name:'Kestrel V8',shape:'fastback',paint:'#ff6126',price:12300,rep:160,kg:1640,hp:398,nm:531,max:262,drive:'RWD',grip:1.09,brake:11.8,spring:40,drag:.51,gears:[3.25,2.08,1.45,1.12,.91,.74],cylinders:8},
 {name:'Oria LX',shape:'sedan',paint:'#8fa3ff',price:16100,rep:240,kg:1580,hp:354,nm:434,max:251,drive:'AWD',grip:1.2,brake:12.9,spring:35,drag:.41,gears:[3.9,2.51,1.79,1.36,1.05,.86,.72],cylinders:6},
 {name:'Terra X',shape:'suv',paint:'#f1b44f',price:17400,rep:320,kg:1980,hp:448,nm:591,max:228,drive:'AWD',grip:1.11,brake:11.6,spring:41,drag:.68,gears:[3.92,2.35,1.62,1.21,.96,.79],cylinders:8},
 {name:'Velis GT',shape:'gt',paint:'#a571ff',price:24600,rep:440,kg:1380,hp:416,nm:496,max:275,drive:'RWD',grip:1.28,brake:14.1,spring:39,drag:.39,gears:[3.54,2.17,1.62,1.28,.97,.79],cylinders:8},
 {name:'Ion Z10',shape:'sport',paint:'#f42449',price:37000,rep:620,kg:1420,hp:590,nm:670,max:313,drive:'AWD',grip:1.32,brake:15.2,spring:44,drag:.36,gears:[3.33,2.15,1.54,1.2,.98,.78,.66],cylinders:10}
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

