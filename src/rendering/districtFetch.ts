export async function fetchDistrict(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal })
  if (!res.ok || !res.body) throw Error('missing district tile')
  return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
