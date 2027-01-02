const { execFileSync } = require('child_process')

const SHA_PATTERN = /^[0-9a-f]{40}$/i

function validSha(value) {
  const sha = String(value || '').trim().toLowerCase()
  return SHA_PATTERN.test(sha) ? sha : ''
}

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
}

function readVerifiedGitRelease({ cwd = process.cwd(), env = process.env } = {}) {
  const vercelSha = validSha(env.VERCEL_GIT_COMMIT_SHA || env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA)
  if (vercelSha) {
    return { sha: vercelSha, dirty: 'clean', source: 'vercel' }
  }

  try {
    const sha = validSha(git(cwd, ['rev-parse', 'HEAD']))
    if (!sha) return { sha: 'unknown', dirty: 'unknown', source: 'unknown' }
    const porcelain = git(cwd, ['status', '--porcelain'])
    return {
      sha,
      dirty: porcelain ? 'dirty' : 'clean',
      source: 'local-git',
    }
  } catch {
    return { sha: 'unknown', dirty: 'unknown', source: 'unknown' }
  }
}

module.exports = { readVerifiedGitRelease, validSha }
