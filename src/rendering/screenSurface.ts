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
 float raw=texture2D(sceneDepth,uv).r;
 return streetDepth.x*streetDepth.y / max(.00001,streetDepth.y-raw*(streetDepth.y-streetDepth.x));
}
vec3 streetPoint(vec2 uv,float z){
 return vec3((uv*2.-1.-streetProjection.zw)*z/streetProjection.xy,z);
}
float blockSample(vec2 uv, vec3 p, vec3 n){
 float z=streetZ(uv);
 vec3 v=streetPoint(uv,z)-p;
 float len=length(v);
 return (1.-smoothstep(.08,1.42,len))*max(0.,dot(n,v)/max(len,.001)-.13);
}
vec3 streetDepthEffects(vec4 src){
 vec3 c=src.rgb;
 if(streetDepth.z<.5)return c;
 float z=streetZ(vUV);
 vec3 p=streetPoint(vUV,z);
 // Derivatives outside the distance/material branches keep neighboring lanes defined.
 vec3 raw=cross(dFdx(p),dFdy(p));
 float ns=dot(raw,raw);
 vec3 n=raw*inversesqrt(max(ns,1e-15));
 if(dot(n,p)>0.)n=-n;
 if(z<.48 || z>108. || ns<1e-14 || src.a<.72)return c;
 #ifdef STREET_OCCLUSION
 vec2 radius=clamp(.39*streetProjection.xy/max(z,.6),2.*pixel,24.*pixel);
 const vec2 d1=vec2(.924,.383),d2=vec2(-.383,.924);
 float ao=blockSample(vUV+d1*radius,p,n)+blockSample(vUV-d1*radius,p,n)+
          blockSample(vUV+d2*radius,p,n)+blockSample(vUV-d2*radius,p,n);
 c*=1.-min(.21,.125*ao)*(1.-smoothstep(52.,106.,z));
#endif
#ifdef STREET_REFLECTION
 // Only wet tagged tarmac with an upward-facing normal. Car glazing can carry
 // alpha too; a horizontal road-normal check avoids accidental wall reflections.
 if(src.a>=.757 && src.a<.923 && dot(groundUp,n)>.66 && z<76.){
   vec3 ray=reflect(normalize(p),n);
   float previous=-1.;
   for(int k=0;k<11;k++){
     float j=float(k)+1.;
     vec3 target=p+n*.084+ray*(.27*j+.115*j*j);
     if(target.z<.32)break;
     vec2 uv=(target.xy/target.z*streetProjection.xy+streetProjection.zw)*.5+.5;
     if(any(lessThan(uv,vec2(.006)))||any(greaterThan(uv,vec2(.994))))break;
     float delta=target.z-streetZ(uv);
     float slack=.20+.04*j;
     if(previous<0. && delta>=0. && delta<slack){
       vec4 tap=texture2D(ORIGINAL,uv);
       // A second road sample is not a reflection of a foreground object.
       if(tap.a>.95){
         float edge=smoothstep(0.,.105,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
         float fres=pow(1.-abs(dot(normalize(-p),n)),2.);
         float mask=clamp((.93-src.a)*5.8,.0,1.);
         c=mix(c,c*.70+min(tap.rgb,vec3(2.3))*.53,edge*(.19+.48*fres)*mask);
       }
       break;
     }
     previous=delta;
   }
 }
#endif
 return c;
}
#endif
`
