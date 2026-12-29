import { cityLink, northRoadStart, roads } from '../../shared/roads'
import { isLumenRoad } from '../../shared/lumen'

// Render-only. Encoding rides in the existing 8-bit blue vertex channel.
// Geometry, real kerb edges, crossing masks and tyre/contact data stay authoritative.
export const enum PavementFamily {
  Municipal,
  Coast,
  Industrial,
  Upland,
  Airfield,
  Quarry,
  Service,
  ForestLane,
}

// Ordering follows shared/roads.ts; many districts share streets, but each road has its own
// maintenance grade/seed in vertex green. Never infer a runway merely from the district.
const familyByRoad: readonly PavementFamily[] = [
  0, 0, 0, 3, 2, 0, 0, 3, 2, 0, 1, 2, 2, 3, 1, 3, 4, 2, 3, 3, 2, 5,
]
export function roadSurfaceTag(road: number, drainEligible: boolean) {
  if (road >= northRoadStart)
    return roads[road].halfWidth < 6.4 ? PavementFamily.ForestLane : PavementFamily.Upland
  const newStreet = cityLink(road)
  const family = newStreet ? (newStreet.role === 'industry' ? PavementFamily.Industrial : PavementFamily.Municipal)
    : isLumenRoad(road) ? PavementFamily.Municipal : familyByRoad[road]
  if (family === undefined) throw new RangeError('Road missing a visual surface family: ' + road)
  return (
    family + (drainEligible && family !== PavementFamily.Upland && family !== PavementFamily.Quarry ? 128 : 0)
  )
}

// Four finite emitters fitted to the active kit. xy = side offset and
// half-length, zw = rear and front bumper offsets, all in world metres.
export const neonReceiver = `
uniform vec4 neonFit;
uniform vec3 trim;
float railDistance2(vec2 p){
  vec2 q=abs(p);
  float front=step(0.,p.y);
  float end=mix(neonFit.z,neonFit.w,front);
  float halfSpan=neonFit.x*mix(.61,.68,front);
  float side=sq(q.x-neonFit.x)+sq(max(q.y-neonFit.y,0.));
  float cap=sq(q.y-end+.042*sq(min(q.x/halfSpan,1.)))+sq(max(q.x-halfSpan,0.));
  return min(side,cap);
}
vec3 neonBounce(float wet,float film,float rough,float grain){
  if(neonFit.x<=0.)return vec3(0.);
  vec2 p=local(driver,P);
  if(abs(p.x)>3.7 || abs(p.y)>5.2)return vec3(0.);
  float d2=railDistance2(p);
  float diffuse=.57*exp(-d2*6.8)+.18*exp(-d2*1.76);
  float spec=0.;
  if(wet>.025){
    // Intersect the reflected viewing ray with the low diffuser plane.
    // A rough film scatters the line across the asphalt, a pool resolves it.
    vec2 ray=p-local(driver,eye);
    vec2 reflected=p+ray*(.135/max(.38,eye.y-P.y));
    float width=.055+.19*rough;
    reflected+=vec2(.074,.146)*grain;
    float delta=railDistance2(reflected);
    float lobe=width*width/(width*width+delta);
    spec=wet*(.48+.65*film)*(.72*lobe*lobe+.23*exp(-delta*4.));
  }
  return trim*(diffuse*(.86+.26*grain)+spec)*(1.-smoothstep(2.9,4.9,d2));
}
`

/** Render-only wet layer. Keep the broad, authoritative waterDepth harmonics in
 * shared/weather.ts. Subpixel widening, wheel depressions, drainage and aggregate
 * change the optical film, never the geometry, grip or spray. Inputs are in metres.
 *
 * The returned vec4 is (standing water, film coverage, perceptual roughness, SSR
 * eligibility). All channels are bounded; no texture, capture or frame history. */
export const wetPavementLibrary = `
float wheelRuts(float x,float width,float multi,float wear,float footprint){
  // Paired depressions around the same lane centre as AI. In a wider road the
  // outer lane gets its own pair, not a single four-metre-wide dark stripe.
  float wander=.15*(wear-.5);
  float rutDist=abs(abs(x-width*.323-wander)-.76);
  rutDist=mix(rutDist,min(rutDist,abs(abs(x-(width-1.14)*.737-wander)-.76)),multi);
  float radius=.23+.42*footprint;
  return exp(-sq(rutDist/radius))*.23/radius;
}

vec4 wetPavement(float wet,float basin,float depth,float gutter,float ruts,float plumbing,
                  float rubber,float repair,float drain,float lid,float paint,
                  float roughDry,float pixel,float low){
  // Camber collects only a thin, broken bonus film near the drain and in wheel
  // depressions. A real basin remains the principal source of standing water.
  // The derivative widens the water line at distance, rather than flashing a
  // different mirror mask at every texel. The centre of a deep basin stays put.
  float lip=.095*smoothstep(.09,.84,pixel);
  float retained=max(.40*gutter*plumbing*smoothstep(.41,.68,basin),
                     .28*ruts*smoothstep(.46,.75,basin));
  float pool=max(depth,wet*retained);
  float waterEdge=wet*smoothstep(.73-lip,.87+lip,basin+.13*wet)*step(.08,wet);
  pool=mix(pool,max(waterEdge,wet*retained),smoothstep(.09,.84,pixel));
  pool*=1.-.74*drain;
  pool*=1.-.25*paint;
  float coverage=wet*clamp(.20+.095*wet+.12*low+.06*gutter-.055*rubber-.07*repair,0.,1.);
  coverage=sat(max(pool,coverage+.72*pool+.078*wet*ruts));
  coverage*=1.-.68*drain;
  coverage*=1.-.28*paint;
  float rough=clamp(mix(roughDry,.145,pool)*(1.-.32*coverage)+.10*paint-.10*lid,.115,.95);
  // A porous damp film still darkens and reflects locally, but only coherent
  // water is eligible for the additional screen-space ray march.
  float runoff=sat(coverage*(.36+.64*coverage)*(1.-.66*rough)*(1.-.30*paint));
  return vec4(pool,coverage,rough,runoff);
}

// Water is a clear dielectric, not a metal. The Fresnel term (F0~.02) is
// evaluated against a geometric/micro normal; a broad rough film has far less
// coherent reflection than standing water. A bounded lobe also prevents SSR
// and the old planar capture from turning the whole road into a second sky.
vec2 wetFresnel(float nv,float coverage,float pool,float rough){
  float a=1.-sat(nv), fres=.020+.980*(a*a*a*a*a);
  float weight=sat(.01+.025*fres+coverage*(.047+(.38+.42*pool)*fres)+.13*pool);
  return vec2(fres,min(.79,weight*(1.-.25*rough)));
}

// Finite pair of actual front lamps. This is view-dependent local glint, not
// a projected red/white decal or another planar render. Ignore rearward rays,
// light below the receiver, and distant footprints before the two-lamp loop.
float roadHeadlight(vec4 pose,vec4 mount,vec3 p,vec3 ray,float rough){
  if(mount.w<=0. || mount.x<=p.y)return 0.;
  vec2 q=local(pose,p);
  float ahead=q.y-mount.z;
  if(ahead<.25 || ahead>34. || abs(q.x)>11.)return 0.;
  vec2 heading=pose.zw, side=vec2(heading.y,-heading.x);
  vec2 toNose=pose.xy+heading*mount.z-p.xz;
  vec3 midpoint=vec3(toNose.x,mount.x-p.y,toNose.y);
  vec3 separation=vec3(side.x,0.,side.y)*mount.w;
  float elevation=(p.y-mount.x)/max(.7,ahead)-mount.y;
  float cutoff=mix(-.014,.010,smoothstep(-.04,.14,q.x/max(ahead,1.)));
  float down=1.-smoothstep(cutoff-.032,cutoff+.014,elevation);
  float spread=1.-smoothstep(.075,.56,abs(abs(q.x)-mount.w)/max(.7,ahead));
  if(down*spread<=.001)return 0.;
  float glint=0.;
  for(int i=0;i<2;i++){
    vec3 delta=midpoint+(i==0?separation:-separation);
    float along=dot(ray,delta);
    if(along<=.08)continue;
    vec3 err=delta-along*ray;
    float span=.096+along*(.016+.115*rough);
    float lobe=sq(span)/max(.0001,sq(span)+dot(err,err));
    glint+=sq(lobe)/(1.+.030*dot(delta,delta));
  }
  return glint*down*spread*smoothstep(.25,1.4,ahead)*(1.-smoothstep(26.,34.,ahead));
}
`

// Coarse material response is present on every preset. All detail is metric, evaluated in
// the road shader, not floated decals. No texture upload or material draw per district.
export const pavementLibrary = `
#ifdef LITE_STREET
const float roadTier=0.,wetSSR=0.;
#else
uniform float roadTier, wetSSR;
#endif

vec3 aggregateColor(float family, float age){
  if(family<.5) return mix(vec3(.058,.067,.081),vec3(.103,.090,.083),age);
  if(family<1.5) return mix(vec3(.047,.066,.076),vec3(.091,.099,.095),age);
  if(family<2.5) return mix(vec3(.058,.061,.067),vec3(.103,.082,.068),age);
  if(family<3.5) return mix(vec3(.065,.078,.075),vec3(.107,.107,.089),age);
  if(family<4.5) return vec3(.059,.071,.083);
  if(family<5.5) return vec3(.109,.087,.070);
  if(family>6.5) return mix(vec3(.098,.101,.092),vec3(.159,.128,.092),age);
  return mix(vec3(.061,.061,.066),vec3(.092,.080,.071),age);
}
// Directional value-noise derivative: no derivative-of-a-derivative, no extra samples
// per normal axis. Return unit-less slope, not displacement, bounded in screen space.
vec3 aggregateRelief(vec2 p) {
  vec2 i=floor(p), f=fract(p), w=f*f*(3.-2.*f), dw=6.*f*(1.-f);
  float a=hash(i), b=hash(i+vec2(1.,0.)), c=hash(i+vec2(0.,1.)), e=hash(i+1.);
  return vec3(mix(mix(a,b,w.x),mix(c,e,w.x),w.y)-.5,
     mix(b-a,e-c,w.y)*dw.x, mix(c-a,e-b,w.x)*dw.y);
}
float familyIs(float f,float expected){return 1.-step(.5,abs(f-expected));}
`
