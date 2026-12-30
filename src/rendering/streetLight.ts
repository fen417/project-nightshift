import { facadeRemaster } from './scenery/facadeRemaster'
import { photometricFixtures } from './nightPhotometry'
import { foliageFinish } from './scenery/foliageFinish'
import { terrainFinish } from './scenery/terrainFinish'
// City surface tags come from Batch.col.a. The upper bit marks distant terrain
// and skyline. Buildings and props use one material for the main and mirror views.
export const streetLight = `
${photometricFixtures}
uniform sampler2D atlas;
#ifdef THIN_INSTANCES
uniform sampler2D trafficInk;
#endif
varying float detailRadius;
uniform vec4 spray;
uniform vec4 cars[8];
uniform float streetRange;
uniform vec4 signalMask;
#ifdef NIGHTSHIFT_PALMS
uniform float palmReady;
#endif

${facadeRemaster}
${foliageFinish}
${terrainFinish}

vec3 glazing(vec3 c,vec3 n,float d,bool home){
 vec2 grid = U*(home?vec2(.37,.2857):vec2(.54,.303));
 vec2 id=floor(grid);
 vec2 f=fract(grid);
 // A wall plane has a constant distance from the origin. Seed each
 // facade once so that a world-space cell never bisects a lit room.
 vec2 alias=clamp(fwidth(grid)*.65,.012,.21);
 float split=home?.22:.054;
 float panes=smoothstep(split-alias.x,split+alias.x,f.x)*smoothstep(.28-alias.y,.28+alias.y,f.y)
   *(1.-smoothstep(.91-alias.y,.91+alias.y,f.y));
 // Opaque window frame: room radiance is multiplied by an exact zero.
 // Derivatives stay outside the per-fragment branch.
 if(panes>0.){
  float block=hash(floor(vec2(dot(n,P)*.22+.47,n.x*11.+n.z*7.+.359)));
  float room=hash(id+floor(block*75.));
  float lit=smoothstep(.51,.76,room+hash(vec2(id.y,block))*.17);
  vec3 sky=fillLight*(.69+block*.48);
  vec3 glass=mix(sky,vec3(1.,.685,.35),step(home?.16:.51,hash(vec2(id.y,block))));
  glass=mix(glass,vec3(.74,.86,.89),step(.85,hash(id.yx)));
  float frame=smoothstep(.7,.93,f.y)*.32;
  float interior=1.-.56*step(.84,f.y)-.39*step(hash(id+12.)*.71+.19,f.x)*step(.6,hash(id+13.));
  vec3 view=normalize(eye-P);
  float offset=dot(view,vec3(n.z,0.,-n.x))*.068;
  float blind=step(.52,hash(id+2.))*smoothstep(.25,.64,f.x+offset);
  float glow=(.26+.68*hash(id*4.))*lit*interior*(.66+.34*f.y)*(1.-.56*blind);
  vec3 ray=reflect(-view,n);
  float sheen=1.-abs(dot(view,n));
  float skyline=smoothstep(.08,.38,ray.y+.085*sin(ray.x*19.));
  vec3 spec=airGlow*.54*(.48+.87*skyline)*(.31+sheen);
  vec3 window=airGlow*.263+roomBox(glass*glow,f,id,view,n,d,lit)+spec;
  float mullion=1.-smoothstep(.009,.019+alias.x,abs(f.x-.599));
  window*=1.-.58*mullion*(1.-smoothstep(.045,.29,alias.x));
  float edge=smoothstep(.88,.99,f.x)*.045;
  c=mix(c*(home?1.42:.98),window+edge+frame*.04,panes);
 }else c*=home?1.42:.98;
 c*=1.-.39*step(.97,f.y)*(1.-smoothstep(65.,190.,d));
 return c*(.87+.13*smoothstep(0.,21.,P.y));
}


// Backlit atriums have tall curtain glass and bright ceilings. Use the
// local facade dimensions so windows do not slide around corners.
vec3 curtain(vec3 base,vec3 n,float d) {
 if(abs(n.y)>.95)return base*.44;
 vec2 cell=U*vec2(.58,.276);
 vec2 id=floor(cell), f=fract(cell);
 vec2 aa=clamp(fwidth(cell),.008,.25);
 vec2 seam=smoothstep(vec2(.031,.028)-aa,vec2(.031,.028)+aa,min(f,1.-f));
 float panel=seam.x*seam.y;
 if(panel<=0.)return base*.39+vec3(.025,.056,.091);
 float lit=smoothstep(.51,.69,hash(vec2(floor(id.x*.37),id.y)+2.));
 vec3 view=normalize(eye-P);
 vec3 r=reflect(-view,n);
 float side=abs(dot(n,view));
 float strip=1.-smoothstep(.024,.078+aa.y,abs(f.y-.86));
 float rib=smoothstep(.47,.92,hash(id+16.));
 float glint=exp(-sq((r.y-.07-.12*cos(r.x*23.))*7.));
 vec3 reflected=airGlow*.53+airGlow*1.34*glint+max(0.,r.y)*.087;
 vec3 interior=mix(fillLight*1.19,vec3(1.,.64,.329),step(.72,hash(vec2(id.y,9.))));
 float transmission=.29+.52*side;
 vec3 room=interior*(.16+.56*lit)*(.32+.41*f.y+strip*.49)*(.93-.41*rib);
 room*=smoothstep(.14,.24,f.y);
 return mix(base*.39+vec3(.025,.056,.091),base*.108+reflected*(1.24-.41*side)+room*transmission,panel);
}
vec3 masonry(vec3 c,float d) {
 vec2 uv=U*vec2(2.31,5.56);
 float weight=1.-smoothstep(.12,.65,max(fwidth(uv.x),fwidth(uv.y)));
 if(weight<=0.)return c*.97;
 uv.x+=mod(floor(uv.y),2.)*.5;
 vec2 f=abs(fract(uv)-.5);
 float joint=smoothstep(.39,.49,max(f.x,f.y));
 float clay=hash(floor(uv));
 return c*(.97+weight*(.27*(clay-.5)-.21*joint))+.019*joint*weight;
}

 // At an individually modelled residential window, UV runs 0..1 over
 // the entire opening. Distinct curtains/blinds reveal warmth, while the
 // sky/road reflection responds to the physical viewing angle.
vec3 dwellingPane(vec3 base,vec3 n,float d){
 vec2 uv=clamp(U,0.,1.);
 float key=hash(floor(P.xz*.29)+floor(P.y*.29)*vec2(19.,7.));
 vec3 v=normalize(eye-P),r=reflect(-v,n);
 float face=abs(dot(v,n)),fres=pow(1.-face,3.);
 float daylight=smoothstep(.36,.67,base.r-base.b+.33);
 float shift=dot(v,vec3(n.z,0.,-n.x))*.095;
 float u=uv.x+shift;
 float hem=smoothstep(.04,.12,min(u,1.-u));
 float curtain=smoothstep(.15,.34,abs(u-.5)*2.)*(.64+.18*cos(u*72.));
 float slats=(.67+.33*cos(uv.y*85.))*(1.-smoothstep(.012,.065,fwidth(uv.y)));
 float blind=mix(curtain,.28+slats*.65,step(.72,key));
 float ceiling=exp(-abs(uv.y-.83)*19.);
 vec3 room=base*(.19+.59*daylight)*(1.-.56*blind)*hem*(.72+.28*uv.y);
 room+=base*ceiling*.48*daylight;
 float horizon=exp(-abs(r.y-.03)*8.);
 vec3 reflection=airGlow*(.52+.91*horizon)*(.62+fres*.91)+vec3(.045,.065,.09)*fres;
 float edge=smoothstep(.015,.08,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 return (room*(.52+.48*face)+reflection)*(.48+.52*edge);
}
vec3 shopWindow(vec3 n,float d){
 vec3 v=(eye-P)/max(.001,d);
 if(dot(n,v)<0.) n=-n;
 float graz=1.-clamp(dot(n,v),0.,1.);
 // A shallow parallax offset stays inside the padded rectangle even at grazing incidence.
 vec2 tile=vec2(.25,.0625);
 vec2 origin=floor(U/tile)*tile;
 vec2 uv=(U-origin)/tile;
 vec2 shift=vec2(dot(v,vec3(n.z,0.,-n.x)),v.y)*vec2(.044,.06);
 vec3 inside=texture2D(atlas,origin+tile*clamp(uv+shift,.024,.976)).rgb;
 vec3 ray=reflect(-v,n);
 float stripe=exp(-abs(ray.y+.04+.15*sin(P.x*.16+P.z*.15))*24.);
 vec3 env=mix(vec3(.012,.033,.069),vec3(.09,.21,.34),sat(.54+2.4*ray.y));
 env+=vec3(.18,.35,.43)*stripe;
 vec2 edge=min(uv,1.-uv);
 float occlusion=.48+.52*smoothstep(0.,.12,min(edge.x*2.,edge.y));
 #if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
 // Existing radiance grid anchors shop reflections to the actual opposite block.
 // Keep the rear plate readable under the reflected street at shallow angles.
 float fres=graz*graz;
 vec3 glass=env*.29;
 #ifdef NIGHTSHIFT_HIGH
 if(d<68.) {
   glass+=incidentProbe(P.xz,ray).rgb*(1.-smoothstep(44.,68.,d))*.63;
   glass+=oppositeBlock(n,ray,d)*.88;
 }
 #endif
 return (inside*(.95-.45*fres)+glass*(.42+1.1*fres))*occlusion;
 #else
 return (inside*(.93-.52*graz)+env*(.47+.63*graz))*occlusion;
 #endif
}

vec3 leafColour(vec3 colour,float upper,float lamp){
 return colour*(fillLight*.84+vec3(.15,.18,.067)+.24*upper+lamp*.21);
}
vec3 plumeColour(float k,vec2 f,float r){
 if(k<5.5){
   float a=exp(-10.*r)+.32*exp(-4.*abs(f.x)-69.*abs(f.y));
   return C.rgb*a*(.36+spray.x*.84);
 }
 float mist=noise(U*6.+vec2(0.,time*-5.))*.4+noise(U*3.+vec2(time*.9,time*-3.))*.6;
 return C.rgb*mist*(1.-smoothstep(.1,.54,r))*spray.y;
}
#if defined(LOW_LANDSCAPE) && defined(LITE_STREET)
// Only three permanent tags live in these batches (ground, granite and
// crossed leaf cards). Test coverage before doing any lighting. This is the
// same Low equation without the city, traffic and building material paths.
void main(){
 vec3 base=C.rgb,c;
 float k=mod(C.a+.125,32.)-.125;
 float lamp=pow(max(0.,sin(P.z*.19+P.x*.14)),8.);
 if(k>8.5&&k<9.5){
   vec4 leaf=texture2D(atlas,U);
   if(leaf.a<.41)discard;
   float upper=fract(U.y*16./3.);
   c=leafColour(leaf.rgb,upper,lamp);
 }else{
   vec3 n=N*inversesqrt(max(.000001,dot(N,N)));
   vec3 light=fillLight+vec3(.29,.15,.07)*lamp;
   c=base*light*(.62+.42*abs(n.y)+.17*abs(n.z));
   if(k>13.5)c*=.43+.76*noise(P.xz*.21+P.y*.28)+.32*noise(P.xz*2.1+P.y*1.3);
 }
 vec4 incident=irradiance(P);
 float fadeHeight=1.-smoothstep(2.,13.,abs(P.y-eye.y));
 c+=strobes()*(base*.31+.12)*(1.-smoothstep(4.,12.,P.y));
 c+=incident.rgb*(.082+base*.32)*fadeHeight;
 c*=1.-incident.a*.69*fadeHeight;
 c+=head(local(driver,P))*vec3(.81,.87,.95)*clamp(1.-abs(P.y-eye.y)*.16,0.,1.);
 gl_FragColor=vec4(mist(c,distance(P,eye)),1.);
}
#else
void main(){
 #ifndef LITE_STREET
 if(dot(vec4(P,1.),mirrorCut)<-.025)discard;
 #endif
 float k=mod(C.a+.125,32.)-.125;
 #ifdef NIGHTSHIFT_PALMS
 // Keep the original palm visible until all currently needed replacement
 // effects are actually drawable. Reflections use the same readiness flag.
 if(palmReady>.5){
   if(abs(k-.0625)<.005 || abs(k-.125)<.005 || abs(k-12.0625)<.005 || abs(k-29.984375)<.005 || abs(k-30.015625)<.005)discard;
 }else if(abs(k-30.125)<.005 || abs(k-12.125)<.005)discard;
 #endif
 float pavingLight=1.;
 // NOS ribbons share the vehicle's existing additive effects material.
 if(k>6.125 && k<6.375){
   if(spray.z<.008){
     if(spray.w<.004)discard;
     // The existing two NOS ribbons are bolted to each model's outlet. Condensation
     // is scattered exhaust, not a flame: irregular, pale, and fading along its wake.
     float travel=U.y, phase=travel*5.-time*2.7;
     float eddy=.35+.65*noise(vec2(phase,(U.x-.5)*3.+phase*.22));
     float core=1.-smoothstep(.05,.47,abs(U.x-.5+.095*sin(phase*2.64)*travel));
     float vapor=spray.w*eddy*core*(1.-smoothstep(.22,.96,travel))*smoothstep(.0,.08,travel);
     gl_FragColor=vec4(vec3(.52,.59,.65)*vapor*.60,1.); return;
   }
   float flicker=.88+.12*sin(38.*time+P.z*3.1);
   float lengthScale=max(.02,spray.z*flicker);
   float tip=U.y/lengthScale;
   float jet=exp(-10.*abs(U.x-.5))*(1.-smoothstep(.04,1.,tip))*spray.z;
   gl_FragColor=vec4(mix(C.rgb,vec3(.79,.96,1.),exp(-7.*U.y))*jet*2.7,1.);
   return;
 }
 #ifdef VEHICLE_PLUME
 // The plume batch contains only tail lights, spray and the ribbons above.
 vec2 f=U-.5;
 gl_FragColor=vec4(plumeColour(k,f,length(f)),1.);
 #else
 if(k>6.5&&k<7.5){gl_FragColor=texture2D(atlas,U);return;}
 float d=distance(P,eye);
 vec3 n=N*inversesqrt(max(.000001,dot(N,N))),base=C.rgb;
 #ifdef NIGHTSHIFT_REMASTER
 if(environmentTier>.5&&(naturalGround(k)||naturalRock(k)||naturalRidge(k)))terrainSurface(base,n,k,d);
 #endif
 float dissolve=0.;
 if(detailRadius>.5){
   dissolve=smoothstep(detailRadius*.82,detailRadius,length((eye-P).xz));
   if(dissolve>0. && dissolve>=hash(floor(gl_FragCoord.xy)))discard;
 }
 // Animated warning lamps, wind-bent chimney exhaust and hot scale are
 // additive. Their geometry shares the skyline visibility bit.
 if(k>30.5){
   float cone=(1.-smoothstep(.01,1.,U.y))*exp(-.0048*d);
   gl_FragColor=vec4(base*(.084+.048*noise(P.xz*.1+time*.48))*cone,1.);
   return;
 }
 if(k>25.5 && k<26.5){
   float pulse=.14+1.28*pow(max(0.,cos(time*4.3+P.y*.04)),7.);
   gl_FragColor=vec4(base*pulse*exp(-8.*length(U-.5))*exp(-.002*d),1.);
   return;
 }
 if(k>26.5 && k<27.5){
   vec2 p=U*vec2(65.,18.)+vec2(-time*.93,-time*8.4);
   vec2 id=floor(p);
   vec2 uv=fract(p);
   float spark=smoothstep(.87,.93,hash(id))*(1.-smoothstep(.0,.11,abs(uv.x-.52)))*(1.-smoothstep(0.,.49,abs(uv.y-.5)));
   gl_FragColor=vec4(base*spark*(1.-U.y)*2.85*exp(-d*.008),1.);
   return;
 }
 if(k>28.5 && k<29.5){
   float n0=noise(U*vec2(3.,4.)+vec2(time*.17,-time*.31));
   float plume=noise(U*vec2(9.,11.)+vec2(time*.21,-time*.68)+n0);
   float body=1.-smoothstep(.09,.5,abs(U.x-.5+(n0-.5)*.52));
   gl_FragColor=vec4(base*(.13+.17*plume)*body*(1.-smoothstep(.01,1.,U.y))*exp(-d*.0034),1.);
   return;
 }
 if(k>24.5&&k<25.5){
   float ray=exp(-8.*abs(U.x-.5))*(1.-smoothstep(.04,1.,U.y));
   float flash=.92+.08*sin(7.*time-9.*U.y);
   gl_FragColor=vec4(base*ray*flash*(1.-smoothstep(92.,134.,d)),1.);
   return;
 }
 bool proxy=C.a>=127.5 && C.a<159.5;
 float fade=streetRange>.5 && (C.a<31.5||proxy)?smoothstep(.76,1.,length((eye-P).xz)/streetRange):0.;
 if(proxy){
   if(fade<=0.||fade<hash(floor(gl_FragCoord.xy)))discard;
   fade=0.;
 }else if(fade>.0 && fade>=hash(floor(gl_FragCoord.xy)))discard;
 float lamp=pow(max(0.,sin(P.z*.19+P.x*.14)),8.);
 vec3 light=fillLight+vec3(.29,.15,.07)*lamp;
 vec3 c=base*light*(.62+.42*abs(n.y)+.17*abs(n.z));
 #ifdef NIGHTSHIFT_REMASTER
 if(environmentTier>.5){
   // Two-sided sheets face their visible side for the sky/ground split. A
   // horizontal soffit should not receive the same sky as the roof above.
   vec3 visibleN=dot(n,eye-P)<0.?-n:n;
   float hemi=.5+.5*visibleN.y;
   float key=max(0.,dot(visibleN,vec3(.352,.351,.867)));
   float pigment=dot(base,vec3(.2126,.7152,.0722));
   vec3 diffuse=mix(vec3(pigment),base,.81);
   vec3 skyFill=mix(vec3(.265,.308,.355),fillLight,.13)*(.52+.79*hemi);
   #ifdef NIGHTSHIFT_HIGH
   light=skyFill+vec3(.194,.205,.237)*key*(1.-.56*climate.w);
   c=diffuse*light;
   #else
   light=mix(light,skyFill+vec3(.194,.205,.237)*key*(1.-.56*climate.w),.76);
   c=diffuse*light;
   #endif
 }
 #endif
 if(k>.5&&k<1.5 || k>12.5&&k<13.5){
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
   c=glazing(c,n,d,k>12.5);
#endif
 #ifdef NIGHTSHIFT_REMASTER
 }else if(k>1.5&&k<2.5){
   if(abs(k-2.0625)<.016){
     // The underside is the luminous aperture. Its sidewall transmits
     // less than the lens; don't bloom the entire fixture as a fat tube.
     float aperture=smoothstep(.16,.84,abs(n.y));
     c=bulbSpectrum(base)*mix(vec3(.79,.85,.94),vec3(3.15,3.42,3.74),aperture);
   }else if(abs(k-2.125)<.007){
     // The small, real distant quay lenses should remain readable through
     // ordinary atmospheric attenuation; don't raise their pole/housing or
     // add glints at positions without an actual light.
     c=base*(2.12+.58*smoothstep(95.,430.,d));
   }else c=base*1.53;
 }
 #else
 }else if(k>1.5&&k<2.5)c=base*1.53;
 #endif
 else if(k>2.5&&k<3.5){
   // Widen only when a pixel covers multiple atlas texels. A shallow
   // view of street lettering otherwise oscillates between adjacent mips.
   vec2 span=fwidth(U)*2048.;
   float bias=.25+.47*smoothstep(1.4,7.,max(span.x,span.y));
   c=texture2D(atlas,U,bias).rgb*1.22;
 }else if(k>3.5&&k<6.5){
  vec2 f=U-.5;float r=length(f);
  if(k>4.5){
    gl_FragColor=vec4(plumeColour(k,f,r),1.);
    return;
  }
  #ifdef NIGHTSHIFT_REMASTER
  if(abs(k-4.0625)<.016){
    // Only the fixture's existing translucent quad: a compact lamp filament
    // near the source and soft, moisture-dependent optical scatter. No
    // starburst painted across dry sky/buildings, no new draw or screen pass.
    float core=exp(-r*38.)*.29;
    float humid=clamp(.10+climate.y*.77+climate.z*.59,0.,1.);
    float air=exp(-r*14.)*(.025+.095*humid);
    // A shallow, downward scattering lobe, lit by the fixture that owns
    // this quad. Only falling rain/fog reveals it; air stays clear above
    // the lamp and no cone geometry is added to the city.
    float drop=-f.y;
    float spread=.023+.36*max(0.,drop);
    float through=exp(-f.x*f.x/(spread*spread))*smoothstep(-.004,.038,drop)*(1.-smoothstep(.07,.48,drop));
    #ifdef NIGHTSHIFT_HIGH
    float ripple=.63+.37*noise(vec2(P.x*.53+P.z*.71,P.y*.58+time*.39));
    air+=through*ripple*(.20*climate.y+.104*climate.z);
    #else
    air+=through*(.095*climate.y+.050*climate.z);
    #endif
    gl_FragColor=vec4(bulbSpectrum(base)*(core+air)*exp(-d*.0044),1.);
    return;
  }
  #endif
  gl_FragColor=vec4(base*(.62*exp(-9.*r)+.54*exp(-180.*abs(f.y)-5.*abs(f.x)))*exp(-d*.007),1.);
  return;
 }else if(k>7.5&&k<8.5)c=shopWindow(n,d);
 else if(k>8.5&&k<9.5){
   vec4 leaf=texture2D(atlas,U);
   if(leaf.a<.41)discard;
   #if defined(NIGHTSHIFT_HIGH) || defined(NIGHTSHIFT_ULTRA)
   if(abs(k-9.125)<.006){
     // Slanted clustered boughs reuse a leafy side crop of the existing
     // photographic atlas. Clip only this compact patch to a ragged oval.
     vec2 q=((vec2(fract(U.x*4.),U.y)-vec2(.12,.066))/vec2(.32,.061)-.5)*2.;
     float edge=.11*sin(q.x*16.+q.y*13.)+.17*(noise(q*9.)-.5);
     if(dot(q,q)>1.+edge)discard;
   }
   #endif
   float upper=fract(U.y*16./3.);
   c=leafColour(leaf.rgb,upper,lamp);
   #if defined(NIGHTSHIFT_REMASTER) || defined(NIGHTSHIFT_ULTRA)
   if(environmentTier>.5){
     // Photographic alpha crowns retain light/shadow within the canopy.
     // Use real leaf albedo, not the white carrier card, for lamp bounce.
     base=clamp(leaf.rgb*1.05,vec3(.014),vec3(.76));
     c=base*(.69*fillLight+vec3(.15,.18,.16)+.19*upper+lamp*.16);
   }
   #endif
 }else if(k>9.5&&k<10.5){
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
   // Surface tags are independent of strip length. Lumen blocks and
   // clipped corners share one world-space grid, including alley mouths.
   bool island=k>10.125 && k<10.31, soil=k>10.31;
   bool along=!island && U.y<0., kerb=along && U.x<0.;
   vec2 m=along?vec2(U.x,-U.y-1.):P.xz;
   vec2 fw=max(fwidth(m),vec2(.003));
   float pixel=max(fw.x,fw.y);
   float stone=(noise(P.xz*3.81)-.5)*(1.-smoothstep(.036,.22,pixel));
   if(soil){
     float moss=noise(P.xz*.57);
     c=mix(c*.76,vec3(.094,.115,.077),smoothstep(.24,.74,moss)*smoothstep(.0,2.,U.x));
     c*=1.+stone*.34;
   }else{
     float coast=step(P.x,-660.)*step(-490.,P.z);
     vec2 pitch=kerb?vec2(1.,1.08):(island?vec2(.92,.72):mix(vec2(.64,.38),vec2(.76),coast));
     vec2 cell=m/pitch;
     if(!kerb && !island)cell.x+=.5*mod(floor(cell.y),2.)*(1.-coast);
     vec2 uv=fract(cell);
     vec2 gap=min(uv,1.-uv)*pitch;
     vec2 edge=vec2(1.)-smoothstep(vec2(.004),.019+fw*.68,gap);
     vec2 resolve=vec2(1.)-smoothstep(vec2(.10),vec2(.56),fw/pitch);
     if(!kerb && !island)resolve.x*=mix(1.-smoothstep(.12,.42,fw.y),1.,coast);
     edge*=resolve;
     if(kerb)edge.x=0.;
     float joint=max(edge.x,edge.y);
     vec2 lip=(1.-smoothstep(vec2(.012),.032+.44*fw,uv*pitch))*resolve;
     float bevel=(kerb?lip.y:max(lip.x,lip.y))*(1.-joint);
     float seed=hash(floor(cell));
     float salt=(seed-.5)*(1.-smoothstep(.12,.49,pixel));
     c*=vec3(.99,1.,1.02)+coast*vec3(.19,.048,-.043);
     c+=airGlow*.42*(.45+.55*lamp)*climate.x;
     float grit=pixel<.085?(noise(P.xz*22.7)-.5)*(1.-smoothstep(.018,.085,pixel)):0.;
     pavingLight=1.+stone*.21+grit*.32+salt*.24-.46*joint+.21*bevel;
     if(island){
       // Bond courses of dark granite and a narrow brass reveal.
       float band=mod(floor(cell.x),6.)==0. || mod(floor(cell.y),8.)==0.?1.:0.;
       pavingLight*=1.-.24*band*(1.-smoothstep(.21,.86,pixel));
       float inlay=(1.-smoothstep(.009,.023+fw.x*.5,abs(uv.x-.5)*pitch.x))*resolve.x;
       if(mod(floor(cell.x),6.)==0.)c=mix(c,vec3(.54,.40,.22),.65*inlay);
     }else if(along && !kerb){
       float band=1.-smoothstep(.176,.22+fw.x*.5,abs(m.x-.412));
       float groove=cos(m.y*64.)*(1.-smoothstep(.016,.08,fw.y));
       c=mix(c,c*vec3(.54,.59,.66),band);
       pavingLight*=1.+band*groove*.13;
     }
   }
#endif
 }else if(k>10.5&&k<11.5){
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
   c*=1.17*(.83+.17*smoothstep(0.,.62,U.y));
#else
   float flutes=cos(U.x*25.)*(1.-smoothstep(.026,.18,fwidth(U.x)));
   c*=(1.31+.27*flutes)*(.66+.34*smoothstep(0.,.62,U.y));
   c*=.78+.27*noise(P.xz*3.4+P.y*.29);
#endif
 }else if(k>11.5&&k<12.5){
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
   // Retain original response for foliage/trunk subtags, not scanned
   // shutter steel or actual wood. Each true finish resolves separately.
   if(abs(k-12.)>.035&&abs(k-12.375)>.05){
#endif
   c*=1.+.19*cos(P.y*31.)*(1.-smoothstep(.023,.155,fwidth(P.y)));
   c+=vec3(.026,.037,.05)*(1.-smoothstep(0.,.21,fract(P.y*4.7)));
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
   }
#endif
   #if defined(NIGHTSHIFT_HIGH) || defined(NIGHTSHIFT_ULTRA)
   if(abs(k-12.1875)<.006){
     // Narrow shaded ridges and irregular bark grain on real nearby trunks.
     float grain=noise(P.xz*24.+vec2(P.y*1.7,P.y*3.8));
     c*=.65+.39*grain;
   }
   #endif
 }else if(k>13.5&&k<14.5){
   c*=.43+.76*noise(P.xz*.21+P.y*.28)+.32*noise(P.xz*2.1+P.y*1.3);
 }
#ifdef THIN_INSTANCES
 else if(abs(k-16.375)<.025){
   vec2 delta=local(driver,P);
   float angleFade=smoothstep(.19,.89,abs(dot(n,(eye-P)/max(.001,d))));
   float cone=smoothstep(2.,14.,delta.y)*(1.-smoothstep(.10,.46,abs(delta.x)/max(1.,delta.y)));
   float returned=angleFade*cone*(1.-smoothstep(51.,128.,delta.y));
   base=texture2D(trafficInk,U).rgb;
   c=base*(.61+.43*light+returned*vec3(.69,.74,.81));
 }
#endif
 else if(k>15.5&&k<16.5)c=texture2D(atlas,U).rgb*(light+vec3(k>16.06?.24:0.));
 else if(k>16.5&&k<17.5){
   vec3 info=floor(C.rgb*255.+.5);
   float word=mix(signalMask.y,signalMask.x,info.g);
   float go=mod(floor(word/exp2(mod(info.r,6.))),2.);
   c=mix(vec3(1.53,.054,.02),vec3(.086,1.51,.51),info.b)*(abs(go-info.b)<.5?1.:.057);
 }
 if(k>29.5 && k<30.5){
   c=base*(fillLight+.053)*(1.22-.49*noise(P.xz*.77+P.y*1.6));
 }
 #if defined(NIGHTSHIFT_REMASTER) || defined(NIGHTSHIFT_ULTRA)
 if(environmentTier>.5){
   #ifdef NIGHTSHIFT_PALMS
   if(abs(k-30.125)<.006)c=palmPinnaLight(base,n,d,lamp);
   else if(abs(k-12.125)<.006)c=palmScarsLight(c);
   #else
   if(abs(k-.0625)<.006 || abs(k-30.015625)<.006)c=finishFrond(c,n,k,d);
   else if(abs(k-12.0625)<.006)c=palmTrunkFinish(c);
   #endif
   else if(abs(k-30.)<.006){
     // Alpine crowns, boughs and small plants share the foliage tag.
     float soft=.5+.5*dot(n,vec3(-.53,.74,.41));
     c*=vec3(.90,.98,.88)*(.86+.28*soft);
   }
 }
 #endif
 if(k>17.5 && k<18.5)c=base*(.29+2.6*pow(max(0.,cos(time*4.3+P.y*.04)),7.));
 if(k>18.5 && k<19.5){
   float flicker=noise(U*vec2(5.5,2.6)-vec2(0.,time*2.2));
   float flare=noise(U*vec2(17.,8.)-vec2(time*.5,time*4.3)+flicker);
   float temp=(1.-U.y)*1.1+.57*flicker+.31*flare-.49*abs(U.x-.5);
   c=mix(vec3(.25,.036,.009),base*1.46,smoothstep(.23,.86,temp));
   c+=smoothstep(.84,1.62,temp)*vec3(1.,.71,.22);
 }
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
 if(k>19.5 && k<20.5){
   vec3 e=normalize(eye-P);
   float grazing=pow(1.-abs(dot(n,e)),3.);
   float u=dot(vec2(n.z,-n.x),P.xz);
   float window=noise(vec2(u*.16,P.y*.54));
   c=base*(.53+.85*window+.17*cos(u*2.7+P.y*.2));
   c+=airGlow*.72+vec3(.22,.29,.41)*grazing;
 }
#endif
 if(k>20.5 && k<21.5){
   c+=base*(vec3(.06,.21,.15)+.12*(1.-abs(dot(n,normalize(eye-P)))));
 }
 if(k>27.5 && k<28.5)c=base*(1.1+.9*smoothstep(.79,.97,cos(P.z*.05+time*4.2)));
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
 if(k>21.5 && k<22.5)c=abs(k-22.25)<.08?dwellingPane(base,n,d):curtain(base,n,d);
#endif
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
 if(k>22.5 && k<23.5)c=masonry(c,d);
#endif
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
 float sampledRough=-1.,sampledMetal=-1.;
 if(k>19.5&&k<20.5)c=retailWash(c,base,n,d);
 // The chalet eave is reflected brass edging, not a continuous neon tube.
 if(abs(k-2.375)<.021){
   vec3 toEye=(eye-P)/max(.001,d);
   float edge=pow(1.-abs(dot(n,toEye)),2.);
   c=base*(light*.54+.026)+airGlow*edge*.16;
   if(d<58.)c+=irradiance(P).rgb*base*.25*(1.-smoothstep(38.,58.,d));
 }
 bool windowFinish=(k>.5&&k<1.5)||(k>12.5&&k<13.5)||(k>21.5&&k<22.5)||abs(k-.25)<.05||abs(k-2.25)<.05;
 if(abs(n.y)<.32&&windowFinish)c=builtWindow(c,n,d,k);
 else if(!windowFinish)masonryFinish(c,base,n,d,k,sampledRough,sampledMetal);
#endif
 bool structural=k>14.5 && k<15.5 && abs(n.y)<.24;
 if(k<1.5 || k>8.5 && k<14.5 || k>21.5 && k<24.5 || structural){
   vec4 incident=irradiance(P);
   float fadeHeight=1.-smoothstep(2.,13.,abs(P.y-eye.y));
   c+=strobes()*(base*.31+.12)*(1.-smoothstep(4.,12.,P.y));
   #ifdef DIRECT_LIGHT_FIELD
   vec3 lampDirection; float lampSpread;
   vec3 sourceEnergy=worldLamp(P,lampDirection,lampSpread)*(1.-smoothstep(98.,175.,d));
   float energyPeak=max(sourceEnergy.r,max(sourceEnergy.g,sourceEnergy.b));
   float confidence=smoothstep(.025,.22,energyPeak);
   // A bright practical develops toward a golden-white highlight rather
   // than turning warm pigments into self-luminous orange slabs. Keep
   // ordinary lamp energy and authored cool/colored signage intact.
   float highFlux=smoothstep(.28,2.1,energyPeak);
   float warm=smoothstep(.12,.75,sourceEnergy.r-max(sourceEnergy.g,sourceEnergy.b));
   float neutralize=.26*highFlux*warm;
   sourceEnergy=mix(sourceEnergy,vec3(dot(sourceEnergy,vec3(.2126,.7152,.0722))),neutralize)
                 /(1.+.12*max(0.,energyPeak-.65));
   // Retain low-frequency authored/indirect spill. Where a real area source
   // dominates, its directional key below replaces most of the flat pool.
   c+=incident.rgb*(.082+base*.32)*fadeHeight*(1.-.54*confidence);
   #else
   c+=incident.rgb*(.082+base*.32)*fadeHeight;
   #endif
   if(areaPractical.w>.5 && d<75.){
     // Bounce only under local practicals, not a full-screen district colour grade.
     c+=areaPractical.rgb*incident.rgb*(.10+base*.43)*(1.-.72*incident.a)*fadeHeight*(1.-smoothstep(48.,75.,d));
   }
   c*=1.-incident.a*.69*fadeHeight;
   // Sample the EXISTING local key shadow only on lit faces, not on active windows.
   // Offset the receiver to avoid streaks from its own near-coplanar wall caster.
   if(streetLook.y>.5 && environmentTier>1.5 && shadowOrigin.w>.0 && d<34. && (k<.5 || k>10.5 && k<12.5 || k>22.5 || structural)){
     #ifdef NIGHTSHIFT_HIGH
     c*=1.-.49*roadCast(P+n*.13+vec3(0.,.11,0.))*(1.-smoothstep(23.,34.,d));
     #else
     c*=1.-.34*roadCast(P+n*.13+vec3(0.,.11,0.))*(1.-smoothstep(23.,34.,d));
     #endif
   }
   #ifdef DIRECT_LIGHT_FIELD
   // For two-sided cards, use the authored visible face. Opposite-facing
   // opaque walls remain dark; opposed lights blend only their small broad
   // component, instead of inventing illumination on the back of the wall.
   vec3 receiverN=dot(n,eye-P)<0.?-n:n;
   float nl=max(0.,dot(receiverN,lampDirection));
   float receive=mix(nl,.30+.20*abs(n.y),lampSpread*.38);
   float aperture=float(k>.5&&k<1.5 || k>12.5&&k<13.5 || k>21.5&&k<22.5 || abs(k-.25)<.05);
   float visibility=(1.-.56*incident.a*max(0.,receiverN.y))*(1.-.67*aperture);
   #ifdef NIGHTSHIFT_HIGH
   float gain=mix(1.86,1.19,highFlux);
   #else
   float gain=mix(1.18,.97,highFlux);
   #endif
   float metalReceiver=float(k>10.5&&k<11.5);
   float roughReceiver=mix(.73,.32,metalReceiver);
   #if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
   if(sampledMetal>=0.)metalReceiver=sampledMetal;
   if(sampledRough>=0.)roughReceiver=sampledRough;
   #endif
   vec3 linearKey=sourceEnergy*receive*visibility*gain;
   vec3 litEnergy=c*c+base*base*linearKey*(1.-.43*metalReceiver);
   #ifdef BOUNCE_FIELD
   vec3 spill=bounceIrradiance(P,receiverN);
   litEnergy+=spill/(1.+spill*3.)*(.092+1.65*base*base)*(1.-.67*aperture)*(1.-.5*metalReceiver);
   #endif
   #ifdef NIGHTSHIFT_HIGH
   // Bounded, broad dielectric/metal glints from the same actual key. Use
   // the sampled material roughness and metal, not a second fake highlight.
   if(confidence>.003 && d<98. && aperture<.5 && abs(n.y)<.75){
     float sheen=clamp(1.-roughReceiver+.13*climate.x,0.,1.);
     vec3 viewRay=(eye-P)/max(.001,d);
     vec3 halfRay=normalize(lampDirection+viewRay+vec3(.00001));
     float nh=max(0.,dot(receiverN,halfRay));
     float glint=pow(nh,mix(12.,44.,sheen))*(1.-.53*lampSpread);
     vec3 reflectance=mix(vec3(.028),max(vec3(.055),base*base)*.32,metalReceiver);
     litEnergy+=sourceEnergy*glint*reflectance*receive*visibility;
   }
   #endif
   c=sqrt(max(litEnergy,vec3(0.)));
   #ifdef FIXTURE_GRID
   // The diffuse component already has the real directional moment and
   // visibility here. Reuse it for the soft edge outside a saturated pool.
   if(streetLook.x>.5 && directFieldReady>.5)c+=sourceEnergy*(.11+base*.70)*(.41*receive)*(1.-.62*incident.a)*(1.-.74*confidence);
   else
   #endif
   if(streetLook.x>.5 && d<34.)c+=fixtureBounce(P,n,incident)*(.11+base*.70)*(1.-smoothstep(23.,34.,d))*(1.-.74*confidence);
   #else
   if(streetLook.x>.5 && d<34.)c+=fixtureBounce(P,n,incident)*(.11+base*.70)*(1.-smoothstep(23.,34.,d));
   #endif
   // Close architectural surfaces: two filtered mineral scales, anchored in
   // world metres (no per-face dominant-axis switch or texture repetition).
   // Vertical tag 15 marks authored structural concrete/plaster. Keep the
   // generic opaque and brick response subtler, and entirely bypass on Low.
   float wallRough=0.;
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
   if(environmentTier>1.5 && d<48. && abs(n.y)<.24 && (k<.5 || k>22.5 && k<23.5 || structural)){
     bool concrete=structural;
     vec2 metric=vec2(P.x+.713*P.z,P.y+.17*P.z);
     float pixel=max(length(dFdx(metric)),length(dFdy(metric)));
     float fade=1.-smoothstep(21.,48.,d);
     float grain=0.;
     float mottling=noise(metric*vec2(.83,.31))-.5;
     if(pixel<.06)grain=(noise(metric*13.7)-.5)*(1.-smoothstep(.013,.06,pixel));
     float strength=concrete?1.:(k<.5?.45:.62);
     float surface=(.22*mottling+.083*grain)*strength;
     // Structural shell box UV.y is physical height above its lower edge.
     // Contact-darken broad plinths, not glazing, signage or nearby props.
     float foot=concrete?.15*(1.-smoothstep(.10,1.22,U.y)):0.;
     float facet=concrete?.07*(.5+.5*dot(n,vec3(-.62,0.,-.78))):0.;
     c*=1.+fade*(surface-foot-facet);
     wallRough=fade*strength*(.035+.085*mottling+.027*grain);
   }
#else
   // Physical scan already supplies relief. Preserve just the footing's
   // architectural contact shading on the old plinth structure.
   if(structural)c*=1.-.10*(1.-smoothstep(.10,1.22,U.y))*(1.-smoothstep(32.,64.,d));
#endif
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE) && !defined(NIGHTSHIFT_HIGH)
   // Medium windows and paving already evaluate dedicated cheap optics;
   // avoid ALSO processing the old general-purpose six-strip PBR finish.
   if(streetLook.y>.5 && environmentTier>.5 && d<130. && k<24.5
      && !(k>.5&&k<1.5 || k>9.5&&k<10.5 || k>12.5&&k<13.5 || k>21.5&&k<22.5 || abs(k-.25)<.05 || abs(k-14.375)<.02)){
#else
   if(streetLook.y>.5 && environmentTier>.5 && d<130. && k<24.5){
#endif
     float metal=step(10.5,k)*(1.-step(11.5,k))*.4;
     float glass=step(.5,k)*(1.-step(1.5,k))+step(12.5,k)*(1.-step(13.5,k))+step(21.5,k)*(1.-step(22.5,k));
     float wet=climate.x*max(.11,abs(n.y));
     float rough=clamp(.79-.48*metal-.55*glass-.28*wet+wallRough,.19,.94);
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
     if(sampledRough>=0.){
       rough=sampledRough;
       metal=sampledMetal;
     }
#else
     // End-grain mortar and rain streaks catch the key differently to glass or sheet metal.
     // Resolve only above the pixel footprint; UV derivatives do not change the silhouette.
     if(k>22.5 && k<23.5 && environmentTier>1.5 && d<45.){
       vec2 grid=U*vec2(2.31,5.56);
       grid.x+=.5*mod(floor(grid.y),2.);
       vec2 seam=fract(grid)-.5;
       vec2 bevel=sign(seam)*smoothstep(vec2(.395),vec2(.46),abs(seam))*(1.-smoothstep(vec2(.46),vec2(.497),abs(seam)));
       float resolve=(1.-smoothstep(.10,.44,max(fwidth(U.x)*2.31,fwidth(U.y)*5.56)))*(1.-smoothstep(24.,45.,d));
       n=normalize(n-.075*resolve*(bevel.x*vec3(n.z,0.,-n.x)+bevel.y*vec3(0.,1.,0.)));
       rough=clamp(rough+.11*max(abs(bevel.x),abs(bevel.y))*resolve,.16,.98);
     }
#endif
     vec3 v=(eye-P)/max(d,.001);
     vec3 lit=finishSurface(c,n,v,base,rough,metal,d,incident);
     c=mix(c,lit,(1.-smoothstep(84.,130.,d))*(.61+metal*.42));
     if(P.z< -1140. && abs(P.x)<500.){
       float heat=exp(-abs(abs(P.x)-211.)*.041-abs(P.z+1310.)*.032);
       c+=heat*(.57+.22*sin(time*3.72)+.19*noise(vec2(time*4.3,P.y*.14)))*vec3(.43,.094,.019)*base;
     }
   }
 }
 if(streetLook.x>.5) c+=(dippedBeam(P,n)+.69*peerBeams(P,n))*(.18+.62*base)*vec3(.88,.94,1.);
 else c+=head(local(driver,P))*vec3(.81,.87,.95)*clamp(1.-abs(P.y-eye.y)*.16,0.,1.);
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
 // A SINGLE call site matters on ANGLE/D3D11, which inlines the whole
 // fragment function at each invocation. Apply the same finish to curb,
 // walk, forecourt and shoulder, then preserve the existing traffic shade.
 if((k>9.5 && k<10.5)||abs(k-14.375)<.02)c=wetFlagstone(c,base,n,d,k,pavingLight);
#endif
 if(k>9.5 && k<10.5){
#if !defined(NIGHTSHIFT_REMASTER) || !defined(FACADE_CAPTURE)
   c*=pavingLight;
#endif
   if(d<48.){
     float shade=0.;
     for(int i=0;i<8;i++){
       if(cars[i].x==-5000.)break;
       vec2 t=abs(local(cars[i],P));
       shade=max(shade,(1.-smoothstep(.63,1.31,t.x))*(1.-smoothstep(1.58,2.65,t.y)));
     }
     c*=1.-.92*shade*(1.-smoothstep(36.,48.,d));
     c+=neonBounce(climate.x,.22,.74,pavingLight-1.)*pavingLight*(1.-.52*shade);
   }
 }

 vec3 viewRay=(P-eye)/max(.001,d);
 #ifdef NIGHTSHIFT_REMASTER
 // The height-fog ridge blend is only landscape tag 14 outside the city
 // block scale. Windows, skyline proxies and port structures use the same
 // ordinary extinction as the road under them.
 float ridge=float(k>13.5&&k<14.5&&d>650.);
 gl_FragColor=vec4(mistLayer(c,d,ridge)+shaftLight(viewRay,d)+airBeams(viewRay,d),1.);
 #else
 gl_FragColor=vec4(mist(c,d)+shaftLight(viewRay,d)+airBeams(viewRay,d),1.);
 #endif
 #endif
}
#endif
`
