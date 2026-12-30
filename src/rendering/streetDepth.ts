import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import type { StreetVisibility } from './occlusion'
import { vert } from './shaders'
import { BlockCells } from './blockCells'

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
 * cache intact. The compact path shares the main index buffer and never
 * reuses depth from another frame. */
export function streetDepth(scene: Scene, camera: Camera, pvs: StreetVisibility) {
  const engine = scene.getEngine()
  const pass = engine.createRenderPassId('Street depth')
  const makeWalls = (fragmentSource: string) => {
    const walls = new ShaderMaterial(
      'solid block depth',
      scene,
      {
        vertexSource: '#define LITE_STREET\n#define DISTRICT\n' + vert,
        fragmentSource,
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
    return walls
  }
  const walls = makeWalls(solid)
  const opaque = makeWalls('precision highp float; void main(){gl_FragColor=vec4(0.);}')
  const compact = new Map<Mesh, BlockCells | undefined>()
  let scratch: Uint16Array | undefined
  scene.onBeforeDrawPhaseObservable.add(() => {
    if (!pvs.enabled || scene.activeCamera !== camera) return
    const previous = engine.currentRenderPassId
    const active = scene.getActiveMeshes()
    walls.setVector3('eye', camera.globalPosition).setFloat('streetRange', pvs.range)
    opaque.setVector3('eye', camera.globalPosition)
    try {
      for (let i = 0; i < active.length; i++) {
        const mesh = active.data[i]
        const lumen =
          !!scratch && (mesh.name.startsWith('Люмен · lumen-r') || mesh.name.startsWith('Люмен · витрины · '))
        if (
          (!lumen && mesh.name !== 'block') ||
          !mesh.isWorldMatrixFrozen ||
          !(mesh instanceof Mesh) ||
          mesh.subMeshes.length !== 1
        )
          continue
        const sub = mesh.subMeshes[0]
        let depth: number | undefined
        if (scratch) {
          const old = compact.get(mesh)
          const first = !compact.has(mesh)
          if (first) {
            // The visibility grid disables a batch when the car leaves it.
            // Don't keep the whole route resident after a long drive.
            mesh.onEffectiveEnabledStateChangedObservable.addOnce(() => {
              compact.get(mesh)?.restore(mesh)
              compact.delete(mesh)
            })
          }
          // Lamp impacts and resets can replace triangles in place.
          if (first || (old && old.revision !== (mesh.metadata?.shadowRevision ?? 0))) {
            compact.set(mesh, BlockCells.build(mesh))
          }
          depth = compact
            .get(mesh)
            ?.update(mesh, scene.frustumPlanes, camera.globalPosition, pvs.range, scratch)
        }
        // Never leave a depth-only hole while a replacement colour program
        // is linking. Reuse this frame's actual index buffer after impacts.
        if (
          (lumen && depth === undefined) ||
          depth === 0 ||
          !sub.effect?.isReady() ||
          !sub.indexCount ||
          !mesh.material?.isReadyForSubMesh(mesh, sub, false)
        )
          continue
        const material = depth === undefined ? walls : opaque
        if (mesh.getMaterialForRenderPass(pass) !== material) mesh.setMaterialForRenderPass(pass, material)
        engine.currentRenderPassId = pass
        const count = sub.indexCount
        if (depth !== undefined) {
          sub.indexStart = count
          sub.indexCount = depth
        }
        try {
          mesh.render(sub, false)
        } finally {
          sub.indexStart = 0
          sub.indexCount = count
        }
        engine.currentRenderPassId = previous
      }
    } finally {
      engine.currentRenderPassId = previous
      scene.resetCachedMaterial()
    }
  })
  scene.onDisposeObservable.addOnce(() => engine.releaseRenderPassId(pass))
  return (enable: boolean) => {
    if (enable === !!scratch) return
    if (enable) {
      scratch = BlockCells.stagingBuffer()
    } else {
      for (const [mesh, cells] of compact) cells?.restore(mesh)
      scratch = undefined
    }
  }
}
