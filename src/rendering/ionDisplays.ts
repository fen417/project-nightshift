import type { Car } from '../../shared/physics'
import { character, revScale } from '../../shared/vehicle/character'

type Screen = CanvasRenderingContext2D
const red = '#ff233d', white = '#f0f1f5', ash = '#a4acba'
const limit = 7510 * revScale('sport')
const shift = character.sport.motor.shiftRpm

export function ionDials(g: Screen, c: Car, gear: string, speed: number, parked: boolean) {
  const rpm = parked ? 0 : c.rpm
  g.save()
  g.fillStyle = '#08080b'
  g.fillRect(0, 0, 568, 256)
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.lineWidth = 2
  for (const s of [-1,1]) {
    g.strokeStyle = '#6c7078'
    g.beginPath()
    g.moveTo(284+113*s, 26)
    g.lineTo(284+152*s, 48)
    g.lineTo(284+263*s, 48)
    g.lineTo(284+284*s, 76)
    g.moveTo(284+121*s, 205)
    g.lineTo(284+255*s, 205)
    g.stroke()
    if (c.turnSignal?.lit===s) {
      const x = 284+s*139
      g.fillStyle='#55fc9b'
      g.fillRect(x-s*16,19,15*s,12)
      g.beginPath()
      g.moveTo(x,8)
      g.lineTo(x+s*19,25)
      g.lineTo(x,42)
      g.fill()
    }
  }
  g.font='italic 800 63px Arial'
  g.fillStyle=white
  g.fillText(String(speed),102,117,126)
  g.fillStyle=red
  g.fillText(gear,466,117,117)
  g.font='bold 18px Arial'
  g.fillStyle=ash
  g.fillText('km/h',103,163)
  g.fillText(c.gearbox.manual?'MANUAL':'AUTO',466,163)
  g.font='italic 800 17px Arial'
  g.fillStyle=white
  g.fillText('ION',103,223)
  g.fillStyle=red
  g.fillText('Z10',149,223)
  g.fillStyle=c.nitroActive?'#61dcff':ash
  g.fillText('N₂O  '+Math.round(c.nitroCharge*100)+'%',441,223)
  // Horizontal shift light bar, the last red segment is the V10's
  // automatic upshift point. The parked car runs its lamp test.
  for (let i=0;i<12;i++){
    const active=parked || rpm>=shift*(0.5+0.5*i/11)
    g.fillStyle=active?(i>=8?red:white):i>=8?'#581525':'#363942'
    g.fillRect(194+15*i,15,12,10)
  }
  g.translate(284,139)
  const angle=(n:number)=>Math.PI*(0.771+1.458*n/10)
  const arc=(r:number,a:number,b:number,w:number,ink:string)=>{
    g.strokeStyle=ink
    g.lineWidth=w
    g.beginPath()
    g.arc(0,0,r,angle(a),angle(b))
    g.stroke()
  }
  const face=g.createRadialGradient(-12,-12,8,0,0,116)
  face.addColorStop(0,'#fafbfc')
  face.addColorStop(0.77,'#e3e3e4')
  face.addColorStop(1,'#94969f')
  g.fillStyle=face
  g.beginPath()
  g.arc(0,0,107,0,Math.PI*2)
  g.fill()
  arc(110,0,10,2,'#898d96')
  arc(99,limit/1000,10,13,'#e6112a')
  arc(105,0,limit/1000,2,'#323340')
  for(let i=0;i<=50;i++){
    const a=angle(i/5), major=i%5===0
    g.save()
    g.rotate(a)
    g.fillStyle=i*200>=limit?white:'#272938'
    g.fillRect(major?91:97,-(major?1.76:0.75),major?11:5,major?3.52:1.5)
    g.restore()
    if(major) {
      g.fillStyle='#171921'
      g.font='800 20px Arial'
      g.fillText(String(i/5),76*Math.cos(a),76*Math.sin(a))
    }
  }
  g.fillStyle='#282831'
  g.font='bold 14px Arial'
  g.fillText('RPM × 1000',0,56)
  g.fillStyle='#111219'
  g.font='italic 800 23px Arial'
  g.fillText(String(Math.round(rpm)),0,78)
  g.rotate(angle(Math.min(10,rpm/1000)))
  g.fillStyle='#ba1325'
  g.beginPath()
  g.moveTo(-17,-4)
  g.lineTo(103,-1.5)
  g.lineTo(103,1.5)
  g.lineTo(-17,4)
  g.fill()
  g.fillStyle='#13151c'
  g.beginPath()
  g.arc(0,0,10,0,Math.PI*2)
  g.fill()
  g.restore()
}

// Time-based sample ring. Runs only on the Z10's existing 15 Hz dash tick.
// Never join two laps across a menu visit, tow or clock reset.
export class IonMonitor {
  private readonly history = new Float32Array(51)
  private index = 0
  private last = -Infinity
  private serial = -1

  reset() {
    this.last = -Infinity
  }

  private sample(car: Car, time: number) {
    if (this.serial !== car.resetSerial || time < this.last || time-this.last > 1) {
      this.history.fill(car.rpm)
      this.serial=car.resetSerial
      this.index=0
      this.last=time
    }
    while(time-this.last>=0.1) {
      this.history[this.index]=car.rpm
      this.index=(this.index+1)%this.history.length
      this.last+=0.1
    }
  }

  draw(g:Screen,car:Car,time:number,track:string,map?:HTMLCanvasElement) {
    g.save()
    g.translate(569,0)
    g.fillStyle='#0c0d10'
    g.fillRect(0,0,455,256)
    g.fillStyle='#292932'
    g.fillRect(12,44,431,2)
    g.textAlign='left'
    g.textBaseline='middle'
    g.font='italic 900 30px Arial'
    g.fillStyle=white
    g.fillText('ION',16,24)
    g.fillStyle=red
    g.fillText('Z10',76,24)
    g.fillStyle=ash
    g.font='bold 18px Arial'
    g.textAlign='right'
    g.fillText((track||'V10    /    '+car.spec.drive).toUpperCase(),437,24,272)
    const {motor} = character.sport
    // Show the engine torque characteristic when parked. In motion
    // retain the radar alongside the last five seconds of engine speed.
    if (map) {
      this.sample(car,time)
      g.drawImage(map,10,53,184,184)
    } else {
      this.reset()
      const specs=car.spec
      const rows=[['POWER',Math.round(specs.hp)+' hp'],['TORQUE',Math.round(specs.nm)+' Nm'],
        ['MASS',Math.round(specs.kg)+' kg'],['DRIVE',specs.drive]]
      for (let i=0;i<rows.length;i++) {
        const y=76+45*i
        g.fillStyle='#2c2d35'
        g.fillRect(14,y+22,178,1)
        g.fillStyle=red
        g.fillRect(14,y-5,4,10)
        g.textAlign='left'
        g.font='bold 16px Arial'
        g.fillStyle=ash
        g.fillText(rows[i][0],26,y)
        g.fillStyle=white
        g.textAlign='right'
        g.font='bold 19px Arial'
        g.fillText(rows[i][1],192,y,85)
      }
    }
    const left=211, right=440, top=64, bottom=199
    g.fillStyle='#2a2b30'
    for(let i=0;i<=5;i++) {
      g.fillRect(left+(right-left)*i/5,top,1,bottom-top)
      g.fillRect(left,top+(bottom-top)*i/5,right-left,1)
    }
    g.font='bold 15px Arial'
    g.textAlign='center'
    g.fillStyle=ash
    for(let i=0;i<=5;i++)g.fillText(String(map?i-5:i*1.5),left+(right-left)*i/5,bottom+14)
    g.fillStyle=white
    g.fillText(map?Math.round(car.rpm)+' RPM    /    5 s':'Nm    /    RPM × 1000',325,239)
    g.beginPath()
    const n = this.history.length
    let y=0
    for(let i=0;i<n;i++){
      const f=i/(n-1)
      const value=map ? this.history[(this.index+i)%n]/(limit+140)
        : 0.98 - 0.3*((f*limit-motor.peakNmRpm)/motor.width)**2
      y=bottom-(bottom-top)*Math.min(1,Math.max(0,value))
      g.lineTo(left+(right-left)*f,y)
    }
    g.strokeStyle=red
    g.lineWidth=3.5
    g.stroke()
    g.lineTo(right,bottom)
    g.lineTo(left,bottom)
    const fade=g.createLinearGradient(0,top,0,bottom)
    fade.addColorStop(0,'rgba(255,25,43,.5)')
    fade.addColorStop(1,'rgba(255,36,54,.02)')
    g.fillStyle=fade
    g.fill()
    g.fillStyle=red
    g.beginPath()
    g.arc(right,y,4,0,Math.PI*2)
    g.fill()
    g.restore()
  }
}
