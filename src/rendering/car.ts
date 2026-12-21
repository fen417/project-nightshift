import type {Scene} from '@babylonjs/core/scene'
import {TransformNode} from '@babylonjs/core/Meshes/transformNode'
import {Vector4} from '@babylonjs/core/Maths/math.vector'
import type {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial'
import {Batch,RGB,type Point} from './geometry'
import type {Car} from '../../shared/physics'
import {wheelSites} from '../../shared/physics'
import {models,type Build} from '../../shared/catalog'
import {clamp} from '../../shared/roads'
import {sign} from './city'
const black=0x080c15,metal=0x566173,red=0xff0919,ice=0xb4eaff
function wheel(b:Build,side:number){
 const m=new Batch(),rim=[0xb2b6c7,0xffb465,0x3b4053][b.rims]
 const v=(x:number,r:number,a:number):Point=>[side*x,r*Math.sin(a),r*Math.cos(a)]
 const tire=.132+b.mods.tires*.006
 const ring=(r:number,h:number,t:number,k:number,c:number,mode:number)=>{
 for(let i=0;i<32;i++){
 const a=i*Math.PI/16,d=a+Math.PI/16
 m.quad(v(h,r,a),v(h,r,d),v(k,t,d),v(k,t,a),c,mode)
 }}
 ring(.34,-tire,.34,tire,0x0c0f16,0);ring(.34,tire,.317,tire+.02,0x171a23,0);ring(.317,tire+.02,.265,tire+.02,0x10121b,0)
 ring(.265,tire+.02,.25,tire+.024,rim,8);ring(.25,tire+.024,.25,.078,black,0);ring(.25,.079,0,.079,0x2a3038,0)
 ring(.19,.09,0,.09,0x4d535a,0);ring(.067,.17,0,.17,metal,8)
 const count=[6,9,5][b.rims]
 for(let i=0;i<count;i++)for(const s of [-1,1]){
 const a=i*2*Math.PI/count
 m.quad(v(.156,.04,a),v(.154,.04,a+s*.36),v(tire+.024,.25,a+s*.21),v(tire+.024,.25,a+s*.11),rim,b.rims===0?8:1)
 }
 return m
}
function shell(b:Build){
 const body=new Batch(),glass=new Batch(),inside=new Batch(),labels=new Batch(),wheelIn=new Batch()
 const paint=RGB(b.paint),accent=RGB(b.accent)
 const shape=models[b.id].shape,hatch=shape==='hatch'||shape==='suv',muscle=shape==='fastback',supercar=shape==='sport',sedan=shape==='sedan'
 const roof=shape==='gt'?1.22:shape==='suv'?1.68:supercar?1.19:hatch?1.53:sedan?1.46:muscle?1.32:1.295
 const back=shape==='gt'?-1.11:hatch?-1.69:sedan?-1.21:muscle?-1.36:-.86
 const rear=hatch?-2.02:-2.265
 const rows=[rear,rear+.09,-1.95,-1.78,-1.64,-1.49,-1.34,-1.19,-1.04,-.9,-.72,-.18,.55,.9,1.04,1.19,1.34,1.49,1.64,1.78,1.98,2.17,2.25].sort((a,b)=>a-b)
 const rim=(z:number)=>Math.abs(Math.abs(z)-1.34)
 const section=(z:number,s:number):Point[]=>{
 const d=rim(z),arch=d<.42?.33+Math.sqrt(.42**2-d*d):.185
 const w=.945+.056*clamp(1-d*1.56)-clamp(Math.abs(z)-1.97)*.38+(b.body?.035:0)
 const h=(shape==='suv'?1.025:muscle?.946:supercar?.822:.907)-clamp(z-.59)*.044-clamp(z-1.85)*.29-clamp(-z-2.12)*.17
 const sc=h-arch
 return [[s*(w-.035),arch,z],[s*w,arch+sc*.21,z],[s*(w-.015),arch+sc*.65,z],[s*(w-.038),h-.058,z],[s*(w-.125),h-.008,z],[s*(w-.24),h+.012,z],[0,h+.017,z]]
 }
 for(const s of [-1,1]){
 for(let i=1;i<rows.length;i++){
 const a=section(rows[i-1],s),c=section(rows[i],s)
 for(let j=0;j<a.length-1;j++)if(j<4||rows[i]<=-1.64||rows[i]>.9)body.quad(a[j],c[j],c[j+1],a[j+1],j>=4&&rows[i]>.87&&b.hood?accent:paint,1)
 if(rim(rows[i])<.46||rim(rows[i-1])<.46)body.beam(a[0],c[0],b.body?.037:.017,b.body?accent:paint,1)
 }
 body.box([s*.916,.191,0],.116,b.body?.15:.067,1.81,b.body?accent:black)
 body.box([s*.948,.797,-.6],.033,.036,.186,black)
 body.beam([s*.82,.926,.57],[s*1.035,.978,.62],.036,black)
 body.box([s*1.027,.988,.597],.18,.105,.163,accent,1)
 body.box([s*1.031,.99,.512],.15,.076,.011,metal,8)
 const a:Point=[s*.849,.901,-1.68],c:Point=[s*.82,.874,.98],d:Point=[s*.654,roof-.043,.258],e:Point=[s*.675,roof-.035,back]
 const q:Point=[s*.816,.907,back-.14]
 glass.quad(hatch?q:a,c,d,e,b.tint===2?0x02050c:b.tint?0x071223:0x234058,2)
 body.beam(a,c,.022,black)
 body.beam(c,d,.04,paint,1);body.beam(d,e,.046,paint,1);body.beam(e,q,hatch?.067:.093,paint,1)
 body.quad(a,q,e,[s*.54,.943,-1.74],paint,1)
 if(hatch)body.quad(q,[s*.82,.91,-1.92],[s*.62,roof-.094,back-.13],e,paint,1)
 if(b.vinyl)for(let j=0;j<3;j++){
 const z=-.76+j*.26,x=s*.964
 body.quad([x,.34,z],[x,.34,z+.17],[x,.77,z+.57],[x,.77,z+.4],accent,b.vinyl===2?3:1)
 }
 body.quad([s*.992,.28,-.85],[s*.992,.28,.87],[s*.992,.82,.87],[s*.992,.82,-.85],black,s<0?11:12)
 body.box([s*.609,.584,2.23],.53,.154,.06,black)
 body.box([s*.615,.608,2.267],.48,.039,.03,ice,3)
 body.box([s*.805,.555,2.267],.058,.124,.034,0xffffff,3)
 body.box([s*.686,.335,2.242],.285,.194,.054,black)
 body.box([s*.707,.444,rear-.02],.25,.04,.028,red,4)
 body.box([s*.46,.631,rear-.049],.095,.053,.012,0xf3f7fe,5)
 body.box([s*.855,.672,rear-.049],.085,.069,.015,0xff7711,s===-1?6:7)
 for(let i=0;i<(muscle?2:3);i++){
 const x=s*(.47+i*(muscle?.19:.105)),z=rear-.056
 body.quad([x,.66,z],[x+s*.066,.66,z],[x+s*.189,.786,z],[x+s*.105,.786,z],red,4)
 }
 for(let i=0;i<16;i++){
 const f=(j:number,r:number,z:number):Point=>[s*.687+Math.sin(j*Math.PI/8)*r,.24+Math.cos(j*Math.PI/8)*r,z]
 body.quad(f(i,.094,rear-.081),f(i+1,.094,rear-.081),f(i+1,.074,rear-.082),f(i,.074,rear-.082),0xafafb5,8)
 body.quad(f(i,.074,rear-.078),f(i+1,.074,rear-.078),f(i,0,rear-.078),f(i,0,rear-.078),black)
 }
 if(b.wing){
 const y=b.wing===1?1.115:1.228
 body.beam([s*.52,.918,rear+.3],[s*.52,y,rear+.154],.048,black)
 body.box([s*.497,y,rear+.125],1.012,.038,.24,b.wing===1?black:accent,1)
 body.box([s*.987,y,rear+.13],.031,.139,.325,accent,1)
 }
 inside.box([s*.42,.766,-.54],.55,.58,.181,0x202535)
 inside.box([s*.42,1.089,-.54],.31,.268,.159,0x161c27)
 inside.box([s*.863,.59,0],.117,.54,1.73,0x111825)
 inside.box([s*.797,.751,.181],.03,.032,.85,accent,1)
 }
 const arch=(z:number,y:number,r:number,t:number,w:number,u:number,m:Batch,k:number,col:number)=>{
 m.quad([-w,y,z],[w,y,z],[u,t,r],[-u,t,r],col,k)}
 arch(.26,roof-.02,back,roof-.013,.674,.686,body,1,paint)
 arch(.99,.877,.258,roof-.028,.824,.657,glass,2,0x081223)
 arch(hatch?-1.94:-1.71,.914,back,roof-.019,.793,.693,glass,2,b.tint===2?0x02050c:0x091526)
 body.box([0,.55,rear+.037],1.703,.598,.084,paint,1)
 body.box([0,.689,rear-.017],1.791,.207,.06,black)
 body.box([0,.696,rear-.051],1.572,.031,.01,red,4)
 body.box([0,.45,rear-.016],.691,.251,.063,black)
 body.box([0,.23,rear+.104],1.79,.208,.317,black)
 body.box([0,.525,2.166],1.708,.508,.14,paint,1)
 body.box([0,.395,2.242],.917,.298,.042,black)
 body.box([0,.18,2.162],1.82,b.body?.126:.065,b.body?.49:.328,b.body?accent:black)
 body.box([0,.156,rear+.12],1.851,.066,.39,b.body?accent:black)
 for(let i=-2;i<=2;i++)body.box([i*.193,.187,rear+.013],.035,.18,.289,black)
 for(const z of [rear-.087,2.29])body.quad([-.86,.22,z],[.86,.22,z],[.86,.69,z],[-.86,.69,z],black,z>0?9:10)
 sign(labels,{x:0,z:rear-.057,yaw:0},.453,.514,0,.141)
 if(b.hood===2)for(const s of [-1,1])for(let i=0;i<4;i++)body.box([s*.421,.909-i*.008,1.19+i*.115],.32,.03,.059,black)
 inside.box([0,.69,.745],1.666,.384,.62,0x141b27)
 inside.box([0,.859,.541],1.557,.027,.093,0x46566c)
 inside.box([-.406,.837,.398],.503,.195,.076,black)
 inside.box([.041,.786,.403],.269,.176,.051,0x0f3448,3)
 for(let i=0;i<9;i++)inside.box([-.583+i*.044,.852,.357],.031,.047,.009,i<7?0x42e0ed:red,3)
 inside.box([0,.41,.12],.244,.393,.826,black)
 for(let i=0;i<32;i++){
 const f=(j:number):Point=>[Math.cos(j*Math.PI/16)*.183,Math.sin(j*Math.PI/16)*.183,0]
 wheelIn.beam(f(i),f(i+1),.023,i===8?red:0x12131b,i===8?3:0)
 }
 wheelIn.box([0,0,0],.29,.053,.04,metal);wheelIn.box([0,-.038,0],.108,.132,.063,black)
 return {body,glass,inside,labels,wheelIn}
}
export class CarView {
 root:TransformNode;frame:TransformNode;glass;inside;steer;wheels;mat;detail;low
 constructor(scene:Scene,b:Build,mat:ShaderMaterial,signs:ShaderMaterial,hero:boolean){
 this.root=new TransformNode('car',scene)
 this.frame=new TransformNode('sprung mass',scene);this.frame.parent=this.root
 this.detail=new TransformNode('details',scene);this.detail.parent=this.frame
 this.mat=mat
 const m=shell(b)
 const body=m.body.mesh('panels',scene,mat);body.parent=this.detail
 this.glass=m.glass.mesh('windows',scene,mat);this.glass.parent=this.detail
 this.inside=m.inside.mesh('dash',scene,mat);this.inside.parent=this.detail
 const plate=m.labels.mesh('plate',scene,signs);plate.parent=this.detail
 this.steer=m.wheelIn.mesh('steering',scene,mat);this.steer.parent=this.detail
 this.steer.position.set(-.405,.736,.275)
 this.inside.setEnabled(hero);this.steer.setEnabled(hero)
 this.wheels=wheelSites.map(([x,z])=>{const tire=wheel(b,Math.sign(x)).mesh('rim',scene,mat);tire.parent=this.root;tire.position.set(x,.34,z);return tire})
 const proxy=new Batch()
 proxy.box([0,.57,0],1.89,.76,4.32,RGB(b.paint),1);proxy.box([0,1,0],1.46,.56,2.23,black,2)
 for(const s of [-1,1]){proxy.box([s*.66,.66,-2.17],.51,.161,.059,red,4);proxy.box([s*.66,.671,2.17],.51,.138,.059,ice,3)}
 this.low=proxy.mesh('distant car',scene,mat);this.low.parent=this.frame
 }
 update(c:Car,interior:boolean,t:number,d:number){
 this.root.position.set(c.x,c.y,c.z);this.root.rotation.y=c.yaw
 this.frame.rotation.set(c.pitch,0,c.roll);this.frame.position.y=-c.build.height*.027
 const detailed=d<63
 this.detail.setEnabled(detailed);this.low.setEnabled(!detailed)
 this.glass.setEnabled(!interior)
 this.wheels.forEach((w,i)=>{w.setEnabled(detailed);w.position.y=.34+c.wheels[i];w.rotation.set(c.spin,i<2?c.steering:0,0)})
 this.steer.rotation.z=-c.steering*2.8
 const blink=Math.sin(t*9)>0
 this.mat.setVector4('signals',new Vector4(+c.braking,+(c.gear<0),+(blink&&c.steering<-.16),+(blink&&c.steering>.16)))
 this.mat.setVector4('damage',new Vector4(...c.build.wear))
 }
 dispose(){this.root.dispose();this.mat.dispose()}
}
