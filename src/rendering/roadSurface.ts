import { cityLink } from '../../shared/roads'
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
}

// Ordering follows shared/roads.ts; many districts share streets, but each road has its own
// maintenance grade/seed in vertex green. Never infer a runway merely from the district.
const familyByRoad: readonly PavementFamily[] = [
  0, 0, 0, 3, 2, 0, 0, 3, 2, 0, 1, 2, 2, 3, 1, 3, 4, 2, 3, 3, 2, 5,
]
export function roadSurfaceTag(road: number, drainEligible: boolean) {
  const newStreet = cityLink(road)
  const family = newStreet ? (newStreet.role === 'industry' ? PavementFamily.Industrial : PavementFamily.Municipal)
    : isLumenRoad(road) ? PavementFamily.Municipal : familyByRoad[road]
  if (family === undefined) throw new RangeError('Road missing a visual surface family: ' + road)
  return (
    family + (drainEligible && family !== PavementFamily.Upland && family !== PavementFamily.Quarry ? 128 : 0)
  )
}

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
  return vec3(.109,.087,.070);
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
