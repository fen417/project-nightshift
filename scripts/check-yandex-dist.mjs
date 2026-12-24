// File-metadata validation only; does not publish, upload, read or synthesize media.
import { readdirSync, statSync, realpathSync, lstatSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIMIT = 100_000_000

export function inspectYandexDist(directory) {
  const root = realpathSync(directory)
  const files = []
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, entry.name)
      const name = relative(root, p).replaceAll('\\', '/')
      if (entry.isSymbolicLink()) throw new Error('Symlink in distribution: ' + name)
      if (/[^\x21-\x7e]/.test(name)) throw new Error('Non-ASCII or whitespace in archive path: ' + name)
      if (entry.isDirectory()) walk(p)
      else if (entry.isFile()) files.push({ name, bytes: statSync(p).size })
      else throw new Error('Unsupported archive entry: ' + name)
    }
  }
  if (!lstatSync(root).isDirectory()) throw new Error('Distribution must be a directory')
  walk(root)
  if (!files.some((f) => f.name === 'index.html' && f.bytes > 0)) throw new Error('Missing root index.html')
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0)
  if (bytes > LIMIT) throw new Error(`Unpacked archive exceeds 100 MB: ${bytes} bytes`)
  return { files: files.length, bytes, limit: LIMIT, remaining: LIMIT - bytes }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = inspectYandexDist(process.argv[2] || 'dist')
  console.log(JSON.stringify(result))
  console.log('Structure/size only. Not a license check or moderation approval.')
}
