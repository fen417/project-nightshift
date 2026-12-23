import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { Car } from '../../shared/physics'
import { offset, ground } from '../../shared/roads'

export class RearView {
  readonly camera
  readonly texture
  private enabled = false
  private aim = new Vector3()
  private tier = 0
  quality(tier: number) {
    if (tier === this.tier) return
    this.tier = tier
    const width = [4, 288, 448, 640][tier]
    this.texture.resize({ width, height: tier ? (width * 9) / 32 : 4 })
    this.texture.refreshRate = tier === 3 ? 1 : 2
  }
  constructor(private scene: Scene) {
    this.camera = new FreeCamera('looking back', new Vector3(0, 1, 0), scene)
    this.camera.minZ = 0.3
    this.camera.maxZ = 2250
    this.camera.fov = 0.432
    const t = (this.texture = new RenderTargetTexture(
      'rear glass',
      { width: 4, height: 4 },
      scene,
      false,
      false,
    ))
    t.activeCamera = this.camera
    t.refreshRate = 2
    t.renderParticles = false
    t.renderSprites = false
  }
  setCars(player: TransformNode) {
    this.texture.renderList = this.scene.meshes.filter(
      (m) =>
        !m.isDescendantOf(player) &&
        m.metadata?.reflectionDetail !== false &&
        m.name !== 'weather wisps' &&
        m.name !== 'epoxy' &&
        m.name !== 'hangar' &&
        m.name !== 'plume' &&
        m.name !== 'falling rain',
    )
  }
  update(c: Pick<Car, 'x' | 'y' | 'z' | 'yaw'>, enabled: boolean) {
    const targets = this.scene.customRenderTargets
    if (enabled && !targets.includes(this.texture)) targets.push(this.texture)
    if (this.enabled && !enabled && targets.includes(this.texture))
      targets.splice(targets.indexOf(this.texture), 1)
    this.enabled = enabled
    if (!enabled) return
    const p = offset(c, 0, -2.12),
      look = offset(c, 0, -24)
    this.camera.position.set(p.x, c.y + 1.31, p.z)
    this.camera.setTarget(this.aim.set(look.x, ground(look.x, look.z) + 0.525, look.z))
  }
}

// Rounded housing and a lateral flip like a physical mirror. Rendered in the lens
// pass so that moving the cockpit camera cannot clip it into the windscreen.
export const rearGlass = `
uniform sampler2D backView;
uniform float rearRatio;
vec3 rearGlass(vec2 uv,vec3 base){
 vec2 q=(uv-vec2(.737,.794))*vec2(8.66,8.66/rearRatio);
 q.y-=.047*q.x;
 vec2 a=abs(q)-vec2(.926,.221);
 float shape=length(max(a,vec2(0.)))+min(0.,max(a.x,a.y))-.051;
 vec2 stem=abs(q-vec2(.028,.72));
 if(stem.x<.051&&stem.y<.45)base=vec3(.027,.031,.041);
 if(shape>.071)return base;
 if(shape>.032)return vec3(.019,.026,.04);
 if(shape>.003)return vec3(.113,.129,.139);
 vec2 st=vec2(.5-.505*q.x,.5+1.79*q.y);
 vec3 signal=texture2D(backView,clamp(st,0.,1.)).rgb;
 return signal*vec3(.84,.914,.961)*(.985-.142*dot(q,q))+vec3(.026,.046,.066);
}`
