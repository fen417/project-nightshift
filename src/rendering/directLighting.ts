import { fixtureCells } from './fixtureGrid'
import { lightSpan, roofLeft, roofBottom } from '../../shared/shelter'

export const directLighting = `
#ifdef FIXTURE_GRID
uniform sampler2D fixtureGrid;
uniform float fixtureGridReady;
// All four coefficients come from the surface point, never the car or
// camera. Smooth weights ensure a vanishing slope at each cell boundary.
vec4 fixtureIds(vec3 p, out vec4 weight){
 vec2 uv=(p.xz-vec2(${roofLeft}.,${roofBottom}.))*(${fixtureCells}./${lightSpan}.);
 vec2 f=fract(uv);
 f=f*f*(3.-2.*f);
 weight=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
 if(fixtureGridReady<.5 || any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(${fixtureCells}.))))return vec4(0.);
 return texelFetch(fixtureGrid,ivec2(uv),0);
}
vec4 fixtureRecord(int t){
 return texelFetch(fixtureGrid,ivec2(t%${fixtureCells},${fixtureCells}+t/${fixtureCells}),0);
}
bool fixtureStrip(float key,vec4 weight,vec3 p,out vec4 bar,out vec4 axis,out vec4 lamp){
 if(key<1.)return false;
 int mask=int(fract(key)*16.);
 float influence=dot(weight,vec4(ivec4(mask)&ivec4(1,2,4,8))*vec4(1.,.5,.25,.125));
 if(influence<.0001)return false;
 int id=int(key)*3;
 bar=fixtureRecord(id);
 vec3 delta=bar.xyz-p;
 float d2=dot(delta,delta);
 if(d2>1296.)return false;
 axis=fixtureRecord(id+1);
 lamp=fixtureRecord(id+2);
 lamp.w*=influence*(1.-smoothstep(529.,1296.,d2))/(1.+.0043*d2);
 return true;
}
#endif
#ifdef DIRECT_LIGHT_FIELD
uniform sampler2D directLightField;
uniform float directFieldReady;

// One filtered field, two fixed samples. The first encodes real world source
// moments, not screen-space lights, so mirrors, opposite wall faces, cameras
// and distant verges agree. Height is applied to irradiance at the receiver.
vec3 worldLamp(vec3 p,out vec3 L,out float spread){
 vec2 uv=(p.xz-vec2(${roofLeft}.,${roofBottom}.))/${lightSpan}.;
 L=vec3(0.,1.,0.);spread=0.;
 if(directFieldReady<.5)return vec3(0.);
 if(any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998))))return vec3(0.);
 vec4 light=fieldTap(directLightField,vec2(uv.x,.5+.5*uv.y));
 if(light.a<.003)return vec3(0.);
 vec4 source=fieldTap(directLightField,vec2(uv.x,.5*uv.y));
 vec2 dxz=(source.xy-.5)*64.;
 float h=source.z*224.-16.-p.y;
 vec3 toLamp=vec3(dxz.x,h,dxz.y);
 float r=max(1.,source.w*32.);
 spread=clamp(1.-length(dxz)/r,0.,1.);
 L=toLamp*inversesqrt(max(.04,dot(toLamp,toLamp)));
 float horizontal=1.+.062*r*r;
 float lift=horizontal/(horizontal+.062*h*h);
 vec3 energy=min(vec3(5.),light.rgb/max(vec3(.13),1.-light.rgb));
 return energy*lift;
}
#endif
`
