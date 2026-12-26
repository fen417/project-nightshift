import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version
import wasm from 'vite-plugin-wasm'
export default defineConfig({
  plugins: [
    wasm(),
    {
      name: 'nightshift-version',
      transformIndexHtml(html) {
        return html.replace('@@APP_VERSION@@', version)
      },
    },
  ],
  base: './',
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d'],
    include: [
      '@babylonjs/core/Buffers/buffer',
      '@babylonjs/core/Misc/halfFloat',
      '@babylonjs/core/Meshes/instancedMesh',
      '@babylonjs/core/Meshes/thinInstanceMesh',
      // The engine is entered from a lazy game import. Register the complete fixed
      // set once so Vite does not invalidate an in-flight FXAA/vertex shader chunk
      // during the very first cold drive. This has no effect on the production bundle.
      '@babylonjs/core/Cameras/camera',
      '@babylonjs/core/Cameras/freeCamera',
      '@babylonjs/core/Engines/constants',
      '@babylonjs/core/Engines/engine',
      '@babylonjs/core/Materials/Textures/dynamicTexture',
      '@babylonjs/core/Materials/Textures/mirrorTexture',
      '@babylonjs/core/Materials/Textures/texture',
      '@babylonjs/core/Materials/effect',
      '@babylonjs/core/Materials/shaderMaterial',
      '@babylonjs/core/Maths/math.plane',
      '@babylonjs/core/Maths/math.vector',
      '@babylonjs/core/Maths/math.frustum',
      '@babylonjs/core/Meshes/mesh',
      '@babylonjs/core/Meshes/mesh.vertexData',
      '@babylonjs/core/Meshes/transformNode',
      '@babylonjs/core/PostProcesses/fxaaPostProcess',
      '@babylonjs/core/PostProcesses/postProcess',
      '@babylonjs/core/Rendering/renderingManager',
      '@babylonjs/core/scene',
      '@babylonjs/core/Maths/math.color',
      '@babylonjs/core/Materials/Textures/renderTargetTexture',
      '@babylonjs/core/Materials/Textures/rawTexture',
      '@babylonjs/core/Materials/Textures/rawTexture3D',
      '@babylonjs/core/Meshes/Builders/icoSphereBuilder.pure',
      'meshoptimizer/decoder',
      '@colyseus/sdk',
      'peerjs',
    ],
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 2400 },
})
