// A compact density kernel integrated along the visible eye ray. A street
// lantern has a small scattering core plus a larger shaft below its head.
// Integrating the clipped chord keeps foreground silhouettes sharp without
// a depth blur, random samples or any ray-march history.
export const volumeShader = `
#ifdef STREET_VOLUME
uniform vec4 lightVolume[30];
uniform int volumeCount;
uniform vec2 airDensity;
float airChord(vec3 eyeRay,vec3 center,float endZ,float invRadius){
 float a=dot(eyeRay,eyeRay);
 float t=dot(eyeRay,center)/a;
 vec3 offset=center-eyeRay*t;
 float r=1.-dot(offset,offset)*invRadius*invRadius;
 if(r<=0.)return 0.;
 float extent=sqrt(r/a)/invRadius;
 vec2 bounds=clamp((vec2(0.,endZ)-t)/max(.00001,extent),-1.,1.);
 // Integral of (1 - x²)² from the eye to the first opaque hit.
 vec2 q=bounds*bounds;
 vec2 integral=bounds*(1.+q*(-.66666667+.2*q));
 return (integral.y-integral.x)*r*r*extent*invRadius;
}
vec3 volumeRadiance(float z){
 if(volumeCount==0 || z<1. || streetDepth.z<.5)return vec3(0.);
 vec3 ray=normalize(streetPoint(vUV,1.));
 float stop=min(114.,z/max(ray.z,.05));
 vec3 light=vec3(0.);
 vec3 shaftRay=ray-.52*groundUp*dot(ray,groundUp);
 for(int i=0;i<10;i++){
   if(i>=volumeCount)break;
   vec4 source=lightVolume[3*i],power=lightVolume[3*i+1],axis=lightVolume[3*i+2];
   float along=dot(source.xyz,ray);
   if(along< -11. || along>stop+12.)continue;
   vec3 delta=source.xyz-ray*along;
   if(dot(delta,delta)>169.)continue;
   float core;
   if(source.w<.5){
     // Flatten a sign's kernel along its true long axis. Intersect the
     // camera ray in the scaled volume rather than adding a round sprite.
     float stretch=power.w/(axis.w+power.w)-1.;
     vec3 direction=ray+axis.xyz*(dot(ray,axis.xyz)*stretch);
     vec3 center=source.xyz+axis.xyz*(dot(source.xyz,axis.xyz)*stretch);
     core=.55*airChord(direction,center,stop,1./power.w);
   }else core=.82*airChord(ray,source.xyz,stop,1./power.w);
   float shaft=0.;
   if(source.w>.5){
     vec3 center=source.xyz-groundUp*3.65;
     center-=groundUp*(.52*dot(center,groundUp));
     // delta points back to the lamp, so a ray below the head grows wider.
     float spread=clamp(dot(delta,groundUp)/7.,0.,1.);
     shaft=airChord(shaftRay,center,stop,1./(2.0+1.68*spread));
     shaft*=.72+.28*clamp(dot(ray,groundUp)+.4,0.,1.);
   }
   float fade=smoothstep(-3.,7.,along);
   light+=power.rgb*fade*(core*(.125+.34*airDensity.x)+shaft*(.075+.221*airDensity.x));
 }
 return min(light,vec3(.74))*(1.-.68*airDensity.y);
}
#endif
`
