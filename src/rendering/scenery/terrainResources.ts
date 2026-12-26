import { compressedStreet } from '../streetTextures'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'

/** A single optional scan sampler. No asset request, texture or additional
 * define on cold Low. The existing city atlas is a safe placeholder while
 * the actual map loads; asynchronous decode never makes the terrain black. */
export class TerrainResources {
  private texture?:Texture
  private pending?:Texture
  private generation=0
  private skipCompression=false
  private key=0
  configure(scene:Scene,material:ShaderMaterial,fallback:BaseTexture,tier:number){
    const caps=scene.getEngine().getCaps()
    const size=tier>0&&caps.maxTexturesImageUnits>=8&&caps.maxTextureSize>=1024 ?
      (tier>=2&&caps.maxTextureSize>=2048?2048:1024):0
    if(size===this.key)return
    this.key=size
    const generation=++this.generation
    this.pending?.dispose();this.pending=undefined
    if(!size){
      material.setDefine('TERRAIN_CAPTURE',false).removeTexture('terrainScan')
      this.texture?.dispose();this.texture=undefined
      return
    }
    // Set the permutation once, not upon async decode. High to Ultra shares
    // the same atlas; Medium -> High keeps the old texture until replacement.
    material.setDefine('TERRAIN_CAPTURE',true)
    if(!this.texture)material.setTexture('terrainScan',fallback).setFloat('terrainReady',0)
    const packed=size===2048 && !this.skipCompression && compressedStreet(scene)
    const url=packed?new URL('../../../assets/materials/terrain-scan.ktx2',import.meta.url):
      size===1024?new URL('../../../assets/materials/terrain-scan-medium.webp',import.meta.url):
      new URL('../../../assets/materials/terrain-scan.webp',import.meta.url)
    const tex=new Texture(url.href,scene,false,true,Texture.TRILINEAR_SAMPLINGMODE,
      ()=>queueMicrotask(()=>{
        if(this.generation!==generation||scene.isDisposed||this.pending!==tex)return
        const previous=this.texture
        this.texture=tex;this.pending=undefined
        material.setTexture('terrainScan',tex).setFloat('terrainReady',1)
        previous?.dispose()
      }),
      ()=>queueMicrotask(()=>{
        if(this.generation!==generation||this.pending!==tex)return
        this.pending=undefined;tex.dispose()
        if(packed && !scene.isDisposed){
          this.skipCompression=true
          this.key=0
          this.configure(scene,material,fallback,tier)
        }
      }))
    tex.name='Photographed natural terrain '+size
    tex.gammaSpace=false
    tex.wrapU=tex.wrapV=Texture.CLAMP_ADDRESSMODE
    tex.anisotropicFilteringLevel=Math.min(4,caps.maxAnisotropy||1)
    this.pending=tex
  }
}
