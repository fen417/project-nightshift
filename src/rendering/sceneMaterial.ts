import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh'
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh'

// Fixed vertex layouts, no skeletons or morph targets. Babylon already keys
// the frozen fast path by submesh, render pass and instance mode. Keep its
// normal bind path for matrices, animated uniforms and replacement textures.
export class SceneMaterial extends ShaderMaterial {
  override isReady(mesh?: AbstractMesh, instances?: boolean, subMesh?: SubMesh) {
    const ready = super.isReady(mesh, instances, subMesh)
    if (ready) this.checkReadyOnlyOnce = true
    else {
      // A switch to instancing can replace an already compiled effect.
      // Babylon 9.40 retains the old ready bit while the replacement links.
      // Clear only this pass so a second mesh cannot freeze it prematurely.
      const wrapper = this._storeEffectOnSubMeshes && subMesh ? subMesh._drawWrapper : this._drawWrapper
      wrapper._wasPreviouslyReady = false
    }
    return ready
  }

  override setDefine(name: string, value: boolean | string) {
    const key = name.trimEnd() + ' '
    const flags = this.options.defines
    const old = flags.find((flag) => flag.startsWith(key) || flag === name)
    if (old === (value === false ? undefined : key + value)) return this
    // Invalidate previously ready draw wrappers, including off-screen meshes.
    if (this.checkReadyOnlyOnce) this.unfreeze()
    super.setDefine(name, value)
    // Babylon keys the effect by the joined string. Independent feature
    // flags must match on first launch, preset changes and async arrivals.
    flags.sort()
    return this
  }

  override setTexture(name: string, texture: BaseTexture) {
    if (this.checkReadyOnlyOnce && !texture.isReady()) this.unfreeze()
    return super.setTexture(name, texture)
  }
}
