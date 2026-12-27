import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'

// Display-referred 32³ colour cubes. Separate shadow, midtone and print-white
// controls; saturated brake lights and traffic signals bypass the split tone.
const stocks = [
  // shadow RGB, mid RGB, highlight RGB, saturation, contrast
  [-.26,.142,.36, -.105,.059,.108, .099,.018,-.105, 1.09,1.14],
  [-.09,.054,.18, .105,.016,-.089, .124,.027,-.139, 1.015,1.065],
  [-.21,.095,.55, -.156,.038,.31, .015,.04,.067, .918,1.13],
  [0,0,0, 0,0,0, 0,0,0, 1,1],
]
const size=32
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
function smooth(a:number,b:number,x:number){
  const f=clamp((x-a)/(b-a))
  return f*f*(3-2*f)
}
export function gradeCube(index:number){
  const s=stocks[index]??stocks[0]
  const pixels=new Uint8Array(size**3*4)
  const c=[0,0,0]
  let p=0
  for(let y=0;y<size;y++) for(let z=0;z<size;z++) for(let x=0;x<size;x++){
    const r=c[0]=x/(size-1),g=c[1]=y/(size-1),b=c[2]=z/(size-1)
    const l=.2126*r+.7152*g+.0722*b
    const chroma=Math.max(r,g,b)-Math.min(r,g,b)
    const weight=(1-smooth(.12,.64,chroma))*(1-smooth(.67,.99,l))
    const low=1-smooth(.055,.28,l), high=smooth(.26,.69,l), mid=1-low-high
    // Keep the toe at zero. A steeper midrange pivots at night asphalt.
    const curve=(s[10]-1)*(l-.145)*smooth(.008,.13,l)*(1-smooth(.42,.88,l))
    for(let k=0;k<3;k++){
      const dye=(s[k]*low+s[3+k]*mid+s[6+k]*high)*l*weight
      const value=c[k]+(c[k]-l)*(s[9]-1)*(1-smooth(.29,.71,chroma))+dye+curve
      pixels[p++]=Math.round(255*clamp(value))
    }
    pixels[p++]=255
  }
  return pixels
}
export function stockTexture(scene:Scene,stock:number){
  const t=RawTexture.CreateRGBATexture(gradeCube(stock),size*size,size,scene,false,false,Constants.TEXTURE_BILINEAR_SAMPLINGMODE)
  t.anisotropicFilteringLevel = 1
  t.wrapU=t.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE
  t.gammaSpace=false
  t.name='Liora · print '+stock
  return t
}
export const filmShader=`
#ifdef NIGHTSHIFT_REMASTER
uniform sampler2D gradeLUT;
uniform vec2 rainLens;
uniform vec4 atmosphere; // rain, fog, tunnel, optical effects
vec3 printColour(vec3 c){
 vec3 p=clamp(c,0.,1.)*31.;
 float blue=floor(p.b);
 vec2 uv=(vec2(p.r+blue*32.,p.g)+.5)/vec2(1024.,32.);
 vec2 hi=uv+vec2(min(1.,31.-blue)/32.,0.);
 return mix(texture2D(gradeLUT,uv).rgb,texture2D(gradeLUT,hi).rgb,fract(p.b));
}
vec3 nightPrint(vec3 c,float gain,float edge,float warmth){
 // The source is already display-shaped. Fit a continuous toe and shoulder
 // to peak intensity, then compress just the highlight chroma near white.
 float peak=max(.00001,max(c.r,max(c.g,c.b)));
 float lum=dot(c,vec3(.2126,.7152,.0722));
 float neutral=1.-smoothstep(.11,.75,(peak-min(c.r,min(c.g,c.b)))/peak);
 float falloff=1.045-.31*edge-.18*edge*edge;
 float toe=mix(.925,1.125,smoothstep(.017,.34,lum));
 float p=peak*gain*toe*falloff;
 float h=max(0.,p-.56);
 float mapped=min(p,.56)+h/(1.+h/.462);
 float bleach=smoothstep(.78,2.55,p)*(.10+.63*neutral);
 vec3 dye=mix(c/peak,vec3(1.),bleach)*mapped;
 float local=clamp(warmth,-1.,1.)*.075*neutral;
 dye*=vec3(1.+local,1.,1.-local);
 return printColour(dye);
}
#ifdef BLOOM
#ifdef NIGHTSHIFT_HIGH
vec3 wetOptics(vec3 c,vec3 halo,vec2 uv,vec2 px){
 // A sparse layer of out-of-focus water on the chase lens. A drop grows,
 // slides and evaporates continuously within its footprint. Refract real
 // highlights while keeping the road's vanishing point clear.
 float outer=smoothstep(.33,.61,length((uv-.5)*vec2(1.32,1.)));
 if(outer<.01)return c;
 vec2 grid=vec2(px.y/px.x,1.)*14.;
 vec2 tile=uv*grid,id=floor(tile);
 float seed=fract(dot(fract(id*vec2(.1031,.0917)),vec2(47.35,53.91)));
 float life=fract(rainLens.x*(.093+.14*seed)+seed*19.61);
 float visible=smoothstep(.01,.16,life)*(1.-smoothstep(.71,.98,life));
 float size=fract(67.273*seed);
 vec2 offset=vec2(.5+.46*(fract(seed*27.71)-.5),.64-.28*life*life);
 vec2 p=(fract(tile)-offset)*vec2(1.,.95-.19*life);
 float radius=.055+.151*size*size;
 float r=length(p)/radius;
 if(r>1.18)return c;
 float coverage=smoothstep(.1,.37,rainLens.y-seed*.67)*outer*visible;
 vec2 shift=(p/radius)/grid;
 vec2 q=clamp(uv+shift*.22,px,1.-px);
 vec3 through=texture2D(ORIGINAL,q).rgb;
 vec3 blur=texture2D(textureSampler,q).rgb;
 float rim=1.-smoothstep(.06,.38,abs(r-.77));
 float lens=1.-smoothstep(.55,1.18,r);
 vec3 reflection=sqrt(max(vec3(0.),blur+.39*halo))*vec3(.58,.74,.82);
 return mix(c,through,.36*lens*coverage)+coverage*rim*(.013+reflection*.37);
}
#endif
vec3 lensGlare(vec3 halo,vec2 uv,vec2 pixelSize){
 // Quarter-resolution bloom is already band-limited. Keep the star rays
 // on luminous signs and lamp cores without resampling the street image.
 vec2 d=vec2(max(pixelSize.y*4.,.0029)*pixelSize.x/pixelSize.y,0.);
 vec3 ray=(texture2D(textureSampler,uv+d*4.).rgb+texture2D(textureSampler,uv-d*4.).rgb)*.26;
 ray+=(texture2D(textureSampler,uv+d*9.).rgb+texture2D(textureSampler,uv-d*9.).rgb)*.14;
 ray+=(texture2D(textureSampler,uv+d*17.).rgb+texture2D(textureSampler,uv-d*17.).rgb)*.065;
 vec2 bend=vec2(-d.x*.58,d.x*3.6);
 vec3 veil=(texture2D(textureSampler,uv+bend).rgb+texture2D(textureSampler,uv-bend).rgb)*.5;
 float humidity=atmosphere.x+.49*atmosphere.y;
 return halo*(1.15+.34*humidity)+ray*vec3(.24,.33,.43)*(.83+.71*humidity)+veil*(.12+.37*humidity);
}
#endif
#endif
`
