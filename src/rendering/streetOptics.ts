// metre/second input from the authoritative car, independent of dt, screen or CSS size
const unit = (x: number) => Math.max(0, Math.min(1, x))
const ramp = (x: number) => {
  const t = unit(x)
  return t * t * (3 - 2 * t)
}
export function velocityAperture(speed: number, boost: number, acceleration: number, cockpit: boolean) {
  const span =
    0.137 * ramp((Math.abs(speed) - 5) / 64) + 0.043 * unit(boost) - 0.012 * Math.tanh(acceleration / 8)
  return Math.min(0.181, Math.max(-0.012, span)) * (cockpit ? 0.57 : 1)
}
export function velocityShutter(speed: number, boost: number) {
  return Math.min(1, ramp((Math.abs(speed) - 15) / 56) * (0.8 + 0.2 * unit(boost)))
}
// Road texture is sampled in metres driven, not wall-clock noise. Keep the cabin within 3 mm.
export function roadVibration(x: number, z: number, speed: number, slip: number, cockpit: boolean) {
  const t = 0.69 * x + 0.73 * z
  return (
    (0.56 * Math.sin(t * 2.17) + 0.28 * Math.sin(t * 4.19 + 0.8) + 0.16 * Math.sin(t * 0.97)) *
    (cockpit ? 0.003 : 0.014) *
    ramp((speed - 9) / 37) *
    (0.66 + 0.34 * unit(slip))
  )
}
import { drivePractical } from './driveFinish'
import { headlightHaze } from './headlightHaze'
export const projectorLibrary = `
uniform vec4 beamPeerA, beamPeerB, mountPeerA, mountPeerB;
uniform vec4 beamMount; // centre mounting height, pitch, nose distance, half-track
#ifdef LITE_STREET
const vec4 streetLook=vec4(0.);
#else
uniform vec4 streetLook;
#endif
 // projected lights, material finish, weather breakup, light shafts
${drivePractical}
// A pair of illuminated road receivers, not camera-facing light sprites. Aim with the
// actual car, not the camera, so walls, hills and the reverse view have a stable cut-off.
float projectLamp(vec4 pose,vec4 mount,vec3 point,vec3 normal){
 vec2 p=local(pose,point);
 float z=p.y-mount.z;
 if(z<=0. || z>74.)return 0.;
 float dx=abs(abs(p.x)-mount.w);
 float angleX=dx/max(.7,z);
 float elevation=(point.y-mount.x)/max(.7,z)-mount.y;
 float cutoff=mix(-.014,.010,smoothstep(-.04,.14,p.x/max(z,1.)));
 // Tight dipped-beam cutoff with a small optical penumbra. A central hot
 // band projects into the lane rather than illuminating the entire block.
 float cut=1.-smoothstep(cutoff-.019,cutoff+.010,elevation);
 float penumbra=1.-smoothstep(cutoff-.018,cutoff+.047,elevation);
 float down=.90*cut+.10*penumbra;
 float horizontal=.62*exp(-25.*angleX*angleX)+.30*exp(-8.1*angleX*angleX)+.08*exp(-2.8*angleX*angleX);
 float throwPower=(1.-smoothstep(54.,74.,z))/(1.+.00153*z*z);
 vec2 lampPosition=pose.xy+pose.zw*mount.z+vec2(pose.w,-pose.z)*mount.w*sign(p.x);
 vec3 toHead=vec3(lampPosition.x-point.x,mount.x-point.y,lampPosition.y-point.z);
 float angle=max(0.,dot(normal,normalize(toHead+vec3(.00001))));
 return horizontal*down*throwPower*smoothstep(.05,1.9,z)*(.36+.94*sqrt(angle))*1.15;
}
float peerBeams(vec3 point,vec3 normal){
 float light=0.;
 if(mountPeerA.w>0.)light+=projectLamp(beamPeerA,mountPeerA,point,normal);
 if(mountPeerB.w>0.)light+=projectLamp(beamPeerB,mountPeerB,point,normal);
 return min(1.4,light);
}
#ifdef HEAD_SHADOW
uniform sampler2D beamDepth;
uniform float beamReady;
float beamTap(vec2 st,float z){
 float depth=78.*dot(texture2D(beamDepth,st).rg,vec2(1.,1./255.));
 return smoothstep(.09+.004*z,.24+.017*z,z-depth);
}
float beamOcclusion(vec3 point,vec3 normal){
 vec2 p=local(driver,point);
 float z=p.y-beamMount.z;
 if(z<.42 || z>74. || beamReady<=0.)return 0.;
 vec2 ndc=vec2(p.x/(.82*z),((point.y-beamMount.x)/z-beamMount.y+.10)/.28);
 float edge=max(abs(ndc.x),abs(ndc.y));
 if(edge>=.99)return 0.;
 vec2 uv=.5+.5*ndc;
 vec2 span=beamReady*vec2(1.,8./3.);
 vec2 a=span*vec2(.72,.28),b=span*vec2(-.28,.72);
 // Avoid darkening a grazing pavement with its own silhouette.
 float biased=z-min(.75,abs(normal.y)*.0008*z*z);
 float occ=beamTap(uv-a,biased)+beamTap(uv+a,biased)+beamTap(uv-b,biased)+beamTap(uv+b,biased);
 return .22*occ*(1.-smoothstep(.76,.99,edge))*smoothstep(.42,1.3,z);
}
#endif
float dippedBeam(vec3 point,vec3 normal){
 float beam=projectLamp(driver,beamMount,point,normal);
 #ifdef HEAD_SHADOW
 if(beam>.002)beam*=1.-beamOcclusion(point,normal);
 #endif
 return beam;
}
${headlightHaze}

`
export const fixtureLibrary = `
// Two nearest strips supply near-field diffuse irradiance. The world atlas supplies the
// remaining emitters and the far field. Limited to existing opaque materials and batches.
vec3 fixtureBounce(vec3 p,vec3 n,vec4 incident){
 if(streetLook.x<.5 || lightBars[0].w<.01)return vec3(0.);
 vec3 outLight=vec3(0.);
 for(int j=0;j<6;j+=3){
   vec4 power=lightBars[j+2];
   if(power.w<=0.)continue;
   vec4 origin=lightBars[j],axis=lightBars[j+1];
   vec3 nearest=origin.xyz+axis.xyz*clamp(dot(p-origin.xyz,axis.xyz),-origin.w,origin.w)-p;
   float r2=max(.02,dot(nearest,nearest));
   float lambert=max(0.,dot(n,nearest)*inversesqrt(r2));
   #ifdef NIGHTSHIFT_HIGH
   // Very near, a long area emitter broadens its pool. Normal-dependent
   // incident radiance falls off smoothly; no free additive green ambient.
   float front=lambert*.86+.14*lambert*lambert;
   float penumbra=.56+.44*smoothstep(.0,.42,lambert);
   outLight+=power.rgb*power.w*front*penumbra*(.64+.19*min(4.,origin.w))/(1.+r2*.095);
   #else
   outLight+=power.rgb*power.w*lambert*(.27+.095*min(4.,origin.w))/(1.+r2*.13);
   #endif
 }
 return outLight*(1.-incident.a*.62);
}
`
