export type PassportReleaseEnvironment = 'production' | 'preview' | 'development' | 'unknown'
export type PassportReleaseTenant = 'dcc' | 'lab' | 'unknown'
export type PassportWorktreeMarker = 'clean' | 'dirty' | 'unknown'
export type PassportReleaseSource = 'vercel' | 'local-git' | 'unknown'

export type PassportReleaseAttribution = {
  git_sha: string
  environment: PassportReleaseEnvironment
  tenant: PassportReleaseTenant
  worktree: PassportWorktreeMarker
  release_version: string
  release_source: PassportReleaseSource
  activation: boolean
}

const SHA_PATTERN = /^[0-9a-f]{40}$/i

export function validGitSha(value: string | null | undefined): string | null {
  const sha = value?.trim().toLowerCase() || ''
  return SHA_PATTERN.test(sha) ? sha : null
}

function environmentFrom(input: {
  vercelEnv?: string | null
  nodeEnv?: string | null
}): PassportReleaseEnvironment {
  const vercel = input.vercelEnv?.trim().toLowerCase() || ''
  if (vercel === 'production' || vercel === 'preview' || vercel === 'development') return vercel
  const nodeEnv = input.nodeEnv?.trim().toLowerCase() || ''
  if (nodeEnv === 'production') return 'production'
  if (nodeEnv === 'development' || nodeEnv === 'test') return 'development'
  return 'unknown'
}

function tenantFrom(value: string | null | undefined): PassportReleaseTenant {
  const tenant = value?.trim().toLowerCase() || ''
  if (tenant === 'dcc' || tenant === 'lab') return tenant
  return tenant ? 'unknown' : 'dcc'
}

function worktreeFrom(value: string | boolean | null | undefined): PassportWorktreeMarker {
  if (value === true || value === 'dirty' || value === 'true') return 'dirty'
  if (value === false || value === 'clean' || value === 'false') return 'clean'
  return 'unknown'
}

export function resolvePassportReleaseAttribution(input: {
  vercelSha?: string | null
  localSha?: string | null
  dirty?: string | boolean | null
  source?: string | null
  vercelEnv?: string | null
  nodeEnv?: string | null
  tenant?: string | null
} = {}): PassportReleaseAttribution {
  const vercelSha = validGitSha(input.vercelSha)
  const localSha = validGitSha(input.localSha)
  const git_sha = vercelSha || localSha || 'unknown'
  const release_source: PassportReleaseSource = vercelSha
    ? 'vercel'
    : localSha
      ? (input.source === 'local-git' || !input.source ? 'local-git' : 'unknown')
      : 'unknown'
  const worktree = vercelSha ? 'clean' : worktreeFrom(input.dirty)
  const environment = environmentFrom({ vercelEnv: input.vercelEnv, nodeEnv: input.nodeEnv })
  const tenant = tenantFrom(input.tenant)

  let release_version = 'unknown'
  if (git_sha !== 'unknown' && worktree === 'clean') release_version = git_sha
  else if (git_sha !== 'unknown' && worktree === 'dirty') release_version = `${git_sha}+dirty`
  else if (git_sha !== 'unknown') release_version = `${git_sha}+unknown`

  const activation = environment === 'production' && worktree === 'clean' && git_sha !== 'unknown'

  return {
    git_sha,
    environment,
    tenant,
    worktree,
    release_version,
    release_source: git_sha === 'unknown' ? 'unknown' : release_source,
    activation,
  }
}

export function currentPassportReleaseAttribution(tenant?: string | null): PassportReleaseAttribution {
  return resolvePassportReleaseAttribution({
    vercelSha: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA,
    localSha: process.env.NEXT_PUBLIC_DCC_GIT_SHA,
    dirty: process.env.NEXT_PUBLIC_DCC_GIT_DIRTY,
    source: process.env.NEXT_PUBLIC_DCC_RELEASE_SOURCE,
    vercelEnv: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL_ENV,
    nodeEnv: process.env.NODE_ENV,
    tenant,
  })
}

export function passportReleaseVersion(tenant?: string | null): string {
  return currentPassportReleaseAttribution(tenant).release_version
}
