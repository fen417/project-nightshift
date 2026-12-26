import type { Scene } from '@babylonjs/core/scene'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { Plane } from '@babylonjs/core/Maths/math.plane'
import { lib, vert } from './shaders'
import { scheduleCapture, type CaptureVisibility } from './captureVisibility'

export const harbours = [
  [97, 221, -438, -196, -4.5],
  [-114, 590, -696, -529, -3.4],
  [-856, -583, -304, 534, -4.9],
  [-2224, -1140, -550, 745, -1.77],
] as const
const water =
  lib +
  `
uniform sampler2D quay;
uniform float seaTier, waterline, strength, rearPass;
void main(){
 vec3 v=eye-P;
 float d=length(v);
 v/=max(.001,d);
 vec2 s=P.xz;
 float fade=1.-smoothstep(55.,275.,d);
 float swell=sin(dot(s,vec2(.38,.27))+.76*time)+sin(dot(s,vec2(-.46,.75))-.95*time);
 float small=noise(s*vec2(.71,1.73)+vec2(.39,-.24)*time+swell*.42)-.5;
 vec2 normal=vec2(.085*swell+.31*small,small+.12*sin(s.x*.84+time*.53));
 if(seaTier>1.5)normal+=fade*(vec2(noise(s*3.3-time*.82),noise(s.yx*5.+time*.72))-.5)*(.18+.29*climate.y);
 #ifdef NIGHTSHIFT_REMASTER
 // Longer wind waves carry a superimposed directional, short chop. Use
 // continuous slope fields rather than a repeated luminous sinusoidal stripe.
 float a=cos(dot(s,vec2(.81,.24))+.74*time);
 float b=cos(dot(s,vec2(-1.74,1.36))-.96*time);
 vec2 wind=vec2(a*.28-b*.19,a*.085+b*.27);
 #ifdef NIGHTSHIFT_HIGH
 float shortA=cos(dot(s,vec2(3.14,.57))+1.91*time);
 float shortB=cos(dot(s,vec2(.55,-3.6))-1.47*time);
 wind+=fade*vec2(.11*shortA+.05*shortB,.07*shortA+.13*shortB)*(.74+.32*climate.y);
 #endif
 normal=normal*.67+wind*(.60+.30*climate.y);
 #endif
 vec3 n=normalize(vec3(normal.x*.14,1.,normal.y*.17));
 vec3 r=reflect(-v,n);
 float fresnel=.05+.95*pow(1.-sat(dot(n,v)),4.);
 float pier=1.-smoothstep(30.,249.,abs(s.y-137.));
 vec3 glint=mix(vec3(.034,.238,.32),vec3(.68,.283,.076),smoothstep(.42,.61,noise(vec2(s.y*.14,2.))));
 if(s.x< -1139.)glint=mix(glint,vec3(.97,.116,.487),pier);
 float streak=pow(max(0.,cos(.38*(s.x+s.y*.41)+small*4.)),8.);
 vec3 c=airGlow*.27+vec3(.007,.042,.055)+glint*streak*(.26+.51*small);
 #ifdef NIGHTSHIFT_REMASTER
 // Cool, deep nighttime water with dark troughs and modest grazing sheen.
 // Real quay lights contribute through the existing reflection capture.
 float waveShine=clamp(.53+.48*small+.19*swell,.13,1.);
 c=airGlow*(.16+.16*fresnel)+vec3(.014,.034,.048)*(.83+.36*waveShine)
   +glint*streak*(.13+.19*small)*waveShine;
 // Wet, intermittent ripples along the actual four receiving rectangles.
 // This is not a solid white line around the harbor.
 vec2 lo,hi;
 if(P.y< -4.7){lo=vec2(-856.,-304.);hi=vec2(-583.,534.);}
 else if(P.y< -4.){lo=vec2(97.,-438.);hi=vec2(221.,-196.);}
 else if(P.y< -2.5){lo=vec2(-114.,-696.);hi=vec2(590.,-529.);}
 else{lo=vec2(-2224.,-550.);hi=vec2(-1140.,745.);}
 vec2 shore=min(s-lo,hi-s);
 float tide=1.-smoothstep(.3,2.4,min(shore.x,shore.y));
 float foam=smoothstep(.58,.89,small+.5+.21*sin(swell*3.1));
 c+=vec3(.031,.036,.038)*tide*foam*fade;
 #endif
 float matchPlane=1.-step(.05,abs(P.y-waterline));
 if(matchPlane*strength>.001 && rearPass<.5){
    vec2 st=clip.xy/clip.w*.5+.5;
    float edge=smoothstep(.0,.048,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
    vec2 uv=clamp(st+normal*vec2(.014,.079)*(.41+.59*fade),.002,.998);
    vec2 blur=vec2(.00085,.0045+.004*abs(small));
    #ifdef NIGHTSHIFT_REMASTER
    // Preserve narrow warm reflected lamp shafts while the waves fragment
    // them along the water surface; same existing three target samples.
    blur=vec2(.00057,.0038+.0038*abs(normal.y));
    #endif
    vec3 reflected=texture2D(quay,uv).rgb;
    reflected=reflected*.56+.22*(texture2D(quay,uv+blur).rgb+texture2D(quay,uv-blur).rgb);
    #ifdef NIGHTSHIFT_REMASTER
    // Only actual bright pixels already in the mirror receive a small
    // gain; no procedural optical lights are planted across the water.
    float lensPoint=smoothstep(.14,.75,max(reflected.r,max(reflected.g,reflected.b)));
    vec3 quayBounce=reflected*vec3(.92,.96,1.)*(1.+.24*lensPoint);
    c=mix(c,c*.39+quayBounce,strength*edge*(.68+.30*fresnel));
    #else
    c=mix(c,c*.42+reflected*vec3(.77,.87,.94),strength*edge*(.57+.41*fresnel));
    #endif
 }
 float moon=pow(sat(dot(r,normalize(vec3(.39,.38,.9)))),340.);
 c+=vec3(.67,.79,.98)*moon*(1.-climate.w);
 gl_FragColor=vec4(mist(c,d),1.);
}`

/** Only one water level can own a target. Never sample this texture while writing to it. */
export class HarbourWater {
  readonly material: ShaderMaterial
  private target?: MirrorTexture
  private tier = 0
  private lookTier = -1
  private level = Infinity
  constructor(
    private scene: Scene,
    private fallback: BaseTexture,
    private bindMirror: (target: MirrorTexture) => void,
  ) {
    this.material = new ShaderMaterial(
      'Quays',
      scene,
      { vertexSource: vert, fragmentSource: water },
      {
        attributes: ['position', 'normal', 'uv', 'color'],
        uniforms: [
          'world',
          'worldViewProjection',
          'projection',
          'time',
          'eye',
          'climate',
          'airGlow',
          'fillLight',
          'seaTier',
          'waterline',
          'strength',
          'rearPass',
          'airTier',
          'covered',
        ],
        samplers: ['quay'],
      },
    )
    this.material.backFaceCulling = false
    this.material.setTexture('quay', fallback)
  }
  quality(base:number){
    if(base===this.lookTier)return
    this.lookTier=base
    this.material.setDefine('NIGHTSHIFT_REMASTER',base>=1).setDefine('NIGHTSHIFT_HIGH',base>=2)
      .setDefine('NIGHTSHIFT_ULTRA',base>=3)
  }
  release() {
    this.material.setFloat('strength', 0).setTexture('quay', this.fallback)
    if (!this.target) return
    const targets = this.scene.customRenderTargets
    const i = targets.indexOf(this.target)
    if (i !== -1) targets.splice(i, 1)
    this.target.dispose()
    this.target = undefined
    this.level = Infinity
  }
  update(x: number, z: number, q: number, mirror: MirrorTexture, visible?: CaptureVisibility, warming = false) {
    if (q !== this.tier) {
      this.release()
      this.tier = q
      this.material.setFloat('seaTier', q)
    }
    if (q < 2) return
    let nearest = Infinity,
      second = Infinity,
      y = 0
    for (const [x0, x1, z0, z1, h] of harbours) {
      const dist = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))
      if (dist < nearest) {
        second = nearest
        nearest = dist
        y = h
      } else second = Math.min(second, dist)
    }
    // MirrorTexture.dispose traverses the scene. Park the single framebuffer
    // while driving inland and release it on tier/garage changes or teardown.
    if (nearest > 235) {
      if (this.target) {
        this.material.setFloat('strength', 0)
        scheduleCapture(this.scene, this.target, false)
      }
      return
    }
    // Visibility still controls every draw, including warmup.
    const handoff = Math.min(1, (second - nearest) / 23)
    const strength = Math.min(1, Math.max(0, (200 - nearest) / 71)) * handoff * handoff * (3 - 2 * handoff)
    const needed = strength > .001 && (!visible || harbours.some(([x0, x1, z0, z1, h]) =>
      Math.abs(h-y)<.05 && visible.box({x:x0,y:h,z:z0}, {x:x1,y:h,z:z1})))
    if (!this.target && !needed && !warming) {
      this.material.setFloat('strength', 0)
      return
    }
    if (!this.target) {
      const width = Math.min(this.scene.getEngine().getCaps().maxRenderTextureSize, q === 3 ? 1024 : 512)
      const target = (this.target = new MirrorTexture(
        'Quay reflection',
        { width, height: Math.floor((width * 9) / 16) },
        this.scene,
        false,
      ))
      this.bindMirror(target)
      target.getCustomRenderList = mirror.getCustomRenderList
      target.renderParticles = target.renderSprites = false
      this.material.setTexture('quay', target)
    }
    if (this.level !== y) {
      this.level = y
      this.target.mirrorPlane = new Plane(0, 1, 0, -y)
      this.material.setFloat('waterline', y)
    }
    // The road mirror excludes all water, ghost FX, the road and the player HUD.
    this.material.setFloat('strength', strength)
    scheduleCapture(this.scene, this.target, needed)
  }
}
