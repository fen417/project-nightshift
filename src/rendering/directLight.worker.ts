import { bakeDirectLight, type DirectLightJob } from './directLightBake'
self.onmessage = ({ data }: MessageEvent<DirectLightJob>) => {
  const tex = bakeDirectLight(data)
  self.postMessage(tex, { transfer: [tex.buffer] })
}
