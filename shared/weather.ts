export const weatherNames=['Ясно','Облачно','Дождь','Ливень','Туман','Смена погоды']
const conditions=[[0,0,0,.06],[.16,0,.11,.78],[.87,.52,.14,.61],[1,1,.42,.86],[.55,.06,1,.72]]
export class Weather {
 wet:number; rain:number; fog:number; cloud:number
 constructor(public mode=5){
 ;[this.wet,this.rain,this.fog,this.cloud]=conditions[mode===5?2:mode]
 }
 update(t:number,dt:number){
 const [w,r,f,c]=conditions[this.mode===5?[2,1,0,4,3][Math.floor(t/42)%5]:this.mode]
 const a=1-Math.exp(-dt*.21)
 this.wet+=(w-this.wet)*a*.41;this.rain+=(r-this.rain)*a;this.fog+=(f-this.fog)*a;this.cloud+=(c-this.cloud)*a
 }
}
