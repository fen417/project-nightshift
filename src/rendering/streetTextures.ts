import { KhronosTextureContainer2 } from '@babylonjs/core/Misc/khronosTextureContainer2'
import type { Scene } from '@babylonjs/core/scene'
import library from './ktxLibrary.ts?worker&url'
import bc7 from '@babylonjs/ktx2decoder/wasm/uastc_bc7.wasm?url'
import astc from '@babylonjs/ktx2decoder/wasm/uastc_astc.wasm?url'
import zstd from '@babylonjs/ktx2decoder/wasm/zstddec.wasm?url'

// UASTC with linear mip levels authored before compression. Restrict this path
// to hardware with native high quality targets. No remote decoder or RGBA
// expansion in the simple paths, and at most one large transcode at a time.
export function compressedStreet(scene: Scene) {
  const caps = scene.getEngine().getCaps()
  if (!import.meta.env.PROD || !(caps.bptc || caps.astc) || typeof Worker === 'undefined' ||
      typeof WebAssembly === 'undefined') return false
  const url = (path: string) => new URL(path, document.baseURI).href
  Object.assign(KhronosTextureContainer2.URLConfig,{
    jsDecoderModule:url(library), wasmUASTCToBC7:url(bc7), wasmUASTCToASTC:url(astc), wasmZSTDDecoder:url(zstd)
  })
  KhronosTextureContainer2.DefaultNumWorkers = 1
  return true
}
