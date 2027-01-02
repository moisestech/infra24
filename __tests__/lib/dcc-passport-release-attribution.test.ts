/** @jest-environment node */

import { readFileSync } from 'fs'
import { join } from 'path'
import {
  currentPassportReleaseAttribution,
  passportReleaseVersion,
  resolvePassportReleaseAttribution,
} from '@/lib/dcc/passport/release-attribution'
import { defaultPassportProperties } from '@/lib/dcc/passport/analytics'
import { PASSPORT_RELEASE } from '@/lib/dcc/passport/early-access'

const ROOT = join(__dirname, '../..')
const HARDCODED_SHA = /f1431b9bfe7c1cc922f9eb6a0f73ed2805ba5377/

describe('Passport release attribution contract', () => {
  it('uses an exact Vercel SHA and does not fall back to a sprint label', () => {
    const attribution = resolvePassportReleaseAttribution({
      vercelSha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      localSha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      dirty: 'dirty',
      vercelEnv: 'preview',
      tenant: 'dcc',
    })
    expect(attribution.git_sha).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    expect(attribution.release_source).toBe('vercel')
    expect(attribution.worktree).toBe('clean')
    expect(attribution.release_version).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
    expect(attribution.environment).toBe('preview')
    expect(attribution.activation).toBe(false)
    expect(attribution.release_version).not.toMatch(/pa11-local|pa05-local/)
  })

  it('marks a dirty local tree and never labels it as a clean commit', () => {
    const attribution = resolvePassportReleaseAttribution({
      localSha: 'cccccccccccccccccccccccccccccccccccccccc',
      dirty: 'dirty',
      source: 'local-git',
      nodeEnv: 'development',
      tenant: 'dcc',
    })
    expect(attribution.worktree).toBe('dirty')
    expect(attribution.release_version).toBe('cccccccccccccccccccccccccccccccccccccccc+dirty')
    expect(attribution.release_version).not.toBe(attribution.git_sha)
    expect(attribution.activation).toBe(false)
  })

  it('uses explicit unknown when metadata is missing', () => {
    const attribution = resolvePassportReleaseAttribution({})
    expect(attribution.git_sha).toBe('unknown')
    expect(attribution.release_version).toBe('unknown')
    expect(attribution.worktree).toBe('unknown')
    expect(attribution.environment).toBe('unknown')
    expect(attribution.release_source).toBe('unknown')
    expect(attribution.activation).toBe(false)
  })

  it('keeps development traffic non-activation even with a clean SHA', () => {
    const attribution = resolvePassportReleaseAttribution({
      localSha: 'dddddddddddddddddddddddddddddddddddddddd',
      dirty: 'clean',
      nodeEnv: 'development',
    })
    expect(attribution.environment).toBe('development')
    expect(attribution.activation).toBe(false)
  })

  it('never hardcodes the current SHA in attribution sources', () => {
    for (const file of [
      'lib/dcc/passport/release-attribution.ts',
      'lib/dcc/passport/analytics.ts',
      'lib/dcc/passport/early-access.ts',
      'scripts/tools/dcc-verified-git-release.js',
    ]) {
      expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(HARDCODED_SHA)
      expect(readFileSync(join(ROOT, file), 'utf8')).not.toMatch(/pa11-local-20261227|pa05-local-20261226/)
    }
  })

  it('exposes the shared contract through analytics defaults and the early-access helper', () => {
    const defaults = defaultPassportProperties('dcc')
    const current = currentPassportReleaseAttribution('dcc')
    expect(defaults.release_version).toBe(current.release_version)
    expect(defaults.git_sha).toBe(current.git_sha)
    expect(defaults.worktree).toBe(current.worktree)
    expect(defaults.tenant).toBe('dcc')
    expect(PASSPORT_RELEASE()).toBe(passportReleaseVersion())
    expect(PASSPORT_RELEASE()).not.toBe('pa11-local-20261227')
  })
})
