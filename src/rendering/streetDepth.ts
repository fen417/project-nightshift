import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { StreetVisibility } from './occlusion'
import { vert } from './shaders'

// Only the guaranteed-solid part of a district. No dither band, animated
// cutouts, special palm replacements, or leaf atlas. Use the exact same
// clip-space math as the colour pass, including the packed solid normals.
const solid = `
precision highp float;
varying vec4 C;
varying vec3 P;
varying float detailRadius;
uniform float streetRange;
uniform vec3 eye;
void main(){
  float k=mod(C.a+.125,32.)-.125;
  if(detailRadius>.5 || C.a>=31.5 || abs(k-floor(k+.5))>.01 || (k>3.5&&k<9.5) || k>16.5)discard;
  if(distance(P.xz,eye.xz)>.755*streetRange)discard;
  gl_FragColor=vec4(0.);
}`

/** Populate the current depth buffer before the expensive surface shaders.
 * A private Babylon render pass keeps the colour material and its readiness
 * cache intact. No duplicate scene meshes, copied buffers or temporal reuse. */
export function streetDepth(scene: Scene, camera: Camera, pvs: StreetVisibility) {
  const engine = scene.getEngine()
  const pass = engine.createRenderPassId('Street depth')
  const walls = new ShaderMaterial(
    'solid block depth',
    scene,
    {
      vertexSource: '#define LITE_STREET\n#define DISTRICT\n' + vert,
      fragmentSource: solid,
    },
    {
      attributes: ['position', 'normal', 'uv', 'color'],
      uniforms: ['world', 'worldViewProjection', 'projection', 'eye', 'streetRange'],
    },
  )
  walls.disableColorWrite = true
  walls.backFaceCulling = false
  // Slope-scaled offset keeps the colour surface in front even when the
  // depth-only program is compiled with different multiply-add rounding.
  walls.zOffset = 1
  walls.zOffsetUnits = 8
  scene.onBeforeDrawPhaseObservable.add(() => {
    if (!pvs.enabled || scene.activeCamera !== camera) return
    const previous = engine.currentRenderPassId
    const active = scene.getActiveMeshes()
    walls.setVector3('eye', camera.globalPosition).setFloat('streetRange', pvs.range)
    try {
      for (let i = 0; i < active.length; i++) {
        const mesh = active.data[i]
        if (
          mesh.name !== 'block' ||
          !mesh.isWorldMatrixFrozen ||
          !(mesh instanceof Mesh) ||
          mesh.subMeshes.length !== 1
        )
          continue
        const sub = mesh.subMeshes[0]
        // Never leave a depth-only hole while a replacement colour program
        // is linking. Reuse this frame's actual index buffer after impacts.
        if (!sub.effect?.isReady() || !sub.indexCount || !mesh.material?.isReadyForSubMesh(mesh, sub, false))
          continue
        if (!mesh.getMaterialForRenderPass(pass)) mesh.setMaterialForRenderPass(pass, walls)
        engine.currentRenderPassId = pass
        mesh.render(sub, false)
        engine.currentRenderPassId = previous
      }
    } finally {
      engine.currentRenderPassId = previous
      scene.resetCachedMaterial()
    }
  })
  scene.onDisposeObservable.addOnce(() => engine.releaseRenderPassId(pass))
}
