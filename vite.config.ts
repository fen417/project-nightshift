import { defineConfig } from 'vite'
import wasm from 'vite-plugin-wasm'
export default defineConfig({
  plugins: [wasm()],
  base: './',
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d'],
    include: [
      '@babylonjs/core/Meshes/instancedMesh',
      '@babylonjs/core/Materials/Textures/renderTargetTexture',
      '@babylonjs/core/Materials/Textures/rawTexture',
      'meshoptimizer/decoder',
      '@colyseus/sdk',
      'peerjs',
    ],
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 2400 },
})
