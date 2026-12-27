/** Combined with the existing final lens (no opaque redraw/G-buffer).
 * Eye space is left-handed. Pixel radii are converted to metres with the current
 * camera projection, not a hardcoded FOV, so photo/replay/cockpit keep native optics.
 */
export const screenSurface = `
#ifdef STREET_DEPTH
uniform sampler2D sceneDepth;
uniform vec4 streetProjection, streetDepth;
uniform vec3 groundUp;
float streetZ(vec2 uv){
 // STREET_DEPTH runs on WebGL 2. These render targets have only level
 // zero. Avoid implicit derivatives inside divergent AO and SSR loops.
 float raw=textureLod(sceneDepth,uv,0.).r;
 return streetDepth.x*streetDepth.y / max(.00001,streetDepth.y-raw*(streetDepth.y-streetDepth.x));
}
vec3 streetPoint(vec2 uv,float z){
 return vec3((uv*2.-1.-streetProjection.zw)*z/streetProjection.xy,z);
}
#ifdef STREET_GTAO
// Search each side of a view-aligned slice and integrate the visible
// cosine-weighted arc. Fixed azimuths avoid temporal noise in photo mode.
float streetHorizon(vec2 stepUV,vec3 p,vec3 view){
 float horizon=-1.;
 for(int j=0;j<3;j++){
   float s=float(j+1)/3.;
   vec2 uv=vUV+stepUV*s*s;
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
   vec3 v=streetPoint(uv,streetZ(uv))-p;
   float d=dot(v,v);
   if(d<.000001 || d>2.56)continue;
   float cosine=dot(view,v)*inversesqrt(d)-.035;
   horizon=max(horizon,mix(cosine,-1.,smoothstep(.16,2.56,d)));
 }
 return horizon;
}
float streetSlice(vec2 axis,vec2 radius,vec3 p,vec3 view,vec3 n){
 vec3 normal=normalize(cross(view,vec3(axis,0.)));
 vec3 tangent=cross(normal,view);
 float u=dot(n,view),v=dot(n,tangent);
 // Clamp the two horizons to the projected normal's hemisphere directly
 // in cosine space. Expand cos(2*h-angle) to reuse the measured cosines.
 float sinAngle=clamp(v*inversesqrt(max(.000001,u*u+v*v)),-1.,1.);
 vec2 c=max(vec2(sinAngle,-sinAngle),vec2(streetHorizon(-axis*radius,p,view),streetHorizon(axis*radius,p,view)));
 vec2 s=sqrt(max(vec2(0.),1.-c*c))*vec2(-1.,1.);
 float arc=acos(c.y)-acos(c.x);
 return .5*(u*(2.-dot(c,c))+v*(arc-dot(c,s)));
}
float streetGTAO(vec3 p,vec3 n){
 vec3 view=-normalize(p);
 vec2 radius=clamp(.56*streetProjection.xy/p.z,9.*pixel,27.*pixel);
 #ifdef STREET_ULTRA
 float vis=(streetSlice(vec2(.966,.259),radius,p,view,n)+
            streetSlice(vec2(.259,.966),radius,p,view,n)+
            streetSlice(vec2(-.707,.707),radius,p,view,n))/3.;
 #else
 float vis=.5*(streetSlice(vec2(.924,.383),radius,p,view,n)+
               streetSlice(vec2(-.383,.924),radius,p,view,n));
 #endif
 return min(.31,max(0.,.975-vis)*.57);
}
#else
float blockSample(vec2 uv, vec3 p, vec3 n){
 if(any(lessThan(uv,vec2(.0)))||any(greaterThan(uv,vec2(1.))))return 0.;
 float z=streetZ(uv);
 vec3 v=streetPoint(uv,z)-p;
 float len=length(v);
 return (1.-smoothstep(.08,1.42,len))*max(0.,dot(n,v)/max(len,.001)-.13);
}
#endif
vec3 streetDepthEffects(vec4 src,out float currentDepth){
 vec3 c=src.rgb;
 currentDepth=0.;
 if(streetDepth.z<.5)return c;
 float z=streetZ(vUV);
 currentDepth=z;
 vec3 p=streetPoint(vUV,z);
 // Derivatives outside the distance/material branches keep neighboring lanes defined.
 vec3 raw=cross(dFdx(p),dFdy(p));
 float ns=dot(raw,raw);
 vec3 n=raw*inversesqrt(max(ns,1e-15));
 if(dot(n,p)>0.)n=-n;
 if(z<.48 || z>108. || ns<1e-14 || src.a<.72)return c;
 #ifdef STREET_GTAO
 c*=1.-streetGTAO(p,n)*(1.-smoothstep(52.,106.,z));
 #elif defined(STREET_OCCLUSION)
 vec2 radius=clamp(.39*streetProjection.xy/max(z,.6),2.*pixel,24.*pixel);
 const vec2 d1=vec2(.924,.383),d2=vec2(-.383,.924);
 float ao=blockSample(vUV+d1*radius,p,n)+blockSample(vUV-d1*radius,p,n)+
          blockSample(vUV+d2*radius,p,n)+blockSample(vUV-d2*radius,p,n);
 #ifdef STREET_ULTRA
 // A second, tighter ring for the tyre contact and an outer diagonal ring
 // for building reveals. Fixed azimuths keep the occlusion stable in motion.
 vec2 ex=vec2(radius.x*.46,0.),ey=vec2(0.,radius.y*.46);
 vec2 q1=vec2(.63,.78)*radius*1.62,q2=vec2(-.78,.63)*radius*1.62;
 float inner=blockSample(vUV+ex,p,n)+blockSample(vUV-ex,p,n)+
             blockSample(vUV+ey,p,n)+blockSample(vUV-ey,p,n);
 float outer=blockSample(vUV+q1,p,n)+blockSample(vUV-q1,p,n)+
             blockSample(vUV+q2,p,n)+blockSample(vUV-q2,p,n);
 ao=.51*ao+.41*inner+.27*outer;
 #endif
 c*=1.-min(.235,.125*ao)*(1.-smoothstep(52.,106.,z));
#endif
#ifdef STREET_REFLECTION
 // Only wet tagged tarmac with an upward-facing normal. Car glazing can carry
 // alpha too; a horizontal road-normal check avoids accidental wall reflections.
 if(src.a>=.757 && src.a<.923 && dot(groundUp,n)>.66 && z<76.){
   vec3 ray=reflect(normalize(p),n);
   float previous=-1.,last=0.;
   #ifdef STREET_ULTRA
   const int steps=19;
   #else
   const int steps=10;
   #endif
   for(int k=0;k<steps;k++){
     float j=float(k)+1.;
     float advance=.205*j+.088*j*j;
     vec3 target=p+n*.084+ray*advance;
     if(target.z<.32)break;
     vec2 uv=(target.xy/target.z*streetProjection.xy+streetProjection.zw)*.5+.5;
     if(any(lessThan(uv,vec2(.006)))||any(greaterThan(uv,vec2(.994))))break;
     float delta=target.z-streetZ(uv);
     float slack=.20+.04*j;
     if(previous<0. && delta>=0.){
       #ifdef STREET_ULTRA
       float hi=advance,lo=last;
       for(int refine=0;refine<4;refine++){
         float mid=(lo+hi)*.5;
         vec3 q=p+n*.084+ray*mid;
         vec2 sampleUV=(q.xy/max(.32,q.z)*streetProjection.xy+streetProjection.zw)*.5+.5;
         float diff=q.z-streetZ(sampleUV);
         if(diff<0.)lo=mid;
         else { hi=mid; uv=sampleUV; delta=diff; }
       }
       slack=.16+.02*j;
       #endif
       if(delta>=slack)break;
       vec4 tap=textureLod(ORIGINAL,uv,0.);
       // A second road sample is not a reflection of a foreground object.
       if(tap.a>.95){
         float edge=smoothstep(0.,.105,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
         float fres=pow(1.-abs(dot(normalize(-p),n)),2.);
         float mask=clamp((.93-src.a)*5.8,.0,1.);
         float confidence=(1.-smoothstep(slack*.48,slack,delta))*(1.-smoothstep(48.,76.,z));
         c=mix(c,c*.70+min(tap.rgb,vec3(2.3))*.53,edge*(.19+.48*fres)*mask*confidence);
       }
       break;
     }
     previous=delta;
     last=advance;
   }
 }
#endif
 return c;
}
#endif
`
