import { roofSize, roofLeft, roofBottom } from '../../shared/shelter'

export const directLighting = `
#ifdef DIRECT_LIGHT_FIELD
uniform sampler2D directLightField;
uniform float directFieldReady;

// One filtered field, two fixed samples. The first encodes real world source
// moments, not screen-space lights, so mirrors, opposite wall faces, cameras
// and distant verges agree. Height is applied to irradiance at the receiver.
vec3 worldLamp(vec3 p,out vec3 L,out float spread){
 vec2 uv=(p.xz-vec2(${roofLeft}.,${roofBottom}.))/${roofSize}.;
 L=vec3(0.,1.,0.);spread=0.;
 if(directFieldReady<.5)return vec3(0.);
 if(any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998))))return vec3(0.);
 vec4 light=texture2D(directLightField,vec2(uv.x,.5+.5*uv.y));
 if(light.a<.003)return vec3(0.);
 vec4 source=texture2D(directLightField,vec2(uv.x,.5*uv.y));
 vec2 dxz=(source.xy-.5)*64.;
 float h=source.z*144.-16.-p.y;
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
