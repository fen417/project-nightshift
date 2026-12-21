import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  optimizeDeps: {
    include: ['@babylonjs/core/Meshes/instancedMesh', '@dimforge/rapier3d-compat', '@colyseus/sdk'],
  },
  build: { target: 'es2022', chunkSizeWarningLimit: 2400 },
})
