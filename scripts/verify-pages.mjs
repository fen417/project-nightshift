import { readFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { relative, join, sep } from 'node:path'

const base = new URL('https://fen417.github.io/project-nightshift/')
const html = await readFile('dist/index.html', 'utf8')
const main = html.match(/assets\/index-[\w-]+\.js/)[0]
const all = process.argv.includes('--all')
const revision = Date.now()
const revisionURL = (file) => new URL(file + '?revision=' + revision, base)
const remote = await fetch(revisionURL(''), { signal: AbortSignal.timeout(15000) })
assert.equal(remote.status, 200)
assert.ok((await remote.text()).includes(main), 'Pages index not yet on ' + main)

const files = []
if (all) {
  const entries = await readdir('dist', { recursive: true, withFileTypes: true })
  for (const entry of entries) {
    if (entry.isFile() && entry.name !== '.nojekyll')
      files.push(relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/'))
  }
} else {
  const assets = (await readdir('dist/assets')).filter((x) =>
    x.endsWith('.glb') || x.endsWith('.wasm') || x.endsWith('.ktx2') || x.startsWith('ktx'))
  const {version} = JSON.parse(await readFile('package.json', 'utf8'))
  files.push('surfaces/' + version + '/bounce.nsg', 'surfaces/' + version + '/reflect.nsg')
  files.push(main, ...assets.map((x) => 'assets/' + x), 'THIRD_PARTY.txt')
}
let count = 0,
  bytes = 0
const failures = []
async function worker() {
  for (;;) {
    const file = files.pop()
    if (!file) return
    const local = await readFile('dist/' + file)
    let failure
    for (let i = 0; i < 3; i++) {
      try {
        const res = await fetch(i || !file.startsWith('assets/') ? revisionURL(file) : new URL(file, base), {
          signal: AbortSignal.timeout(17000),
        })
        assert.equal(res.status, 200, file)
        const remote = Buffer.from(await res.arrayBuffer())
        assert.ok(local.equals(remote), 'File differs ' + file)
        if (!all || file === main) console.log(file, remote.length)
        bytes += remote.length
        count++
        failure = undefined
        break
      } catch (error) {
        failure = error.message
      }
    }
    if (failure) failures.push(file + ' ' + failure)
  }
}
await Promise.all(Array.from({ length: 3 }, worker))
assert.deepEqual(failures, [])
console.log('Verified', count, 'production files,', bytes, 'bytes')
