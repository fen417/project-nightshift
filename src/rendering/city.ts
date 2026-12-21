import type {Scene} from '@babylonjs/core/scene'
import type {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial'
import {DynamicTexture} from '@babylonjs/core/Materials/Textures/dynamicTexture'
import {Constants} from '@babylonjs/core/Engines/constants'
import {Batch,pt,type Point} from './geometry'
import {crossing,districtAt,ground,offset,random,roads,width,type Pose} from '../../shared/roads'

const ads=['NIGHTSHIFT','港  •  LIORA','→  →  →','←  ←  ←','NOVA   24','T U R B O','H A Z E','APEX  //  09','MIRAI   光','P   PARK','C I R C A','METRO   M','LIORA   FM','SHIFT  OIL','R A D I O','FINISH']
export function cityAtlas(scene:Scene){
 const t=new DynamicTexture('signage',{width:1024,height:1024},scene,true)
 const g=t.getContext() as CanvasRenderingContext2D
 const colors=['#41dfff','#ffc56b','#4ff9d8','#fff','#ff4356','#728aff','#fa5de7']
 ads.forEach((name,i)=>{
 const x=i%2*512,y=Math.floor(i/2)*128
 const col=colors[i%colors.length]
 g.fillStyle='#081129';g.fillRect(x,y,512,128)
 g.fillStyle=col;g.strokeStyle=col;g.lineWidth=6
 if(i===2||i===3||i===15){
 g.fillStyle=i===15?'white':'#23fff3';g.fillRect(x,y,512,128);g.fillStyle='#0a1723'
 }else g.strokeRect(x+7,y+7,498,114)
 g.font='italic 900 '+(i===2||i===3?126:72)+'px Arial, sans-serif'
 g.textBaseline='middle';g.textAlign='center';g.fillText(name,x+256,y+68,475)
 })
 t.update()
 return t
}
export function sign(b:Batch,p:Pose,y:number,w:number,id:number,h=w/4){
 b.quad(pt(p,y-h/2,-w/2),pt(p,y-h/2,w/2),pt(p,y+h/2,w/2),pt(p,y+h/2,-w/2),0xffffff,3,.496,.121,id%2*.5+.002,1-(Math.floor(id/2)+1)*.125+.002)
}
const tints=[0x26cfff,0xff933c,0xa974ff,0x28eed5]
const pick=random(603)
const lampColor=0xffca85
const base=(p:Pose)=>ground(p.x,p.z)
function glow(b:Batch,p:Pose,y:number,w:number,color:number){
 b.quad(pt(p,y-w*.5,-w*.5),pt(p,y-w*.5,w*.5),pt(p,y+w*.5,w*.5),pt(p,y+w*.5,-w*.5),color,4)
}
function tower(b:Batch,p:Pose,w:number,h:number,d:number,near:boolean,tint:number){
 const y=base(p),c=pick()>.5?0x1e334b:0x293758
 const box=(x:number,a:number,z:number,l:number,m:number,n:number,col:number,k=0)=>b.box(pt(p,y+a,x,z),l,m,n,col,k,p.yaw)
 box(0,h*.5-1,0,w,h+2,d,c,1)
 box(0,h,0,w+.4,.75,d+.4,0x1c2341)
 box(0,h+1.6,0,w*.62,3,d*.61,0x1d293f)
 if(h>49){
 box(0,h+6,0,.35,12,.35,0x556376)
 box(0,h+12,0,.65,.78,.65,0xff1335,2)
 if(pick()>.57)box(0,h-.6,0,w+.5,.28,d+.5,tint,2)
 }
 if(!near)return
 for(const signX of [-1,1]){
 box(signX*(w*.5-.35),h/2,0,.83,h,d+.2,0x293145)
 if(pick()>.51)box(signX*(w*.5-.34),h*.55,-d*.5-.12,.16,h*.84,.15,tint,2)
 }
 box(0,3,0,w+.18,6,d+.25,0x223247)
 box(0,5.12,-d/2,w+.48,.54,2.85,0x222939)
 box(0,5.07,-d/2-1.5,w,.105,.14,tint,2)
 for(let x=-w/2+2.3;x<w/2-1.2;x+=4.2){
 box(x,2.5,-d/2-.2,3.86,3.94,.11,pick()>.52?0x0e2236:0x542819,2)
 box(x,2.5,-d/2-.26,.14,4,.13,0x131d26)
 box(x,3.65,-d/2-.26,4,.13,.13,0x131d26)
 }
 sign(b,offset(p,0,-d/2-.42),y+7.4,Math.min(w-1,15),Math.floor(pick()*15))
}
export function buildCity(scene:Scene,city:ShaderMaterial,asphalt:ShaderMaterial,lights:ShaderMaterial,sky:ShaderMaterial){
 const terrain=new Batch(),horizon=new Batch(),floor=new Batch(),far=new Batch()
 horizon.box([0,0,0],2200,2200,2200,0)
 const dome=horizon.mesh('sky',scene,sky)
 dome.infiniteDistance=true
 const near:(ReturnType<Batch['mesh']>)[]=[]
 for(let x=-300;x<900;x+=16)for(let z=-600;z<630;z+=16){
 const f=(a:number,b:number):Point=>[a,ground(a,b)-.66,b]
 terrain.quad(f(x,z),f(x+16,z),f(x+16,z+16),f(x,z+16),0x152339)
 }
 for(let i=0;i<530;i++){
 const p={x:pick()*1080-250,z:pick()*1130-565,yaw:0}
 if(roads.some(r=>r.nearest(p).d<52))continue
 const tall=p.z>30||p.x<150
 tower(far,p,14+pick()*26,11+pick()*(tall?116:31),21+pick()*19,false,tints[i%4])
 }
 terrain.mesh('terrain',scene,city).freezeWorldMatrix()
 far.mesh('skyline',scene,city).freezeWorldMatrix()
 roads.forEach((road,ri)=>{
 const n=Math.ceil(road.length/2)
 for(let i=0;i<n;i++){
 const a=road.length*i/n,b=road.length*(i+1)/n,p=road.at(a)
 const corner=(s:number,x:number):Point=>{const q=road.at(s,x);return pt(q,base(q)+ri*.014)}
 const k=crossing(p)?1:crossing(p,4)?2:0
 floor.quad(corner(a,-width),corner(a,width),corner(b,width),corner(b,-width),0,k,2*width,(b-a)*(ri?1:2144/road.length),-width,a*(ri?1:2144/road.length))
 }
 for(let chunk=0;chunk<road.length;chunk+=128){
 const geo=new Batch(),bloom=new Batch()
 for(let i=chunk;i<Math.min(road.length,chunk+128);i+=4){
 const p=road.at(i),area=ri?1:districtAt(i),tint=tints[area]
 const atJunction=crossing(p,4)
 for(const side of [-1,1]){
 const location=(x:number,y:number,z=0)=>pt(p,base(p)+y,side*x,z)
 if(!atJunction){
 const a=road.at(i,width*side),b=road.at(Math.min(road.length,i+4),width*side)
 const A=(x:number,h:number)=>pt(a,base(a)+h,x*side),B=(x:number,h:number)=>pt(b,base(b)+h,x*side)
 geo.quad(A(0,.12),A(5.7,.12),B(5.7,.12),B(0,.12),0x374155)
 geo.quad(A(-.05,-.24),A(-.05,.14),B(-.05,.14),B(-.05,-.24),0x8d8e9c)
 geo.beam(A(.07,.53),B(.07,.53),.13,0x738397)
 geo.box(A(.13,.32),.16,.69,.16,0x475268)
 if(i%8===0)geo.box(A(-.051,.52),.056,.15,.39,side===1?0xff5533:0xffda66,2,p.yaw)
 }
 if(i%32===0&&!atJunction){
 geo.box(location(11,4.45),.17,9,.17,0x4e6278,0,p.yaw)
 geo.beam(location(11,8.58),location(8.7,9.47),.14,0x536278)
 geo.box(location(8.3,9.46),1.9,.19,.63,0x555d6a,0,p.yaw)
 geo.box(location(8.28,9.33),1.7,.16,.59,0xffe6bd,2,p.yaw)
 glow(bloom,offset(p,side*8.3),base(p)+9.27,10,lampColor)
 }
 if(i%24===0){
 const q=offset(p,side*29)
 q.yaw+=side*Math.PI/2
 if(roads.some(r=>r!==road&&r.nearest(q).d<30))continue
 if(area===2&&i%96<60){
 for(let j=0;j<4;j++){
 const center=offset(p,side*(15+pick()*7),j*5)
 const y=base(center)
 geo.box(pt(center,y+2.4),.45,5,.45,0x24192b)
 for(let h=0;h<4;h++)geo.box(pt(center,y+4+h*1.3),5-h,3,5-h,0x133a32,0,p.yaw+h)
 }
 }else if(area===3){
 for(let j=0;j<4;j++)for(let u=0;u<2;u++){
 const center=offset(q,j*4.5-7,-7)
 const y=base(center)+1.5+u*3.1
 geo.box(pt(center,y),4.4,3,12,pick()>.5?0x964338:0x295581,0,q.yaw)
 for(let a=-2;a<2;a+=.7)geo.box(pt(center,y,a,-6.03),.13,2.8,.12,0x606880,0,q.yaw)
 }
 if(i%72===0){
 geo.box(pt(q,base(q)+13),2,27,2,0xb55c2c)
 geo.box(pt(q,base(q)+26),2,2,44,0xd97825,0,p.yaw)
 geo.box(pt(q,base(q)+27),.6,.6,.6,0xff152a,2)
 }
 }else tower(geo,q,19+pick()*4,area===0?32+pick()*83:12+pick()*25,24,true,tint)
 }
 const curve=angleDifference(road.at(i+14).yaw,p.yaw)
 if(!atJunction&&i%12===0&&Math.abs(curve)>.112&&side*curve<0){
 const q=offset(p,side*10.88);q.yaw+=side*.5
 geo.box(location(10.88,1.6),.1,2.5,.1,0x567684)
 sign(geo,q,base(p)+2.18,3.85,curve>0?2:3,1.59)
 }
 }
 if(!ri&&i>=700&&i<=828){
 geo.box(pt(p,base(p)+7.55),32,.92,5.4,0x202338,0,p.yaw)
 for(const direction of [-1,1]){
 geo.box(pt(p,base(p)+4,direction*11.4),1.5,8,5,0x2b3348,0,p.yaw)
 if(i%8===0)geo.box(pt(p,base(p)+7,direction*6),4,.14,.59,0xffaa51,2,p.yaw)
 }}
 if(!ri&&[48,352,976,1424,1952].includes(i)){
 for(const side of [-1,1])geo.box(pt(p,base(p)+4,side*13),2.35,8,8.2,0x3b4259,0,p.yaw)
 geo.box(pt(p,base(p)+8.68),105,1.76,11,0x323447,0,p.yaw)
 geo.box(pt(p,base(p)+9.6),104,.29,11.3,tint,2,p.yaw)
 sign(geo,offset(p,0,-5.55),base(p)+8.1,13,(i===48?0:7))
 }
 }
 if(geo.idx.length)near.push(geo.mesh('block',scene,city))
 if(bloom.idx.length)near.push(bloom.mesh('halos',scene,lights))
 }
 })
 floor.mesh('tarmac',scene,asphalt).freezeWorldMatrix()
 near.forEach(m=>m.freezeWorldMatrix())
 return (p:Pose,range:number)=>{for(const m of near){const q=m.getBoundingInfo().boundingSphere.centerWorld
 m.setEnabled((q.x-p.x)**2+(q.z-p.z)**2<range*range)}}
}
function angleDifference(a:number,b:number){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
export function addLights(mat:ShaderMaterial){
 mat.alphaMode=Constants.ALPHA_ADD
 mat.disableDepthWrite=true
}


