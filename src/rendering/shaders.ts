import { boothLight } from './boothLight'
export const vert = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection,viewProjection;
#ifdef INSTANCES
attribute vec4 world0,world1,world2,world3;
#endif
#ifdef VEHICLE
uniform vec4 damage;
varying vec3 localPoint;
#endif
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
void main(){
 vec3 p=position;
#ifdef VEHICLE
 localPoint=p;
 if(color.a<15.5||color.a>20.5){
  float end=smoothstep(1.86,2.24,abs(p.z));
  float dent=mix(damage.y,damage.x,step(0.,p.z));
  p.z-=sign(p.z)*.075*end*dent*max(0.,1.-abs(p.y-.44)*2.);
  p.x-=sign(p.x)*.047*smoothstep(.75,.95,abs(p.x))*(1.-smoothstep(.3,1.,abs(p.z)))*mix(damage.z,damage.w,step(0.,p.x));
 }
#endif
#ifdef INSTANCES
 mat4 instance=mat4(world0,world1,world2,world3);
 P=(instance*vec4(p,1.)).xyz;
 clip=gl_Position=viewProjection*vec4(P,1.);
#else
 P=(world*vec4(p,1.)).xyz;
 clip=gl_Position=worldViewProjection*vec4(p,1.);
#endif
 N=mat3(world)*normal;
 C=color;U=uv;

}`
export const lib = `
precision highp float;
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
uniform vec3 eye;
uniform vec4 climate,driver;
uniform float time;
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
vec3 mist(vec3 base,float d){
 vec3 haze=mix(vec3(.061,.117,.204),vec3(.19,.28,.36),climate.z);
 return mix(base,haze,1.-exp(-max(0.,d-16.)*(.0033+climate.z*.012)));
}
vec2 local(vec4 pose,vec3 p){
 vec2 delta=p.xz-pose.xy;
 return vec2(dot(delta,vec2(pose.w,-pose.z)),dot(delta,pose.zw));
}
float head(vec2 p){
 float w=1.+max(0.,p.y)*.24;
 return smoothstep(1.8,4.,p.y)*(1.-smoothstep(.05,1.,abs(abs(p.x)-.78)/w))*exp(-max(0.,p.y)*.049);
}
`
export const sky =
  lib +
  `
void main(){
 vec3 d=normalize(P-eye);
 vec2 s=d.xz/(max(.008,d.y+.07))*.77+time*.002;
 float clouds=noise(s)*.58+noise(s*2.3)*.25+noise(s*5.)*.17;
 float moon=distance(d,normalize(vec3(.39,.38,.9)));
 float rim=exp(-max(0.,d.y)*5.);
 vec3 c=mix(vec3(.009,.022,.076),vec3(.078,.205,.355),rim);
 c+=vec3(.6,.84,1.)*((1.-smoothstep(.024,.027,moon))+.26*exp(-moon*8.))*(1.-climate.w);
 c=mix(c,vec3(.072,.11,.19)+rim*.058,smoothstep(.2,.82,clouds+climate.w*.17));
 c+=step(.998,hash(floor(d.xy*480.)))*.28*(1.-climate.w);
 gl_FragColor=vec4(mix(c,vec3(.19,.28,.36),climate.z*rim),1.);
}
`
export const city =
  lib +
  `
uniform sampler2D atlas;
uniform vec4 spray;
void main(){
 if(C.a>6.5){gl_FragColor=texture2D(atlas,U);return;}
 float d=distance(P,eye);
 vec3 n=normalize(N),base=C.rgb;
 float lamp=pow(max(0.,sin(P.z*.19+P.x*.14)),8.);
 vec3 light=vec3(.38,.51,.71)+vec3(.2,.11,.07)*lamp;
 vec3 c=base*light*(.64+.38*abs(n.y)+.21*abs(n.z));
 if(C.a>.5&&C.a<1.5){
  vec2 grid=U*vec2(.59,.33);
  vec2 id=floor(grid);
  vec2 f=fract(grid);
  float block=hash(floor(P.xz*.028));
  float room=hash(id+block);
  float lit=smoothstep(.44,.64,room+hash(vec2(id.y,block))*.21);
  vec3 glass=mix(vec3(.12,.38,.59),vec3(.98,.65,.34),step(.63,hash(vec2(block,id.y))));
  glass=mix(glass,vec3(.57,.83,.96),step(.79,hash(id.yx)));
  float panes=step(.09,f.x)*step(.34,f.y)*step(f.y,.91);
  c+=vec3(.024,.058,.098)*panes + glass*panes*lit*(.15+.82*hash(id*4.))*(.63+.37*f.y);
  c*=1.-.53*step(.83,f.y);
  c+=vec3(.016,.033,.061)*step(.93,f.x);
 }else if(C.a>1.5&&C.a<2.5)c=base*1.64;
 else if(C.a>2.5&&C.a<3.5)c=texture2D(atlas,U).rgb*1.3;
 else if(C.a>3.5){
  vec2 f=U-.5;float r=length(f);
  if(C.a>4.5){
    float a=exp(-10.*r)+.32*exp(-4.*abs(f.x)-69.*abs(f.y));
    if(C.a<5.5)gl_FragColor=vec4(base*a*(.36+spray.x*.84),1.);
    else{
      float mist=noise(U*6.+vec2(0.,time*-5.))*.4+noise(U*3.+vec2(time*.9,time*-3.))*.6;
      gl_FragColor=vec4(base*mist*(1.-smoothstep(.1,.54,r))*spray.y,1.);
    }
    return;
  }
  gl_FragColor=vec4(base*(.62*exp(-9.*r)+.54*exp(-180.*abs(f.y)-5.*abs(f.x)))*exp(-d*.007),1.);
  return;
 }
 c+=head(local(driver,P))*vec3(.61,.83,1.)*clamp(1.-abs(P.y-eye.y)*.16,0.,1.);
 gl_FragColor=vec4(mist(c,d),1.);
}`
export const asphalt =
  lib +
  `
uniform sampler2D reflection;
uniform vec4 cars[8];
uniform vec3 trim;
uniform float mirrors;
void main(){
 vec2 screen=clip.xy/clip.w*.5+.5;
 float d=distance(P,eye);
 float x=abs(U.x),s=U.y;
 float wet=climate.x;
 float grain=hash(floor(P.xz*106.));
 float patches=noise(P.xz*vec2(.64,.35))*.7+noise(P.xz*3.)*.3;
 float basin=.48+.19*sin(P.x*.74+P.z*.21)+.16*cos(P.z*.57-P.x*.11)+.12*sin(P.x*1.92+P.z*1.31)+.05*sin(P.x*3.2-P.z*.92);
 float pool=wet*smoothstep(.73,.87,basin+.13*wet+(patches-.5)*.13);
 float drops=noise(P.xz*36.+vec2(time*.42,time*1.37))-.5;
 float rough=mix(.28+.61*patches,.16,pool)*(.42+wet*.58);
 float variation=grain*.25+noise(P.xz*18.)*.32+patches*.43;
 vec3 c=vec3(.045,.062,.084)*(.41+variation);
 float edge=C.r*25.5-1.14;
 float onRoad=1.-smoothstep(edge-.04,edge,x);
 float line=1.-smoothstep(.064,.096,abs(x-edge*.5));
 float white=max(step(7.8,edge)*line*(1.-step(3.8,mod(s,9.))),1.-smoothstep(.105,.135,abs(x-edge)));
 float yellow=1.-smoothstep(.05,.08,abs(x-.14));
 float zebra=step(.58,fract(U.x*.74))*step(abs(fract(U.y/4.)-.5),.42);
 if(C.a>1.5){white=zebra;yellow=0.;}else if(C.a>.5){white=0.;yellow=0.;}
 c+= (white*vec3(.53,.65,.73)+yellow*vec3(.99,.58,.15))*(.39+variation*.62)*(1.-smoothstep(58.,140.,d));
 float lamps=exp(-sq((mod(s+16.,32.)-16.)/6.)-sq((x-6.)/5.));
 c+=vec3(.27,.18,.097)*lamps*(.27+variation);
 float puddle=mix(.052,.58,wet)+pool*.32;
 vec2 ripple=vec2(noise(P.xz*vec2(14.,33.))-.5,variation-.5);
 vec2 uv=screen+ripple*vec2(.022,.19)*rough+vec2(0.,.012)*(grain-.5)+vec2(.004,.02)*pool*drops*climate.y;
 vec3 mir=texture2D(reflection,clamp(uv,.002,.998)).rgb;
 mir+=texture2D(reflection,clamp(uv+vec2(.001,.034)*rough,.002,.998)).rgb;
 mir+=texture2D(reflection,clamp(uv-vec2(.001,.034)*rough,.002,.998)).rgb;
 mir=mir/3.*mirrors;
 c+=mir*mir*puddle*.92+mir*mix(.018,.14,wet);
 c+=vec3(.19,.29,.39)*head(local(driver,P))*(.45+variation);
 float shade=0.;
 for(int i=0;i<8;i++){
 vec2 t=local(cars[i],P);
 float shape=exp(-pow(abs(t.x*.87),4.)-pow(abs(t.y*.43),4.));
 shade=max(shade,shape);
 float strip=exp(-sq((abs(t.x)-.72)*3.5));
 c+=vec3(1.,.014,.008)*strip*exp(-abs(t.y+2.32)*.65)*wet*(.15+variation*.52);
 if(i==0)c+=trim*exp(-sq((abs(t.x)-.98)*3.4)-sq(t.y*.7));
 else c+=vec3(.14,.22,.3)*head(t);
 }
 c*=1.-.94*shade;
 c*=.84+.16*onRoad;
 gl_FragColor=vec4(mist(c,d),1.);
}`
export const vehicle =
  lib +
  boothLight +
  `
uniform float indoor,sticker,tint,finish;
uniform sampler2D livery;
varying vec3 localPoint;
uniform vec4 signals;
uniform vec4 damage;
void main(){
 vec3 v=normalize(eye-P),n=normalize(N);
 if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float d=length(eye-P);
 vec3 c=C.rgb;
 float facing=sat(dot(n,v));
 float fres=pow(1.-facing,4.);
 float height=sat(r.y+.35);
 float a=atan(r.z,r.x)*9.;
 float w=sin(a+P.x*.13)*cos(a*.61+P.z*.13);
 vec3 env=mix(vec3(.032,.045,.082),vec3(.38,.59,.85),height);
 env+=vec3(.53,.81,.98)*exp(-abs(r.y-.26+w*.12)*26.)*smoothstep(-.42,.43,w);
 env+=vec3(.98,.44,.12)*exp(-abs(w-.7)*14.)*height;
 env+=vec3(.23,.69,.97)*exp(-abs(r.y-.57)*18.);
 if(indoor>.5)env=studio(P,r,C.a>1.5?.12:finish<.5?.34:finish<1.5?1.9:.06);
 vec3 lightDir=normalize(vec3(.45,.87,.35));
 float nl=sat(dot(n,lightDir));
 float nh=sat(dot(n,normalize(v+lightDir)));
 float a2=.028;
 float ggx=a2/(3.14159*sq(nh*nh*(a2-1.)+1.));
 float vis=1./(4.*mix(.22,1.,nl)*mix(.22,1.,facing));
 vec3 spec=vec3(.77,.88,1.)*ggx*vis*nl*.4;
 if(C.a<.5)c=c*(.48+nl*.46)+env*(.035+fres*.1);
 else if(C.a<1.5){
 c=c*(vec3(.28,.35,.44)*(.67+.33*n.y)+vec3(.23,.205,.18)*nl)+env*(.17+fres*.31)+spec*.61;
 if(indoor>.5){
   float bounce=sat(.1+n.y*.54+.41*smoothstep(.06,.87,P.y));
   vec3 base=pow(max(C.rgb,vec3(.001)),vec3(1.26));
   c=base*(vec3(.155,.177,.206)+bounce*vec3(.34,.397,.443)+nl*.08);
   c+=env*(.15+.43*fres+base*.136)+spec*.198;
   c*=.51+.49*smoothstep(.08,.45,P.y);
 }
 if(finish>.5&&finish<1.5)c=mix(c,C.rgb*(.43+.26*nl),.68);
 else if(finish>1.5)c=c*.81+env*(.22+.15*fres)+spec*.23;
 else c+=.037*(hash(floor(localPoint.xz*1103.+localPoint.y*1531.))-.5)*(1.-smoothstep(3.,9.,d));
 }else if(C.a<2.5)c=c+env*((indoor>.5?.21:.39)+fres*.6)+spec;
 else if(C.a<3.5)c=c*1.75;
 else if(C.a<4.5)c=c*(1.23+signals.x*1.75)+signals.x*vec3(.0,.16,.07);
 else if(C.a<5.5)c=c*(.17+signals.y*1.5);
 else if(C.a<6.5)c=c*(.14+signals.z*1.5);
 else if(C.a<7.5)c=c*(.14+signals.w*1.5);
 else if(C.a<8.5)c=env*.9+spec+c*.23;
 else if(C.a>22.5){
    float leather=noise((localPoint.xy+localPoint.z)*466.);
    c=c*(.776+nl*.41)*(.8+.34*leather)+vec3(.106,.128,.164)*fres+env*.016;
 }else if(C.a>21.5){
    vec2 uv=vec2(.5+sign(localPoint.x)*localPoint.z/.814,1.-.25*sticker+.25*(localPoint.y-.66)/.291);
    vec4 mark=texture2D(livery,uv);
    if(mark.a<.47)discard;
    c=mark.rgb*(.61+.21*nl)+env*.088;
 }else if(C.a>20.5){
    vec2 uv=vec2(.5+localPoint.x/.517,.875+.25*(localPoint.y-.482)/.146);
    c=texture2D(livery,uv).rgb*(.61+.32*smoothstep(.41,.56,localPoint.y));
 }else if(C.a>18.5){
    float radial=length(localPoint.yz);
    float a=atan(localPoint.z,localPoint.y);
    float ribs=smoothstep(.316,.327,radial);
    float ridges=step(.79,fract(a*17.+abs(localPoint.x)*14.));
    float groove=1.-smoothstep(.002,.006,abs(mod(localPoint.x+.028,.056)-.028));
    float tread=1.-ribs*(.28*ridges+.52*groove);
    float type=step(.6,cos(a*10.))*step(.34,fract(a*94.))*smoothstep(.277,.28,radial)*(1.-smoothstep(.292,.294,radial));
    c=vec3(.053,.059,.072)*(.65+nl*.46)*tread+env*(.026+fres*.08)*tread+vec3(.037)*type;
 }else if(C.a>17.5){
    float radial=length(localPoint.yz);
    float a=atan(localPoint.z,localPoint.y);
    vec2 holes=vec2(a*3.81972+radial*6.,radial*61.);
    float dotMask=1.-smoothstep(.115,.157,length(fract(holes)-.5));
    float rows=step(.113,radial)*dotMask;
    c=(vec3(.24,.247,.261)+.036*sin(radial*1297.)+env*.11)*(1.-.82*rows)+vec3(.25,.055,.022)*signals.x*step(.13,radial);
 }else if(C.a>16.5)c=c*(.74+.29*nl)+.13*env;
 else if(C.a>15.5)c=c*(.48+.39*nl)+env*(.27+fres*.4)+spec*.22;
 else if(C.a>14.5){
    vec2 q=vec2(localPoint.x+localPoint.z,localPoint.y)*72.;
    q.x+=.5*mod(floor(q.y),2.);
    c=vec3(.01,.013,.017)+.071*smoothstep(.33,.42,length(fract(q)-.5));
 }else if(C.a>13.5){
    float weave=sin(dot(localPoint,vec3(220.,-140.,220.)))*sin(dot(localPoint,vec3(170.,233.,-230.)));
    c=c*(.58+weave*.12)+env*(.07+.23*fres);
 }else if(C.a>12.5)c=c*(.18+nl*.51)+env*.44+spec*.46;
 else {
 float amount=C.a<9.5?damage.x:C.a<10.5?damage.y:C.a<11.5?damage.z:damage.w;
 float f=hash(floor(vec2(U.x*6.,U.y*49.+3.*sin(U.x*4.))));
 if(amount<.01||f>amount*.73||length(U-.5)>amount*.44+.12)discard;
 c=vec3(.16,.18,.22)+.62*step(.5,hash(floor(U*81.)));
 }
 if(C.a<1.5||C.a>12.5&&C.a<15.5){
   vec3 p=localPoint;
   bool side=abs(p.x)>.756&&abs(p.z)<1.989;
   vec2 uv=side?p.zy:p.xy;
   float wear=side?(p.x<0.?damage.z:damage.w):(p.z>0.?damage.x:damage.y);
   if(wear>.01&&(side||abs(p.z)>2.01)){
     vec2 seed=vec2(uv.x*.82,uv.y+sin(uv.x*6.)*.006+uv.x*.092);
     float chip=noise(seed*vec2(6.,163.));
     float scar=noise(seed*vec2(1.8,7.))*.56+chip*.44;
     float mask=smoothstep(.12,.23,p.y)*(1.-smoothstep(.65,.893,p.y));
     float scratch=smoothstep(.906-wear*.184,.96-wear*.175,scar)*mask*step(.48,noise(seed*vec2(1.1,5.7)));
     c=mix(c,vec3(.46,.51,.53)*(.64+chip*.65),scratch);
     c*=1.-.74*scratch*step(.661,chip);
   }
 }
 float alpha=C.a>1.5&&C.a<2.5?sat(.54+tint*.18+fres*.41):1.;
 gl_FragColor=vec4(mist(c,d),alpha);
}`
