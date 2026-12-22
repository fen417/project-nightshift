import { stopLine } from '../../shared/traffic/paths'
import { roofLibrary } from './roofMap'
import { boothLight } from './boothLight'
import { bayLight } from './nightBay'
import { streetReflections } from './streetLights'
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
varying vec3 localPoint,sheetNormal;
varying float detailLevel;
#endif
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
void main(){
 vec3 p=position;
 C=color;U=uv;
#ifndef VEHICLE
 // Distant sea turbines use the two free UV components for the hub.
 if(color.a>55.5 && color.a<56.5){
   float theta=time*.48+uv.x;
   mat2 rotation=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
   p.yz=uv+rotation*(p.yz-uv);
   C.a=32.;
 }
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
 #ifdef VEHICLE
 // Rotation times non-uniform chassis scale. Divide out squared column
 // lengths before transforming normals, including the reflected wheel.
 vec3 scale2=vec3(dot(world[0].xyz,world[0].xyz),dot(world[1].xyz,world[1].xyz),dot(world[2].xyz,world[2].xyz));
 N=mat3(world)*(normal/max(scale2,vec3(.0001)));
 sheetNormal=normal;
 #else
 N=mat3(world)*normal;
 #endif
#endif

}`
export const lib = `
precision highp float;
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
uniform vec3 eye;
uniform vec4 climate,driver;
uniform vec3 airGlow,fillLight;
uniform vec4 beaconA,beaconB;
vec3 emergencyLight(vec4 lamp){
 vec2 v=P.xz-lamp.xy;
 float d2=dot(v,v);
 return (vec3(1.,.022,.055)*lamp.z+vec3(.034,.19,1.)*lamp.w)
    *max(0.,1.-d2*.0034)/(1.+.054*d2);
}
vec3 strobes(){
 if(beaconA.z==0.)return vec3(0.);
 return emergencyLight(beaconA)+emergencyLight(beaconB);
}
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
 vec3 haze=mix(airGlow,airGlow*.83+fillLight*.26,climate.z);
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
float stars(vec2 pos) {
 vec2 tile=floor(pos);
 float seed=hash(tile);
 vec2 point=fract(pos)-.18-.64*vec2(hash(tile+8.5),hash(tile-7.2));
 float footprint=clamp(length(fwidth(pos))*.58,.055,.68);
 float r=mix(.036,.146,pow(seed,173.));
 float spark=1.-smoothstep(max(0.,r-footprint),r+footprint,length(point));
 return spark*r/(footprint+r)*smoothstep(.973,.9999,seed);
}
void main(){
 vec3 d=normalize(P-eye);
 float elevation=max(0.,d.y);
 float rim=exp(-elevation*6.);
 vec3 lunar=normalize(vec3(.39,.38,.9));
 float moon=distance(d,lunar);
 float disc=1.-smoothstep(.0227,.0247,moon);
 float aureole=.29*exp(-moon*10.)+.37*exp(-moon*37.);
 float glow=pow(max(0.,dot(d,normalize(vec3(-.71,.091,.53)))),5.);
 vec3 horizon=airGlow*1.35+vec3(.19,.065,.024)*glow;
 vec3 c=mix(vec3(.008,.017,.061),horizon,rim);
 // Use one continuous projection across the zenith. Each star has a
 // footprint, with no bright streaks at the sides of the screen.
 vec2 uv=d.xz/(1.+elevation);
 c+=vec3(.69,.84,1.)*stars(uv*295.)*smoothstep(.066,.43,elevation)*(1.-climate.w);
 c+=vec3(.66,.84,1.)*(disc*1.34+aureole)*(1.-.86*climate.w);
 // Broken high clouds and a slower, lower layer over the city lights.
 vec2 s=d.xz/(.139+elevation)*.81 + vec2(.0031,-.0018)*time;
 mat2 turn=mat2(.81,-.586,.586,.81);
 float high=noise(s*1.43);
 vec2 wind=s*turn*3.24+high*.79;
 float vapor=high*.53+noise(wind)*.272+noise(wind*turn*2.17)*.136+noise(wind*5.73)*.062;
 float depth=smoothstep(.417,.795,vapor+climate.w*.38);
 float thin=sq(1.-abs(depth*2.-1.));
 float halo=exp(-moon*5.9)*(1.-climate.w*.86);
 vec3 overcast=mix(vec3(.015,.023,.048)+airGlow*.28,airGlow*1.09,rim);
 overcast+=vec3(.079,.041,.012)*rim*glow;
 overcast+=vec3(.44,.66,.96)*(halo*(.47+.32*thin)+thin*.038);
 overcast+=fillLight*.166*(1.-vapor)*climate.w;
 c=mix(c,overcast,depth);
 float veil=noise(s*1.74-time*.0027);
 c=mix(c,horizon*.81,rim*.62*smoothstep(.3,.91,veil));
 gl_FragColor=vec4(mix(c,airGlow*.83+fillLight*.26,climate.z*(.28+.72*rim)),1.);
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
// Integrate a rectangular paint stroke over its projected pixel. This keeps
// distant double lines separate for as long as the resolution allows.
float stripe(float x,float radius,float span){
 float w=max(.007,span);
 return sat((x+radius)/w+.5)-sat((x-radius)/w+.5);
}
float repeatStroke(float x,float spacing,float radius,float span){
 float offset=mod(x+spacing*.5,spacing)-spacing*.5;
 return mix(stripe(offset,radius,span),2.*radius/spacing,smoothstep(.34,.8,span/spacing));
}
void main(){
 vec2 screen=clip.xy/clip.w*.5+.5;
 float d=distance(P,eye);
 float x=abs(U.x),s=U.y;
 vec2 roof=cover(P.xz);
 float wet=climate.x*(1.-roof.y);
 vec2 footprint=fwidth(U);
 vec2 groundStep=fwidth(P.xz);
 float pixel=max(groundStep.x,groundStep.y);
 float edge=C.r*25.5-1.14;
 float multi=step(7.8,edge);
 // The same signed station feeds the arrows, approach stripe and zebra.
 float along=abs(C.a)-100.-s;
 float ahead=abs(along);
 float openRoad=smoothstep(16.24,16.91,ahead);
 float onRoad=1.-smoothstep(edge-.04,edge,x);
 float grade=C.g;
 // Continuous world-space mottling across junctions. Subpixel aggregate
 // tends to its mean, never to a different random value every frame.
 float stone=1.-smoothstep(.012,.065,pixel);
 float low=noise(P.xz*vec2(.39,.26));
 float mid=(noise(P.xz*vec2(1.85,2.46))-.5)*(1.-smoothstep(.078,.42,pixel));
 float fine=(noise(P.xz*13.)-.5)*stone;
 float grainSize=1.-smoothstep(.024,.18,pixel);
 float chip=(noise(P.xz*7.76)-.5)*grainSize;
 float grit=(low-.5)*.19+mid*.136+fine*.091+chip*.14;
 float patches=noise(U*vec2(.58,.082));
 float path=abs(x-(edge+1.14)*.323);
 path=mix(path,min(path,abs(x-edge*.737)),multi);
 float rubber=exp(-sq((path-.771+(patches-.5)*.21)*3.11))*openRoad*(.58+.37*patches);
 float gutter=smoothstep(edge+.14,edge+.93,x)*openRoad;
 // Sealed joints and isolated sections of newer tar. Hold a few large
 // shapes under moving light without introducing screen-space speckle.
 float band=floor(s/42.);
 float seal=hash(vec2(band+11.,grade));
 float repairSide=step(.5,hash(vec2(band,1.+grade)))*2.-1.;
 float cut=abs(U.x-repairSide*(edge*(.41+.263*seal)))-(.61+seal*.92+.13*mid);
 float transverse=abs(mod(s,42.)-8.-seal*22.)-(1.19+3.32*seal)+low*.19;
 float joint=max(cut,transverse)+step(.74+grade*.29,seal)*16.;
 float aa=max(.024,max(footprint.x,footprint.y));
 float repair=(1.-smoothstep(-aa,aa,joint))*openRoad;
 float bitumen=stripe(joint,.023,aa)*openRoad;
 float course=smoothstep(.48,.60,patches+.18*mid)*grade*.115*openRoad;
 float weave=(noise(U*vec2(6.,3.2))-.5)*(1.-smoothstep(.042,.18,pixel));
 grit+=weave*.076;
 float distanceToCurb=edge+1.14-x;
 float channel=stripe(distanceToCurb-.51,.033,footprint.x);
 float grate=stripe(distanceToCurb-.291,.197,footprint.x)*repeatStroke(s-3.,21.,.416,footprint.y);
 float slat=repeatStroke(s,.106,.031,footprint.y);
 float coverDist=length(vec2(U.x+edge*.374,mod(s+21.,53.)-26.5));
 float lid=1.-smoothstep(.369-aa,.369+aa,coverDist);
 float rim=stripe(coverDist-.348,.028,aa)+stripe(coverDist-.252,.008,aa);
 float drain=clamp(grate*(.29+.61*slat)+.24*channel,0.,1.)*openRoad;
 float dark=1.-.193*rubber-.14*repair-.29*bitumen;
 dark*=1.-C.b*(drain*.79+openRoad*(.21*lid+.26*rim));
 float variation=.52+grit+course-rubber*.062;
 vec3 c=mix(vec3(.048,.068,.094),vec3(.078,.078,.093),grade)*(.93+grit-.081*rubber+course);
 c*=(1.-wet*.32)*dark*(vec3(.46,.51,.54)+fillLight*vec3(1.,.89,.7));
 float line=stripe(x-edge*.5,.078,footprint.x);
 float dashed=repeatStroke(s-1.9,9.,1.9,footprint.y);
 float white=max(multi*line*dashed,stripe(x-edge,.112,footprint.x));
 float yellow=stripe(x-.14,.063,footprint.x);
 // The long apron and the promenade use the same four stripes as
 // the staging lights. The runway has threshold bars and a white axis.
 if((P.x>1525. && abs(P.z)<834.) || (P.x< -1103. && P.z> -353. && P.z<580.) ||
    (P.z< -1250. && P.x> -513. && P.x<518.)){
   white=max(stripe(x-4.,.076,footprint.x)*dashed,stripe(x-edge,.108,footprint.x));
   if(P.x>1525.){
     float bars=repeatStroke(x-.91,1.58,.44,footprint.x)*stripe(abs(P.z)-762.,9.,footprint.y);
     white=max(white,max(bars*onRoad,stripe(x,.18,footprint.x)*repeatStroke(s,22.,5.,footprint.y)));
     yellow=0.;
   }
 }
 white*=openRoad;
 yellow*=openRoad;
 if(ahead<32.){
   float zebra=repeatStroke(U.x,1.23,.278,footprint.x)*stripe(ahead-14.37,1.65,footprint.y);
   float incoming=step(0.,U.x*along);
   // The AI stops its centre at stopLine. Leave room for the front bumper.
   float stop=stripe(ahead-${(stopLine - 2.49).toFixed(2)},.188,footprint.y);
   float axis=mix(abs(x-edge*.5),min(abs(x-edge*.25),abs(x-edge*.75)),multi);
   float shaft=stripe(axis,.135,footprint.x)*stripe(ahead-26.83,1.714,footprint.y);
   float cone=ahead-22.94;
   float tip=(1.-smoothstep(-aa,aa,axis-.292*cone))*stripe(cone-1.292,1.292,footprint.y);
   float forward=max(shaft,tip)*step(0.,C.a);
   float limits=1.-smoothstep(edge-.38,edge-.129,x);
   float approach=limits*incoming*max(stop,.85*forward)*smoothstep(.051,.259,x);
   white=max(white,max(zebra*onRoad,approach));
 }
 float coat=(.741+grit*.495+mid*.079-.159*grade*smoothstep(.1,.25,chip+mid*.29))*(1.-smoothstep(61.,154.,d));
 c+=(white*vec3(.51,.62,.69)+yellow*vec3(.96,.61,.19))*coat*(1.-.136*wet);
 vec4 poolLight=irradiance(P);
 c+=poolLight.rgb*(.754+grit)*(.342-.125*wet)*mix(1.,dark,.73);
 // Shallow depressions retain a more specular film. Low frequency slope
 // controls image displacement, fine texture only changes reflectance.
 float basin=.48+.19*sin(P.x*.74+P.z*.21)+.16*cos(P.z*.57-P.x*.11)+.12*sin(P.x*1.92+P.z*1.31)+.05*sin(P.x*3.2-P.z*.92);
 float pool=wet*smoothstep(.677,.864,basin+.13*wet+.039*rubber+.27*gutter+grit*.31);
 float rough=clamp(.61+.31*(low-.5)+.14*grade-.16*rubber-.39*pool+.12*repair,.13,.92);
 float fres=pow(1.-sat((eye.y-P.y)/max(.1,d)),3.);
 float film=(.006+.017*fres+wet*(.401+.298*fres)+pool*.351)*(1.-.45*(white+yellow));
 vec2 ripples=vec2(noise(P.xz*vec2(1.26,2.4))-.5,mid+.47*(low-.5));
 float rain=climate.y*(1.-roof.x);
 float drops=(noise(P.xz*14.+vec2(.58,1.33)*time)-.5)*rain*stone;
 float jitter=(weave*.18+fine*.23)*(.82-.57*pool);
 vec2 uv=screen+(ripples+vec2(jitter,-jitter))*vec2(.012,.051)*rough+vec2(.0021,.0072)*pool*drops;
 vec2 blur=vec2(.00073,.0121)*rough*(1.-smoothstep(25.,130.,d));
 vec3 mir=texture2D(reflection,clamp(uv,.002,.998)).rgb*.34;
 mir+=texture2D(reflection,clamp(uv+blur,.002,.998)).rgb*.23;
 mir+=texture2D(reflection,clamp(uv-blur,.002,.998)).rgb*.23;
 mir+=texture2D(reflection,clamp(uv+2.27*blur,.002,.998)).rgb*.1;
 mir+=texture2D(reflection,clamp(uv-2.27*blur,.002,.998)).rgb*.1;
 mir*=mirrors;
 c+=mir*(mir*film+mix(.003,.119,wet))*(1.-.24*repair-.38*drain);
 c+=vec3(.302,.317,.328)*head(local(driver,P))*(.962+grit+.071*rubber)*mix(1.,dark,.52);
 c*=1.-.39*gutter;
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
 c+=strobes()*(.29+wet*.48)*(1.04+grit);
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
  streetReflections +
  `
uniform float indoor,sticker,tint,finish;
uniform vec4 unitPaint;
varying float detailLevel;
uniform vec4 detailBlend;
uniform float sideView;
uniform sampler2D backView;
uniform sampler2D livery;
uniform float plateSlot;
vec3 registration(vec2 uv){
  vec2 origin=vec2(.5*mod(plateSlot,2.),.5-.125*floor(plateSlot*.5));
  return texture2D(livery,origin+.5*clamp(uv,vec2(.003,.753),vec2(.997,.997))).rgb;
}
varying vec3 localPoint,sheetNormal;
uniform vec4 signals;
uniform vec4 damage;
void main(){
 if(detailLevel>.5){
   float q=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00583))));
   if(detailLevel<1.5?q>=detailBlend.x:detailLevel>2.5?q>=detailBlend.y:q<max(detailBlend.x,detailBlend.y))discard;
 }
 vec3 v=normalize(eye-P),n=N*inversesqrt(max(1e-10,dot(N,N)));
 if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float d=length(eye-P);
 vec3 c=C.rgb;
 float facing=sat(dot(n,v));
 float fres=pow(1.-facing,4.);
 float height=sat(r.y+.35);
 float a=atan(r.z,r.x)*9.;
 float w=sin(a+P.x*.13)*cos(a*.61+P.z*.13);
 vec3 env=mix(airGlow*.39,vec3(.092,.117,.149)+fillLight*.839,height);
 env+=(.32+fillLight)*exp(-abs(r.y-.26+w*.12)*26.)*smoothstep(-.42,.43,w);
 env+=vec3(.98,.44,.12)*exp(-abs(w-.7)*14.)*height;
 env+=fillLight*1.21*exp(-abs(r.y-.57)*18.);
 float lacquer=finish<.5?.34:finish<1.5?1.9:.06;
 float wet=indoor>1.5?.86:indoor>.5?0.:climate.x;
 float bead=0.;
 float glint=0.;
 if(wet>.05&&C.a>.5&&C.a<2.5&&d<8.5){
    // Object-space raindrops stay anchored to a moving panel. A narrow
    // fringe bends the reflected light and gives each bead a bright edge.
    vec3 q=localPoint;
    // Choose a projection per panel. A single xz projection would draw
    // vertical streaks across e.g. a nearly upright hatchback tailgate.
    vec3 direction=abs(sheetNormal);
    vec2 coords=direction.y>max(direction.x,direction.z)?q.xz:direction.x>direction.z?q.zy:q.xy;
    vec2 cell=coords*58.;
    vec2 grid=floor(cell);
    float size=hash(grid);
    vec2 delta=fract(cell)-.5+.63*(vec2(hash(grid+3.),hash(grid-17.))-.5);
    float rad=.058+.141*size;
    float coverage=smoothstep(1.-wet*.42,1.,size)*(1.-smoothstep(3.2,7.8,d));
    bead=coverage*(1.-smoothstep(rad-.026,rad+.045,length(delta)));
    glint=bead*pow(sat(dot(delta/rad,vec2(-.68,.84))),3.);
    vec3 ax=normalize(cross(n,abs(n.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.)));
    n=normalize(n+bead*(delta.x*ax+delta.y*cross(ax,n))*2.6);
    r=reflect(-v,n);
 }
 if(indoor>.5)env=studio(P,r,C.a>1.5?.12:lacquer);
 if(indoor>1.5){
   float blur=C.a>1.5?.28:lacquer;
   vec3 neon=quay(P,r,.55+blur*1.7);
   env=env*.53+neon*1.08;
   env+=vec3(.25,.34,.49)*smoothstep(-.06,.58,r.y);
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
     vec3 hue=mix(base*base,base,.73);
     vec3 diffuse=hue*(vec3(.107,.119,.14)+bounce*vec3(.57,.57,.573)+nl*.14);
     vec3 coat=env*(.138+.419*fres+base*.149);
     c=diffuse+coat+spec*.394;
     c+=vec3(.093,.171,.354)*pow(1.-facing,2.)*smoothstep(.34,.88,P.y);
   }
   c*=.51+.49*smoothstep(.08,.45,P.y);
 }
 if(finish>.5&&finish<1.5)c=mix(c,C.rgb*(.43+.26*nl),.68);
 else if(finish>1.5)c=c*.81+env*(.22+.15*fres)+spec*.23;
 else c+=.011*(hash(floor(localPoint.xz*538.+localPoint.y*683.))-.5)*(1.-smoothstep(2.,6.,d));
 // Ambient contact in the rocker and over the wheel openings.
 vec2 arch=vec2(abs(localPoint.z)-1.34,localPoint.y-.323);
 float lip=smoothstep(.82,.943,abs(localPoint.x))*exp(-sq((length(arch)-.396)*12.));
 c*=1.-.17*lip;
 if(unitPaint.a>.5 && abs(localPoint.x)>.823){
   float z=localPoint.z*sign(localPoint.x);
   float y=localPoint.y-.626;
   float dy=y-smoothstep(.73,1.7,abs(z))*.13;
   float band=(1.-smoothstep(.088,.106,abs(dy)))*(1.-smoothstep(1.82,1.92,abs(z)));
   float check=mod(floor(z*8.)+step(.0,dy),2.);
   vec3 ink=mix(unitPaint.rgb,vec3(.93,.97,1.),.72*check*smoothstep(.55,.64,abs(z)));
   c=mix(c,ink*(.55+.34*nl)+env*.16,band);
   if(abs(z)<.43&&abs(y)<.187){
     float shield=abs(z*1.26)+max(0.,-y*.93);
     if(shield<.26 && y<.169){
       vec3 badge=shield>.227||y>.141?vec3(1.,.86,.44):vec3(.045,.138,.29);
       if(abs(y+abs(z)*.73-.074)<.024||abs(y+abs(z)*.73)<.023)badge=vec3(.9,.95,1.);
       c=badge*(.84+.28*nl)+env*.13;
     }
   }
 }
 c+=C.rgb*vec3(.033,.041,.062)*pow(sat(n.y),3.)*(1.-sat(finish-.5));
 }else if(C.a<2.5){
   c=c+env*((indoor>.5?.165:.27)+fres*.46)+spec*.58;
   c+=vec3(.008,.029,.034)*smoothstep(.92,1.47,localPoint.y);
 }
 else if(C.a<3.5)c=c*(1.38+.69*facing)+env*.27;
 else if(C.a<4.5){
   float facet=.5+.5*sin(localPoint.x*315.)*sin(localPoint.y*376.);
   c=c*(1.03+.27*facet+signals.x*1.75)+env*.066+signals.x*vec3(.0,.16,.07);
 }
 else if(C.a<5.5)c=c*(.31+signals.y*1.65)+env*.31;
 else if(C.a<6.5)c=c*(.37+signals.z*1.67)+env*.21;
 else if(C.a<7.5)c=c*(.37+signals.w*1.67)+env*.21;
 else if(C.a<8.5)c=env*.9+spec+c*.23;
 else if(C.a>29.5){
    float mesh=step(30.5,C.a);
    float key=sat(dot(n,normalize(v+vec3(-.32,.72,-.11))));
    vec2 q=(localPoint.xy+localPoint.z*vec2(.61,.44))*367.;
    float scale=max(length(dFdx(q)),length(dFdy(q)));
    float weave=sin(6.283*q.y)*sin(6.283*(q.x-.45*q.y));
    float grain=mix(noise(q)-.5,.5*weave,mesh)*(1.-smoothstep(.23,.75,scale));
    c=C.rgb*(.45+.41*nl+.215*key+.149*grain);
    float edge=pow(1.-facing,2.);
    c+=vec3(.047,.062,.085)*edge*key;
    c+=vec3(.068,.088,.118)*pow(1.-facing,2.9)+env*(.066-.046*mesh);
    c+=vec3(.054,.061,.079)*pow(key,15.)*(1.-.66*mesh);
 }
 else if(C.a>28.5){
    float satin=.48+.28*nl+.07*sin(localPoint.y*1650.)*(1.-smoothstep(.24,.78,d));
    if(C.a>29.15){
       float grain=noise(vec2(localPoint.x*6.,localPoint.y*214.+3.75*sin(localPoint.x*7.1)));
       c=C.rgb*(.593+.418*nl+.32*grain)+min(env,vec3(.88))*(.065+.16*fres)+spec*.09;
    }else c=C.rgb*satin+env*(.075+.13*fres)+spec*.126;
 }
 else if(C.a>27.5){
    // Upholstery twill fades to its average as the weave becomes subpixel.
    vec2 weave=vec2(localPoint.x+localPoint.z*.31,localPoint.y+localPoint.z*.93)*223.;
    float cloth=sin(weave.x*6.2832)*cos(weave.y*6.2832+weave.x*1.57);
    float visible=1.-smoothstep(.12,.57,max(length(dFdx(weave)),length(dFdy(weave))));
    float pattern=1.;
    if(abs(C.a-28.)>.08){
      // Insert UVs follow the contours of the upholstery. Filter fine grids
      // at a distance, keeping the larger stripes and quilted edges.
      vec2 mark=U*vec2(13.,18.);
      float detail=1.-smoothstep(.08,.51,max(length(dFdx(mark)),length(dFdy(mark))));
      float stripe=cos(mark.x*6.283)*cos(mark.y*6.283);
      if(C.a<27.75)pattern+=.038*detail*(stripe+sin(6.28*(mark.x+mark.y))*.63);
      else if(C.a<27.95){
        vec2 check=abs(fract(mark*.375)-.5);
        vec2 fill=1.-smoothstep(vec2(.18),vec2(.22),check);
        vec2 line=1.-smoothstep(vec2(.018),vec2(.049),check);
        pattern+=detail*(.061*(fill.x+fill.y-1.)+.107*(line.x+line.y));
      }else if(C.a<28.2)pattern+=detail*.026*(cos(mark.x*6.28)+cos(mark.x*6.28+mark.y*3.14));
      else if(C.a<28.32){
         float hole=1.-smoothstep(.17,.28,length(fract(mark*2.)-.5));
         pattern+=detail*(.038-.26*hole);
      }else{
         vec2 diamond=abs(fract((mark.x+vec2(1.,-1.)*mark.y)*.326)-.5);
         pattern+=detail*(.028-.153*(1.-smoothstep(.012,.076,min(diamond.x,diamond.y))));
      }
      pattern*=.72+.28*smoothstep(.0,.113,min(min(U.x,1.-U.x),min(U.y,1.-U.y)));
    }
    c=c*(.465+.55*nl+.077*cloth*visible)*pattern+vec3(.071,.083,.099)*fres+min(env,vec3(.62))*.026;
 }
 else if(C.a>26.5)c=sideView>.5?texture2D(backView,U).rgb*vec3(.8,.91,.97)+vec3(.027,.04,.062):c*.17+env*.59;
 else if(C.a>25.5)c=registration(U)*(.72+.21*nl);
 else if(C.a>23.5){
    // Moulded lens flutes over the silvered bowl and tinted reflector grid.
    vec2 grid=localPoint.xy*vec2(97.,157.);
    float prism=.5+.5*cos(grid.x*6.2832+sin(grid.y*3.14159));
    float rib=.5+.5*sin(grid.y*6.2832);
    float relief=(prism*.17+rib*.08)*(1.-smoothstep(3.5,8.,d));
    float clearLens=1.-step(24.5,C.a);
    c=c*(.39+.19*nl+relief)+env*(.21+.16*clearLens+fres*.37)+spec*.33;
    c+=C.rgb*pow(rib*prism,4.)*.19*(1.-smoothstep(3.,6.,d));
 }else if(C.a>22.5){
    vec2 grain=(localPoint.xy+localPoint.z*vec2(.46,.83))*297.;
    float clarity=1.-smoothstep(.24,.96,max(length(dFdx(grain)),length(dFdy(grain))));
    float leather=(noise(grain)-.5)*clarity;
    c=c*(.61+nl*.55)*(.982+.083*leather)+vec3(.081,.102,.139)*fres+min(env,vec3(.7))*(.025+.042*pow(nh,17.));
    if(localPoint.y<.74&&localPoint.z>.1)c*=.49+.51*smoothstep(.394,.74,localPoint.y);
 }else if(C.a>21.5){
    vec2 uv=vec2(.5+sign(localPoint.x)*localPoint.z/.814,1.-.25*sticker+.25*(localPoint.y-.66)/.291);
    vec4 mark=texture2D(livery,uv);
    if(mark.a<.47)discard;
    c=mark.rgb*(.61+.21*nl)+env*.088;
 }else if(C.a>20.5){
    c=registration(U)*(.69+.18*nl);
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
    c=(vec3(.163,.173,.19)+.017*sin(radial*1297.)+env*.11)*(1.-.79*rows)+vec3(.25,.055,.022)*signals.x*step(.13,radial);
 }else if(C.a>16.5)c=c*(.75+.29*nl)+.13*env;
 else if(C.a>15.5)c=c*(.23+.53*nl)+env*(.26+fres*.4)*(.36+c*.77)+spec*.4;
 else if(C.a>14.5){
    vec2 q=vec2(localPoint.x+localPoint.z,localPoint.y)*72.;
    q.x+=.5*mod(floor(q.y),2.);
    c=vec3(.008,.011,.016)+.047*smoothstep(.33,.42,length(fract(q)-.5));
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
   c+=light.rgb*(.057+C.rgb*.18+gloss*.29)*(.44+.56*sat(n.y+.42));
   if(d<24. && lightBars[0].w>.0){
     float blur=C.a>1.5?.28:lacquer;
     vec3 highlight=paintLights(P,n,r,C.rgb,blur);
     c+=highlight*(.72+fres*.37)*(1.-smoothstep(13.,24.,d));
   }
   c*=.62+.38*smoothstep(.045,.47,localPoint.y);
 }
 if(indoor<.5 && C.a<2.5)c+=strobes()*(.067+.36*fres+.09*nl);
 c=c*(1.-.22*bead)+vec3(.58,.78,1.)*glint*1.2;
 gl_FragColor=vec4(mist(c,d),alpha);
}`
