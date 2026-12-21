// Make a commit containing only dist. No branch checkout, history rewriting or source staging.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
const git = (args, options = {}) => execFileSync('git', args, { encoding: 'utf8', ...options }).trim()
if (!existsSync('dist/.nojekyll') || !existsSync('dist/index.html')) throw Error('Build missing')
const remote = 'origin',
  branch = 'refs/heads/gh-pages'
const ref = git(['ls-remote', remote, branch]).split(/\s/)[0]
if (ref) git(['fetch', '--no-tags', remote, branch])
const source = git(['rev-parse', '--short', 'HEAD'])
const env = {
  ...process.env,
  GIT_DIR: git(['rev-parse', '--absolute-git-dir']),
  GIT_WORK_TREE: resolve('dist'),
  GIT_INDEX_FILE: join(mkdtempSync(join(tmpdir(), 'nightshift-index-')), 'index'),
}
const options = { env, cwd: env.GIT_WORK_TREE }
git(['-c', 'core.autocrlf=false', 'add', '--force', '--all', '.'], options)
const tree = git(['write-tree'], options)
if (!ref || git(['rev-parse', ref + '^{tree}']) !== tree) {
  const sha = git(['commit-tree', tree, ...(ref ? ['-p', ref] : []), '-m', 'Publish NIGHTSHIFT ' + source])
  git(['push', remote, sha + ':' + branch])
  console.log('Pages commit', sha)
}
