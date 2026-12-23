// In the workshop the strip lights have fixed world coordinates. Their projection is
// shared by all cars, so the reflections move with the observer and follow panel curvature.
export const boothLight = `
float rectangle(vec2 p, vec2 size, float blur) {
 vec2 q=abs(p)-size;
 return 1.-smoothstep(-blur,blur,max(q.x,q.y));
}
vec3 studio(vec3 p,vec3 r,float rough) {
 float blur=.025+rough*.22;
 vec3 c=vec3(.035,.048,.065);
 vec2 ceiling=p.xz+r.xz*((4.62-p.y)/max(.001,r.y));
 vec2 q=abs(ceiling);
 vec2 panel=vec2(q.x-1.82,mod(q.y+1.66,3.32)-1.66);
 float spot=rectangle(panel,vec2(.23,1.49),blur*2.);
 float strip=rectangle(vec2(abs(q.x-1.82)-.115,panel.y),vec2(.059,1.43),blur);
 c+=vec3(.81,.95,1.)*(spot*.76+strip*1.35)*(1.-smoothstep(4.92,5.23,q.y));
 c+=vec3(.39,.62,.78)*rectangle(vec2(q.x-4.56,q.y),vec2(.31,5.),blur*2.);
 c+=vec3(.23,.28,.35)*smoothstep(.05,1.,r.y);
 vec3 wall=p+r*min((10.-sign(r.x)*p.x)/max(.001,abs(r.x)),(10.-sign(r.z)*p.z)/max(.001,abs(r.z)));
 float h=wall.y;
 float x=abs(wall.x+wall.z);
 float frame=1.-smoothstep(.07,.14+blur,abs(mod(x+1.66,3.32)-1.66));
 c+=vec3(.46,.73,.96)*(1.-frame)*rectangle(vec2(x-4.,h-2.62),vec2(6.,1.33),blur*3.);
 c+=vec3(.13,.96,.96)*rectangle(vec2(x-5.,h-1.85),vec2(6.,.082),blur);
 c+=vec3(.99,.29,.09)*rectangle(vec2(x-3.,h-1.25),vec2(2.8,.27),blur*3.)*step(0.,wall.x);
 c+=vec3(.63,.87,1.)*rectangle(vec2(x-5.,h-4.25),vec2(8.,.17),blur);
 c=mix(c,vec3(.1,.135,.16)*(.55+.47*abs(r.y)),1.-smoothstep(-.18,.1,r.y));
 return c;
}`

// The authoring mesh suspends four paired fluorescent rails at y=4.594 and
// repeats the fittings every 3.31 m. Evaluate the nearest two tracks either
// side of the receiver, no per-light draws or camera-position fudge.
export const boothDiffuse = `
vec3 boothSpill(vec3 p, vec3 n){
 float station=clamp(floor(p.z/3.31+.5),-1.,1.)*3.31;
 float energy=0.;
 for(int i=0;i<4;i++){
   float x=i==0?-4.56:(i==1?-1.82:(i==2?1.82:4.56));
   vec3 delta=vec3(x,4.594,station+clamp(p.z-station,-1.43,1.43))-p;
   float d2=max(.031,dot(delta,delta));
   float cosine=max(0.,dot(n,delta)*inversesqrt(d2));
   energy+=cosine*clamp(delta.y*.73,0.,1.)/(1.+.21*d2);
 }
 return vec3(.71,.86,.98)*energy;
}
`
