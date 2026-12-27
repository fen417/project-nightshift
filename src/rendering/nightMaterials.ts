import { directions, probeLeft, probeSouth, probeSpan, skylinePages } from './surfaceBake'

export const probeSampling = `
uniform sampler2D probeTex;
#ifdef LITE_STREET
const float probeCells=0.,environmentTier=0.,weatherTier=0.;
#else
uniform float probeCells, environmentTier, weatherTier;
#endif

vec4 readIncident(sampler2D atlas, vec2 p, vec3 ray){
 if(probeCells<1.)return vec4(0.);
 float border=.501/probeCells;
 vec2 uv=clamp((p-vec2(${probeLeft}.,${probeSouth}.))/${probeSpan}.,border,1.-border);
 float a=atan(ray.z,ray.x+.00001)*(${directions}./6.2831853)+${directions}.;
 vec2 rows=(uv.y+mod(floor(a)+vec2(0.,1.),${directions}.))/${directions}.;
 vec4 v=mix(fieldTap(atlas,vec2(uv.x,rows.x)),fieldTap(atlas,vec2(uv.x,rows.y)),fract(a));
 return v;
}
// Same horizon sampler, two packed pages. Only High/Ultra's detailed
// reflective surfaces fetch the nearest facade metadata.
void readHorizon(sampler2D atlas,vec2 p,vec3 ray,bool detailed,out vec4 wall,out vec4 facade,out float coherence){
 wall=vec4(0.);facade=vec4(0.);coherence=1.;
 if(probeCells<1.)return;
 float border=.501/probeCells;
 vec2 uv=clamp((p-vec2(${probeLeft}.,${probeSouth}.))/${probeSpan}.,border,1.-border);
 float a=atan(ray.z,ray.x+.00001)*(${directions}./6.2831853)+${directions}.;
 vec2 rows=(uv.y+mod(floor(a)+vec2(0.,1.),${directions}.))/(${directions}.*${skylinePages}.);
 wall=mix(fieldTap(atlas,vec2(uv.x,rows.x)),fieldTap(atlas,vec2(uv.x,rows.y)),fract(a));
 if(detailed){
   rows+=1./${skylinePages}.;
   vec4 f0=fieldTap(atlas,vec2(uv.x,rows.x));
   vec4 f1=fieldTap(atlas,vec2(uv.x,rows.y));
   float t=fract(a);
   facade=mix(f0,f1,t);
   // Adjacent azimuths can hit different buildings. Interpolated distance
   // and orientation are suitable for low-frequency reflections, but not
   // for sharp windows halfway between unrelated walls.
   vec2 a0=f0.gb*2.-1.,a1=f1.gb*2.-1.;
   float agreement=abs(dot(a0,a1))*inversesqrt(max(.0001,dot(a0,a0)*dot(a1,a1)));
   float conflict=max(smoothstep(.08,.32,abs(f0.r-f1.r)),smoothstep(.10,.65,1.-agreement));
   coherence=1.-conflict*(4.*t*(1.-t));
 }
}
vec4 incidentProbe(vec2 p, vec3 ray){
 vec4 v=readIncident(probeTex,p,ray);
 v.rgb*=.37+.63*exp(-abs(ray.y-.18)*3.7);
 return v;
}
`
export const probeLibrary = probeSampling + `
// Single scattering in a down-facing fixture column. Clip the ray to
// its visible height and opaque surface, then find the closest segment of
// the horizontal light footprint. The cone gets broader beneath the lamp.
vec3 shaftLight(vec3 dir,float distanceToSurface){
#ifdef LITE_STREET
 return vec3(0.);
#else
 // With readable scene depth the camera integrates these shafts once in
 // volumeRadiance. Keep this geometric fallback for photo and older devices.
 if(streetLook.w<.5 || streetLook.w>1.5 || airTier<1.5 || lightBars[0].w<.01)return vec3(0.);
 vec3 sum=vec3(0.);
 float moisture=.12+climate.z*1.3+climate.y*.75;
 for(int j=0;j<12;j+=3){
   if(j>3 && airTier<2.5)break;
   vec4 lamp=lightBars[j+2];
   if(lamp.w<=0.)continue;
   vec4 bar=lightBars[j];
   float bottom=bar.y-7.,top=bar.y+.18;
   float start=0.,end=min(distanceToSurface,100.);
   if(abs(dir.y)>.001){
     float a=(bottom-eye.y)/dir.y,b=(top-eye.y)/dir.y;
     start=max(start,min(a,b));end=min(end,max(a,b));
   }else if(eye.y<bottom || eye.y>top)continue;
   if(end<=start)continue;
   vec2 delta=bar.xz-eye.xz;
   float radial=max(.0001,dot(dir.xz,dir.xz));
   float closest=dot(delta,dir.xz)/radial;
   float t=clamp(closest,start,end);
   vec2 radialOffset=delta-dir.xz*t;
   float h=bar.y-(eye.y+dir.y*t);
   float radius=.72+.30*clamp(h,0.,7.)+.07*min(7.,bar.w);
   float path=(end-start)*sqrt(radial);
   float bounds=smoothstep(.0,.35,h)*(1.-smoothstep(4.9,7.,h));
   float optical=exp(-1.4*dot(radialOffset,radialOffset)/(radius*radius))*
      (1.-exp(-path/max(.7,2.*radius)))*bounds;
   sum+=lamp.rgb*lamp.w*optical;
 }
 return min(vec3(.16),sum*(.14*moisture)*(1.-.52*covered));
#endif
}
`

export const surfaceLighting = `
// GGX distribution, Schlick Fresnel and Smith masking for a finite moonlit key.
// The game stores display-referred albedo. Convert to/from approximate linear light here.
vec3 finishSurface(vec3 diffuse,vec3 n,vec3 v,vec3 albedo,float rough,float metal,float d, vec4 ambient){
 float nv=abs(dot(n,v));
 n*=dot(n,v)<0.?-1.:1.;
 vec3 l=normalize(vec3(.39,.38,.9)), h=normalize(l+v);
 float nl=max(0.,dot(n,l)),nh=max(0.,dot(n,h)),hv=max(0.,dot(h,v));
 float a2=sq(rough*rough);
 float D=a2/(3.14159*sq(max(.003,sq(nh)*(a2-1.)+1.)));
 float k=sq(rough+1.)*.125;
 float G=nl*nv/max(.001,mix(nl,1.,k)*mix(nv,1.,k));
 vec3 f0=mix(vec3(.04),albedo*albedo,metal);
 vec3 F=f0+(1.-f0)*pow(1.-min(1.,hv),5.);
 vec3 spec=F*(D*G*nl/max(.001,4.*nv*nl));
 vec3 ray=reflect(-v,n);
 vec4 env=incidentProbe(P.xz,ray);
 vec3 result=diffuse*diffuse*(1.-.56*metal)+min(spec,vec3(.82))*vec3(.116,.145,.18)*(1.-climate.w*.8);
 vec3 bounce=(airGlow*.25+env.rgb*.44)*(f0+(.07+.34*metal)*pow(1.-min(1.,nv),4.));
 result+=bounce*bounce+albedo*albedo*env.a*.033;
 #ifdef FIXTURE_GRID
 if(d<108. && hasSurfaceBars() && (metal>.1||rough<.58)){
   vec3 localSpec=paintLights(P,n,ray,albedo,rough);
   result+=localSpec*localSpec*(.023+.17*metal)*stripWeight(d);
 }
 #else
 if(d<30. && lightBars[0].w>.0 && (metal>.1||rough<.58)){
   vec3 localSpec=paintLights(P,n,ray,albedo,rough);
   result+=localSpec*localSpec*(.023+.17*metal)*(1.-smoothstep(16.,30.,d));
 }
 #endif
 #ifdef DISTRICT_FIELD
 if(d<70. && rough<.62){
   vec3 strip=districtReflection(P,ray,rough);
   result+=strip*strip*(.07+.27*metal+.19*pow(1.-clamp(nv,0.,1.),4.))*(1.-smoothstep(45.,70.,d));
 }
 #endif
 return sqrt(max(result,vec3(0.)))*(1.-.13*ambient.a);
}
// Recess, occluded side walls and venetian slats at varying depths in an
// upper-floor window. The view ray enters a unit room and intersects its first wall.
vec3 roomBox(vec3 original,vec2 f,vec2 id,vec3 view,vec3 n,float d, float lit){
 if(environmentTier<1.5||d>96.)return original;
 vec2 p=(f-vec2(.55,.575))*vec2(2.24,3.15);
 vec2 dir=-vec2(dot(view,vec3(n.z,0.,-n.x)),view.y)*vec2(1.,1.28)/max(.15,abs(dot(n,view)));
 vec2 depth=(1.-p*sign(dir))/max(abs(dir),vec2(.001));
 float back=.63+.34*hash(id+3.);
 float hit=max(0.,min(back,min(depth.x,depth.y)));
 vec2 q=p+dir*hit;
 float wall=step(hit,back-.001);
 float cornice=smoothstep(.65,.94,q.y);
 float lamp=exp(-7.*length(q-vec2(hash(id+43.)-.5,.58)))*step(.45,hash(id+16.));
 float blind=(1.-smoothstep(.30,.48,abs(q.x-.39)))*step(q.y,-.16)*step(.28,hash(id+4.));
 float trim=smoothstep(.82,.99,max(abs(p.x),abs(p.y)));
 vec3 light=original*(.98-.34*wall-.35*blind-.27*trim+.18*cornice);
 light+=vec3(1.,.77,.48)*lamp*lit*.72;
 return mix(original,light,1.-smoothstep(59.,96.,d));
}
`
