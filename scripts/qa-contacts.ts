import R from '#rapier'
import { Car, idle, worldForCity } from '../shared/physics'
import { stock } from '../shared/catalog'
import { angle, ground, offset, roads, type Pose } from '../shared/roads'
import { edge } from '../shared/curbs'
import { writeFileSync } from 'node:fs'
await R.init()
const world = worldForCity()
const grade = (p: Pose) => {
  const h=(d:number)=>{const a=offset(p,0,d);return ground(a.x,a.z)}
  return h(.5)-h(-.5)
}
const tick=(cars:Car[], input=idle)=>{
  for(const c of cars)c.before(input,0)
  world.step()
  for(const c of cars)c.after()
}
function launch(c:Car,kmh:number) {
  const v=kmh/3.6
  c.speed=v
  c.body.setLinvel({x:Math.sin(c.yaw)*v,y:v*grade(c),z:Math.cos(c.yaw)*v},true)
  c.tires.forEach(t=>t.speed=v)
  c.build.wear.fill(0)
}
function clear(cars:Car[]){for(const c of cars)world.removeRigidBody(c.body)}
function slope(road:number,s:number,dir:number,kmh:number,type:string) {
 const p=roads[road].at(s,-3.2)
 if(dir<0)p.yaw+=Math.PI
 const a=new Car(world,stock(6),offset(p,0,-7)),b=new Car(world,stock(type==='civil'?4:6),{...offset(p,0,7),yaw:p.yaw+Math.PI})
 const cars=type==='single'?[a]:[a,b]
 if(type==='single')clear([b])
 for(let i=0;i<70;i++)tick(cars)
 launch(a,kmh)
 const kin=type==='civil'
 if(kin)b.body.setBodyType(R.RigidBodyType.KinematicPositionBased,true)
 if(type!=='single')launch(b,kin?40:kmh)
 let lift=0,min=100,hit=0,spin=0
 const start={x:b.x,z:b.z,yaw:b.yaw}
 for(let i=0;i<65;i++){
  if(kin){
    const q=offset(start,0,(i+1)*.01*40/3.6)
    b.body.setNextKinematicTranslation({x:q.x,y:ground(q.x,q.z)+.59+road*.0025,z:q.z})
  }
  tick(kin?[a]:cars)
  if(kin)b.acceptSupport()
  lift=Math.max(lift,a.y-ground(a.x,a.z))
  min=Math.min(min,(b.x-a.x)*Math.sin(p.yaw)+(b.z-a.z)*Math.cos(p.yaw))
  hit=Math.max(hit,a.collision)
  spin=Math.max(spin,Math.abs(a.body.angvel().y))
 }
 clear(cars)
 return {road,s,dir,kmh,type,grade:grade(p),lift,min,hit,spin,wear:a.build.wear}
}
const slopes=[]
for(const [r,s] of [[18,610],[16,43],[52,1033],[17,552],[18,490],[18,521],[16,2500]])
 for(const dir of [1,-1])for(const v of [100,200,300]){
   const single=slope(r,s,dir,v,'single')
   for(const type of ['dynamic','civil']){
    const test=slope(r,s,dir,v,type)
    slopes.push({...test,control:single.lift,extra:test.lift-single.lift})
   }
 }
const phases=[]
for(const kmh of [100,150,200,300])for(let i=0;i<40;i++){
 const p=roads[16].at(2500),a=new Car(world,stock(0),offset(p,0,-10-i/40*kmh/180)),b=new Car(world,stock(0),{...p,yaw:p.yaw+Math.PI})
 const cars=[a,b]
 for(let t=0;t<5;t++)tick(cars)
 for(const c of cars)launch(c,kmh)
 let depth=0,hit=0,spin=0,count=0
 for(let t=0;t<30;t++){
  tick(cars)
  const q=a.body.collider(0).contactCollider(b.body.collider(0),0)
  if(q)depth=Math.max(depth,-q.distance)
  if(a.collision)count++
  hit=Math.max(hit,a.collision)
  spin=Math.max(spin,Math.abs(a.body.angvel().y))
 }
 phases.push({kmh,i,depth,hit,spin,count})
 clear(cars)
}
const walls=[]
for(const model of [0,5,7])for(const kmh of [110,220,330])for(const deg of [5,10,15,30,45,60,90]){
 const p=roads[16].at(2500,edge(16,2500,1)-3.7),a=new Car(world,stock(model),{...p,yaw:p.yaw+deg*Math.PI/180})
 launch(a,kmh)
 let hit=0,spin=0,outer=-100,count=0
 let tangent:number|null=null
 for(let t=0;t<160;t++){
   tick([a])
   const pt=roads[16].nearest(a)
   outer=Math.max(outer,pt.lane-edge(16,pt.s,1))
   spin=Math.max(spin,Math.abs(a.body.angvel().y))
   if(a.collision)count++
   if(a.collision>hit){
    hit=a.collision
    const v=a.body.linvel()
    tangent = deg===90 ? null : (Math.sin(p.yaw)*v.x+Math.cos(p.yaw)*v.z)*3.6/(kmh*Math.cos(deg*Math.PI/180))
   }
 }
 walls.push({model,kmh,deg,hit,spin,tangent,outer,count,wear:a.build.wear,turn:angle(a.yaw-p.yaw)})
 clear([a])
}
world.free()
writeFileSync(process.argv[2]||'contacts.json',JSON.stringify({slopes,phases,walls},(_,v)=>typeof v==='number'?+v.toFixed(5):v,2))
console.table(slopes.filter(c=>c.road===18&&c.s===610))
console.table([100,150,200,300].map(kmh=>{const t=phases.filter(p=>p.kmh===kmh);return {kmh,depth:Math.max(...t.map(x=>x.depth)),spin:Math.max(...t.map(x=>x.spin)),count:Math.max(...t.map(x=>x.count)),miss:t.filter(x=>!x.hit).length}}))
console.table(walls.filter(w=>w.kmh===330&&w.model===5))
