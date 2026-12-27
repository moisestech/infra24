/** @jest-environment node */
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  decideEduLibraryHost,
  resolveEduLibraryPath,
} from '@/lib/edu-library/paths'
import { projectLearnerCourse, learnerProjectionJson } from '@/lib/edu-library/project'
import {
  assertManifestTenant,
  assertPublishedLearnerResource,
  validateEduLibraryManifest,
} from '@/lib/edu-library/validate'
import { EduLibraryValidationError } from '@/lib/edu-library/types'
import { generateEduLibrary } from '../../scripts/edu-library/generate'

const harbor = JSON.parse(
  readFileSync(join(process.cwd(), 'previews/edu-library/fixtures/harbor-lab.open-circuit.json'), 'utf8')
)
const cedar = JSON.parse(
  readFileSync(join(process.cwd(), 'previews/edu-library/fixtures/cedar-annex.field-notes.json'), 'utf8')
)

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

describe('edu library manifest validation', () => {
  it('accepts the synthetic published fixtures', () => {
    const harborManifest = validateEduLibraryManifest(harbor)
    const cedarManifest = validateEduLibraryManifest(cedar)
    expect(harborManifest.weeks[0].segments.reduce((sum, segment) => sum + segment.minutes, 0)).toBe(90)
    expect(cedarManifest.tenantSlug).toBe('cedar-annex')
  })

  it('rejects unknown schemas and malformed manifests', () => {
    expect(() => validateEduLibraryManifest({ ...harbor, schemaVersion: 'edu-library.v0' })).toThrow(
      EduLibraryValidationError
    )
    expect(() => validateEduLibraryManifest(null)).toThrow(EduLibraryValidationError)
  })

  it('rejects duration mismatches, unsafe paths, and unknown tenants', () => {
    const badDuration = structuredClone(harbor)
    badDuration.weeks[0].segments[0].minutes = 11
    expect(() => validateEduLibraryManifest(badDuration)).toThrow(/duration-mismatch/)

    const badPath = structuredClone(harbor)
    badPath.resources[0].href = '../secret.pdf'
    expect(() => validateEduLibraryManifest(badPath)).toThrow(/unsafe-path/)

    const badTenant = structuredClone(harbor)
    badTenant.tenantSlug = 'unknown-lab'
    expect(() => validateEduLibraryManifest(badTenant)).toThrow(/unknown-tenant/)
  })

  it('rejects instructor audience and unpublished learner resources at the publication gate', () => {
    const manifest = validateEduLibraryManifest(harbor)
    expect(() => assertPublishedLearnerResource(manifest, 'week-01-facilitator-guide')).toThrow(
      /instructor-audience/
    )
    const unpublished = structuredClone(harbor)
    unpublished.resources[0].releaseStatus = 'draft'
    const unpublishedManifest = validateEduLibraryManifest(unpublished)
    expect(() => assertPublishedLearnerResource(unpublishedManifest, 'week-01-printable')).toThrow(
      /unapproved-content/
    )
  })
})

describe('edu library learner projection', () => {
  it('omits private notes, sources, drafts, and instructor resources', () => {
    const projection = projectLearnerCourse(validateEduLibraryManifest(harbor), 'harbor-lab')
    const json = learnerProjectionJson(projection)
    expect(json).not.toContain('PRIVATE_NOTE_HARBOR_LAB')
    expect(json).not.toContain('PRIVATE_SOURCE_HARBOR_LAB')
    expect(json).not.toContain('DRAFT_WEEK_TWO')
    expect(json).not.toContain('RESTRICTED_FACILITATOR_GUIDE')
    expect(json).not.toContain('facilitator')
    expect(projection.weeks.find((week) => week.week === 2)).toEqual({
      week: 2,
      available: false,
      title: null,
      durationMinutes: null,
    })
    expect(projection.resources.every((resource) => resource.audience === 'learner')).toBe(true)
  })

  it('keeps tenant A and tenant B isolated', () => {
    const harborManifest = validateEduLibraryManifest(harbor)
    expect(() => projectLearnerCourse(harborManifest, 'cedar-annex')).toThrow(/tenant-mismatch/)
    expect(() => assertManifestTenant(harborManifest, 'cedar-annex')).toThrow(/tenant-mismatch/)
    const cedarProjection = projectLearnerCourse(validateEduLibraryManifest(cedar), 'cedar-annex')
    expect(cedarProjection.courseId).toBe('field-notes')
    expect(learnerProjectionJson(cedarProjection)).not.toContain('Open Circuit Studio')
  })
})

describe('edu library path and host gates', () => {
  it('allows local preview hosts and rejects unknown hosts', () => {
    expect(decideEduLibraryHost('127.0.0.1:4179')).toEqual({ type: 'allow', hostname: '127.0.0.1' })
    expect(decideEduLibraryHost('unknown.example')).toEqual({ type: 'notFound', reason: 'unknown-host' })
  })

  it('resolves learner routes and rejects traversal, unknown tenants, and main-app paths', () => {
    expect(resolveEduLibraryPath('/harbor-lab/learn/open-circuit/weeks/01/resources')).toEqual({
      type: 'resources',
      tenantSlug: 'harbor-lab',
      courseId: 'open-circuit',
      week: '01',
    })
    expect(resolveEduLibraryPath('/harbor-lab/../cedar-annex')).toEqual({
      type: 'notFound',
      reason: 'unsafe-path',
    })
    expect(resolveEduLibraryPath('/unknown-lab/')).toEqual({
      type: 'notFound',
      reason: 'unknown-tenant',
    })
    for (const path of ['/api', '/o', '/passport', '/sign-in', '/admin', '/learn/open-circuit']) {
      expect(resolveEduLibraryPath(path).type).toBe('notFound')
    }
  })
})

describe('edu library static output', () => {
  it('writes a learner payload without restricted content or app providers', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'edu-library-'))
    try {
      generateEduLibrary(outDir)
      const files = walk(outDir)
      const blob = files.map((file) => readFileSync(file, 'utf8')).join('\n')
      expect(files.some((file) => file.endsWith('harbor-lab/learn/open-circuit/weeks/01/index.html'))).toBe(
        true
      )
      expect(blob).not.toContain('PRIVATE_NOTE_')
      expect(blob).not.toContain('PRIVATE_SOURCE_')
      expect(blob).not.toContain('DRAFT_WEEK_TWO')
      expect(blob).not.toContain('DRAFT_CEDAR_WEEK_TWO')
      expect(blob).not.toContain('RESTRICTED_FACILITATOR_GUIDE')
      expect(blob).not.toContain('facilitator-guide')
      expect(blob).not.toMatch(/clerk/i)
      expect(blob).not.toMatch(/posthog/i)
      expect(blob).not.toMatch(/supabase/i)
      expect(blob).not.toContain('localStorage')
      expect(blob).not.toContain('sessionStorage')
      expect(readFileSync(join(outDir, 'harbor-lab/learn/open-circuit/weeks/02/index.html'), 'utf8')).toContain(
        'This week is unavailable.'
      )
      expect(readFileSync(join(outDir, 'harbor-lab/learn/open-circuit/weeks/02/index.html'), 'utf8')).not.toContain(
        'DRAFT_WEEK_TWO_TITLE_MUST_NOT_LEAK'
      )
    } finally {
      rmSync(outDir, { recursive: true, force: true })
    }
  })
})
