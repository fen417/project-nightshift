// Exact half-float tags preserve the original solid/wood/foliage material
// bands on Low. 30 + 1/64 still satisfies the vertex wind mask.
// Medium/High/Ultra substitute shared models; Low keeps its original batches.
export const palmBark = 12 + 1 / 16
export const strapBlade = 1 / 16
export const featherBlade = 30 + 1 / 64
export const palmStub = 1 / 8
export const palmRachis = 30 - 1 / 64
export const palmLeaf = 30 + 1 / 8
export const palmScars = 12 + 1 / 8

export const foliageFinish = `
#if defined(NIGHTSHIFT_REMASTER) || defined(NIGHTSHIFT_ULTRA)
// Do not compile the obsolete ribbon fallback into the modeled palm shader.
#ifndef NIGHTSHIFT_PALMS
vec3 finishFrond(vec3 col, vec3 n, float k, float d) {
 // All three palm generators mark ONE world-space blade. Authored UV.y is
 // unchanged on the wind-animated meshes so quality swaps do not pop.
 float advance, wing, repeat;
 bool broad = k < .1 || U.x < 3.1;
 if(k<.1){advance=U.y; wing=U.x*2.-1.;repeat=23.;}
 else if(U.x<3.1){advance=U.x-2.;wing=U.y*2.-1.;repeat=18.;}
 else if(U.x<5.1){advance=U.x-4.;wing=U.y*2.-1.;repeat=3.;}
 else {
   float section=floor((U.x-6.)*.5);
   advance=U.y*5.-section;wing=(U.x-6.-section*2.)*2.-1.;repeat=4.;
 }
 advance=clamp(advance,0.,1.);wing=clamp(wing,-1.,1.);
 // Fishtail cutouts follow the rachis on broad ribbons. Each already
 // modelled leaflet is split at its outer end; the midrib stays connected.
 float across=abs(wing);
 float phase=broad ? advance*repeat-across*(1.35-.45*advance) : .5*(wing+1.)*repeat-.64*advance;
 float footprint=max(fwidth(phase),.0001);
 float resolve=1.-smoothstep(.105,.48,footprint);
 float openEdge=broad ? smoothstep(.055,.71,across) : smoothstep(.31,.93,advance);
 float tooth=abs(fract(phase+.075*sin(phase*.57))-.5)*2.;
 if(tooth < .47*openEdge*resolve)discard;
 float fold=.76+.24*cos(6.283*phase)*resolve;
 float mid=broad ? 1.-smoothstep(.014,.085,across) : 1.-smoothstep(.024,.14,abs(wing));
 vec3 v=(eye-P)/max(.01,d);
 float grazing=1.-abs(dot(n,v));
 vec3 wax=vec3(.065,.082,.047)*grazing*grazing*(.3+.7*climate.x);
 return col*mix(.9,fold,openEdge)*vec3(.91,1.03,.87)+wax*(.42+.58*resolve)+mid*.025;
}
vec3 palmTrunkFinish(vec3 c) {
 // Brown, overlapping oblique leaf-base scars with a pale, dry upper lip.
 vec2 uv=vec2(P.x*.83+P.z*.64,P.y);
 float phase=uv.y*4.55+.27*sin(uv.x*11.+uv.y*.79)+.11*sin(uv.x*24.);
 float resolve=1.-smoothstep(.16,.65,fwidth(phase));
 float f=fract(phase);
 float shadow=1.-smoothstep(.035,.20,abs(f-.31));
 float lip=1.-smoothstep(.02,.13,abs(f-.44));
 return c*(1.+resolve*(-.35*shadow+.16*lip));
}
#else
vec3 palmPinnaLight(vec3 base,vec3 n,float d,float lamp) {
  vec3 f=dot(eye-P,n)<0.?-n:n;
  float hemi=.5+.5*f.y;
  float diffuse=.16+.28*hemi+.17*max(0.,dot(f,normalize(vec3(.31,.64,.7))));
  float glint=pow(1.-abs(dot(f,(eye-P)/max(d,.01))),3.);
  #ifdef NIGHTSHIFT_ULTRA
  float vein=.92+.08*cos(U.y*79.+U.x*17.)*(1.-smoothstep(.1,.65,fwidth(U.x*17.+U.y*79.)));
  #else
  // The folded geometry supplies the pinna detail without fine vein taps.
  float vein=.96;
  #endif
  vec3 warm=vec3(.22,.15,.08)*lamp;
  if(d<80.)warm+=irradiance(P).rgb*(.22+.16*glint)*(1.-smoothstep(54.,80.,d));
  return base*(vec3(diffuse)*vec3(.94,1.,.93)+warm)*vein
    +vec3(.021,.026,.017)*glint*(.45+.55*climate.x);
}
vec3 palmScarsLight(vec3 c) {
  float z=P.y*4.35+sin(U.x*75.+P.y*1.22)*.25;
  float strata=fract(z);
  float resol=1.-smoothstep(.12,.67,fwidth(z));
  float scar=1.-smoothstep(.025,.11,abs(strata-.27));
  float rim=1.-smoothstep(.02,.14,abs(strata-.41));
  #ifdef NIGHTSHIFT_ULTRA
  float fiber=noise(vec2(U.x*290.,P.y*31.))*.60+noise(P.xz*14.+P.y*5.3)*.40;
  #else
  float fiber=noise(vec2(U.x*230.,P.y*23.));
  #endif
  return c*(.66+.34*fiber + resol*(-.22*scar+.15*rim));
}
#endif
#endif
`
