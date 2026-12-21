import { roofLibrary } from './roofMap'
import { boothLight } from './boothLight'
import { bayLight } from './nightBay'
import { streetLight } from './streetLight'
import { lightLibrary } from './groundLight'
export const vert = `
precision highp float;
attribute vec3 position,normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection,viewProjection;
uniform float time;
#ifdef INSTANCES
attribute vec4 world0,world1,world2,world3;
#endif
#ifdef VEHICLE
uniform vec4 damage;
varying vec3 localPoint;
varying float detailLevel;
#endif
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
void main(){
 vec3 p=position;
 C=color;U=uv;
#ifndef VEHICLE
 // Rotate each cabin about its suspension point to keep the floor horizontal.
 if(color.a>17.5 && color.a<21.5){
   float theta=time*.071;
   mat2 turn=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
   vec2 pivot=color.a<19.5?uv:p.xy;
   p.xy+=turn*pivot-pivot;
   C.a=32.+2.*mod(color.a,2.);
 }
#endif
#ifdef VEHICLE
 localPoint=p;
 detailLevel=floor(color.a/32.);
 C.a-=detailLevel*32.;
 if(C.a<15.5||C.a>20.5){
  float end=smoothstep(1.86,2.24,abs(p.z));
  float dent=mix(damage.y,damage.x,step(0.,p.z));
  p.z-=sign(p.z)*.075*end*dent*max(0.,1.-abs(p.y-.44)*2.);
  p.x-=sign(p.x)*.047*smoothstep(.75,.95,abs(p.x))*(1.-smoothstep(.3,1.,abs(p.z)))*mix(damage.z,damage.w,step(0.,p.x));
 }
#endif
#ifdef INSTANCES
 mat4 instance=mat4(world0,world1,world2,world3);
 P=(instance*vec4(p,1.)).xyz;
 N=mat3(instance)*normal;
 clip=gl_Position=viewProjection*vec4(P,1.);
#else
 P=(world*vec4(p,1.)).xyz;
 clip=gl_Position=worldViewProjection*vec4(p,1.);
 N=mat3(world)*normal;
#endif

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
export const city = lib + lightLibrary + streetLight
export const asphalt =
  lib +
  roofLibrary +
  lightLibrary +
  `
uniform sampler2D reflection;
uniform vec4 cars[8];
uniform vec3 trim;
uniform float mirrors;
void main(){
 vec2 screen=clip.xy/clip.w*.5+.5;
 float d=distance(P,eye);
 float x=abs(U.x),s=U.y;
 vec2 roof=cover(P.xz);
 float wet=climate.x*(1.-roof.y);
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
 vec4 poolLight=irradiance(P);
 c+=poolLight.rgb*(.26+variation)*(.35-.11*wet);
 float puddle=mix(.052,.58,wet)+pool*.32;
 vec2 ripple=vec2(noise(P.xz*vec2(14.,33.))-.5,variation-.5);
 vec2 uv=screen+ripple*vec2(.022,.19)*rough+vec2(0.,.012)*(grain-.5)+vec2(.004,.02)*pool*drops*climate.y*(1.-roof.x);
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
 c*=1.-poolLight.a*.61;
 c*=.84+.16*onRoad;
 gl_FragColor=vec4(mist(c,d),1.);
}`
export const vehicle =
  lib +
  lightLibrary +
  boothLight +
  bayLight +
  `
uniform float indoor,sticker,tint,finish;
varying float detailLevel;
uniform vec4 detailBlend;
uniform float sideView;
uniform sampler2D backView;
uniform sampler2D livery;
varying vec3 localPoint;
uniform vec4 signals;
uniform vec4 damage;
void main(){
 if(detailLevel>.5){
   float q=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00583))));
   if(detailLevel<1.5?q>=detailBlend.x:detailLevel>2.5?q>=detailBlend.y:q<max(detailBlend.x,detailBlend.y))discard;
 }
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
 float lacquer=finish<.5?.34:finish<1.5?1.9:.06;
 float wet=indoor>1.5?.86:indoor>.5?0.:climate.x;
 float bead=0.;
 float glint=0.;
 if(wet>.05&&C.a>.5&&C.a<2.5&&d<8.5){
    // Object-space raindrops stay anchored to a moving panel. A narrow
    // fringe bends the reflected light and gives each bead a bright edge.
    vec3 q=localPoint;
    vec2 coords=abs(q.x)>.789&&abs(q.z)<1.972?q.zy:abs(q.z)>2.?q.xy:q.xz;
    vec2 cell=coords*68.;
    vec2 grid=floor(cell);
    float size=hash(grid);
    vec2 delta=fract(cell)-.5+.63*(vec2(hash(grid+3.),hash(grid-17.))-.5);
    float rad=.058+.141*size;
    float coverage=smoothstep(1.-wet*.55,1.,size)*(1.-smoothstep(5.6,8.5,d));
    bead=coverage*(1.-smoothstep(rad-.026,rad+.045,length(delta)));
    glint=bead*pow(sat(dot(delta/rad,vec2(-.68,.84))),3.);
    vec3 ax=normalize(cross(n,abs(n.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
    n=normalize(n+bead*(delta.x*ax+delta.y*cross(ax,n))*2.6);
    r=reflect(-v,n);
 }
 if(indoor>.5)env=studio(P,r,C.a>1.5?.12:lacquer);
 if(indoor>1.5){
   float blur=C.a>1.5?.28:lacquer;
   vec3 neon=quay(P,r,.1+blur*1.25);
   env=env*.59+neon*1.36;
   float roof=1.-smoothstep(.014,.041+blur*.04,abs(r.y-.42-.09*r.z));
   float flank=1.-smoothstep(.004,.023+blur*.032,abs(r.y-.135+.044*r.x));
   env+=vec3(.65,.79,1.)*roof*1.62+mix(vec3(1.,.34,.095),vec3(.34,.415,1.),smoothstep(-.7,.5,r.x))*flank;
   env+=vec3(.55,.12,.74)*exp(-sq((r.y-.263)*11.))*smoothstep(-.36,.12,r.z);
 }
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
   c+=env*(.155+.43*fres+base*.136)+spec*.198;
   if(indoor>1.5){
     vec3 hue=mix(base*base,base,.64);
     vec3 diffuse=hue*(vec3(.107,.119,.14)+bounce*vec3(.57,.57,.573)+nl*.14);
     vec3 coat=env*(.167+.42*fres+base*.161);
     c=diffuse+coat+spec*.394;
     c+=vec3(.093,.171,.354)*pow(1.-facing,2.)*smoothstep(.34,.88,P.y);
   }
   c*=.51+.49*smoothstep(.08,.45,P.y);
 }
 if(finish>.5&&finish<1.5)c=mix(c,C.rgb*(.43+.26*nl),.68);
 else if(finish>1.5)c=c*.81+env*(.22+.15*fres)+spec*.23;
 else c+=.037*(hash(floor(localPoint.xz*1103.+localPoint.y*1531.))-.5)*(1.-smoothstep(3.,9.,d));
 }else if(C.a<2.5)c=c+env*((indoor>.5?.185:.35)+fres*.48)+spec*.72;
 else if(C.a<3.5)c=c*1.75;
 else if(C.a<4.5)c=c*(1.23+signals.x*1.75)+signals.x*vec3(.0,.16,.07);
 else if(C.a<5.5)c=c*(.41+signals.y*1.5)+env*.21;
 else if(C.a<6.5)c=c*(.48+signals.z*1.5)+env*.159;
 else if(C.a<7.5)c=c*(.48+signals.w*1.5)+env*.159;
 else if(C.a<8.5)c=env*.9+spec+c*.23;
 else if(C.a>26.5)c=sideView>.5?texture2D(backView,U).rgb*vec3(.8,.91,.97)+vec3(.027,.04,.062):c*.17+env*.59;
 else if(C.a>25.5)c=texture2D(livery,U).rgb*(.72+.21*nl);
 else if(C.a>23.5){
    // Moulded lens flutes over the silvered bowl and tinted reflector grid.
    vec2 grid=localPoint.xy*vec2(97.,157.);
    float prism=.5+.5*cos(grid.x*6.2832+sin(grid.y*3.14159));
    float rib=.5+.5*sin(grid.y*6.2832);
    float relief=(prism*.17+rib*.08)*(1.-smoothstep(3.5,8.,d));
    float clearLens=1.-step(24.5,C.a);
    c=c*(.55+.18*nl+relief)+env*(.14+.22*clearLens+fres*.46)+spec*.32;
    c+=C.rgb*pow(rib*prism,4.)*.25;
 }else if(C.a>22.5){
    float leather=noise((localPoint.xy+localPoint.z)*466.);
    c=c*(.65+nl*.57)*(.78+.39*leather)+vec3(.119,.143,.193)*fres+env*.019;
    if(localPoint.y<.74&&localPoint.z>.1)c*=.49+.51*smoothstep(.394,.74,localPoint.y);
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
    float ax=abs(localPoint.x);
    float ridges=smoothstep(.63,.74,fract(a*13.69+ax*9.+.065*sin(ax*80.)));
    float groove=1.-smoothstep(.003,.006,abs(mod(localPoint.x+.056,.059)-.0295));
    float slits=step(.945,fract(a*42.+ax*14.));
    float tread=1.-ribs*(.33*ridges+.44*groove+.12*slits);
    float type=step(.6,cos(a*10.))*step(.34,fract(a*94.))*smoothstep(.277,.28,radial)*(1.-smoothstep(.292,.294,radial));
    float rimBead=exp(-sq((radial-.305)*720.))+exp(-sq((radial-.276)*820.));
    c=vec3(.049,.052,.063)*(.62+nl*.51)*tread+env*(.024+fres*.09+wet*.019)*tread+vec3(.041)*type+rimBead*.014;
 }else if(C.a>17.5){
    float radial=length(localPoint.yz);
    float a=atan(localPoint.z,localPoint.y);
    vec2 holes=vec2(a*3.81972+radial*6.,radial*61.);
    float dotMask=1.-smoothstep(.115,.157,length(fract(holes)-.5));
    float rows=step(.113,radial)*dotMask;
    c=(vec3(.24,.247,.261)+.036*sin(radial*1297.)+env*.11)*(1.-.82*rows)+vec3(.25,.055,.022)*signals.x*step(.13,radial);
 }else if(C.a>16.5)c=c*(.75+.29*nl)+.13*env;
 else if(C.a>15.5)c=c*(.23+.53*nl)+env*(.26+fres*.4)*(.36+c*.77)+spec*.4;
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
 if(indoor<.5 && C.a>.5 && C.a<2.5){
   vec4 light=irradiance(P);
   float gloss=exp(-abs(r.y-.72)*16.)*max(0.,n.y);
   c+=light.rgb*(.077+C.rgb*.21+gloss*.49)*(.44+.56*sat(n.y+.42));
   c*=.62+.38*smoothstep(.045,.47,localPoint.y);
 }
 c=c*(1.-.31*bead)+vec3(.58,.78,1.)*glint*1.9;
 gl_FragColor=vec4(mist(c,d),alpha);
}`
