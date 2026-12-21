import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const packages = [
  '@babylonjs/core',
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
  const filename = readdirSync(dir).find((f) => /^license(\..*)?$/i.test(f))
  return (
    name + ' ' + version + ' (' + license + ')\n' + (filename ? readFileSync(dir + filename, 'utf8') : '')
  )
})
text.push(readFileSync('assets/sounds/CREDITS.txt', 'utf8'))
writeFileSync('dist/THIRD_PARTY.txt', text.join('\n\n'))
writeFileSync('dist/.nojekyll', '')
