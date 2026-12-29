// Standalone Node.js server. HTTP matchmaking and WebSocket upgrades must be
// forwarded together by the hosting provider's HTTPS reverse proxy.
import { build } from 'esbuild'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const out = resolve(process.argv[2] || '../nightshift-server')
if (out === process.cwd()) throw Error('Use a separate server output directory.')
const read = (path) => readFileSync(path, 'utf8')
const version = JSON.parse(read('package.json')).version
const result = await build({
  entryPoints: ['server/index.ts'],
  outfile: join(out, 'index.js'),
  platform: 'node',
  target: 'node22',
  format: 'esm',
  bundle: true,
  minify: true,
  metafile: true,
  write: false,
  // A reused hosting slot can still export credentials for previous apps.
  // Keep the standalone server's inputs explicit before dependencies load.
  banner: { js: [
    "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    "const keep = new Set(['SERVER_PORT','PORT','HOST','NODE_ENV','NIGHTSHIFT_MAX_ROOMS','DATABASE_URL',",
    "'HOME','PATH','SYSTEMROOT','SystemRoot','TEMP','TMP','TMPDIR','TZ','LANG','NODE_EXTRA_CA_CERTS']);",
    "for (const name of Object.keys(process.env)) if (!keep.has(name)) delete process.env[name];",
  ].join('\n') },
})

const dependencies = new Set()
for (const file of Object.keys(result.metafile.inputs)) {
  const dir = file.match(/^(.*\bnode_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]
  if (dir) dependencies.add(dir)
}
const notices = [...dependencies].sort().map((dir) => {
  const pkg = JSON.parse(read(join(dir, 'package.json')))
  const title = pkg.name + ' ' + pkg.version + ' (' + pkg.license + ')\n'
  if (pkg.name === 'clipper-lib') {
    const source = read(join(dir, 'clipper.js'))
    return title + source.slice(0, source.indexOf('(function ()')) + read('assets/clipper-notices.txt')
  }
  const license = readdirSync(dir).find((name) => /^licen[cs]e(\..*)?$/i.test(name))
  return title + (license ? read(join(dir, license)) : pkg.author || '')
})
const manifest = {
  name: 'nightshift-server', version, private: true, type: 'module', engines: { node: '>=22' },
  scripts: { start: 'node --max-old-space-size=192 --max-semi-space-size=4 --v8-pool-size=1 --wasm-num-compilation-tasks=1 index.js' },
}
mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'package.json'), JSON.stringify(manifest, null, 2) + '\n')
writeFileSync(join(out, 'LICENSES.txt'), notices.join('\n\n'))
for (const file of result.outputFiles) writeFileSync(file.path, file.contents)
console.log('Nightshift server', version, 'in', out)
