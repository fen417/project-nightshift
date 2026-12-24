// Optional offline edit of the owner's Maximum Heat Pursuit master.
// Run from the repository root with the source MP3 as the first argument.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
if (!process.argv[2]) throw Error('Provide the path to Maximum Heat Pursuit.mp3')
const rate = 48000
const audio = ['-map', '0:a:0', '-ac', '2', '-ar', String(rate), '-f', 'f32le']
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', process.argv[2], ...audio, 'pipe:1'], {
  maxBuffer: 96 * 1024 * 1024,
})
const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
const seconds = data.length / (2 * rate)
if (Math.abs(seconds - 200) > 0.1) throw Error('Unexpected recording length')
// The downbeats gradually move ahead of a fixed 144 BPM click. Leave ~25 ms
// before each transient. The last chord plays once when the pursuit ends.
const cues = [
  ['search', 0],
  ['contact', 13.265],
  ['chase', 26.565],
  ['intercept', 79.75],
  ['maximum', 132.58],
  ['finish', 191.795],
]
mkdirSync('assets/music', { recursive: true })
for (const [i, [name, start]] of cues.entries()) {
  const from = Math.round(start * rate) * 2
  const to = Math.round((cues[i + 1]?.[1] ?? seconds) * rate) * 2
  const part = data.slice(from, to)
  // Blend the last fraction of the beat into the pickup immediately BEFORE
  // the loop start. Both channels use the same envelope, preserving stereo.
  if (name !== 'finish') {
    const fade = Math.round(rate * (from ? 0.078 : 0.32))
    for (let j = 0; j < fade; j++) {
      const a = (((j + 1) / fade) * Math.PI) / 2
      for (let ch = 0; ch < 2; ch++) {
        const tail = part.length - 2 * (fade - j) + ch
        const pickup = from ? data[from - 2 * (fade - j) + ch] : 0
        part[tail] = part[tail] * Math.cos(a) + pickup * Math.sin(a)
      }
    }
  }
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      ...audio.slice(2),
      '-i',
      'pipe:0',
      '-map_metadata',
      '-1',
      '-codec:a',
      'libopus',
      '-b:a',
      '160k',
      '-vbr',
      'on',
      '-compression_level',
      '10',
      '-application',
      'audio',
      'assets/music/heat-' + name + '.ogg',
    ],
    { input: part },
  )
  console.log(name, part.length / (rate * 2))
}
