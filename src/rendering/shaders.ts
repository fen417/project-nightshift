import { orbitMotionBase } from './scenery/orbitMotion'
import { cloudBank } from './photographicAir'
import { bounceLighting } from './bounceLight'
import { directLighting } from './directLighting'
import { zebraCentre, zebraHalf } from '../../shared/roadGraph'
import { stopLine } from '../../shared/traffic/paths'
import { roofLibrary } from './roofMap'
import { carShadowSample } from './localCarShadow'
import { neonReceiver, pavementLibrary, wetPavementLibrary } from './roadSurface'
import { cityLifeVertex } from './scenery/urbanLifeMotion'
import { vehicleFinish } from './vehicleFinish'
import { policeLiveryLibrary } from './policeLivery'
import { boothLight } from './boothLight'
import { bayLight } from './nightBay'
import { streetReflections } from './streetLights'
import { streetLight } from './streetLight'
import { lightLibrary } from './groundLight'
import { projectorLibrary, fixtureLibrary } from './streetOptics'
import { probeSampling, probeLibrary, surfaceLighting } from './nightMaterials'
export const vert = `
precision highp float;
attribute vec3 position;
attribute vec4 normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world,worldViewProjection,viewProjection,projection;
uniform float time;
#ifdef LITE_STREET
const float weatherTier=0.;
#else
uniform float weatherTier;
#endif
#ifdef VEHICLE_PLUME
uniform vec4 spray;
#endif
#ifdef DISTRICT
uniform vec3 eye;
#endif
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
varying float detailRadius;
void main(){
 vec3 p=position;
 #ifdef VEHICLE_PLUME
 // Collapsed additive quads never reach the pixel shader. Keep tail
 // lights, visible tire mist and either form of live exhaust unchanged.
 if((color.a==6. && spray.y==0.) || (color.a==6.25 && spray.z<.008 && spray.w<.004)){
   gl_Position=vec4(2.,2.,2.,1.);
   return;
 }
 #endif
 C=color;U=uv;
 detailRadius=0.;
 #ifdef DISTRICT
 // NSL2 uses unnormalized RGB8 and a reserved byte for the material.
 if(C.a>=160. && C.a<=253.){
   detailRadius=floor(normal.w*127.+.5)+151.;
   C.rgb*=1./255.;
   float k=C.a-160.;
   if(k>88.) k=k==89.?12.0625:k==90.?14.125:k==91.?22.25:k==92.?29.984375:30.015625;
   C.a=k+32.;
 }else if(C.a>=4096.){
   detailRadius=floor(C.a/128.)-32.;
   C.a=mod(C.a,128.);
 }
 #endif
#ifndef VEHICLE
 ${cityLifeVertex}
 // The material code is foliage only; roofs, props and collisions stay
 // immobile. Attenuate toward the root of each branch card.
 if(weatherTier>.5 && (abs(C.a-30.)<.02 || abs(C.a-62.)<.02 || abs(C.a-9.)<.02 || abs(C.a-41.)<.02
 #ifdef NIGHTSHIFT_PALMS
   || abs(C.a-30.125)<.006
 #endif
 #if defined(NIGHTSHIFT_HIGH) || defined(NIGHTSHIFT_ULTRA)
   || abs(C.a-9.125)<.006
 #endif
 )){
    float phase=.36*time+dot(position.xz,vec2(.026,.017));
    float gust=.048*sin(phase)+.029*sin(phase*2.34+position.y*.33);
    float height=mod(C.a,32.)<10.?clamp(uv.y*5.333,0.,1.):clamp(uv.y,0.,1.);
    #ifdef THIN_INSTANCES
    gust*=.067;
    #endif
    p.xz+=vec2(1.,-.45)*gust*height;
 }
 // Distant sea turbines use the two free UV components for the hub.
 if(color.a>55.5 && color.a<56.5){
   float theta=time*.48+uv.x;
   mat2 rotation=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
   p.yz=uv+rotation*(p.yz-uv);
   C.a=32.;
 }
 // Rotate each cabin about its suspension point to keep the floor horizontal.
 // Static facade tags 18–21 are lighting materials, not moving geometry.
 float orbitTag=color.a-${orbitMotionBase}.;
 if(orbitTag>=0. && orbitTag<=3.){
   float theta=time*.071;
   mat2 turn=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
   vec2 pivot=orbitTag<2.?uv:p.xy;
   p.xy+=turn*pivot-pivot;
   C.a=32.+2.*mod(orbitTag,2.);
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
 N=mat3(instance)*normal.xyz;
 clip=gl_Position=viewProjection*vec4(P,1.);
#else
 P=(world*vec4(p,1.)).xyz;
 clip=gl_Position=worldViewProjection*vec4(p,1.);
 #ifdef VEHICLE
 // Rotation times non-uniform chassis scale. Divide out squared column
 // lengths before transforming normals, including the reflected wheel.
 vec3 scale2=vec3(dot(world[0].xyz,world[0].xyz),dot(world[1].xyz,world[1].xyz),dot(world[2].xyz,world[2].xyz));
 N=mat3(world)*(normal.xyz/max(scale2,vec3(.0001)));
 sheetNormal=normal.xyz;
 #else
 N=mat3(world)*normal.xyz;
 #endif
#endif
 #ifdef SKY
 gl_Position.z=.999999*gl_Position.w;
 #else
 // In the left-handed perspective camera W is view-space Z. Project it
 // once, avoiding two independently rounded translations in the combined
 // matrix. Neighbouring wall layers then share one depth reference, even
 // kilometres from the world origin.
 gl_Position.z=projection[2].z*clip.w+projection[3].z;
 #endif
 #ifdef DISTRICT
 // Mixed batches contain both sheets and solids. Clip only proven
 // rear faces before rasterization. Reflections supply their own eye.
 if(detailRadius==0. && normal.w<-.25 && dot(N,P-eye)*(normal.w<-.75?1.:-1.)<-.01)
   gl_Position=vec4(2.,2.,2.,1.);
 // One small depth preference for outward-facing enamel and shop prints.
 // Their authored normal points into the cabinet. Leave backs, damaged
 // boards, glass and paving on their physical planes.
 if(abs(mod(C.a,32.)-3.)<.01 && dot(N,P-eye)>0.)
   gl_Position.z-=.00000024*clip.w;
 #endif
}`
export const lib = `
precision highp float;
varying vec3 P,N;
varying vec4 C,clip;
varying vec2 U;
uniform vec3 eye;
uniform vec4 mirrorCut;
uniform vec4 climate,driver,moisture;
uniform vec3 airGlow,fillLight;
uniform float covered;
#ifdef LITE_STREET
const float airTier=0.;
#else
uniform float airTier;
#endif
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
// Data atlases have one level and their own filtering. Explicit LOD keeps
// samples in their branches on drivers that flatten implicit derivatives.
vec4 fieldTap(sampler2D field,vec2 uv){
#ifdef FIELD_LOD
 return textureLod(field,uv,0.);
#else
 return texture2D(field,uv);
#endif
}
${directLighting}
${bounceLighting}
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
#ifdef FILTERED_NOISE
uniform sampler2D valueNoise;
float noise(vec2 p){
 vec2 f=fract(p);
 return textureLod(valueNoise,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
#else
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
#endif
// Height-dependent extinction. Use a cheap analytic integral of an
// exponential density along the view ray; one spatial modulation on High,
// two additional fixed world-space taps only on Ultra. No fullscreen fog pass.
// The colour buffers are display-referred, so compute the mixture in a
// gamma-2 energy approximation before returning to the working curve.
#ifdef NIGHTSHIFT_REMASTER
uniform float fogGround;
vec3 mistLayer(vec3 base,float d,float ridge){
#else
vec3 mist(vec3 base,float d){
#endif
 float humidity=max(climate.y*.45,climate.z);
 vec3 haze=mix(airGlow,airGlow*.91+fillLight*.15,humidity);
 float path=max(0.,d-10.);
 #ifdef NIGHTSHIFT_REMASTER
 // The former uniform weather term AND layer both counted fog. That
 // attenuated upper storeys as aggressively as streets and made unrelated
 // distant buildings one gray card. Most actual fog lives above the ground;
 // clean upper air retains contrast, while a dense street still obscures.
 float optical=path*(.00092+.00175*climate.z+.00090*climate.y);
 #else
 float optical=path*(.00205+.0087*climate.z+.0014*climate.y);
 #endif
 if(airTier>.5 && path>0.){
   vec3 ray=P-eye;
   vec3 mid=eye+ray*.5;
   float valley=smoothstep(520.,860.,mid.z)*(1.-smoothstep(870.,1190.,mid.x));
   #ifdef NIGHTSHIFT_REMASTER
   // Anchor the aerosol layer to the ground under the driving observer,
   // rather than the camera altitude. Lumen's elevated streets are not
   // mistakenly treated as already above an arbitrary world Y=5 plane.
   float floorY=fogGround+2.8+valley*5.;
   float densityRate=mix(.045,.095,climate.z);
   #else
   float floorY=5.+valley*27.;
   #endif
   float low=min(eye.y,P.y)-floorY,high=max(eye.y,P.y)-floorY;
   #ifdef NIGHTSHIFT_REMASTER
   float a=max(0.,low)*densityRate, b=max(0.,high)*densityRate;
   #else
   float a=max(0.,low)*.052, b=max(0.,high)*.052;
   #endif
   float rise=b-a;
   float layer=exp(-a)*(rise<.04 ? 1.-.5*rise : (1.-exp(-rise))/rise);
   // The part below the reference layer is homogeneous rather than
   // artificially becoming denser the farther below the floor it lies.
   float below=clamp(-low/max(.001,high-low),0.,1.);
   layer=mix(layer,1.,below);
   float gust=noise(mid.xz*.009+vec2(.012,-.005)*time);
   #if !defined(NIGHTSHIFT_REMASTER) || defined(NIGHTSHIFT_ULTRA)
   if(airTier>2.5)gust=.56*gust+.22*noise((eye.xz+.27*ray.xz)*.018-time*.008)
                                +.22*noise((eye.xz+.76*ray.xz)*.014+time*.01);
   #endif
   #ifdef NIGHTSHIFT_REMASTER
   float density=layer*(.71+.29*gust)*(.00095+.0012*valley+.00095*climate.y+.0096*climate.z);
   #else
   float density=layer*(.56+.44*gust)*(.0019+.0028*valley+.0061*humidity);
   #endif
   optical+=density*path;
   haze+=vec3(.024,.034,.044)*valley*layer*gust;
 }
 // Covered sections suppress local aerosol without hard-clipping the haze
 // visible outside. Clear, close objects remain untouched.
 optical*=1.-.80*covered*(1.-smoothstep(24.,120.,d));
 #ifdef NIGHTSHIFT_REMASTER
 if(airTier>.5 && d>10.){
   float horizon=1.-smoothstep(.035,.45,abs(P.y-eye.y)/max(1.,d));
   float cloud=smoothstep(.28,.74,climate.w+climate.y*.22);
   // Radiance of the path tends toward the actual subdued sky horizon, not
   // a contribution from bright surface fill. Lit windows keep their own
   // energy, and a shadowed tower doesn't become lighter than an overcast sky.
   vec3 skyHorizon=mix(vec3(.062,.077,.093),vec3(.109,.124,.137),max(cloud*.63,climate.z));
   skyHorizon=mix(skyHorizon,airGlow*.82,.18);
   haze=mix(skyHorizon*.78,skyHorizon,horizon);
   haze+=vec3(.009,.012,.015)*horizon*humidity*smoothstep(28.,180.,d);
   #ifdef NIGHTSHIFT_HIGH
   // Cool backscatter from wet air separates successive street planes.
   // Keep the elevation falloff so rooflines retain their silhouette.
   float marine=horizon*smoothstep(9.,120.,path)*(.24+.56*climate.y+.69*climate.z);
   haze+=marine*(vec3(.016,.058,.099)+airGlow*.30);
   optical+=.00215*marine*min(215.,path)*(1.-.84*covered);
   #endif
   #ifdef NIGHTSHIFT_HIGH
   if(ridge>.5 && d>260.){
     // On the coast the three actual outer ridges used to collapse to one
     // flat strip when transmittance approached zero. The above-roof optical
     // path shares the cloudy horizon's light, cooling/lifting the far ridge;
     // valleys keep more local humidity. No geometry or range is hidden.
     float longRay=smoothstep(260.,1100.,d);
     float altitude=smoothstep(13.,188.,P.y-eye.y);
     // Lower, nearer hills stay a little darker; air over successive
     // distant ridges takes the horizon's neutral blue-gray. Keep the
     // actual hillside silhouette, not a flat luminous fog curtain.
     float layer=.76+.17*smoothstep(500.,2500.,d)+.10*noise(P.xz*.0036)-.068*altitude;
     vec3 outer=mix(vec3(.089,.104,.121),vec3(.131,.150,.164),cloud)*layer;
     haze=mix(haze,outer,longRay*(.30+.63*cloud));
     optical*=1.-.30*longRay*altitude;
   }
   #endif
   optical*=mix(.81,1.08,horizon*humidity);
 }
 #endif
 float transmission=exp(-optical);
 base=max(base,vec3(0.));
 return sqrt(base*base*transmission+haze*haze*(1.-transmission));
}
#ifdef NIGHTSHIFT_REMASTER
vec3 mist(vec3 base,float d){return mistLayer(base,d,0.);}
#endif
vec2 local(vec4 pose,vec3 p){
 vec2 delta=p.xz-pose.xy;
 return vec2(dot(delta,vec2(pose.w,-pose.z)),dot(delta,pose.zw));
}
float head(vec2 p){
 // Both cutoffs already made these contributions exactly zero.
 if(p.y<=1.8)return 0.;
 float w=1.+p.y*.24;
 float side=abs(abs(p.x)-.78)/w;
 if(side>=1.)return 0.;
 return smoothstep(1.8,4.,p.y)*(1.-smoothstep(.05,1.,side))*exp(-p.y*.049);
}
`
export const sky =
  lib +
  `
uniform float weatherTier;
float stars(vec2 pos) {
 vec2 tile=floor(pos);
 float seed=hash(tile);
 vec2 point=fract(pos)-.18-.64*vec2(hash(tile+8.5),hash(tile-7.2));
 float footprint=clamp(length(fwidth(pos))*.58,.055,.68);
 float r=mix(.036,.146,pow(seed,173.));
 float spark=1.-smoothstep(max(0.,r-footprint),r+footprint,length(point));
 return spark*r/(footprint+r)*smoothstep(.973,.9999,seed);
}
${cloudBank}
void main(){
 vec3 d=normalize(P-eye);
 #ifdef NIGHTSHIFT_CLOUD_PLATE
 vec3 lunar=normalize(vec3(.39,.38,.9));
 vec3 bank=nightBank(d,lunar,length(d-lunar));
 #ifdef NIGHTSHIFT_HIGH
 float horizonFade=exp(-max(0.,d.y)*5.3);
 bank+=horizonFade*(.12+.58*climate.y+.42*climate.z)*(vec3(.025,.058,.091)+.25*airGlow);
 #endif
 gl_FragColor=vec4(bank,1.);
 #else
 float elevation=max(0.,d.y);
 float rim=exp(-elevation*6.);
 vec3 lunar=normalize(vec3(.39,.38,.9));
 float moon=distance(d,lunar);
 float disc=1.-smoothstep(.0227,.0247,moon);
 float aureole=.29*exp(-moon*10.)+.37*exp(-moon*37.);
 float glow=pow(max(0.,dot(d,normalize(vec3(-.71,.091,.53)))),5.);
 vec3 horizon=airGlow*1.19+vec3(.103,.068,.037)*glow;
 vec3 c=mix(vec3(.012,.019,.037),horizon,rim);
 // Use one continuous projection across the zenith. Each star has a
 // footprint, with no bright streaks at the sides of the screen.
 vec2 uv=d.xz/(1.+elevation);
 // Keep derivative-based star footprints in uniform control flow.
 if(climate.w<1.)
   c+=vec3(.69,.84,1.)*stars(uv*295.)*smoothstep(.066,.43,elevation)*(1.-climate.w);
 float maria=1.;
 if(weatherTier>1.5 && moon<.025){
   vec2 discUV=vec2(dot(d-lunar,normalize(cross(lunar,vec3(0,1,0)))),(d-lunar).y)*42.;
   maria=.83+.19*noise(discUV*4.+2.)+.06*noise(discUV*11.);
 }
 c+=vec3(.66,.84,1.)*(disc*1.34*maria+aureole)*(1.-.86*climate.w);
 // Broken high clouds and a slower, lower layer over the city lights.
 vec2 s=d.xz/(.139+elevation)*.81 + vec2(.0031,-.0018)*time;
 mat2 turn=mat2(.81,-.586,.586,.81);
 float high=noise(s*1.43);
 vec2 wind=s*turn*3.24+high*.79;
 float vapor=high*.53+noise(wind)*.272+noise(wind*turn*2.17)*.136+noise(wind*5.73)*.062;
 float depth=smoothstep(.417,.795,vapor+climate.w*.38);
 float thin=sq(1.-abs(depth*2.-1.));
 float halo=exp(-moon*5.9)*(1.-climate.w*.86);
 vec3 overcast=mix(vec3(.018,.025,.039)+airGlow*.21,airGlow*1.06,rim);
 overcast+=vec3(.079,.041,.012)*rim*glow;
 overcast+=vec3(.44,.66,.96)*(halo*(.47+.32*thin)+thin*.038);
 overcast+=fillLight*.124*(1.-vapor)*climate.w;
 c=mix(c,overcast,depth);
 // Thin high cirrus crosses the lower cloud deck on a different wind, with a
 // narrow silver rim near the moon. Omitted entirely on the entry preset.
 if(weatherTier>.5){
   vec2 cirrus=(d.xz/(.22+elevation))*vec2(3.1,9.8);
   cirrus+=vec2(-.007,.003)*time;
   float wisps=noise(cirrus+2.*high);
   float cir=smoothstep(.59,.82,wisps)*(.09+.24*climate.w)*(1.-depth*.8);
   c=mix(c,vec3(.15,.195,.25)+.41*vec3(.47,.62,.89)*exp(-moon*6.)+airGlow*.31,cir);
 }
 float veil=noise(s*1.74-time*.0027);
 c=mix(c,horizon*.81,rim*.62*smoothstep(.3,.91,veil));
 if(weatherTier>1.5){
   // Sample the moonward side of the cloud bank for broken edge lighting.
   vec2 sunward=normalize(lunar.xz-s*.15+vec2(.0001));
   float upwind=noise((s+sunward*.11)*1.43);
   float silver=sat((high-upwind)*3.)*depth*(1.-depth)*halo;
   c+=vec3(.37,.47,.56)*silver;
   float cloudLight=noise(s*vec2(1.4,3.7)+vec2(2.,.01*time));
   c+=airGlow*cloudLight*rim*.29*depth;
 }
 gl_FragColor=vec4(mix(c,airGlow*.91+fillLight*.15,climate.z*(.24+.76*rim)),1.);
 #endif
}
`
export const city = lib + projectorLibrary + carShadowSample + lightLibrary + streetReflections + fixtureLibrary + probeLibrary + surfaceLighting + neonReceiver + streetLight
export const asphalt =
  lib +
  projectorLibrary +
  roofLibrary +
  lightLibrary +
  pavementLibrary +
  wetPavementLibrary +
  neonReceiver +
  carShadowSample +
  streetReflections +
  probeLibrary +
  fixtureLibrary +
  `
uniform sampler2D reflection,aggregateTex;
#ifdef LITE_STREET
const float hasAggregate=0.;
#else
uniform float hasAggregate;
#endif

uniform vec4 cars[8];
#ifdef LITE_STREET
const float mirrors=0.;
#else
uniform float mirrors;
#endif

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
#ifdef NIGHTSHIFT_REMASTER
// Two rectangular atlas pages share a sampler. Wrapped source gutters on
// every side and explicit unwrapped derivatives keep the mips at seams
// consistent; the scan fades before a pixel can span a whole material page.
vec4 roadScan(vec2 uv,float page){
 vec2 q=vec2(.0625)+fract(uv)*.875;
 vec2 uvAtlas=vec2((page+q.x)*.5,q.y);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 float span=max(length(dx),length(dy));
 float limit=min(1.+.23*smoothstep(.008,.065,span),.105/max(.0001,span));
 return textureGrad(aggregateTex,uvAtlas,dx*vec2(.4375,.875)*limit,dy*vec2(.4375,.875)*limit);
}
// Bounded anisotropic rough-dielectric lobe. The projected view direction
// defines the long axis; the emitter still has a real world position
// and finite angular size. An aggregate facet does not emit white noise.
float roadWetLobe(vec3 n,vec3 v,vec3 l,float rough,float angular,float pool,float spread){
 float nl=max(0.,dot(n,l));
 vec3 h=normalize(l+v+vec3(0.,.0001,0.));
 vec3 lateral=cross(n,v);
 lateral+=cross(n,vec3(1.,0.,0.))*(1.-smoothstep(.0001,.003,dot(lateral,lateral)));
 lateral*=inversesqrt(max(.0001,dot(lateral,lateral)));
 vec3 longitudinal=cross(lateral,n);
 float x=dot(h,lateral),z=dot(h,longitudinal);
 float ax=mix(.035,.099,rough)+angular;
 float az=ax*mix(3.30,1.95,pool)+.084+spread*.035;
 float t=sq(x/max(ax,.025))+sq(z/max(az,.035));
 float peak=1./(1.+t),shoulder=1./(1.+t*.25);
 return (6.30*peak*(.23+.77*peak)*(1.-.61*spread)+.23*shoulder*shoulder)*sqrt(nl);
}
#if defined(NIGHTSHIFT_HIGH) || defined(NIGHTSHIFT_ULTRA)
vec3 roadLampLobes(vec3 p,vec3 n,vec3 viewDir,float rough,float pool,float film){
 vec3 flux=vec3(0.);
 vec3 ray=reflect(-viewDir,n);
 #ifdef FIXTURE_GRID
 vec4 weights,ids=fixtureIds(p,weights);
 for(int j=0;j<4;j++){
   vec4 bar,axis,lamp;
   if(!surfaceBar(j,ids,weights,p,bar,axis,lamp))continue;
 #else
 for(int j=0;j<18;j+=3){
   vec4 bar=lightBars[j],axis=lightBars[j+1],lamp=lightBars[j+2];
 #endif
   if(lamp.w<=.001 || bar.y<=p.y+.08)continue;
   vec3 center=bar.xyz-p;
   float along=dot(ray,axis.xyz);
   float t=(along*dot(ray,center)-dot(axis.xyz,center))/max(.04,1.-along*along);
   vec3 delta=center+axis.xyz*clamp(t,-bar.w,bar.w);
   float r2=max(.12,dot(delta,delta));
   vec3 l=delta*inversesqrt(r2);
   float angular=axis.w*inversesqrt(r2)*.63;
   float sheen=roadWetLobe(n,viewDir,l,rough,angular,pool,0.)*(.72+.28*film);
   flux+=lamp.rgb*(lamp.w*sheen/(1.+.0008*r2));
 }
 return flux;
}
#endif
#endif
void main(){
 vec2 screen=clip.xy/clip.w*.5+.5;
 float d=distance(P,eye);
 float x=abs(U.x),s=U.y;
 vec2 roof=cover(P.xz);
 #ifdef DRY_ASPHALT
 // Keep a single source of truth for the paint, aggregate and light.
 // A constant lets the compiler drop the basin and wet receiver math.
 const float wet=0.;
 #else
 float wet=climate.x*(1.-roof.y);
 #endif
 vec2 footprint=fwidth(U);
 vec2 dx=dFdx(P.xz),dy=dFdy(P.xz);
 float pixel=max(length(dx),length(dy));
 float code=floor(C.b*255.+.5), family=mod(code,128.), plumbed=step(128.,code);
 float forestLane=familyIs(family,7.);
 float rural=familyIs(family,3.)+familyIs(family,5.)+forestLane, works=familyIs(family,2.)+familyIs(family,5.);
 float apron=familyIs(family,4.)*step(1525.,P.x)*(1.-step(834.,abs(P.z)));
 float signedSide=step(0.,U.x);
 vec2 toAx=vec2(.8192,.5736), toAz=vec2(-.5736,.8192);
 float edge=C.r*25.5-1.14;
 float multi=step(7.8,edge);
 // The same signed station feeds the arrows, approach stripe and zebra.
 float along=abs(C.a)-100.-s;
 float ahead=abs(along);
 float openRoad=max(familyIs(family,6.),smoothstep(16.24,16.91,ahead));
 float onRoad=1.-smoothstep(edge-.04,edge,x);
 float grade=C.g;
 bool refinedWet=streetLook.z>.5;
 // Continuous world-space mottling across junctions. Subpixel aggregate
 // tends to its mean, never to a different random value every frame.
 float stone=1.-smoothstep(.012,.065,pixel);
 // An unbroken broad binder tonality carries at speed; separately oriented, metric
 // strata prevent a tessellated or repeated footprint through bends and junctions.
 vec2 mineral=vec2(dot(P.xz,toAx),dot(P.xz,toAz));
 float macro=noise(mineral*.045), low=noise(P.xz*vec2(.33,.23)+macro*.61);
 float patches=noise(U*vec2(.34,.059)+vec2(grade*7.,macro));
 float mid=0.,chip=0.,fine=0.;
 vec2 slope=vec2(0.),worldSlope=vec2(0.);
 if(roadTier>.5 && pixel<.48)
   mid=(noise(mineral*vec2(1.97,2.51))-.5)*(1.-smoothstep(.064,.48,pixel));
 if(roadTier>1.5 && pixel<.19){
   // Asphalt aggregate/normal is zero in unresolved pixels. Do not integrate high-
   // frequency variation in reflection or albedo if the footprint cannot resolve it.
   float weight=(1.-smoothstep(.021,.19,pixel));
   vec3 aggregate=aggregateRelief(mineral*(6.9+1.6*rural)+vec2(1.7,8.9));
   chip=aggregate.x*weight;
   vec2 n=(toAx*aggregate.y+toAz*aggregate.z)*weight;
   worldSlope=n;
   slope=vec2(dot(n,dx/max(length(dx),.00001)),dot(n,dy/max(length(dy),.00001)));
   if(roadTier>2.5 && pixel<.065) fine=(noise(P.xz*vec2(23.3,18.7))-.5)*stone;
 }
 // Two independently oriented scales, seamless across triangle/chunk boundaries.
 vec4 gravel=vec4(0.);
#ifdef NIGHTSHIFT_REMASTER
 bool heroRoad=roadTier>.5;
 float scanned=heroRoad && hasAggregate>1.5 ? 1. : 0.;
 float mineralFlecks=0., measuredRough=.84, scanCracks=0.;
 if(scanned>.5){
   // Real 4.04m intact asphalt and 3.00m fractured asphalt. The road family,
   // wear/patch fields and rotated survey orientation select the blend,
   // rather than copying the same brown surface into every neighbourhood.
   float balance=clamp(.13+.34*grade+.10*rural+.07*works+.18*(macro-.5),.075,.64);
   vec4 a=roadScan(P.xz*.2475+vec2(.17,.61),0.);
   vec4 b=roadScan(mineral*.441+vec2(.62,.23)+vec2(macro-.5,low-.5)*.11,1.);
   measuredRough=mix(a.b,b.b,balance);
   a-=vec4(.5,.5,.84,.5); b-=vec4(.5,.5,.84,.5);
   float fade=1.-smoothstep(.15,.51,pixel);
   // Deep photographed grooves stay visible, but asphalt cracks on the
   // 3 m survey must not become equally deep repeating diagonal trenches.
   scanCracks=smoothstep(.148,.278,-b.a)*balance*fade;
   b.a=max(b.a,-.132);
   gravel=mix(a,b,balance)*fade;
   vec2 n=mix(a.xy,toAx*b.x+toAz*b.y,balance);
   // Source channels encode true signed height slopes (scale 0.38).
   worldSlope=n*2.46*fade;
   slope=vec2(dot(worldSlope,dx/max(length(dx),.00001)),dot(worldSlope,dy/max(length(dy),.00001)));
   float exposed=length(n)+.31*length(a.xy-b.xy)+.047*max(0.,fine);
   mineralFlecks=smoothstep(.010,.055,exposed)*(1.-smoothstep(.046,.22,pixel));
 } else
#endif
 if(hasAggregate>.5){
   vec4 large=texture2D(aggregateTex,P.xz*.115);
   vec4 small=texture2D(aggregateTex,mineral*.457);
   gravel=(mix(large,small,.58)-vec4(.502))*(1.-smoothstep(.035,.33,pixel));
   vec2 detailN=vec2(dot(gravel.xy,dx/max(length(dx),.00001)),dot(gravel.xy,dy/max(length(dy),.00001)));
   slope=slope*.53+detailN*1.8;
   if(refinedWet)worldSlope=worldSlope*.53+gravel.xy*1.8;
 }
 float grit=(macro-.5)*.21+(low-.5)*.17+mid*.091+chip*(.079+.074*rural)+fine*.026+gravel.a*.13;
 float path=abs(x-(edge+1.14)*.323);
 path=mix(path,min(path,abs(x-edge*.737)),multi);
 float rubber=exp(-sq((path-.771+(patches-.5)*.21)*3.11))*openRoad*(.58+.37*patches);
 float gutter=smoothstep(edge+.14,edge+.93,x)*openRoad;
 float ruts=0.;
 if(refinedWet){
   ruts=wheelRuts(x,edge+1.14,multi,patches,footprint.x)*openRoad;
   rubber=mix(rubber,ruts*(.55+.38*patches),.74);
 }
 // Sealed joints and isolated sections of newer tar. Hold a few large
 // shapes under moving light without introducing screen-space speckle.
 float serviceStep=53.+grade*28.+rural*19., station=s+43.*grade;
 float band=floor(station/serviceStep), alongCell=mod(station,serviceStep);
 float seal=hash(vec2(band+11.,grade)), loc=hash(vec2(band+37.,grade));
 float repairSide=step(.5,hash(vec2(band,1.+grade)))*2.-1.;
 float rel=alongCell-mix(9.,serviceStep-9.,loc);
 float cut=abs(U.x-repairSide*(edge*(.25+.46*seal))-.024*rel)-(.72+seal*1.42+.1*mid);
 float transverse=abs(rel)-(1.4+4.5*seal)+low*.16;
 float joint=max(cut,transverse)+step(.51+.29*grade+.09*works,seal)*16.;
 float aa=max(.024,max(footprint.x,footprint.y));
 float repair=(1.-smoothstep(-aa,aa,joint))*openRoad;
 float bitumen=stripe(joint,.023,aa)*openRoad;
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   // A paving machine leaves a thin, intermittent cold joint. Placed once
   // in signed road coordinates; no hovering decal, collider or repeated mesh.
   float stripSide=sign(grade-.51);
   float seam=U.x-stripSide*edge*.51-.075*(low-.5)-.045*mid;
   float fresh=1.-smoothstep(.28,.62,patches+.12*mid);
   bitumen=max(bitumen,stripe(seam,.024+.015*fresh,footprint.x+.018*footprint.y)*
                         smoothstep(.24,.58,macro)*fresh*openRoad);
 }
#endif
 float course=smoothstep(.48,.60,patches+.18*mid)*grade*.115*openRoad;
 // Unbound stone near rural edges, pale expansion seams only on the airport
 // apron, and an older strip of ballast at quarry shoulders.
 float shoulder=smoothstep(edge-.04-forestLane*(.35+1.21*patches),edge+1.05,x)*rural;
 float weave=chip*.63+mid*.2;
 float fissure=0.,leak=0., expansion=0.;
 if(roadTier>.5 && d<155.){
   float off=repairSide*(edge*(.16+.43*seal));
   float axis=U.x-off-.29*sin(s*.71+3.*grade)-.19*(patches-.5)-.026*rel;
   fissure=stripe(axis,.021+grade*.018,max(footprint.x,.20*footprint.y))*
        (1.-smoothstep(2.,4.7,abs(rel+6.)))*step(.27,seal)*openRoad*(.4+.6*rural);
   float crack=axis-.084*rel-.031*mid-.062*(noise(vec2(s*3.5,grade))-.5);
   fissure=max(fissure,stripe(crack,.014,max(footprint.x,footprint.y*.45))*
         (1.-smoothstep(.1,1.93,abs(rel+5.)))*openRoad*step(.4,seal));
   float seam=repeatStroke(s+2.8,8.3,.024,footprint.y);
   expansion=apron*max(seam*smoothstep(edge*.53,edge*.57,x),stripe(abs(U.x)-edge*.56,.021,footprint.x));
   float viaduct=familyIs(floor(grade*255.+.5),91.)*step(124.,s)*step(s,388.);
   float jointLine=repeatStroke(s-14.,48.,.087,footprint.y);
   expansion=max(expansion,viaduct*jointLine);
   bitumen=max(bitumen,viaduct*repeatStroke(s-14.,48.,.166,footprint.y));
   float oil=length(vec2((U.x-off)*1.21,(rel+3.)*.48));
   leak=works*(1.-smoothstep(.37,1.14,oil+mid*.31))*step(.72,loc)*openRoad;
 }
 // Unplumbed road families have no drains or manholes. Their former
 // masks were identically zero, so avoid all service-cell noise/math.
 float lid=0.,rim=0.,castRibs=0.,drain=0.;
 if(plumbed>0. && openRoad>0.){
  float distanceToCurb=edge+1.14-x;
  #ifdef DRY_ASPHALT
  // The slot and channel occupy [.095, .543] m from the curb. Include
  // the entire filtered pixel, even for grazing views of distant drains.
  if(abs(distanceToCurb-.32)<.24+.5*footprint.x){
  #endif
  float channel=stripe(distanceToCurb-.51,.033,footprint.x);
  float slotSpan=24.+grade*9., slotCell=floor((s+signedSide*8.)/slotSpan);
  float outletPhase=mod(mod(slotCell,17.)*11.+floor(grade*255.+.5)*7.+signedSide*13.,37.)/37.;
  float slotZ=mod(s+signedSide*8.,slotSpan)-slotSpan*(.22+.56*outletPhase);
  float grate=stripe(distanceToCurb-.31,.215,footprint.x)*stripe(slotZ,.51,footprint.y);
  float slat=repeatStroke(slotZ,.108,.030,footprint.y);
  drain=clamp(grate*(.34+.59*slat)+.19*channel,0.,1.)*plumbed*openRoad;
  #ifdef DRY_ASPHALT
  }
  // Every manhole centre is between .30 and .43 of the lane edge.
  if(abs(U.x+edge*.365)<.066*abs(edge)+.39+aa){
  #endif
  float coverSpan=59.+grade*17., coverCell=floor(s/coverSpan);
  float coverZ=mod(s,coverSpan)-coverSpan*(.25+.5*hash(vec2(coverCell+7.,grade)));
  vec2 plate=vec2(U.x+edge*(.3+.13*hash(vec2(coverCell,grade))),coverZ);
  float coverDist=length(plate);
  lid=(1.-smoothstep(.385-aa,.385+aa,coverDist))*plumbed*openRoad;
  rim=stripe(coverDist-.36,.022,aa);
  if(roadTier>1.5 && d<42. && lid>.0001){
   float flange=stripe(coverDist-.282,.012,aa);
   // Intersect raised cast ridges with the circular plate (no geometry or z offset).
   float ridges=repeatStroke(dot(plate,vec2(.707,.707)),.082,.009,aa);
   castRibs=flange+(.22+.31*(1.-smoothstep(.26,.30,coverDist)))*ridges;
  }
  #ifdef DRY_ASPHALT
  }
  #endif
 }
 float dark=1.-.19*rubber-.18*repair-.29*bitumen-.24*fissure-.23*leak-.29*expansion;
 dark*=1.-drain*.78-lid*(.20+.25*rim);
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   float join=stripe(x-edge-1.085,.026,footprint.x)*openRoad*plumbed;
   dark*=1.-.075*scanCracks-.24*join;
 }
#endif
 float variation=.52+grit+course-rubber*.062;
 vec3 aggregate=aggregateColor(family,grade);
 aggregate=mix(aggregate,vec3(.133,.125,.104),shoulder*(.48+.31*macro));
 aggregate=mix(aggregate,vec3(.106,.111,.121),apron*smoothstep(edge*.53,edge*.57,x)*.65);
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   float luminance=dot(aggregate,vec3(.23,.65,.12));
   aggregate=mix(aggregate,luminance*vec3(.98,1.,1.035),.57-.21*shoulder);
 }
#endif
 vec3 c=aggregate*(.93+grit-.081*rubber+course)+lid*(vec3(.016,.010,.008)+castRibs*vec3(.042,.035,.027));
 c*=(1.-wet*.32)*dark*(vec3(.46,.51,.54)+fillLight*vec3(1.,.89,.7));
#ifdef NIGHTSHIFT_REMASTER
 // A photographed wet aggregate is still a diffuse substrate below an
 // optically separate water film. Neutral mineral avoids coloured rubber.
 float stoneTone=clamp(3.72*gravel.a+.16*mid+.18*chip+.22*fine,-.47,.72);
 if(heroRoad){
   float binder=(1.-.33*rubber)*(1.-.40*repair)*(1.-.70*lid);
   c*=1.+stoneTone*.85*binder;
   c+=(vec3(.024,.025,.026)+.030*fillLight)*binder*(1.-.40*wet)*
      (.91+stoneTone+.28*(low-.5))*dark;
   // Mineral peaks scatter through the binder even away from a direct
   // lamp's reflection. Make their small resolved fraction distinct.
   c+=mineralFlecks*vec3(.011,.013,.015)*binder*dark*(1.-.38*wet);
 }
#endif
 // Service alleys have no public-road paint in any tier; their previous
 // final family mask was zero, including intersections.
 float white=0.,yellow=0.;
 if(familyIs(family,6.)<.5){
  float line=stripe(x-edge*.5,.078,footprint.x);
  float dashed=repeatStroke(s-1.9,9.,1.9,footprint.y);
  white=max(multi*line*dashed,stripe(x-edge,.112,footprint.x));
  yellow=stripe(x-.14,.063,footprint.x);
  // Single faded centre dashes on the mill road and stream road. Narrower
  // tracks retain edge guidance, with bare aggregate between the wheel ruts.
  if(forestLane>.5){
    float faded=.32+.35*patches;
    white=max(white*.46,step(4.86,edge)*stripe(x,.093,footprint.x)*dashed)*faded;
    yellow=0.;
  }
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
    float zebra=repeatStroke(U.x,1.23,.278,footprint.x)*stripe(ahead-${zebraCentre},${zebraHalf},footprint.y);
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
 }
 // Chip only the paint, never its authority/position. Keep silhouettes legible
 // ahead of the car, where antipixel stripe integration already handles distance.
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   // Abrasion follows mineral peaks and tyre tracks. Fade the individual
   // flecks to mean coverage at distance; all legal stripe extents stay true.
   float nearInk=1.-smoothstep(.05,.41,pixel);
   float chips=smoothstep(.047,.23,gravel.a*1.72+chip*.37+mid*.14+.17*(patches-.5)+.15*mineralFlecks+.21*scanCracks);
   float age=.09+.091*grade+.055*rubber;
   float integrity=1.-age-nearInk*(.64-.13*grade)*chips;
   white*=integrity; yellow*=integrity;
 }
#endif
 float wear=(.11+.16*grade)*smoothstep(.04,.29,chip+.33*mid)*openRoad;
 float coat=(.74+grit*.27+.09*mid-wear)*(1.-smoothstep(109.,280.,d));
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   // Dull ochre/ivory at rest. Retroreflective beads return headlamp
   // illumination below, rather than making unlit lane paint self-luminous.
   c+=(white*vec3(.55,.56,.53)+yellow*vec3(.89,.59,.21))*coat*(.82-.10*wet);
 } else
#endif
 c+=(white*vec3(.51,.62,.69)+yellow*vec3(.96,.61,.19))*coat*(1.-.136*wet);
 vec4 poolLight=irradiance(P);
#if defined(NIGHTSHIFT_REMASTER) && defined(DIRECT_LIGHT_FIELD)
 vec3 fieldDirection;float fieldSpread;
 vec3 fieldLight=worldLamp(P,fieldDirection,fieldSpread);
#ifdef NIGHTSHIFT_HIGH
 float hotRoad=smoothstep(.20,.52,max(fieldLight.r,max(fieldLight.g,fieldLight.b)));
#endif
 if(heroRoad){
   vec3 gn=N*inversesqrt(max(.00001,dot(N,N)));
   if(gn.y<0.)gn=-gn;
   float ndl=max(0.,dot(gn,fieldDirection));
   c+=sqrt(max(vec3(0.),fieldLight))*(.008+aggregate*.22)*ndl*
      (1.-.68*poolLight.a)*(.77+.23*stoneTone);
 }
#endif
 // The local pools and shadowed intervals have the same emitters as the
 // rest of the world. Refined asphalt gets a restrained brighter diffuse
 // pool next to a darker wet substrate (not a district-wide neon wash).
 float lampDiffuse=refinedWet?.342-.064*wet:.342-.125*wet;
 c+=poolLight.rgb*(.754+grit)*lampDiffuse*mix(1.,dark,.73);
 #ifdef BOUNCE_FIELD
 vec3 spill=bounceIrradiance(P,vec3(0.,1.,0.));
 c=sqrt(c*c+spill/(1.+spill*4.)*(.22+aggregate*.66)*(1.-.38*wet));
 #endif
 // Shallow depressions retain a more specular film. Low frequency slope
 // controls image displacement, fine texture only changes reflectance.
 vec4 basins=vec4(.19*sin(P.x*.74+P.z*.21),.16*cos(P.z*.57-P.x*.11),
                 .12*sin(P.x*1.92+P.z*1.31),.05*sin(P.x*3.2-P.z*.92));
 float basin=.48+basins.x+basins.y+basins.z+basins.w;
 if(refinedWet && pixel>.09){
   // The last two harmonics have wavelengths near 2 m, so their contrast
   // falls away in the road's grazing-angle footprint first. Preserve
   // the large basins well beyond the aggregate texture's visible range.
   vec4 band=1.-smoothstep(vec4(1.1,1.45,.30,.18),vec4(5.0,6.0,1.25,.82),vec4(pixel));
   basin=.48+dot(basins,band);
 }
 // Hydrology remains the shared five-harmonic basin; persistent wetness and
 // instantaneous rain are independent inputs, so a drying surface has no falling drops.
 float poolDepth=wet*smoothstep(.73,.87,basin+.13*wet)*step(.08,wet);
 #ifdef NIGHTSHIFT_HIGH
 if(refinedWet){
   // Crown drains first. Preserve the grip basin and shelter mask while
   // letting the optical film retreat to ruts, joints and depressed edges.
   float retention=sat(.12+.68*smoothstep(.31,.86,basin)+.28*gutter+.23*ruts-.35*drain);
   float skin=mix(moisture.x,moisture.y,retention);
   wet=mix(wet,skin*(1.-roof.y),.74);
   poolDepth=max(poolDepth,.64*wet*smoothstep(.75,.9,basin+.10*wet));
 }
 #endif
 float pool, rough, runoff=wet, coverage=wet;
 float fres, film=0.;
 vec3 toward=(eye-P)/max(.001,d);
 vec3 rn=N*inversesqrt(max(.00001,dot(N,N)));
 if(rn.y<0.)rn=-rn;
 vec3 rnWet=rn;
 float reflectWeight=0.;
#ifdef NIGHTSHIFT_REMASTER
 vec3 lampEnergy=vec3(0.),tailEnergy=vec3(0.);
#endif
 if(refinedWet){
   float paint=sat(white+yellow);
   float dryRough=clamp(.62+.31*(low-.5)+.17*rural+.12*grade+.29*gravel.b-.11*rubber+.10*repair-.09*leak,.34,.95);
#ifdef NIGHTSHIFT_REMASTER
   if(scanned>.5)dryRough=mix(dryRough,clamp(measuredRough-.09*rubber+.03*repair,.43,.95),.64);
#endif
   vec4 layer=wetPavement(wet,basin,poolDepth,gutter,ruts,plumbed,rubber,repair,drain,lid,paint,dryRough,pixel,low);
   pool=layer.x; coverage=layer.y; rough=layer.z; runoff=layer.w;
   #ifdef NIGHTSHIFT_HIGH
   // Cast iron and thermoplastic line paint have separate microsurface
   // responses. Reveal polished rib tops while cavities stay rough.
   float iron=sat(lid+drain);
   float polished=sat(castRibs*.63+.37+grit);
   float ironRough=mix(.64,.32,polished)*(1.-.42*wet);
   rough=mix(rough,mix(.48,.18,coverage),sat(paint)*.72);
   rough=mix(rough,ironRough,iron);
   c*=1.-.19*iron*(1.-polished);
   #endif
#ifdef NIGHTSHIFT_REMASTER
   if(heroRoad && wet>.001){
     // Water collects first in the low, porous binder between chips and
     // along compressed tracks. Geometric depth / grip remain authoritative.
     float hollow=sat(.53-.56*(low-.5)-gravel.a*2.28-gravel.b*.44+.16*ruts);
     float gaps=smoothstep(.19,.80,hollow);
     pool*=mix(.65,1.,gaps);
     coverage=max(pool,coverage*(.58+.42*gaps));
     rough=clamp(mix(rough,.25+.36*measuredRough,wet*(1.-pool)*gaps*.39)+gravel.b*.17-.064*rubber,.105,.94);
     runoff=sat(coverage*(.23+.77*coverage)*(1.-.54*rough)*(.58+.42*gaps));
   }
#endif
   // Mip-filtered aggregate changes the world normal here, not just the
   // screen-noise offset. Standing water suppresses exposed micro relief.
   // Keep the geometric normal for shadows and projected headlamp receivers.
   if(roadTier>1.5 && pixel<.33){
     vec3 detail=vec3(worldSlope.x,0.,worldSlope.y);
     detail-=rn*dot(rn,detail);
     rnWet=normalize(rn-detail*.026*(1.-.87*pool)*mix(.96,.52,coverage));
#ifdef NIGHTSHIFT_REMASTER
     if(scanned>.5){
       // Shallow water conforms to exposed aggregate. Deep standing water
       // damps microfacets instead of randomly offsetting the whole mirror.
       rnWet=normalize(rn-detail*mix(.71,.095,pool)*mix(1.,.62,coverage));
     }
#endif
   }
   vec2 optics=wetFresnel(dot(rnWet,toward),coverage,pool,rough);
   fres=optics.x; reflectWeight=optics.y;
#ifdef NIGHTSHIFT_REMASTER
   // Standing water can retain a coherent image. Damp aggregate reflects
   // principally finite lights; soften the large-scale facade imprint.
   if(heroRoad)reflectWeight*=mix(.26,.89,smoothstep(.24,.86,pool+.32*coverage));
#endif
   c*=1.-.12*pool;
 }else {
   // Preserve the inexpensive existing Low/Medium and custom-off path.
   pool=max(poolDepth,.53*wet*gutter*smoothstep(.48,.7,basin));
   rough=clamp(.59+.31*(low-.5)+.17*rural+.12*grade+.29*gravel.b-.13*rubber-.43*pool+.10*repair-.17*lid-.09*leak,.12,.94);
   fres=pow(1.-sat((eye.y-P.y)/max(.1,d)),3.);
   film=(.006+.017*fres+runoff*(.401+.298*fres)+pool*.351)*(1.-.45*(white+yellow));
#ifdef NIGHTSHIFT_REMASTER
   if(heroRoad && wet>.001){
     // Medium retains its single planar tap, without SSR or finite-light
     // receiver loops. Porosity and puddle depth separate the dark damp
     // aggregate from the coherent wet highlights in that existing capture.
     float gaps=smoothstep(.16,.83,.56-.48*(low-.5)-gravel.a*2.14-gravel.b*.25);
     float smoothFilm=smoothstep(.13,.58,pool);
     rough=clamp(rough+.08*(1.-smoothFilm)+gravel.b*.14,.12,.94);
     runoff=wet*(.24+.76*max(smoothFilm,.64*gaps));
     coverage=max(pool,wet*(.20+.42*gaps));
     if(scanned>.5){
       vec3 detail=vec3(worldSlope.x,0.,worldSlope.y);
       detail-=rn*dot(rn,detail);
       rnWet=normalize(rn-detail*mix(.44,.075,pool));
       fres=pow(1.-sat(dot(rnWet,toward)),3.);
     }
     film=(.006+.017*fres+runoff*(.401+.298*fres)+pool*.351)*
          (1.-.45*(white+yellow))*mix(.44,.94,smoothFilm);
   }
#endif
 }
 #if defined(NIGHTSHIFT_HIGH) && !defined(LITE_STREET)
 // Fold unresolved aggregate into roughness before sampling any highlight.
 // Derivatives are evaluated outside the material-specific branches.
 vec3 nxWet=dFdx(rnWet),nyWet=dFdy(rnWet);
 float normalVariance=min(.052,.33*(dot(nxWet,nxWet)+dot(nyWet,nyWet)));
 rough=sqrt(rough*rough+normalVariance*wet*(1.-.86*pool));
 #endif
 vec3 mir=vec3(0.);
 float captureEdge=1.;
 // Planar capture contributes exactly zero past the existing confidence
 // support. Do not evaluate rain ripple math / sample the render target there.
 // This is the same 112m fade, not a shorter reflection distance.
 float screenFade=smoothstep(.0,.065,min(min(screen.x,screen.y),min(1.-screen.x,1.-screen.y)));
 #ifndef LITE_STREET
 if(wet>0. && mirrors>.5 && screenFade>0. && d<112.){
   vec2 ripples=vec2(macro-.5,mid+.47*(low-.5));
   float rain=climate.y*(1.-roof.x),drops=0.;
   if(roadTier>1.5 && rain>.03 && stone>.01)
     drops=(noise(P.xz*14.+vec2(.58,1.33)*time)-.5)*rain*stone;
   float jitter=(weave*.13+fine*.16)*(.82-.57*pool);
   vec2 uv=screen+(ripples+vec2(jitter,-jitter))*vec2(.009,.033)*rough+
      slope*vec2(.0009,.0023)*(1.-pool*.71)*rough+vec2(.0021,.0072)*pool*drops;
#ifdef NIGHTSHIFT_REMASTER
   if(scanned>.5){
     // Perspective elongation and normal-driven breakup hide hard building
     // silhouettes in damp grit while coherent pools still hold their image.
     uv+=slope*vec2(.029,.074)*(1.-.87*pool)*(.37+.63*rough);
   }
#endif
   // A ripple is a short expanding ring inside a world-anchored puddle.
   // Stationary seeds don't skate with the driver. Safe margins around each
   // centre and a subpixel fade prevent grid seams and far-away moire.
   if(roadTier>1.5 && pool>.13 && rain>.04 && pixel<.087){
     vec2 cell=P.xz*1.84, id=floor(cell);
     vec2 delta=fract(cell)-(.39+.22*vec2(hash(id+1.7),hash(id+14.9)));
     float phase=fract(time*(.91+.37*hash(id-2.))+hash(id));
     float radius=length(delta), err=radius-mix(.028,.35,phase);
     float wave=(1.-smoothstep(.015,.031+pixel*1.5,abs(err)))*sin(err*76.)*(1.-phase);
     #ifdef NIGHTSHIFT_HIGH
     // A lower-amplitude secondary front trails the first impact.
     float echo=err+.078;
     float crest=1.-smoothstep(.014,.036+pixel,abs(echo));
     wave+=.51*crest*sin(echo*65.)*smoothstep(.21,.38,phase)*(1.-phase);
     float impact=(1.-smoothstep(.03,.08+pixel,radius))*smoothstep(.0,.026,phase)*(1.-smoothstep(.035,.18,phase));
     c+=pool*rain*impact*(vec3(.098,.126,.17)+poolLight.rgb*.27)*(1.-smoothstep(.017,.06,pixel));
     #endif
     uv+=delta/max(radius,.024)*wave*pool*rain*(1.-smoothstep(.021,.087,pixel))*vec2(.0023,.0046);
   }
   vec2 blur=vec2(refinedWet?.0015:.0011,refinedWet?.024:.0105)*rough*
       (1.-smoothstep(25.,130.,d));
   mir=texture2D(reflection,clamp(uv,.002,.998)).rgb;
   if(roadTier>1.5 && (!refinedWet || rough>.22)){
     vec3 a=texture2D(reflection,clamp(uv+blur,.002,.998)).rgb;
     vec3 b=texture2D(reflection,clamp(uv-blur,.002,.998)).rgb;
     if(refinedWet) {
       // Rough tarmac stretches coloured light towards the viewer rather
       // than blurring the whole planar capture uniformly. Average energy,
       // not display colours: thin signs remain luminous in their streaks.
       mir=sqrt(mir*mir*.44+(a*a+b*b)*.28);
       if(roadTier>2.5 && rough>.35){
         vec2 wide=vec2(blur.x*2.9,blur.y*2.1);
         a=texture2D(reflection,clamp(uv+wide,.002,.998)).rgb;
         b=texture2D(reflection,clamp(uv-wide,.002,.998)).rgb;
         mir=sqrt(mir*mir*.80+(a*a+b*b)*.10);
       }
     }else{
       mir=mir*.48+.26*(a+b);
       if(roadTier>2.5)mir=mir*.82+.09*(texture2D(reflection,clamp(uv+2.3*blur,.002,.998)).rgb+
                                      texture2D(reflection,clamp(uv-2.3*blur,.002,.998)).rgb);
     }
   }
   if(refinedWet){
     vec2 margin=min(uv,1.-uv)-blur*(roadTier>2.5?2.1:1.);
     // Never stretch a clamped edge texel into a wet stripe. The local light
     // field seamlessly takes over beyond the reliable capture.
     captureEdge=smoothstep(.002,.046,min(margin.x,margin.y));
   }
 }
 #endif
 vec3 reflected=reflect(-toward,rnWet);
 vec4 indirect=incidentProbe(P.xz,reflected);
 c+=indirect.a*aggregate*.159;
 // Off-plane rays and rays leaving the image keep the local light field.
 float reliability=screenFade;
 reliability*=captureEdge*(1.-smoothstep(39.,112.,d));
 vec3 fallback=airGlow*.54+indirect.rgb*(.46+.41*fres)+poolLight.rgb*.21;
 #ifdef DISTRICT_FIELD
 if(refinedWet && wet>.025){
   vec3 band=districtReflection(P,reflected,rough);
   fallback+=band*(.45+.66*coverage);
   mir+=band*(.07+.16*pool);
 }
 #endif
 if(wet>0.){
 mir=mix(fallback,mir,reliability*step(.5,mirrors));
 #ifdef NIGHTSHIFT_REMASTER
 if(!refinedWet && heroRoad){
   float R=clamp(.019+.36*film+.041*pool,0.,.68)*(1.-.38*drain);
   c=sqrt(max(vec3(0.),c*c*(1.-R)+min(mir*mir,vec3(3.))*R));
 }else
 #endif
 if(!refinedWet)c+=mir*(mir*film+mix(.003,.119,runoff))*(1.-.24*repair-.38*drain);
 else {
   // Blend independent local radiance into the reflection before allocating
   // dielectric energy. A functioning planar capture already contains many
   // fixtures: its confidence reduces duplicate analytic light.
   float nearLight=(1.-smoothstep(17.,32.,d))*(.46+.54*(1.-reliability*step(.5,mirrors)));
   #ifdef FIXTURE_GRID
   if(roadTier>1.5 && wet>.04 && d<108.){
   #else
   if(roadTier>1.5 && wet>.04 && d<32.){
   #endif
     if(hasSurfaceBars())
#ifdef NIGHTSHIFT_REMASTER
       {
#if defined(NIGHTSHIFT_HIGH) || defined(NIGHTSHIFT_ULTRA)
         vec3 glint=min(roadLampLobes(P,rnWet,toward,rough,pool,coverage),vec3(3.4));
#else
         // Explicit custom Medium with asphalt>=2 and refined wet material
         // can retain its original finite-light receiver. Named Medium
         // never runs this block; its directional field has no loop.
         vec3 glint=min(paintLights(P,rnWet,reflected,vec3(0.),rough)*1.95,vec3(3.1));
#endif
         float power=wet*(.53+.47*coverage)*(.19+.91*fres)*(1.-.67*drain)*
                #ifdef FIXTURE_GRID
                (.80+.20*nearLight)*stripWeight(d);
                #else
                (.80+.20*nearLight)*(1.-smoothstep(24.,32.,d));
                #endif
         lampEnergy=glint*glint*power*(.49+1.12*mineralFlecks);
       }
#else
       mir+=min(paintLights(P,rnWet,reflected,vec3(0.),rough),vec3(1.7))*.95*nearLight;
#endif
     if(d<32. && streetLook.x>.5 && coverage>.06){
       float glow=roadHeadlight(driver,beamMount,P,reflected,rough)+
          roadHeadlight(beamPeerA,mountPeerA,P,reflected,rough)+
          roadHeadlight(beamPeerB,mountPeerB,P,reflected,rough);
       mir+=vec3(.80,.91,1.)*min(1.6,glow)*nearLight*1.16;
     }
#ifdef NIGHTSHIFT_REMASTER
     if(d<32. && areaPractical.w>.5 && (heroRoad?coverage>.025:runoff>.045)){
       // Reuse the proven three-car finite reflector evaluation. No duplicate
       // unrolled pair loops in the high-end road program.
       vec3 rubyRay=normalize(mix(reflect(-toward,rn),reflected,.69+.12*pool));
       vec3 ruby=localTailMirrors(P,heroRoad?rubyRay:reflected,heroRoad?rough*.97+.57:rough);
       if(heroRoad){
         float amount=wet*(.42+.58*coverage)*(.23+.43*fres)*(1.-.72*drain)*
                    (1.-smoothstep(17.,32.,d))*(.40+.78*max(mineralFlecks,pool));
         tailEnergy=min(ruby*ruby*35.,vec3(4.5))*amount;
       } else mir+=ruby*nearLight*.96;
     }
#else
     if(areaPractical.w>.5 && runoff>.045)
       mir+=localTailMirrors(P,reflected,rough)*nearLight*.96;
#endif
   }
   // Existing source colours are display referred. Approximate linear energy
   // with squares; never multiply the source colour by itself *after* adding
   // diffuse colour. Take energy from the substrate for the reflected layer.
   float R=reflectWeight*(1.-.24*repair-.67*drain);
#if defined(NIGHTSHIFT_HIGH) && defined(DIRECT_LIGHT_FIELD)
   // Close high-flux fixtures already have the directional light receiver.
   // Do not reproduce its entire broad amber image in the damp binder.
   if(heroRoad)R*=mix(1.,.28+.50*pool,hotRoad);
#endif
#ifdef NIGHTSHIFT_REMASTER
   if(heroRoad){
     float neutral=dot(mir,vec3(.22,.64,.14));
     mir=mix(vec3(neutral),mir,mix(.79,.98,pool));
   }
#endif
   c=sqrt(max(vec3(0.),c*c*(1.-R)+min(mir*mir,vec3(4.))*R));
 }
 }
 if(areaPractical.w>.5 && roadTier>1.5 && d<39.){
    float reach=1.-smoothstep(26.,39.,d);
    c+=areaPractical.rgb*poolLight.rgb*(.045+.17*runoff)*(1.-.78*poolLight.a)*reach;
    if(!refinedWet && runoff>.065)c+=localTailMirrors(P,reflected,rough)*(.22+.58*runoff)*reach;
 }
 #ifdef FIXTURE_GRID
 if(!refinedWet && roadTier>1.5 && d<108. && wet>.04 && hasSurfaceBars()){
   vec3 strip=paintLights(P,rn,reflected,aggregate,rough);
   c+=strip*(.16+.14*pool)*film*stripWeight(d);
 }
 #else
 if(!refinedWet && roadTier>1.5 && d<29. && wet>.04 && lightBars[0].w>.0){
   vec3 strip=paintLights(P,rn,reflected,aggregate,rough);
   c+=strip*(.16+.14*pool)*film*(1.-smoothstep(17.,29.,d));
 }
 #endif
 c+=leak*(.025+.053*wet)*(.48+.46*cos(vec3(0.,2.1,4.2)+14.*low+fres*8.));
 float beam=streetLook.x>.5?dippedBeam(P,rn)+peerBeams(P,rn)*.69:head(local(driver,P));
 #if defined(FIXTURE_GRID) && defined(NIGHTSHIFT_REMASTER)
 if(streetLook.x>.5 && directFieldReady>.5){
   float receive=max(0.,dot(rn,fieldDirection));
   c+=fieldLight*min(1.,.46/(.72+hotRoad))*(.19+aggregate*.55)*receive*(1.-poolLight.a*.62)*(1.-smoothstep(98.,175.,d));
 }
 else
 #endif
 if(streetLook.x>.5 && d<34.) c+=fixtureBounce(P,rn,poolLight)*(.19+aggregate*.55)*(1.-smoothstep(23.,34.,d));
 c+=vec3(.302,.317,.328)*beam*(.962+grit+.071*rubber)*mix(1.,dark,.52);
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad){
   // Grit modulates real incident light, not an unlit noise overlay. Keep
   // it present in rough damp areas and let standing water mask it smoothly.
   float relief=stoneTone*(1.-.80*pool)*(1.-.48*repair)*(1.-.65*lid);
   c+=relief*(vec3(.036,.039,.042)+poolLight.rgb*.195+vec3(.20)*beam);
   c+=mineralFlecks*(1.-.72*pool)*(vec3(.005,.006,.007)+poolLight.rgb*.17+vec3(.08)*beam);
   #ifdef NIGHTSHIFT_HIGH
   // Retroreflective beads return a narrower, cool core towards the driver.
   float retro=pow(sat(dot(toward,normalize(vec3(driver.x,beamMount.x,driver.y)-P+vec3(.0001)))),18.);
   c+=beam*retro*(1.-.73*pool)*coat*(white*vec3(.19,.21,.23)+yellow*vec3(.20,.14,.042));
   #endif
   float beads=(.42+.58*sat(beam*1.6+.48*dot(poolLight.rgb,vec3(.24,.55,.21))))*(1.-.36*pool);
   c+=(white*vec3(.61,.63,.63)+yellow*vec3(.98,.71,.30))*coat*beads*
      (beam*.81+.22*dot(poolLight.rgb,vec3(.24,.55,.21)));
   c=max(c,vec3(0.));
 }
#endif
 c*=1.-(refinedWet?.24+.15*drain:.39)*gutter;
 // Service courts use metric joints, recessed gratings and worn paint.
 // Apply the relief after headlight accumulation so the seams stay legible.
 bool service=familyIs(family,6.)>.5;
 float intoBay=x-edge-1.14;
 if((service || intoBay>0.) && d<85.){
   float border=service ? edge+1.14-x : intoBay;
   float u=service ? U.x : intoBay;
   float size=service ? (grade<.6?1.28:1.94) : 2.8;
   float course=service ? (grade<.6?1.62:3.7) : 3.2;
   float jointX=repeatStroke(u,size,.017,footprint.x);
   float jointZ=repeatStroke(s,course,.021,footprint.y);
   float bevel=repeatStroke(s-.038,course,.018,footprint.y);
   float panel=(hash(floor(vec2(u/size,s/course)))-.5)*(1.-smoothstep(.24,.78,pixel));
   float track=service ? abs(x-.82) : abs(abs(intoBay-2.9)-.82);
   float worn=1.-smoothstep(.08,.35,track+.065*mid);
   vec3 concrete=service ? mix(vec3(.088,.121,.153),vec3(.147,.112,.079),grade) : vec3(.123,.132,.142);
   vec3 slab=c*(1.16+.22*panel-.18*worn)+concrete*(.42+grit+.16*panel)*(1.-.42*wet);
   float roughStone=pixel<.13?(noise(mineral*14.6)-.5)*(1.-smoothstep(.025,.13,pixel)):0.;
   slab*=1.+roughStone*.32-.48*max(jointX,jointZ)+.19*bevel;
   // Cast-iron inspection covers recessed between the wheel tracks.
   if(service && abs(u)<.62){
     float r=length(vec2(u,mod(s+5.,19.2)-9.6));
     float cap=1.-smoothstep(.375,.40+pixel*.46,r);
     float ring=stripe(r-.36,.023,pixel);
     float knurl=repeatStroke(u+s,.127,.017,footprint.x+footprint.y)
                +repeatStroke(u-s,.127,.017,footprint.x+footprint.y);
     slab=mix(slab,slab*(.43+.18*knurl)+vec3(.042,.047,.051)*ring,cap);
   }
   float channel=stripe(border-.33,.158,footprint.x);
   float slots=repeatStroke(s,.137,.037,footprint.y)*stripe(border-.33,.114,footprint.x);
   slab=mix(slab,slab*.47+vec3(.045,.056,.061),channel);
   slab*=1.-.78*slots;
   float line=stripe(border-.72,.056,footprint.x);
   float zone=repeatStroke(s,12.8,1.56,footprint.y);
   float hatch=repeatStroke(s+border,.64,.115,footprint.x+footprint.y);
   float paint=service ? line*(.48+.52*repeatStroke(s,3.2,1.08,footprint.y)) :
        max(line,repeatStroke(s,3.2,.056,footprint.y)*stripe(border-2.82,1.89,footprint.x));
   if(!service || grade>.74)
     paint=max(paint,hatch*zone*stripe(border-1.12,.32,footprint.x));
   vec3 ink=service && grade<.43?vec3(.46,.64,.69):vec3(.75,.49,.15);
   slab=mix(slab,slab*1.28+ink*(.35+.23*low),paint*clamp(.73+grit+mid*.44,0.,1.));
   float fade=(1.-smoothstep(50.,85.,d))*(service?1.:smoothstep(0.,.22,intoBay));
   c=mix(c,slab,fade);
 }
 float shade=0.;
 for(int i=0;i<8;i++){
 // View appends this exact, non-road sentinel only after its active
 // car poses. Its contributions already underflow to zero across the
 // entire road domain; stop rather than run six unused car receivers.
 if(all(equal(cars[i],vec4(-5000.,0.,0.,1.))))break;
 vec2 t=local(cars[i],P);
 // Reject only sub-pixel contributions. Headlights below retain their full range.
 if(abs(t.x)<2.6 && abs(t.y)<5.3){
   vec2 q=t*vec2(.87,.43);
   shade=max(shade,exp(-dot(q*q,q*q)));
 }
 if(wet>0. && abs(t.x)<2.1 && abs(t.y+2.32)<22.){
 float strip=exp(-sq((abs(t.x)-.72)*3.5));
 // A near car with the analytic tail emitter does not also paint a fixed
 // red strip onto the road. Distant/unselected traffic retains the cheap cue.
 bool emitter=refinedWet && areaPractical.w>.5 && roadTier>1.5 && d<32. &&
    (distance(cars[i].xy,driver.xy)<.15 ||
    (mountPeerA.w>0. && distance(cars[i].xy,beamPeerA.xy)<.15) ||
    (mountPeerB.w>0. && distance(cars[i].xy,beamPeerB.xy)<.15));
#ifdef NIGHTSHIFT_REMASTER
 if(heroRoad && emitter)
   c+=vec3(1.,.014,.008)*strip*exp(-abs(t.y+2.32)*.65)*wet*(.15+variation*.52)*smoothstep(17.,32.,d);
 else
#endif
 c+=vec3(1.,.014,.008)*strip*exp(-abs(t.y+2.32)*.65)*wet*(.15+variation*.52)*
    (emitter ? 1.-.83*(1.-smoothstep(17.,32.,d)) : 1.);
 }
 if(i!=0 && (streetLook.x<.5 || (distance(cars[i].xy,beamPeerA.xy)>.15 && distance(cars[i].xy,beamPeerB.xy)>.15))) c+=vec3(.14,.22,.3)*head(t);
 }
 c+=strobes()*(.29+wet*.48)*(1.04+grit);
 c*=1.-max(.94*shade,.54*roadCast(P));
 c*=1.-poolLight.a*.61;
#ifdef NIGHTSHIFT_REMASTER
 // Radiance from finite lamps is separate from the ambient car contact
 // shadow. Source visibility tests in the pair reject the car's footprint.
 // Keep street light occlusion under the car and cap the brightest glints.
 if(heroRoad && wet>.04){
#ifdef DIRECT_LIGHT_FIELD
   // One shared, world-anchored source-direction sample: preserve the long
   // reflection of a real distant lamp even after it leaves the car's
   // finite-emitter array. Fade to the better near evaluation continuously.
   if(fieldDirection.y>.045 && max(fieldLight.r,max(fieldLight.g,fieldLight.b))>.001){
     float fresFilm=wetFresnel(max(0.,dot(rnWet,toward)),coverage,pool,rough).x;
     // The averaged field is deliberately conservative when several strong
     // close practicals overlap. Compress their wide lobe shoulder, not the
     // small hot core or the weaker real sources in the port's far field.
     float sourcePower=max(fieldLight.r,max(fieldLight.g,fieldLight.b));
#ifdef NIGHTSHIFT_HIGH
     float lobe=roadWetLobe(rnWet,toward,fieldDirection,rough*mix(1.,.34,hotRoad),
                           mix(.021+.041*fieldSpread,.008+.012*fieldSpread,hotRoad),pool,fieldSpread);
     // Keep the tight specular core of the real luminaire but suppress
     // the broad high-energy shoulder before and after near/far selection.
     float core=smoothstep(2.40,4.35,lobe);
#else
     float crowded=smoothstep(.22,.72,sourcePower);
     float lobe=roadWetLobe(rnWet,toward,fieldDirection,rough*mix(1.,.67,crowded),
                           .021+(.041-.022*crowded)*fieldSpread,pool,fieldSpread);
#endif
     float filmPower=wet*(.46+.54*coverage)*(.18+.94*fresFilm)*(1.-.67*drain);
#ifdef NIGHTSHIFT_HIGH
     float shoulderKnee=1.+max(0.,sourcePower-.16)*(9.5-8.*core);
#else
     float shoulderKnee=1.+max(0.,sourcePower-.16)*(6.8-5.8*min(1.,lobe*lobe/16.));
#endif
     vec3 farEnergy=min(fieldLight*min(24.,lobe*lobe)*.91/shoulderKnee,vec3(5.5))*filmPower*(.47+1.13*mineralFlecks);
     float nearMagnitude=max(lampEnergy.r,max(lampEnergy.g,lampEnergy.b))-.28*max(farEnergy.r,max(farEnergy.g,farEnergy.b));
     #ifdef FIXTURE_GRID
     float nearTrust=stripWeight(d)*smoothstep(.014,.22,nearMagnitude);
     #else
     float nearTrust=(1.-smoothstep(20.,32.,d))*smoothstep(.014,.22,nearMagnitude);
     #endif
     lampEnergy=mix(farEnergy,lampEnergy,nearTrust);
#ifdef NIGHTSHIFT_HIGH
     // Compress the *chosen* light too: otherwise a strong six-bar near
     // fallback immediately recreates the broad field shoulder. Real small
     // peaks retain their hue; the faint porous reflection goes neutral.
     float shoulder=hotRoad*(1.-core);
     lampEnergy*=1.-.79*shoulder;
     float mineralLight=dot(lampEnergy,vec3(.23,.65,.12));
     lampEnergy=mix(lampEnergy,vec3(mineralLight)*vec3(.98,1.,1.04),shoulder*.55);
#endif
   }
#endif
   vec3 light=lampEnergy*(1.-.91*shade)*(1.-.61*poolLight.a)+tailEnergy*(1.-.46*shade);
   c=sqrt(max(vec3(0.),c*c+light));
 }
#endif
 c*=.84+.16*onRoad;
 c+=neonBounce(wet,max(runoff,pool),rough,grit+mid*.46+chip*.18)*(1.-.49*shade-.18*drain);
 // Postprocess can select exposed, wet asphalt without a new geometry pass.
 // The opaque shader still writes depth; reserve a band separate from glazing.
 float wetTag=1.;
 if(wetSSR>.5){
   if(refinedWet && runoff>.12)wetTag=mix(.917,.77,smoothstep(.12,.68,runoff));
   else if(streetLook.z<.5 && wet>.24)wetTag=mix(.91,.77,smoothstep(.24,.92,wet));
 }
 gl_FragColor=vec4(mist(c,d)+(shaftLight(-toward,d)+airBeams(-toward,d))*(1.-roof.x),wetTag);
}`
export const vehicle =
  lib +
  lightLibrary +
  boothLight +
  bayLight +
  streetReflections +
  probeSampling +
  projectorLibrary +
  vehicleFinish +
  policeLiveryLibrary +
  `
uniform float indoor,sticker,tint,finish;
uniform vec3 trim;
uniform sampler2D horizonTex;
uniform sampler2D bayEnv;
#ifdef LITE_VEHICLE
const float bayProbeOn=0.;
#else
uniform float bayProbeOn;
#endif
uniform vec4 unitPaint;
varying float detailLevel;
uniform vec4 detailBlend;
#ifdef LITE_VEHICLE
const float sideView=0.;
#else
uniform float sideView;
#endif
uniform sampler2D backView;
uniform sampler2D livery;
uniform sampler2D graphicSheet;
uniform float plateSlot;
vec3 registration(vec2 uv){
  vec2 origin=vec2(.5*mod(plateSlot,2.),.5-.125*floor(plateSlot*.5));
  vec2 st=origin+.5*clamp(uv,vec2(.003,.753),vec2(.997,.997));
  return texture2D(livery,vec2(st.x,.5+.5*st.y)).rgb;
}
varying vec3 localPoint,sheetNormal;
uniform vec4 signals;
#ifdef LITE_VEHICLE
const vec4 roadResidue=vec4(-1.,0.,-1.,-1.);
const vec4 axleFrame=vec4(0.);
#else
uniform vec4 roadResidue,axleFrame;
#endif
uniform vec4 damage;
void main(){
 #ifndef LITE_VEHICLE
 if(dot(vec4(P,1.),mirrorCut)<-.025)discard;
 #endif
 if(detailLevel>.5){
   float q=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00583))));
   if(detailLevel<1.5?q>=detailBlend.x:detailLevel>2.5?q>=detailBlend.y:q<max(detailBlend.x,detailBlend.y))discard;
 }
 vec3 v=normalize(eye-P),n=N*inversesqrt(max(1e-10,dot(N,N)));
 if(dot(n,v)<0.)n=-n;
 vec3 r=reflect(-v,n);
 float d=length(eye-P);
 // Physical underbody diffuser; a dedicated fractional material subcode,
 // never interpreted as a headlamp, indicator, or police beacon. Early exit
 // skips the reflective body lighting pipeline on the few emissive pixels.
 if(abs(C.a-3.25)<.035){
   float energy=max(trim.r,max(trim.g,trim.b));
   vec3 emission=trim*(1.32+.23*abs(dot(n,v)))+vec3(.045)*energy;
   gl_FragColor=vec4(mist(emission,d),1.);
   return;
 }
 // The existing fade vector's spare z carries the actual vehicle preset;
 // do not use a loaded GLB as a proxy for the graphics setting (garage, traffic, Low).
 #ifdef LITE_VEHICLE
 const float vfTier=0.;
 #else
 float vfTier=detailBlend.z;
 #endif
 // Far proxies cross-dither with the detailed car across the existing 57..69 m LOD band.
 bool finishHQ=streetLook.y>.5 && vfTier>1.5 && detailLevel<2.5;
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
 bool filmed=indoor<.5 && vfTier>1.5 && roadResidue.x>=0. && detailLevel<2.5;
 if(filmed && C.a>.5 && C.a<2.5)wet=mix(wet,roadResidue.x,1.-smoothstep(30.,42.,d));
 // Every reflective surface chooses its own source footprint. A matte
 // repaint must not turn the windows, wheel rims or headlamps matte too.
 float materialRough=.3, reflectionWidth=C.a>1.5?.12:lacquer;
 if(finishHQ){
   if(filmed && C.a>12.5 && C.a<25.5)
     wet=mix(wet,max(.40*wet,roadResidue.x),1.-smoothstep(30.,42.,d));
   materialRough=vfMaterialRough(C.a,finish,wet,localPoint);
   #ifndef LITE_VEHICLE
   reflectionWidth=vfSourceWidth(vfFilteredRough(materialRough,n));
   #else
   reflectionWidth=vfSourceWidth(materialRough);
   #endif
   if(C.a>.5 && C.a<1.5)lacquer=reflectionWidth;
 }
 #ifndef LITE_VEHICLE
 if(finishHQ && C.a>.5 && C.a<1.5 && (finish<.5 || finish>1.5) && d<8.){
   n=vfOrangePeel(n,localPoint,wet,d);
   r=reflect(-v,n);
 }
 #endif
 float bead=0.;
 float glint=0.;
 if(wet>.05&&C.a>.5&&C.a<2.5&&d<8.5){
 #ifndef LITE_VEHICLE
 if(finishHQ){
    vec2 drops=vfRainDrop(localPoint,wet,d);
    bead=drops.x;glint=drops.y;
 }else
 #endif
 {
    // Legacy Low/Medium raindrops stay anchored to a moving panel. A narrow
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
 }
 if(indoor<.5 && probeCells>.0 && detailLevel<2.5 && d<72. && C.a>.5 && (C.a<2.5 || C.a>6.5)){
   vec4 wall,facade;
   float coherence;
   readHorizon(horizonTex,P.xz,r,finishHQ,wall,facade,coherence);
   vec4 lamp=incidentProbe(P.xz,r);
   float elev=asin(clamp(r.y,-1.,1.))/1.5707963;
   if(finishHQ){
     // The packed horizon carries an actual wall silhouette & material.
     // Broaden its angular transition for rough paint and preserve more
     // definition on glass. A downward ray sees the dark road, not a wall.
     float spread=.047+.115*reflectionWidth;
     float occupied=smoothstep(elev-spread,elev+spread,wall.a)*smoothstep(.004,.083,wall.a);
     float floorView=1.-smoothstep(-.52-.075*reflectionWidth,-.12+.085*reflectionWidth,r.y);
     vec3 nightSky=mix(airGlow*.37+vec3(.068,.083,.127),fillLight*.68+vec3(.065,.096,.147),
                       smoothstep(-.07,.82,r.y));
     vec3 cityWall=wall.rgb*(.31+.53*fillLight)+nightSky*.16+lamp.rgb*(.65+.42*occupied);
     if(areaPractical.w>.5)cityWall+=areaPractical.rgb*lamp.rgb*.21;
     #ifndef LITE_VEHICLE
     cityWall+=vfFacadeGlints(P,r,localPoint.y,facade,occupied,reflectionWidth,coherence);
     #endif
     vec3 ground=vec3(.032,.04,.058)+lamp.rgb*(.24+.59*climate.x);
     vec3 localLight=mix(mix(nightSky+lamp.rgb*.46,cityWall,occupied),ground,floorView);
     #ifdef DISTRICT_FIELD
     vec3 stripeLight=districtReflection(P,r,materialRough);
     localLight+=stripeLight*(1.08+.37*wet)*(1.-floorView);
     #endif
     env=mix(env,clamp(localLight,vec3(0.),vec3(2.15)),.95*(1.-smoothstep(48.,72.,d)));
   }else{
     float skyline=smoothstep(elev-.10,elev+.10,wall.a)*smoothstep(.015,.12,wall.a);
     vec3 openSky=mix(airGlow*.31,fillLight*.48+vec3(.051,.075,.12),smoothstep(-.08,.75,r.y));
     vec3 curb=wall.rgb*(.24+fillLight*.41)+lamp.rgb*(.64+.36*skyline);
     if(areaPractical.w>.5)curb+=areaPractical.rgb*lamp.rgb*(.20+.25*skyline);
     vec3 localLight=mix(openSky+lamp.rgb*.38,curb,skyline);
     env=mix(env,localLight, (.77-.20*step(.5,lacquer))*(1.-smoothstep(48.,72.,d)));
   }
 }
 if(areaPractical.w>.5 && vfTier>1.5 && detailLevel<2.5 && d<35. && C.a>.5 && C.a<2.5){
   env+=localTailMirrors(P,r,finishHQ?reflectionWidth:C.a>1.5?.2:lacquer)*(1.-smoothstep(24.,35.,d));
 }
 if(indoor>.5)env=studio(P,r,reflectionWidth);
 if(indoor>.5 && indoor<1.5 && bayProbeOn>.5) {
   // Box projection in the real 20 x 20 m booth. Room colour contains sampled equipment
   // and trusses; analytic strip highlights remain sharp without a dynamic cube capture.
   vec3 wallT=(vec3(10.*sign(r.x),r.y>0.?6.78:0.,10.*sign(r.z))-P)/(r+vec3(.000001));
   float beyond=min(min(wallT.x,wallT.y),wallT.z);
   vec3 hit=normalize(P+r*max(.001,beyond)-vec3(0.,1.12,0.));
   vec2 st=vec2(.5+atan(hit.z,hit.x)/6.2831853,.5+asin(clamp(hit.y,-1.,1.))/3.14159265);
   vec3 room=texture2D(bayEnv,st,(finishHQ?reflectionWidth:lacquer)*1.35).rgb;
   env=env*.81+room*.68;
 }
 if(indoor>1.5){
   float blur=finishHQ?reflectionWidth:C.a>1.5?.28:lacquer;
   if(finishHQ && bayProbeOn>.5){
     // Registered panorama from the visible cylindrical backlot plus the
     // same analytic canopy strips. Remove the arbitrary coloured horizon
     // bands from the HQ material so the scene moves with the panel.
     vec3 quayLight=quay(P,r,.26+blur*2.45);
     vec3 navy=mix(vec3(.034,.049,.075),vec3(.125,.172,.218),smoothstep(-.04,.79,r.y));
     float canopy=1.-smoothstep(.016,.041+blur*.053,abs(r.y-.42-.09*r.z));
     env=navy+quayLight*1.43+vec3(.60,.75,1.)*canopy*.79;
   }else{
   vec3 neon=quay(P,r,.55+blur*1.7);
   env=env*.53+neon*1.08;
   env+=vec3(.25,.34,.49)*smoothstep(-.06,.58,r.y);
   float roof=1.-smoothstep(.014,.041+blur*.04,abs(r.y-.42-.09*r.z));
   float flank=1.-smoothstep(.004,.023+blur*.032,abs(r.y-.135+.044*r.x));
   env+=vec3(.65,.79,1.)*roof*1.62+mix(vec3(1.,.34,.095),vec3(.34,.415,1.),smoothstep(-.7,.5,r.x))*flank;
   env+=vec3(.55,.12,.74)*exp(-sq((r.y-.263)*11.))*smoothstep(-.36,.12,r.z);
   if(bayProbeOn>.5 && detailLevel<2.5){
     // Unlike the old purple/blue stripes, these lamps are on the actual printed
     // quay panorama visible behind the car. Mip bias gives satin a broad lobe.
     vec3 litQuay=quay(P,r,.25+blur*3.);
     vec3 navy=mix(vec3(.028,.037,.051),vec3(.10,.145,.22),smoothstep(.02,.71,r.y));
     env=mix(env,navy+litQuay*1.38,.61);
   }
   }
 }
 vec3 lightDir=normalize(vec3(.45,.87,.35));
 float nl=sat(dot(n,lightDir));
 float nh=sat(dot(n,normalize(v+lightDir)));
 float a2=.028;
 float ggx=a2/(3.14159*sq(nh*nh*(a2-1.)+1.));
 float vis=1./(4.*mix(.22,1.,nl)*mix(.22,1.,facing));
 vec3 spec=vec3(.77,.88,1.)*ggx*vis*nl*.4;
 if(C.a<.5){
   c=c*(.48+nl*.46)+env*(.035+fres*.1);
   // The existing traffic disc uses tag .25: base paint/Low geometry unchanged.
   if(C.a>.24 && C.a<.26 && roadResidue.z>=0. && d<32.){
     float heat=dot(P.xz-axleFrame.xy,axleFrame.zw)>0.?roadResidue.z:roadResidue.w;
     float ember=smoothstep(.30,.88,heat);
     c+=vec3(.75,.035+.16*ember,.008)*ember*smoothstep(.075,.14,length(localPoint.yz))*(1.-smoothstep(20.,32.,d));
   }
 }
 else if(C.a<1.5){
 if(finishHQ){
   float lift=indoor>.5?P.y:localPoint.y;
   c=vfCoachwork(C.rgb,env,n,facing,nl,nh,finish,wet,indoor,vfTier,localPoint,lift);
 }else{
 c=c*(vec3(.28,.35,.44)*(.67+.33*n.y)+vec3(.23,.205,.18)*nl)+env*(.17+fres*.31)+spec*.61;
 #if defined(NIGHTSHIFT_REMASTER) && !defined(NIGHTSHIFT_ULTRA) && !defined(LITE_VEHICLE)
 // Medium's existing analytic reflection and direct specular already
 // describe the street. Recover the layered contrast with only arithmetic.
 if(vfTier>.5 && indoor<.5 && detailLevel<2.5){
   float up=sat(.40+.60*n.y);
   c=c*(.60+.18*up)+env*(.045+.24*fres)+spec*.22;
 }
 #endif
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
 }
 // Ambient contact in the rocker and over the wheel openings.
 vec2 arch=vec2(abs(localPoint.z)-1.34,localPoint.y-.323);
 float lip=smoothstep(.82,.943,abs(localPoint.x))*exp(-sq((length(arch)-.396)*12.));
 c*=1.-.17*lip;
 if(unitPaint.a>.5)c=policeLivery(c,localPoint,normalize(sheetNormal),unitPaint,nl,env,d);
 c+=C.rgb*vec3(.033,.041,.062)*pow(sat(n.y),3.)*(1.-sat(finish-.5));
 }else if(C.a<2.5){
   if(finishHQ)c=vfGlazing(C.rgb,env,facing,nl,nh,wet
   #if defined(NIGHTSHIFT_HIGH) && !defined(LITE_VEHICLE)
       ,vfTier,indoor
   #endif
   );
   else{
     c=c+env*((indoor>.5?.165:.27)+fres*.46)+spec*.58;
     #if defined(NIGHTSHIFT_REMASTER) && !defined(NIGHTSHIFT_ULTRA) && !defined(LITE_VEHICLE)
     // Cheap Medium laminated glass: darker transmitted cabin, reflect
     // rather than emit a fake blue band. Uses the same env, fres and spec.
     if(indoor<.5 && vfTier>.5 && detailLevel<2.5)
       c=c*.50+env*(.098+.30*fres)+spec*.18;
     #endif
     c+=vec3(.008,.029,.034)*smoothstep(.92,1.47,localPoint.y);
   }
 }
 else if(C.a<3.5)c=c*(1.38+.69*facing)+env*.27;
 else if(C.a<4.5){
   #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
   #ifdef NIGHTSHIFT_ULTRA
   if(finishHQ && vfTier>2.5 && indoor<.5)
   #else
   if(vfTier>.5 && indoor<.5 && detailLevel<2.5)
   #endif
     c=vfTailGuide(C.rgb,env,localPoint,facing,signals.x);
   else{
   #endif
   float facet=.5+.5*sin(localPoint.x*315.)*sin(localPoint.y*376.);
   c=c*(1.03+.27*facet+signals.x*1.75)+env*.066+signals.x*vec3(.0,.16,.07);
   #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
   }
   #endif
 }
 else if(C.a<5.5)c=c*(.31+signals.y*1.65)+env*.31;
 else if(C.a<6.5)c=c*(.37+signals.z*1.67)+env*.21;
 else if(C.a<7.5)c=c*(.37+signals.w*1.67)+env*.21;
 else if(C.a<8.5)c=finishHQ?vfAlloy(C.rgb,env,facing,nl,nh,C.a,localPoint,wet,vfTier):env*.9+spec+c*.23;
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
       // Turn the grain along the console and door rails of the LX.
       vec2 veneer=localPoint.xy;
       if(C.a>29.36)veneer=vec2(localPoint.z,localPoint.x+localPoint.y);
       float grain=noise(vec2(veneer.x*6.,veneer.y*214.+3.75*sin(veneer.x*7.1)));
       if(C.a>29.36){
          float curl=noise(veneer*vec2(18.,25.))+.33*noise(veneer*vec2(57.,111.));
          vec2 grainAt=vec2(veneer.x*31.,veneer.y*393.+curl*12.);
          float fade=1.-smoothstep(.21,1.7,length(fwidth(grainAt)));
          grain=mix(grain,.36*curl+.92*noise(grainAt)-.16,.23+.77*fade);
       }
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
      if(C.a<27.6){
        // Kaddy's fine vertical pinstripes follow the cushion UVs.
        float line=abs(fract(mark.x*1.25)-.5);
        pattern+=detail*(.44*(1.-smoothstep(.012,.067,line))+.035*stripe);
      }else if(C.a<27.75)pattern+=.038*detail*(stripe+sin(6.28*(mark.x+mark.y))*.63);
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
    if(finishHQ)c=vfPressLens(C.rgb,env,facing,nl,nh,C.a,localPoint,vfTier);
    else{
    // Moulded lens flutes over the silvered bowl and tinted reflector grid.
    vec2 grid=localPoint.xy*vec2(97.,157.);
    float prism=.5+.5*cos(grid.x*6.2832+sin(grid.y*3.14159));
    float rib=.5+.5*sin(grid.y*6.2832);
    float relief=(prism*.17+rib*.08)*(1.-smoothstep(3.5,8.,d));
    float clearLens=1.-step(24.5,C.a);
    c=c*(.39+.19*nl+relief)+env*(.21+.16*clearLens+fres*.37)+spec*.33;
    c+=C.rgb*pow(rib*prism,4.)*.19*(1.-smoothstep(3.,6.,d));
    }
 }else if(C.a>22.5){
    vec2 grain=(localPoint.xy+localPoint.z*vec2(.46,.83))*297.;
    float clarity=1.-smoothstep(.24,.96,max(length(dFdx(grain)),length(dFdy(grain))));
    float leather=(noise(grain)-.5)*clarity;
    c=c*(.61+nl*.55)*(.982+.083*leather)+vec3(.081,.102,.139)*fres+min(env,vec3(.7))*(.025+.042*pow(nh,17.));
    if(localPoint.y<.74&&localPoint.z>.1)c*=.49+.51*smoothstep(.394,.74,localPoint.y);
 }else if(C.a>21.5){
    vec2 decal=vec2(.5+sign(localPoint.x)*localPoint.z/.814,(localPoint.y-.369)/.291);
    vec2 uv;
    if(C.a>22.1){
      // Projected sticker geometry supplies a clipped atlas UV for every vertex.
      uv=U;
    }else if(sticker<3.5){
      uv=vec2(decal.x,.5+.5*(.75-.25*sticker+.25*decal.y));
    } else {
      // Bottom half of the 2048x2048 shared atlas; each 512x112 cell
      // has a transparent six-pixel inset and a clamped sampling domain.
      float tile=clamp(floor(sticker+.5)-4.,0.,32.);
      vec2 origin=vec2(.25*mod(tile,4.),.5-(1.+floor(tile*.25))*.0546875);
      uv=origin+vec2(.25,.0546875)*clamp(decal,vec2(.004,.012),vec2(.996,.988));
    }
    vec4 mark=texture2D(livery,uv);
    if(mark.a<.47)discard;
    c=mark.rgb*(.61+.21*nl)+env*.088;
 }else if(C.a>20.5){
    c=registration(U)*(.69+.18*nl);
 }else if(C.a>18.5){
    if(finishHQ)c=vfTyre(env,facing,nl,nh,localPoint,wet,vfTier);
    else{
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
    }
 }else if(C.a>17.5){
    float radial=length(localPoint.yz);
    float a=atan(localPoint.z,localPoint.y);
    vec2 holes=vec2(a*3.81972+radial*6.,radial*61.);
    float dotMask=1.-smoothstep(.115,.157,length(fract(holes)-.5));
    float rows=step(.113,radial)*dotMask;
    c=(vec3(.163,.173,.19)+.017*sin(radial*1297.)+env*.11)*(1.-.79*rows);
    if(roadResidue.z>=0. && d<42.){
       float heat=dot(P.xz-axleFrame.xy,axleFrame.zw)>0.?roadResidue.z:roadResidue.w;
       float ember=smoothstep(.30,.88,heat);
       c+=vec3(.85,.035+.21*ember,.004+.018*ember*ember)*ember*
           smoothstep(.077,.139,radial)*(1.-.90*rows)*(1.-smoothstep(24.,42.,d));
    }else if(vfTier<1.5)c+=vec3(.25,.055,.022)*signals.x*step(.13,radial);
 }else if(C.a>16.5)c=c*(.75+.29*nl)+.13*env;
 else if(C.a>15.5)c=finishHQ?vfAlloy(C.rgb,env,facing,nl,nh,C.a,localPoint,wet,vfTier):c*(.23+.53*nl)+env*(.26+fres*.4)*(.36+c*.77)+spec*.4;
 else if(C.a>14.5){
    if(C.a>15.125 && finishHQ){
      // Hexagonal mesh in the Z10 cooling ducts. At subpixel sizes
      // fade the wire edges to their mean instead of aliasing in motion.
      vec2 st=vec2(abs(localPoint.z)<1.?localPoint.z:localPoint.x,localPoint.y)*43.;
      vec2 grid=vec2(1.,1.73205);
      vec2 a=mod(st,grid)-.5*grid, b=mod(st+.5*grid,grid)-.5*grid;
      vec2 p=abs(dot(a,a)<dot(b,b)?a:b);
      float edge=max(p.x,dot(p,vec2(.5,.866025)));
      float aa=max(.018,.46*max(length(dFdx(st)),length(dFdy(st))));
      float wire=mix(smoothstep(.437-aa,.437+aa,edge),.24,smoothstep(.11,.48,aa));
      c=vec3(.005,.007,.011)+wire*(vec3(.055,.062,.072)*(.65+.64*nl)+min(env,vec3(.8))*.059);
    }else{
      vec2 q=vec2(localPoint.x+localPoint.z,localPoint.y)*72.;
      q.x+=.5*mod(floor(q.y),2.);
      c=vec3(.008,.011,.016)+.047*smoothstep(.33,.42,length(fract(q)-.5));
    }
 }else if(C.a>13.5){
    if(finishHQ)c=vfCarbon(C.rgb,env,facing,nl,nh,localPoint,sheetNormal,wet,vfTier);
    else{
      float weave=sin(dot(localPoint,vec3(220.,-140.,220.)))*sin(dot(localPoint,vec3(170.,233.,-230.)));
      c=c*(.58+weave*.12)+env*(.07+.23*fres);
    }
 }else if(C.a>12.5)c=finishHQ?vfAlloy(C.rgb,env,facing,nl,nh,C.a,localPoint,wet,vfTier):c*(.18+nl*.51)+env*.44+spec*.46;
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
 float alpha=C.a>1.5&&C.a<2.5?
   sat(.54+tint*.18+(finishHQ?vfEdge(facing,.043)*.43:fres*.41)):1.;
 // Printed panels use a reserved UV range. Unmodified cars skip this tap.
 if(U.x>4. && U.y>4. && U.x<5. && U.y<5. && (C.a<2.1 || abs(C.a-14.)<.04)){
   vec4 decal=texture2D(graphicSheet,U-vec2(4.));
   vec3 ink=decal.rgb*(.68+.24*nl)+env*(.068+.11*fres)+.13*spec;
   c=mix(c,ink,decal.a);
   alpha=mix(alpha,1.,decal.a);
 }
 #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
 // Night glazing absorbs more cabin bounce at glancing angles but keeps
 // its clearcoat reflection. Never darken the cockpit, garage or far LOD.
 #ifdef NIGHTSHIFT_ULTRA
 if(finishHQ && vfTier>2.5 && indoor<.5 && C.a>1.5 && C.a<2.5)
   alpha=mix(alpha,.985,.79+.10*(1.-facing));
 #else
 if(vfTier>.5 && indoor<.5 && detailLevel<2.5 && C.a>1.5 && C.a<2.5)
   alpha=mix(alpha,.96,.36+.16*(1.-facing));
 #endif
 #endif
 #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
 // Compile one finite-source loop, not three in mutually exclusive material
 // branches. ANGLE can otherwise expand three copies of the six strips into
 // the already large driver programme. Re-use precisely the same arguments.
 bool coated=C.a>.5 && C.a<2.5;
 bool optical=finishHQ && d<12. && (C.a>7.5 && C.a<8.5 || C.a>12.5 && C.a<14.5 || C.a>15.5 && C.a<16.5 || C.a>23.5 && C.a<25.5);
 vec3 sharedStrip=vec3(0.);
 if(indoor<.5 && d<24. && lightBars[0].w>.0 && (coated || optical)){
   vec3 base=coated?C.rgb*(finishHQ?1.-vfEdge(facing,.043):1.):vec3(0.);
   float width=coated && !finishHQ?(C.a>1.5?.28:lacquer):reflectionWidth;
   #ifdef NIGHTSHIFT_HIGH
   if(coated && finishHQ && vfTier>1.5) width*=1.18;
   #endif
   sharedStrip=paintLights(P,n,r,base,width);
 }
 #endif
 if(indoor<.5 && C.a>.5 && C.a<2.5){
   vec4 light=irradiance(P);
   #ifdef BOUNCE_FIELD
   c=sqrt(c*c+bounceIrradiance(P,n)*(.072+.82*C.rgb*C.rgb)*(C.a<1.5?1.:.28));
   #endif
   if(streetLook.x>.5 && d<45.){
     float beam=peerBeams(P,n);
     #ifdef NIGHTSHIFT_HIGH
     // The followed car is excluded from the peer array. Its dipped beam
     // lights the lower body of vehicles ahead, including in spectator view.
     beam+=dippedBeam(P,n);
     #endif
     beam*=1.-smoothstep(32.,45.,d);
     if(finishHQ){
       float F=vfEdge(facing,.043);
       vec3 pigment=C.rgb*(1.-F)*(C.a<1.5?.255:.095);
       vec3 response=vec3(.83,.91,1.)*(.037+.12*F);
       c+=beam*(pigment+response);
     }else c+=beam*(.29*C.rgb+vec3(.046,.052,.061));
   }
   if(finishHQ){
     // Low-frequency indirect from fixtures is coloured by the pigment;
     // the same world's strips supply the white dielectric highlight.
     float F=vfEdge(facing,.043);
     c+=light.rgb*(.035+.16*C.rgb*(1.-F)+.108*F)*(.53+.47*sat(n.y+.42));
     if(C.a<1.5){
       // The sill catches the same coloured ground light as the wet road,
       // but the local occlusion field keeps the chassis contact dark.
       float sill=(1.-smoothstep(.15,.65,localPoint.y))*smoothstep(.63,.93,abs(localPoint.x));
       float groundKick=sill*(1.-smoothstep(.02,.46,n.y))*(.055+.19*wet)*(1.-light.a*.68);
       c+=light.rgb*(.32+.68*C.rgb)*groundKick;
     }
     if(d<24. && lightBars[0].w>.0){
       #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
       vec3 highlight=sharedStrip;
       #else
       vec3 highlight=paintLights(P,n,r,C.rgb*(1.-F),reflectionWidth);
       #endif
       float response=(.91+.55*sqrt(F))/(1.+.30*reflectionWidth);
       vec3 strip=highlight*response*(1.-smoothstep(13.,24.,d));
       // The neutral top coat and tinted flake lobe share actual strip
       // radiance. Accumulate bounded energy rather than whitening pigment.
       vec3 flake=strip*C.rgb*(C.a<1.5 && finish<.5?.25:0.);
       #if defined(NIGHTSHIFT_HIGH) && !defined(LITE_VEHICLE)
       // One real six-strip response yields both clearcoat and tinted pearl.
       #ifdef NIGHTSHIFT_ULTRA
       if(vfTier>2.5){
         // Tinted flakes stay under the lacquer; use the same real finite
         // source for its brighter neutral core and no second light loop.
         float peak=smoothstep(.025,.16,max(strip.r,max(strip.g,strip.b)));
         // A low amplitude here is broad indirect fill. Bright actual
         // emitter matches, not the whole roof, receive the strong glaze.
         strip*=mix(C.a>1.5?.79:.94,C.a>1.5?2.42:2.02,peak)*(1.+.17*wet);
         flake*=1.48;
       }
       #else
       if(vfTier>1.5){
         float peak=smoothstep(.028,.165,max(strip.r,max(strip.g,strip.b)));
         strip*=mix(C.a>1.5?.93:1.02,C.a>1.5?1.95:1.66,peak)*(1.+.10*wet);
         flake*=1.25;
       }
       #endif
       #endif
       c=sqrt(max(vec3(0.),c*c+min(strip*strip+flake*flake,vec3(2.7))))+strip*.13;
     }
   }else{
     float gloss=exp(-abs(r.y-.72)*16.)*max(0.,n.y);
     c+=light.rgb*(.057+C.rgb*.18+gloss*.29)*(.44+.56*sat(n.y+.42));
     #if defined(NIGHTSHIFT_REMASTER) && !defined(NIGHTSHIFT_ULTRA) && !defined(LITE_VEHICLE)
     // Low-frequency clearcoat on the inexpensive body/glass path still
     // sees the real baked RGB practicals, without a second light lookup.
     if(vfTier>.5 && detailLevel<2.5)c+=light.rgb*(.045+.12*fres)*(.50+.50*sat(n.y+.25));
     #endif
     #ifndef LITE_VEHICLE
     if(d<24. && lightBars[0].w>.0){
       float blur=C.a>1.5?.28:lacquer;
       #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
       vec3 highlight=sharedStrip;
       #else
       vec3 highlight=paintLights(P,n,r,C.rgb,blur);
       #endif
       #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
       if(vfTier>.5 && detailLevel<2.5)highlight*=C.a>1.5?1.38:1.16+.16*wet;
       #endif
       c+=highlight*(.72+fres*.37)*(1.-smoothstep(13.,24.,d));
     }
     #endif
   }
   c*=.62+.38*smoothstep(.045,.47,localPoint.y);
 }
 if(indoor<.5 && finishHQ && d<12. && lightBars[0].w>.0 &&
    (C.a>7.5 && C.a<8.5 || C.a>12.5 && C.a<14.5 || C.a>15.5 && C.a<16.5 || C.a>23.5 && C.a<25.5)){
   // Chrome, carbon resin and lens covers are separate coated receivers.
   // Only the near-detail area shares the already selected fixture strips.
   // The mesh count, render targets and six-light bound are unchanged.
   float metal=(1.-step(13.5,C.a))+step(15.5,C.a)*(1.-step(16.5,C.a));
   float response=mix(.32,.63,clamp(metal,0.,1.))*(.49+.51*sqrt(vfEdge(facing,.043)));
   #if defined(NIGHTSHIFT_REMASTER) && !defined(LITE_VEHICLE)
   c+=sharedStrip*response*(1.-smoothstep(7.,12.,d));
   #else
   c+=paintLights(P,n,r,vec3(0.),reflectionWidth)*response*(1.-smoothstep(7.,12.,d));
   #endif
 }
 if(filmed && roadResidue.y>.001 && C.a>.5 && C.a<1.5 && d<42.){
   // Dust sticks to the sills and curls up immediately BEHIND each wheel. Coordinates
   // are object-space; highlights flatten where a dry film coats clear varnish.
   vec3 p=localPoint;
   float lower=1.-smoothstep(.17,.77,p.y);
   float rightAfter=min(abs(p.z-1.04),abs(p.z+1.64));
   float arch=exp(-rightAfter*rightAfter*7.)*(1.-smoothstep(.28,.89,p.y));
   vec2 uv=vec2(p.z+.45*p.x,p.y);
   float grit=noise(uv*vec2(13.,24.));
   float streak=noise(uv*vec2(29.,4.)+vec2(0.,grit*.66));
   float face=smoothstep(.36,.89,abs(sheetNormal.x))+.54*smoothstep(.42,.95,-sheetNormal.z);
   float mask=roadResidue.y*clamp(face,0.,1.)*(.55*lower+.28*arch)*(.45+.55*grit)*(.70+.30*streak)*(1.-smoothstep(26.,42.,d));
   vec3 silt=mix(vec3(.212,.17,.125),vec3(.106,.085,.067),wet)*(.57+.45*nl+.26*grit);
   c=mix(c,silt,clamp(mask*1.6,0.,.78));
 }
 if(indoor<.5 && C.a<2.5)c+=strobes()*(.067+.36*fres+.09*nl);
 #if defined(NIGHTSHIFT_HIGH) && !defined(LITE_VEHICLE)
 // One existing bead field, reflecting the same surroundings as coachwork.
 #ifdef NIGHTSHIFT_ULTRA
 if(finishHQ && vfTier>2.5 && indoor<.5){
   c=c*(1.-.27*bead)+(.14*vec3(.58,.78,1.)+.98*env+min(vec3(.72),sharedStrip*.54))*glint*2.80;
 }else
 #else
 if(finishHQ && vfTier>1.5 && indoor<.5){
   c=c*(1.-.24*bead)+(.21*vec3(.58,.78,1.)+.86*env+min(vec3(.44),sharedStrip*.34))*glint*1.78;
 }else
 #endif
 #endif
 c=c*(1.-.22*bead)+vec3(.58,.78,1.)*glint*1.2;
 // Headlight polycarbonate shares the transparent batch, independently
 // of cabin tint. Reflect the environment while transmitting the recess.
 if(C.a>2.18 && C.a<2.32){
    float edge=pow(1.-facing,4.);
    c=vec3(.085,.14,.18)+env*.78+spec*.49;
    alpha=.115+.52*edge;
 }
 gl_FragColor=vec4(mist(c,d),alpha);
}`
