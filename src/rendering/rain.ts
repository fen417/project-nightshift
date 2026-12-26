import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Vector4, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { random } from '../../shared/roads'
import type { Car } from '../../shared/physics'
import { roofLibrary } from './roofMap'
import { LocalWeather, rainBudget } from './weatherField'
import { lightLibrary } from './groundLight'

// The drop seeds do not move with the camera. Wrap their world positions in
// a volume around the eye, fading near its edges. Project both ends of the
// relative velocity vector, then extrude perpendicular to it in pixel space.
export const fallingRainVertex =
  `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 viewProjection;
uniform vec3 eye,rainSky;
uniform vec4 flow,viewport,driver;
uniform vec4 climate;
varying vec2 U;
varying vec3 light;
` +
  roofLibrary +
  lightLibrary +
  `
void main(){
 float seed=fract(position.z*572.58+position.y*742.43);
 float rank=fract(position.x*391.9+position.z*23.07);
 // A second, deeper shell catches the lamps ahead of the driver. The inner
 // distribution keeps its density and phase across preset and rain changes.
 float farBand=step(.795,fract(position.y*541.41+position.x*89.2))*step(1.5,climate.y);
 float reach=mix(19.,32.,farBand);
 vec3 extent=vec3(2.,1.,2.)*reach;
 vec3 wind=vec3(1.46+seed*.83,-7.8-seed*5.6,-.76);
 // Integrated gust displacement and its velocity. Multiplying a changing gust by
 // absolute time creates huge speed spikes late in a race/replay.
 float gustPhase=.43*flow.x+.71*sin(flow.x*.09)+position.x*.43;
 vec2 gust=vec2(1.56,-.55)*sin(gustPhase)+vec2(.39,.64)*sin(.79*flow.x);
 vec2 gustVelocity=vec2(1.56,-.55)*cos(gustPhase)*(.43+.0639*cos(flow.x*.09))+vec2(.39,.64)*.79*cos(.79*flow.x);
 vec3 delta=mod(position*extent+wind*flow.x+vec3(gust.x,0.,gust.y)-eye+.5*extent,extent)-.5*extent;
 wind.xz+=gustVelocity;
 vec3 p=eye+delta;
 float radius=length(delta);
 vec2 relative=p.xz-driver.xy;
 float along=dot(driver.zw,relative);
 float side=dot(vec2(driver.w,-driver.z),relative);
 float fade=smoothstep(1.26,2.9,radius)*(1.-smoothstep(.66,1.,radius/reach));
 fade*=1.-smoothstep(.37,.498,abs(delta.y)/reach);
 fade*=1.-farBand*(1.-smoothstep(8.,14.,radius));
 fade*=1.-(1.-smoothstep(1.04,1.33,abs(side)))*(1.-smoothstep(2.27,2.67,abs(along)));
 // Drizzle contains fewer drops. Selection is stable for each seed, so a
 // changing shower never resamples the whole volume at once.
 fade*=smoothstep(rank-.09,rank+.09,.15+.94*flow.y);
 vec3 velocity=wind-vec3(flow.z,0.,flow.w);
 float shutter=(.012+.012*seed)/(1.+.0085*length(flow.zw));
 float fine=step(1.5,climate.y);
 shutter*=1.+fine*mix(-.19,.41,seed);
 vec3 ray=velocity*shutter;
 vec4 start=viewProjection*vec4(p,1.);
 vec4 end=viewProjection*vec4(p+ray,1.);
 U=uv;
 if(fade<.001||start.w<.38||end.w<.38){
   gl_Position=vec4(2.,2.,2.,1.);
   light=vec3(0.);
   return;
 }
 // Limit projected streaks, especially in a 300 km/h approach to the camera.
 // Check the *whole* ray in world space before extruding the ribbon. A wet
 // road can continue under the canopy even though the sky is fully closed.
 float screenLength=length((end.xy/end.w-start.xy/start.w)*vec2(viewport.x/viewport.y,1.));
 float fraction=min(1.,.117/max(.00001,screenLength));
 ray*=fraction;
 end=mix(start,end,fraction);
 float roof=cover(p.xz).x;
 if(climate.y>.5)roof=max(roof,cover(p.xz+ray.xz).x);
 fade*=1.-roof;
 if(fade<.001){gl_Position=vec4(2.,2.,2.,1.);light=vec3(0.);return;}
 vec2 line=(end.xy*start.w-start.xy*end.w)*viewport.xy;
 float l=length(line);
 vec2 normal=vec2(-line.y,line.x)/max(.0001,l);
 vec4 clip=mix(start,end,uv.y);
 float width=clamp(viewport.y/1080.,.87,1.61)*(.81+seed*.71)*mix(1.,.85,farBand);
 // Vary defocus across the near shell without turning nearby rain into
 // white lines. The far shell remains thin enough to resolve headlights.
 float blur=fine*(1.-smoothstep(2.4,6.2,radius));
 width*=1.+.79*blur+.18*fine*flow.y;
 clip.xy+=normal*(uv.x*2.-1.)*width*viewport.zw*clip.w;
 gl_Position=clip;
 float h=p.y-climate.x;
 float head=smoothstep(1.7,3.4,along)*(1.-smoothstep(.54,1.13+.14*max(0.,along),abs(abs(side)-.77)));
 head*=1.-smoothstep(.27,.61+.061*max(0.,along),abs(h-.64));
 float tail=smoothstep(1.7,2.32,-along)*(1.-smoothstep(2.43,6.,-along))*
            (1.-smoothstep(.1,.69,abs(abs(side)-.78)))*(1.-smoothstep(.18,.58,abs(h-.83)));
 vec3 sky=(vec3(.267,.325,.392)+rainSky*.39)*(.91+.25*climate.z);
 vec3 lamps=irradiance(p).rgb;
 lamps*=.96/(1.+.21*max(lamps.r,max(lamps.g,lamps.b)));
 float exposure=(.28+.72*flow.y)*(.18+.24*seed);
 float rim=max(lamps.r,max(lamps.g,lamps.b));
 float glint=smoothstep(.69,.97,seed)*smoothstep(.05,.39,rim+head+tail);
 exposure*=mix(1.,(1.14+.48*flow.y+1.83*glint)/(1.+.72*blur),fine);
 sky*=mix(vec3(1.),vec3(.8,.96,1.14),fine);
 lamps*=1.+fine*.57;
 // Preserve readability in chase view by allowing only the local light
 // sources to punch through long, fast-moving streaks.
 light=(sky+lamps+vec3(.61,.79,1.)*head+vec3(.43,.046,.018)*tail)*fade*exposure/
       (1.+radius*(.006+.018*climate.z));
}`
export const fallingRainFragment = `
precision highp float;
varying vec2 U;
varying vec3 light;
void main(){
 float waist=1.-abs(U.x*2.-1.);
 float tip=1.-smoothstep(.0,.22,abs(U.y-.19));
 float f=waist*waist*smoothstep(.0,.12,U.y)*(1.-smoothstep(.24,1.,U.y))*(.84+.53*tip);
 gl_FragColor=vec4(light*f,1.);
}`

export class Rain {
  readonly mesh: Mesh
  readonly material: ShaderMaterial
  private allocated = 0
  private field: LocalWeather
  private flow = new Vector4()
  private driver = new Vector4()
  private viewport = new Vector4()
  private climate = new Vector4()
  private sky = new Vector3(.1,.12,.15)
  surfaces(roof: RawTexture, light: RawTexture) {
    this.field.surfaces(roof, light)
    this.material.setTexture('groundLight', light).setTexture('overhangs', roof)
  }
  private resize(n: number) {
    if (this.allocated === n) return
    const rng = random(49298),
      m = this.mesh
    const positions = new Float32Array(n * 12),
      uvs = new Float32Array(n * 8),
      indices = new Uint16Array(n * 6)
    for (let i = 0; i < n; i++) {
      const x = rng(),
        y = rng(),
        z = rng(),
        j = i * 4
      for (let k = 0; k < 4; k++) {
        const a = (j + k) * 3
        positions[a] = x
        positions[a + 1] = y
        positions[a + 2] = z
      }
      uvs.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8)
      indices.set([j, j + 1, j + 2, j, j + 2, j + 3], i * 6)
    }
    const data = new VertexData()
    Object.assign(data, { positions, uvs, indices })
    // Releasing the previous Babylon geometry frees its immutable vertex/index
    // buffers; the Mesh object stays stable in render lists and external references.
    if (m.geometry) m.geometry.releaseForMesh(m, true)
    data.applyToMesh(m)
    this.allocated = n
  }
  constructor(scene: Scene, cover: RawTexture, illumination: RawTexture) {
    const m = (this.mesh = new Mesh('falling rain', scene))
    this.field = new LocalWeather(scene, cover, illumination)
    m.alwaysSelectAsActiveMesh = true
    m.isPickable = false
    m.alphaIndex = 2
    m.setEnabled(false)
    const mat = (this.material = new ShaderMaterial(
      'rain streaks',
      scene,
      { vertexSource: fallingRainVertex, fragmentSource: fallingRainFragment },
      {
        attributes: ['position', 'uv'],
        uniforms: ['viewProjection', 'eye', 'driver', 'flow', 'viewport', 'climate', 'rainSky'],
        samplers: ['overhangs', 'groundLight'],
        needAlphaBlending: true,
      },
    ))
    mat.backFaceCulling = false
    mat.alphaMode = Constants.ALPHA_ADD
    mat.disableDepthWrite = true
    mat.setTexture('overhangs', cover)
    mat.setTexture('groundLight', illumination)
    m.material = mat
  }
  update(
    c: Car,
    eye: Vector3,
    time: number,
    rain: number,
    quality: number,
    wet = rain,
    fog = 0,
    outdoor = true,
    ambient = this.sky,
  ) {
    this.field.update(eye, time, rain, wet, fog, quality, outdoor, c, ambient)
    const falling = outdoor && rain > 0.018
    const count = rainBudget[quality]
    if (this.allocated > count && !falling) {
      this.mesh.geometry?.releaseForMesh(this.mesh, true)
      this.allocated = 0
    }
    this.mesh.setEnabled(falling)
    if (!falling) return
    this.resize(count)
    const engine = this.mesh.getEngine(),
      w = engine.getRenderWidth(),
      h = engine.getRenderHeight()
    const sn = Math.sin(c.yaw),
      cs = Math.cos(c.yaw)
    this.material.setVector3('eye', eye)
    this.material.setVector3('rainSky', ambient)
    this.material.setVector4(
      'flow',
      this.flow.set(time, rain, sn * c.speed + cs * c.lateral, cs * c.speed - sn * c.lateral),
    )
    this.material.setVector4('driver', this.driver.set(c.x, c.z, sn, cs))
    this.material.setVector4('climate', this.climate.set(c.y ?? 0, quality, fog, wet))
    this.material.setVector4('viewport', this.viewport.set(w, h, 1 / Math.max(w, 1), 1 / Math.max(h, 1)))
  }
}
