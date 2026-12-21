import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = new URL('https://fen417.github.io/project-nightshift/')
const html = await readFile('dist/index.html', 'utf8')
const main = html.match(/assets\/index-[\w-]+\.js/)[0]
const remote = await fetch(new URL('?revision=' + Date.now(), base))
assert.equal(remote.status, 200)
assert.ok((await remote.text()).includes(main), 'Pages index not yet on ' + main)
const assets = (await readdir('dist/assets')).filter((x) => x.endsWith('.glb') || x.endsWith('.wasm'))
const files = [main, ...assets.map((x) => 'assets/' + x), 'THIRD_PARTY.txt']
for (const file of files) {
  const res = await fetch(new URL(file, base))
  assert.equal(res.status, 200, file)
  const remote = Buffer.from(await res.arrayBuffer())
  const local = await readFile('dist/' + file)
  assert.ok(local.equals(remote), 'File differs ' + file)
  console.log(file, remote.length)
}
console.log('Verified', files.length, 'production files')
