// Live scene materials, not a baked picture of one camera. The projection is in
// building-space metres, so camera cuts, mirrors and the distant block proxy agree.
export const facadeRemaster = `
#if defined(NIGHTSHIFT_REMASTER) && defined(FACADE_CAPTURE)
uniform sampler2D facadeScan,facadeRooms;
#ifdef NIGHTSHIFT_HIGH
uniform sampler2D horizonTex;
uniform float glazingSkyline;

// Same azimuth and distance field as the paint on passing cars. Move the
// origin outside the host wall and suppress hits on its own street parcel.
// Resolve only broad luminous floors, never trace another scene or mirror.
vec3 oppositeBlock(vec3 n,vec3 ray,float d){
 if(glazingSkyline<.5||probeCells<1.||d>66.||ray.y<-.37)return vec3(0.);
 vec4 wall,hit;
 float agreement;
 vec2 origin=P.xz+n.xz*3.6;
 readHorizon(horizonTex,origin,ray,true,wall,hit,agreement);
 float distanceXZ=95.*hit.r;
 float fade=(1.-smoothstep(42.,66.,d))*smoothstep(4.,14.,distanceXZ);
 float horizon=wall.a*1.5707963;
 float dy=ray.y/max(.18,length(ray.xz));
 float rise=atan(dy);
 fade*=1.-smoothstep(horizon-.12,horizon+.12,rise);
 if(fade<=.001)return vec3(0.);
 vec2 tangent=hit.gb*2.-1.;
 vec2 delta=ray.xz*(distanceXZ/max(.18,length(ray.xz)));
 // Low-pass filtering and agreement mask prevent sliding, hard windows
 // when two reflection sectors hit different blocks.
 float skyBand=.58+.42*cos(1.84*(P.y+distanceXZ*dy));
 float frontage=.54+.46*cos(dot(delta,tangent)*.79);
 vec3 glow=mix(vec3(.35,.56,.75),vec3(1.,.63,.31),wall.r);
 return fade*(wall.rgb*.091+glow*hit.a*agreement*skyBand*frontage*.21);
}
#endif

vec2 faceMetric(vec3 n){
 return vec2(dot(P.xz,vec2(n.z,-n.x)),P.y);
}
float faceSeed(vec3 n){
 return hash(vec2(floor(dot(n,P)*.22+.37),floor(n.x*19.+n.z*27.+.45)));
}
// 8 materials x 2 pages in one sampler. Every tile has a periodic 1/32
// gutter on all four sides. Differentiate metric UV BEFORE fract(), and
// clamp the maximum footprint to the guard so mipmaps cannot cross pages.
vec3 facadePage(vec2 metric,float page){
 vec2 tile=vec2(mod(page,4.),floor(page*.25));
 vec2 atlas=(tile+vec2(.03125)+fract(metric)*.9375)*.25;
#ifdef FACADE_GRAD
 vec2 dx=dFdx(metric),dy=dFdy(metric);
 float largest=max(length(dx),length(dy));
 // Bias oblique, minified scan texels towards a wider mip footprint
 // without softening nearby mortar or sampling a neighbouring page.
 float minor=min(length(dx),length(dy));
 float bias=1.+.32*smoothstep(.003,.019,largest)*(1.-.55*minor/max(.0001,largest));
 float guard=min(bias,.025/max(.0001,largest))*.234375;
 return textureGrad(facadeScan,atlas,dx*guard,dy*guard).rgb;
#else
 return texture2D(facadeScan,atlas).rgb;
#endif
}
vec3 facadeSwatch(float mat){
 if(mat<.5)return vec3(.6412,.5372,.4400);
 if(mat<1.5)return vec3(.5535,.5241,.4401);
 if(mat<2.5)return vec3(.5490,.5373,.5290);
 if(mat<3.5)return vec3(.4505,.2441,.1770);
 if(mat<4.5)return vec3(.6622,.6968,.6812);
 if(mat<5.5)return vec3(.3745,.2932,.2224);
 if(mat<6.5)return vec3(.5471,.4708,.4039);
 return vec3(.4651,.4358,.3373);
}
float facadeNominalRoughness(float mat){
 if(mat<.5)return .792;
 if(mat<1.5)return .737;
 if(mat<2.5)return .941;
 if(mat<3.5)return .808;
 if(mat<4.5)return .702;
 if(mat<5.5)return .655;
 if(mat<6.5)return .675;
 return .827;
}
// Intersect the refracted sightline with a shallow room box, then sample the
// panorama from its centre. Unlike an affine poster, the visible back wall
// and side wall exchange at oblique angles. Closed blinds sit ON the pane.
vec3 roomRadiance(vec2 uv,vec3 v,vec3 n,float seed,float roomType){
#ifdef NIGHTSHIFT_HIGH
 vec2 halfSize=vec2(1.68,1.35),p=(uv*2.-1.)*halfSize;
 vec3 dir=vec3(-dot(v,vec3(n.z,0.,-n.x)),-v.y,max(.085,abs(dot(v,n))));
 vec2 exitXY=(halfSize-sign(dir.xy)*p)/max(vec2(.0001),abs(dir.xy));
 float depth=2.55+seed*.86;
 float hit=max(0.,min(depth/dir.z,min(exitXY.x,exitXY.y)));
 vec3 r=normalize(vec3(p,-depth*.51)+dir*hit);
 float u=atan(r.x,r.z+.00001)*.15915494+.5+seed;
 float y=clamp(asin(clamp(r.y,-1.,1.))*.31830989+.5,.018,.982);
 // A few extra mip levels soften the photo through imperfect glazing.
 return texture2D(facadeRooms,vec2(u,(roomType+y)*.25),.72).rgb;
#else
 // Medium keeps the same actual furnishing/radiance atlas, but uses one
 // softly filtered pane-space projection rather than ray-box intersection
 // and spherical trig. A small view shift still reads as glass depth.
 vec2 shift=vec2(dot(v,vec3(n.z,0.,-n.x))*.085,v.y*.07);
 vec2 pane=clamp(uv+shift,vec2(.018),vec2(.982));
 vec2 sampleUV=vec2(seed+.18*(pane.x-.5),(roomType+.28+.49*pane.y)*.25);
 return texture2D(facadeRooms,sampleUV,1.1).rgb;
#endif
}

vec3 builtWindow(vec3 current,vec3 n,float d,float k){
 vec3 v=(eye-P)/max(d,.001);
 if(dot(v,n)<0.)n=-n;
 float seed=faceSeed(n);
 bool chalet=abs(k-2.25)<.05||abs(k-.25)<.05;
 bool pane=abs(k-22.25)<.05||chalet;
 bool home=k>12.5&&k<13.5;
 bool curtain=k>21.5&&!pane;
 vec2 g=pane?(chalet?U/vec2(1.71,1.85):U):U*(home?vec2(.37,.2857):curtain?vec2(.58,.276):vec2(.54,.303));
 vec2 aa=clamp(fwidth(g)*.55,vec2(.002),vec2(.28));
 vec2 uv=pane?clamp(g,0.,1.):fract(g),id=floor(g);
 // For unwrapped standalone panes, derive the centre of the EXACT window
 // from the two tangent-plane derivatives, not a random value at each pixel.
 if(pane){
   float e=dFdx(g.x)*dFdy(g.y)-dFdy(g.x)*dFdx(g.y);
   vec3 centre=P;
   if(abs(e)>.00000001){
    vec2 offset=vec2(.5)-g;
    centre+=(dFdy(g.y)*offset.x-dFdy(g.x)*offset.y)/e*dFdx(P)
           +(dFdx(g.x)*offset.y-dFdx(g.y)*offset.x)/e*dFdy(P);
   }
   id=floor(centre.xz*.31+.37)+vec2(floor(centre.y*.39+.27),0.);
 }
 vec2 lo=pane?vec2(.013):curtain?vec2(.033,.04):vec2(home?.22:.054,.28);
 vec2 hi=pane?vec2(.987):curtain?vec2(.973,.958):vec2(.99,.91);
 vec2 framed=smoothstep(lo-aa,lo+aa,uv)*(1.-smoothstep(hi-aa,hi+aa,uv));
 float opening=framed.x*framed.y;
 if(!pane){
   // Vary reveals with facade construction. Floor stacks get a thin darker
   // coping line and shadowed jamb; distance filtering avoids skyline moiré.
   float reveal=1.-smoothstep(.016,.041+aa.y,abs(uv.y-lo.y-.052));
   reveal*=1.-smoothstep(.08,.31,aa.y);
   float jamb=1.-smoothstep(.011,.037+aa.x,abs(uv.x-lo.x+.018));
   jamb*=1.-smoothstep(.08,.27,aa.x);
   current*=1.-(.21*reveal+.14*jamb)*(.67+.33*seed)*(1.-opening);
 }
 if(opening<.002)return current;
 uv=clamp((uv-lo)/(hi-lo),0.,1.);
 float q=hash(id+vec2(seed*143.,27.));
 float tenant=hash(vec2(floor(id.x*.34),id.y)+vec2(seed*91.,31.));
 // Offices switch in groups along a floor, apartments remain independent.
 float occupied=smoothstep(home?.47:.43,.70,q*(curtain?.39:.57)+tenant*(curtain?.61:.43));
 if(pane)occupied=chalet?step(1.,k):clamp((C.r-.21)*2.80,0.,1.);
#ifdef NIGHTSHIFT_HIGH
 float local=1.-smoothstep(56.,142.,d);
#else
 float local=1.-smoothstep(27.,70.,d);
#endif
 vec3 ray=reflect(-v,n);
 float f=pow(1.-clamp(dot(n,v),0.,1.),3.);
 // The dark scene sky is the radiance seen in glass, NOT the colour of
 // the intervening fog. The shared mist() applies atmospheric veil once,
 // consistently across near/proxy window geometry.
 vec3 glassSky=min(airGlow*.76,fillLight*.23+vec3(.022,.028,.037));
 vec3 reflected=glassSky*(.42+.64*smoothstep(-.18,.46,ray.y));
 // Dim broad sheen, not a permanent cyan fill. Real local probe carries
 // the hue of the street into nearby panes; distant rooms avoid the taps.
#ifdef NIGHTSHIFT_HIGH
 if(d<90.){
   reflected+=incidentProbe(P.xz,ray).rgb*(.27+.60*f)*(1.-smoothstep(59.,90.,d));
   reflected+=oppositeBlock(n,ray,d);
 }
#else
 // No auxiliary skyline/probe lookup on Medium window fragments.
 reflected+=glassSky*.19*f;
#endif
 // The photographs provide broad depth and furnishing silhouettes, NOT
 // the window's emitted light. Each room has its own tungsten or cool fixture,
 // a shaded ceiling, a floor/bottom silhouette and different curtain treatment.
 float scheme=hash(id*1.71+seed*80.);
 vec3 tint=mix(vec3(1.,.76,.50),vec3(.70,.83,1.),step(.85,tenant));
 float closed=step(.84,q);
 float blind=(1.-smoothstep(.021,.11,aa.y))*(.5+.5*cos(uv.y*84.));
 float slats=mix(1.,.21+.12*blind,closed*smoothstep(.11,.18,uv.y));
 vec2 roomSight=uv+vec2(dot(v,vec3(n.z,0.,-n.x))*.115,v.y*.105);
 vec2 lampPos=vec2(.19+.62*hash(id+vec2(4.,11.)+seed),.65+.22*scheme);
 vec2 centre=(roomSight-lampPos);
 float wash=exp(-dot(centre*vec2(2.55,3.8),centre*vec2(2.55,3.8)));
 float bulb=exp(-dot(centre*vec2(28.,37.),centre*vec2(28.,37.)));
 bulb*=1.-smoothstep(.055,.23,max(aa.x,aa.y));
 float roof=1.-.76*smoothstep(.86,.99,roomSight.y);
 float floorShade=.31+.69*smoothstep(.03,.39,roomSight.y);
 float room=.20+.10*scheme;
 if(local>.001 && occupied>.035){
   float roomType=chalet||home?2.:(tenant>.84?3.:tenant>.67?0.:tenant>.30?1.:2.);
   vec3 photo=roomRadiance(uv,v,n,q*.58+seed*.71,roomType);
   float photographic=dot(photo,vec3(.2126,.7152,.0722));
   // Limited tonal range prevents high-contrast posters and repeating
   // architectural motifs, while retaining furniture/partition silhouettes.
   room=mix(room,.068+.43*smoothstep(.055,.83,photographic),local*.88);
 }
 // Paired fabric curtains and individually lowered blinds. Filter folds
 // to the projected footprint before they become subpixel lines.
 float part=.085+.23*scheme;
 float drape=1.-smoothstep(part-.044,part+.02,min(uv.x,1.-uv.x));
 float folds=cos(uv.x*121.)*(1.-smoothstep(.009,.038,aa.x));
 drape*=.53+.16*folds;
 float shadeTop=.94-.51*tenant;
 float roller=step(.63,scheme)*smoothstep(shadeTop-aa.y,shadeTop+.018+aa.y,uv.y);
 slats*=1.-.65*roller;
 float edge=smoothstep(0.,.084,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
 float mult=(.69+.59*q)*floorShade*roof*(1.-drape*step(.39,scheme));
 vec3 inside=tint*((.061+room+.29*wash)*mult+bulb*.86*step(.23,scheme));
 if(curtain && !pane){
   float fixture=1.-smoothstep(.006,.026+aa.y,abs(roomSight.y-.83));
   fixture*=1.-smoothstep(.17,.27+aa.x,abs(roomSight.x-.5));
   inside+=tint*fixture*.51*(1.-smoothstep(.02,.105,aa.y));
 }
 // Once the window itself subtends a tiny footprint, retain a bounded,
 // room-specific transmitted glow rather than procedural furniture lines.
 float small=smoothstep(.095,.26,max(aa.x,aa.y));
 inside=mix(inside,tint*(.21+.19*q),small*.66);
 vec3 layer=reflected*(.61+f*.94)+inside*occupied*slats*(1.-f*.71);
 // A dark gasket and a slim reflected lip on the light-facing edge.
 // Fade joinery as soon as its projected width falls below a pixel.
 vec2 resolved=1.-smoothstep(vec2(.024),vec2(.105),aa);
 vec2 gap=abs(uv-vec2(pane?.5:.56,curtain?.77:.73));
 vec2 bead=(1.-smoothstep(vec2(.008),vec2(.016)+aa*.64,gap))*resolved;
 float frame=max(bead.x,bead.y*(pane||home?1.:.6));
 layer*=1.-frame*.83;
 layer+=glassSky*.48*frame*step(.73,uv.y);
 if(pane)layer*=.71+.29*smoothstep(0.,.085,min(min(uv.x,1.-uv.x),1.-uv.y));
 return mix(current,layer*(.67+.33*edge),opening*.98);
}

void masonryFinish(inout vec3 c,inout vec3 base,inout vec3 n,float d,float k,
                   inout float sampledRough,inout float sampledMetal){
#ifdef NIGHTSHIFT_HIGH
 float fade=1.-smoothstep(64.,166.,d);
#else
 float fade=1.-smoothstep(40.,92.,d);
#endif
 bool timber=abs(k-.375)<.022||abs(k-.3125)<.022||abs(k-12.375)<.05;
 bool steel=abs(k-.4375)<.022||abs(k-24.)<.02;
 bool corrugated=k>10.5&&k<11.5;
 bool shutter=abs(k-12.)<.035;
 bool brick=k>22.5&&k<23.5;
 bool concrete=k>14.5&&k<15.5;
 bool plaster=k<.50&&!timber&&!steel;
 // Foliage/gaskets never inherit plaster. Terrain and broad horizontal
 // surfaces are handled by their own material finishes, not wall projection.
 if(fade<=0.||abs(k-.0625)<.012||abs(k-.125)<.008||abs(k-.1875)<.008||
    abs(k-.25)<.05||abs(k-12.0625)<.012||abs(k-12.125)<.008||abs(k-12.1875)<.008)return;
 if(!(timber||steel||brick||concrete||corrugated||shutter||plaster))return;
 if(abs(n.y)>.34&&!steel&&!timber)return;
 float mat=brick?0.:concrete?1.:plaster?2.:corrugated?3.:shutter?4.:timber?5.:7.;
 vec3 t=normalize(vec3(n.z,0.,-n.x)+vec3(.00001,0.,0.));
 vec3 b=normalize(cross(n,t));
 vec2 p=faceMetric(n);
 if(abs(n.y)>.72){p=P.xz;t=vec3(1.,0.,0.);b=vec3(0.,0.,1.);}
 float seed=faceSeed(n);
 // Measured running bond in Brick Wall 02 has about 7.4 horizontal
 // brick lengths and 20 courses per tile. A nominal 1.65 x 1.60 m
 // projection corresponds to ordinary ~22 cm bricks / ~8 cm courses,
 // rather than a decorative oversized brick or a tiny stippled pattern.
 vec2 metres=brick?vec2(1.65,1.60):vec2(concrete?2.71:plaster?3.2:timber?1.8:2.);
 vec2 q=p/metres+vec2(seed*2.73,seed*4.1);
 if(corrugated){
   // 8 measured panel profiles in the scan; align their ridge phase to
   // the old 25 rad/m container relief and authored physical ribs. Do not
   // alias a second procedural corrugation pattern over this texture.
   q=vec2(U.x*.49736+.0496,P.y/2.2+seed);
   t=normalize(vec3(n.z,0.,-n.x)+vec3(.00001,0.,0.));b=normalize(cross(n,t));
 }
 if(shutter){
   // Galvanized scan has 15 real narrow ribs across 1.12 m. Rotate it
   // for the horizontal rolled shutters rather than painting vertical flutes.
   q=vec2(P.y/1.12+.0384,p.x/1.12+seed);
   vec3 swap=t;t=b;b=swap;
 }
 if(timber&&abs(k-.375)<.05){q=p.yx/1.8+vec2(seed);vec3 swap=t;t=b;b=swap;}
 float footprint=max(length(dFdx(q)),length(dFdy(q)));
 // Periodic mortar is the first feature to alias under an oblique view.
 // Fade its real microcontrast as the projected footprint gets too wide
 // for the atlas gradient guard; the broad authored wall pigment remains.
 float weight=fade*(1.-smoothstep(brick?.018:.035,brick?.095:.19,footprint));
 if(weight<.001)return;
 vec3 albedo=facadePage(q,mat*2.);
 vec3 ref=facadeSwatch(mat);
 vec3 luma=vec3(.2126,.7152,.0722);
 float ratio=clamp(dot(albedo,luma)/max(.001,dot(ref,luma)),.24,1.85);
 vec3 relative=clamp(albedo/max(ref,vec3(.025)),vec3(.22),vec3(2.15));
 if(brick){
   // The scan's white sandy mortar and black soot shouldn't be the
   // brightest/darkest thing on several storeys of a night facade.
   ratio=mix(1.,clamp(ratio,.39,1.53),.96);
   relative=mix(vec3(1.),clamp(relative,vec3(.38),vec3(1.61)),.94);
 }else if(corrugated)ratio=clamp(ratio,.35,1.60);
 vec3 target=base*mix(vec3(ratio),relative,brick?.76:timber?.69:steel?.30:corrugated?.15:.48);
 float rough=facadeNominalRoughness(mat);
 float metal=corrugated?.26:shutter?.69:steel?.33:0.;
#ifdef NIGHTSHIFT_HIGH
 vec3 data=facadePage(q,mat*2.+1.);
 vec2 normalXY=(data.rg-.5)*2.;
 // The real near geometric container rebates already introduce their
 // own surface angle. Keep only the smaller photo normal there.
 float strength=brick?.63:concrete?.53:plaster?.31:corrugated?(detailRadius>.5?.27:.64):shutter?.69:timber?.43:.43;
 float nz=sqrt(max(.09,1.-dot(normalXY,normalXY)));
 n=normalize(n*mix(1.,nz,weight*strength)+weight*strength*(normalXY.x*t+normalXY.y*b));
 // A filtered normal shorter than the source loses subpixel facets.
 // Account for both axes of the remaining variation in the specular lobe.
 vec2 sx=dFdx(normalXY),sy=dFdy(normalXY);
 float variance=min(.075,.29*(dot(sx,sx)+dot(sy,sy)))*weight*strength;
 rough=sqrt(min(1.,data.b*data.b+variance));
#endif
 if(corrugated||steel||shutter){
   // Actual scan luminance, corrosion stains and roughness govern the
   // painted metal. Keep each authored container/crane enamel colour.
   float oxide=smoothstep(.51,.87,rough)*(1.-smoothstep(.42,.92,ratio));
   vec3 rust=vec3(.37,.235,.135)*(.46+.54*ratio);
   target=mix(target,rust,oxide*(shutter?.16:corrugated?.24:.34));
   metal*=1.-oxide*.67;
 }
 // Bare plaster/stone colours remain authored; diffuse AO, real mortar
 // and mineral variation modulate rather than replace the material hue.
 if(brick) {
   vec3 natural=albedo*dot(base,luma)/dot(ref,luma);
   target=mix(target,clamp(natural,base*.46,base*1.50),.14);
   float chroma=max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b));
   float mortar=(1.-smoothstep(.09,.24,chroma))*smoothstep(.54,.78,dot(albedo,luma));
   target*=1.-.052*mortar;
 }
 if(timber) {
   // A stained timber beam under warm practical light reads honey-brown,
   // not self-lit orange. Keep the scanned grain and authored wood family.
   target=mix(target,vec3(dot(target,luma))*vec3(1.11,.985,.80),.35)*.85;
 }
 if(steel&&!corrugated) {
   // Only strongly saturated structural enamel (crane/tank paint), NOT
   // the separate blue/red freight container material.
   float chroma=max(base.r,max(base.g,base.b))-min(base.r,min(base.g,base.b));
   float paint=smoothstep(.34,.68,chroma);
   target=mix(target,vec3(dot(target,luma))*vec3(1.10,.98,.84),paint*.31)*(1.-.14*paint);
 }
 // Low-frequency staining from the same survey, across several metres.
 // Stretch along gravity; this pass also breaks repeated warehouse bays.
 #ifdef NIGHTSHIFT_HIGH
 if((brick||concrete||plaster||corrugated||shutter)&&abs(n.y)<.37&&d<78.){
   vec2 weatherUV=p/vec2(6.7,11.4)+vec2(seed,seed*.43);
   vec3 mineral=facadePage(weatherUV,4.);
   float dust=clamp((dot(mineral,luma)-.54)*1.76,-.28,.25);
   float mask=1.-smoothstep(52.,78.,d);
   float sediment=smoothstep(.04,.21,-dust);
   target*=1.+mask*dust;
   target=mix(target,target*vec3(.86,.82,.76),sediment*mask);
   rough=mix(rough,.91,sediment*mask*.55);
 }
 #endif
 // Honed limestone courses: signed edge lighting, narrow recessed joints,
 // slight block-to-block grain. World metres keep adjacent returns aligned.
 if(concrete && abs(n.y)<.3){
   vec2 slab=p/vec2(1.37,.59)+vec2(seed,0.);
   vec2 fw=clamp(fwidth(slab),vec2(.001),vec2(.21));
   vec2 uv=fract(slab);
   vec2 seam=min(uv,1.-uv);
   vec2 resolve=1.-smoothstep(vec2(.035),vec2(.155),fw);
   vec2 joint=(1.-smoothstep(vec2(.002,.004),vec2(.006,.013)+fw*.58,seam))*resolve;
   float lip=(1.-smoothstep(.012,.034+fw.y,uv.y))*resolve.y;
   float grain=hash(floor(slab))-.5;
   target*=1.+grain*.116*min(resolve.x,resolve.y)-max(joint.x,joint.y)*.49+lip*.16;
 }
 float damp=climate.x*(timber?.22:brick?.31:corrugated||shutter||steel?.38:.24);
 #ifdef NIGHTSHIFT_HIGH
 if(streetLook.z>.5){
   float sealed=float(corrugated||shutter||steel);
   float absorb=mix(moisture.z,moisture.w,sealed);
   float streak=smoothstep(.21,.76,noise(p*vec2(2.9,.29)+seed));
   damp=mix(damp,absorb*(.24+.40*streak+.31*max(n.y,0.)),weight);
   rough=mix(rough,max(.19,rough-.22*damp),weight);
   if(steel||shutter){
     // A broken zinc coating leaves cooler bare metal exposed on smoother
     // high spots. Keep the oxidised pits dielectric.
     float zinc=weight*smoothstep(.12,.48,metal)*(1.-smoothstep(.34,.74,rough));
     metal=mix(metal,.83,zinc);
     rough=mix(rough,.31-.13*damp,zinc);
     target=mix(target,target*vec3(.87,.96,1.06),zinc);
   }
 }
 #endif
 target*=1.-damp*.13;
 vec3 next=mix(base,clamp(target,vec3(.007),vec3(.97)),weight);
 c*=next/max(base,vec3(.009));
 base=next;
 sampledRough=clamp(rough*(1.-.29*damp),.15,.98);
 sampledMetal=metal;
}
// Real gallery window returns, lit rear walls and the coastal glazed door
// panels already use tag 20. Replace their former full-panel emissive wash
// with a bounded material response, leaving the authored lights/frames alone.
vec3 retailWash(vec3 c,vec3 base,vec3 n,float d){
 if(abs(n.y)>.42||d>178.)return c;
 float fade=1.-smoothstep(94.,178.,d);
 vec2 metric=faceMetric(n);
 float seed=faceSeed(n);
 vec2 cell=vec2(metric.x*.42+seed*3.4,U.y*.51);
 float id=floor(cell.x);
 float rand=hash(vec2(id,seed*98.));
 vec2 uv=vec2(fract(cell.x),clamp(cell.y+.13,.0,1.));
 vec2 delta=uv-vec2(.26+.48*rand,.83);
 float wash=exp(-dot(delta*vec2(3.8,2.5),delta*vec2(3.8,2.5)));
 float hot=exp(-dot(delta*vec2(13.,8.5),delta*vec2(13.,8.5)));
 float trim=1.-smoothstep(.018,.077+fwidth(cell.x),min(uv.x,1.-uv.x));
 float cool=step(base.r+.035,base.b);
 vec3 tint=mix(vec3(1.,.72,.43),vec3(.68,.84,1.),cool*.73);
 vec3 v=(eye-P)/max(.001,d);
 if(dot(n,v)<0.)n=-n;
 float fres=pow(1.-abs(dot(n,v)),3.);
 vec3 reflection=airGlow*(.09+.27*fres);
 vec3 result=(base*(.20+.57*wash)+base*tint*hot*.21)*(1.-.38*trim)
             +reflection+airGlow*(.15+fres*.21);
 result*=.88+.12*rand;
 return mix(c,result,fade*.95);
}
vec3 wetFlagstone(vec3 c,vec3 base,vec3 n,float d,float k,inout float paving){
 // Curbs are two-sided; mirrored verge strips and box tops have the
 // opposite winding. Orient the visible normal BEFORE any reflection,
 // rather than omitting those entire stretches of sidewalk.
 bool forecourt=abs(k-14.375)<.02;
 bool island=k>10.125&&k<10.31;
 bool kerb=!forecourt&&!island&&k<10.31&&U.y<0.&&U.x<0.;
 bool gravel=k>10.31&&k<10.40;
 if(!forecourt&&!kerb&&abs(n.y)<.32)return c;
 if(forecourt&&abs(n.y)<.55)return c;
 if(n.y<-.32)n=-n;
 else if(dot(n,eye-P)<0.)n=-n;

 float wet=clamp(climate.x,0.,1.);
 float mottling=noise(P.xz*.63);
 #ifdef NIGHTSHIFT_HIGH
 if(streetLook.z>.5)wet=mix(wet,mix(moisture.x,moisture.z,mottling),.76);
 #endif
 float damp=wet*(.59+.37*mottling);
#ifdef NIGHTSHIFT_HIGH
 float normalFade=1.-smoothstep(38.,112.,d);
#else
 float normalFade=1.-smoothstep(28.,64.,d);
#endif
 float close=1.-smoothstep(70.,142.,d);
 float stone=dot(base,vec3(.23,.64,.13));
 vec3 stoneTone=mix(base,vec3(stone)*vec3(1.035,1.,.965),gravel?.76:.62);
 vec2 plane=kerb?vec2(-U.y-1.,P.y+U.x*.19):P.xz;
 vec3 relief=vec3(.5,.5,.675);
 vec3 floorColor=facadeSwatch(6.);
 if(normalFade>.001){
   // Real fine exposed aggregate; the existing bonded slab grid defines
   // the joints exactly once, and the old crack-laden wall sample is gone.
   floorColor=facadePage(plane/2.5+vec2(.03,.04)*mottling,12.);
#ifdef NIGHTSHIFT_HIGH
   relief=facadePage(plane/2.5+vec2(.03,.04)*mottling,13.);
#endif
 }
 float bed=clamp(dot(floorColor,vec3(.2126,.7152,.0722))/dot(facadeSwatch(6.),vec3(.2126,.7152,.0722))-1.,-.35,.38);
 float grain=(noise(plane*32.)-.5)*(1.-smoothstep(.012,.048,length(fwidth(plane))));
 float detail=1.+normalFade*(.64*bed+.19*(mottling-.5)+.27*grain);
 // Smaller bonded slabs, including the apron and the previously bare chalet
 // slab. Grooves are world-metric and mipped; dark mortar separates each stone
 // instead of treating the sidewalk as a series of giant pale plates.
 float joint=0., lip=0., slabVariation=0.;
 if(!gravel){
   // Road strips share a station coordinate at cut edges. Lumen island
   // corners use the same world orientation across all clipped polygons.
   bool strip=!forecourt&&!island&&!kerb&&U.y<0.;
   bool coast=abs(k-10.0625)<.013, dock=abs(k-10.09375)<.013;
   vec2 metric=forecourt?U*vec2(21.13,15.34):island||U.y>=0.?P.xz:vec2(U.x,-U.y-1.);
   vec2 fw=clamp(fwidth(metric),vec2(.002),vec2(.56));
   bool course=strip&&metric.x<.64;
   vec2 pitch=kerb?vec2(1.,1.08):island?vec2(.84,.7):coast?vec2(.56,.56):
              dock?vec2(1.34,1.6):vec2(.68,.46);
   if(strip)metric.x-=course?.19:.64;
   if(course)pitch=vec2(.45,.25);
   vec2 cell=metric/pitch;
   if(!kerb&&!island&&!course&&!coast&&!dock)cell.x+=.5*mod(floor(cell.y),2.);
   vec2 uv=fract(cell);
   vec2 gap=min(uv,1.-uv)*pitch;
   vec2 resolved=1.-smoothstep(.055,.39,fw/pitch);
   vec2 edges=(1.-smoothstep(vec2(.002),vec2(.011)+fw*.41,gap))*resolved;
   if(kerb)edges.x=0.;
   joint=max(edges.x,edges.y);
   vec2 bevel=(1.-smoothstep(vec2(.009),vec2(.022)+fw*.32,gap))*resolved;
   lip=max(kerb?0.:bevel.x,bevel.y)*(1.-joint);
   float tile=hash(floor(cell));
   float visibility=min(resolved.x,resolved.y);
   slabVariation=(tile-.5)*(dock?.16:.27)*visibility;
   // Salt-stained lower edge, darker basal course, bronze strip at the
   // seafront and alternating graphite borders around municipal plazas.
   if(kerb){
     float top=step(-1.1,U.x);
     float bevelLine=1.-smoothstep(.002,.014+fw.x,abs(U.x+.98));
     float soot=1.-smoothstep(.0,.087+fw.x,U.x+1.);
     stoneTone*=mix(.61,1.12,top)-top*(.22*soot-.17*bevelLine)*visibility;
   }else if(island){
     float border=max(step(5.,mod(floor(cell.x),6.)),step(7.,mod(floor(cell.y),8.)));
     stoneTone*=1.-border*visibility*.29;
     float brass=1.-smoothstep(.008,.016+fw.x*.5,abs(uv.x-.5)*pitch.x);
     stoneTone=mix(stoneTone,vec3(.74,.54,.28),brass*visibility*border);
   }else if(strip){
     float line=1.-smoothstep(.012,.024+fw.x*.5,abs(U.x-.634));
     stoneTone*=course?vec3(.57,.63,.69):vec3(1.05,1.,.97);
     stoneTone=mix(stoneTone,coast?vec3(.91,.65,.36):vec3(.66,.64,.6),line*resolved.x);
     if(coast&&!course)stoneTone*=mix(vec3(1.),vec3(1.25,1.09,.88),mod(floor(cell.y),2.)*visibility);
     if(dock)stoneTone*=.84+.18*mottling;
   }
   // Opposite sides of each joint pick up different light. Keep the
   // derivative footprint from the undisplaced coordinates to avoid moiré.
   float edgeSign=(gap.y<gap.x||kerb?uv.y:uv.x)<.5?1.:-.46;
   lip*=edgeSign;
   joint*=.89+.18*tile;

 }
#ifdef NIGHTSHIFT_HIGH
 vec3 normal=normalize(n+normalFade*mix(.14,.055,damp)*clamp(vec3(relief.g-.5,0.,relief.b-.5),vec3(-.105),vec3(.105)));
#else
 // Read scanned grain and slab joints on Medium, with a cheaper planar
 // specular lobe instead of perturbing the ray per sampled normal.
 vec3 normal=n;
#endif
 vec4 incident=irradiance(P);
 // Diffuse stone remains dark after rain. The actual light atlas and practical
 // emitters restore local illumination; no continuous yellow verge stripe.
 float occ=1.-incident.a*.81;
 vec3 view=(eye-P)/max(.001,d),ray=reflect(-view,normal);
 float fres=pow(1.-max(.0,dot(normal,view)),3.);
 vec3 localLight=vec3(.16,.157,.161)+incident.rgb*(.40+.25*wet);
 vec3 reflected=airGlow*.22+incident.rgb*(.10+.09*mottling);
#ifdef NIGHTSHIFT_HIGH
 #ifdef FIXTURE_GRID
 if(d<108.&&streetLook.x>.5){
   float fade=stripWeight(d);
   vec4 weights,ids=fixtureIds(P,weights);
   for(int j=0;j<4;j++){
     vec4 origin,axis,power;
     if(!surfaceBar(j,ids,weights,P,origin,axis,power))continue;
 #else
 if(d<58.&&streetLook.x>.5){
   // The nearest two existing local emitters provide diffuse AND specular
   // energy from the same segment. No duplicate six-light reflection or
   // diffuse loops in the fragment program.
   float fade=1.-smoothstep(36.,58.,d);
   for(int j=0;j<6;j+=3){
     vec4 power=lightBars[j+2],origin=lightBars[j],axis=lightBars[j+1];
     if(power.w<=0.)continue;
 #endif
     vec3 toLight=origin.xyz-P;
     float slide=clamp(-dot(axis.xyz,toLight),-origin.w,origin.w);
     vec3 point=toLight+axis.xyz*slide;
     float r2=max(.02,dot(point,point));
     vec3 energy=power.rgb*power.w*fade;
     localLight+=energy*max(0.,dot(normal,point))*inversesqrt(r2)*(1.45/(1.+r2*.095));
     float align=dot(ray,axis.xyz);
     float along=clamp((align*dot(ray,toLight)-dot(axis.xyz,toLight))/max(.001,1.-align*align),-origin.w,origin.w);
     vec3 delta=toLight+axis.xyz*along;
     float depth=max(0.,dot(delta,ray));
     vec3 err=delta-ray*depth;
     float span=axis.w+depth*(gravel?.045:mix(.022,.035,relief.b));
     float gloss=span*span/max(.001,span*span+dot(err,err));
     reflected+=energy*gloss*(.50+gloss*4.75);
   }
 }
#else
 // Named Medium retains the real baked fixture colour and one inexpensive
 // directional highlight even without the optional multi-light setting.
 // This is deliberately NOT a second specular-light loop.
 if(d<42.&&lightBars[2].w>.001){
   vec3 delta=lightBars[0].xyz-P;
   float r2=max(.02,dot(delta,delta));
   vec3 direction=delta*inversesqrt(r2);
   vec3 energy=lightBars[2].rgb*lightBars[2].w*(1.-smoothstep(27.,42.,d));
   localLight+=energy*max(0.,dot(normal,direction))*(1.12/(1.+.12*r2));
   float alignment=clamp(dot(ray,direction),0.,1.);
   float sheen=alignment*alignment; // four multiplications, no exponent/loop
   sheen*=sheen;sheen*=sheen;sheen*=sheen;
   reflected+=energy*sheen*2.2;
 }
#endif
 paving=1.+slabVariation-.51*joint+.19*lip;
 vec3 grounded=stoneTone*localLight*detail*(.91-damp*.49)*paving*occ;
 // Keep the original distant and headlamp cues, without importing its pale
 // or yellow strip into the wet material.
 grounded+=c*(gravel?.10:.085)*(.68-.35*damp)*occ;
 float film=damp*(gravel?.39:1.)*(1.-.49*joint)*(.88+.24*bed)*(.32+.68*fres);
 grounded+=reflected*film*occ;
 // The shader stays coherent in dry/distant street shots and on both sides.
 float use=forecourt?close:mix(.82,1.,wet);
 return mix(c,grounded,use);
}
#endif
`
