import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const packages = [
  '@babylonjs/core',
  '@babylonjs/ktx2decoder',
  '@dimforge/rapier3d',
  '@fontsource/oswald',
  '@fontsource-variable/exo-2',
  '@fontsource/ibm-plex-mono',
  '@colyseus/sdk',
  '@colyseus/schema',
  '@colyseus/shared-types',
  '@colyseus/better-call',
  '@better-fetch/fetch',
  '@better-auth/utils',
  'rou3',
  'set-cookie-parser',
  'msgpackr',
  'tslib',
  'meshoptimizer',
  'clipper-lib',
  'vite-plugin-wasm',
  'peerjs',
  'peerjs-js-binarypack',
  '@msgpack/msgpack',
  'eventemitter3',
  'webrtc-adapter',
  'sdp',
]
const text = packages.map((name) => {
  const dir = 'node_modules/' + name + '/'
  const { version, license } = JSON.parse(readFileSync(dir + 'package.json', 'utf8'))
  // Clipper distributes its copyright and license notices in the source header.
  if (name === 'clipper-lib') {
    const source = readFileSync(dir + 'clipper.js', 'utf8')
    return (
      name +
      ' ' +
      version +
      '\n' +
      source.slice(0, source.indexOf('(function ()')) +
      readFileSync('assets/clipper-notices.txt', 'utf8')
    )
  }
  const filename = readdirSync(dir).find((f) => /^license(\..*)?$/i.test(f))
  return (
    name + ' ' + version + ' (' + license + ')\n' + (filename ? readFileSync(dir + filename, 'utf8') : '')
  )
})
text.push(readFileSync('node_modules/@babylonjs/ktx2decoder/wasm/license.md','utf8'))
text.push(readFileSync('assets/sounds/CREDITS.txt', 'utf8'))
for (const file of [
  'assets/asphalt-credits.txt',
  'assets/foliage-credits.txt',
  'assets/sky-credits.txt',
  'assets/materials/facade-credits.txt',
  'assets/materials/terrain-credits.txt',
]) {
  text.push(readFileSync(file, 'utf8'))
}
writeFileSync('dist/THIRD_PARTY.txt', text.join('\n\n'))
writeFileSync('dist/.nojekyll', '')
