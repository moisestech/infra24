import {
  EDU_LIBRARY_SCHEMA_VERSION,
  EduLibraryManifest,
  EduLibraryValidationError,
  ReleaseStatus,
  ResourceAudience,
  ResourceKind,
} from '@/lib/edu-library/types'
import {
  isAllowedCourseId,
  isAllowedTenantSlug,
  isSafeRelativeAssetPath,
  isSha256Hex,
} from '@/lib/edu-library/paths'

const RELEASE_STATUSES: ReleaseStatus[] = ['published', 'draft', 'restricted', 'unavailable']
const AUDIENCES: ResourceAudience[] = ['learner', 'instructor']
const KINDS: ResourceKind[] = ['printable', 'pdf', 'slides', 'worksheet', 'guide']

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) {
    return null
  }
  return value.map((item) => String(item).trim())
}

export function validateEduLibraryManifest(input: unknown): EduLibraryManifest {
  const issues: { code: string; message: string }[] = []

  if (!isRecord(input)) {
    throw new EduLibraryValidationError([{ code: 'malformed', message: 'Manifest must be an object' }])
  }

  if (input.schemaVersion !== EDU_LIBRARY_SCHEMA_VERSION) {
    issues.push({
      code: 'unknown-schema',
      message: `Expected schema ${EDU_LIBRARY_SCHEMA_VERSION}`,
    })
  }

  const tenantSlug = asString(input.tenantSlug)
  if (!isAllowedTenantSlug(tenantSlug)) {
    issues.push({ code: 'unknown-tenant', message: 'Tenant slug is missing or not allowlisted' })
  }

  const tenantName = asString(input.tenantName)
  const courseId = asString(input.courseId)
  const courseTitle = asString(input.courseTitle)
  const courseSummary = asString(input.courseSummary)
  if (!tenantName) issues.push({ code: 'malformed', message: 'tenantName is required' })
  if (!isAllowedCourseId(courseId)) issues.push({ code: 'malformed', message: 'courseId is invalid' })
  if (!courseTitle) issues.push({ code: 'malformed', message: 'courseTitle is required' })
  if (!courseSummary) issues.push({ code: 'malformed', message: 'courseSummary is required' })

  const rights = isRecord(input.rights) ? input.rights : null
  const holder = rights ? asString(rights.holder) : null
  const license = rights ? asString(rights.license) : null
  const provenance = rights ? asString(rights.provenance) : null
  if (!holder || !license || !provenance) {
    issues.push({ code: 'malformed', message: 'rights holder, license, and provenance are required' })
  }

  const accessible = isRecord(input.accessible) ? input.accessible : null
  const language = accessible ? asString(accessible.language) : null
  const textAlternative = accessible ? asString(accessible.textAlternative) : null
  if (!language || !textAlternative) {
    issues.push({ code: 'malformed', message: 'accessible language and textAlternative are required' })
  }

  if (!Array.isArray(input.weeks) || input.weeks.length === 0) {
    issues.push({ code: 'malformed', message: 'weeks must be a non-empty array' })
  }

  const weeks = Array.isArray(input.weeks) ? input.weeks : []
  const parsedWeeks = weeks.map((weekInput, index) => {
    if (!isRecord(weekInput)) {
      issues.push({ code: 'malformed', message: `weeks[${index}] must be an object` })
      return null
    }
    const weekNumber = weekInput.week
    const title = asString(weekInput.title)
    const durationMinutes = weekInput.durationMinutes
    const objectives = asStringArray(weekInput.objectives)
    const releaseStatus = weekInput.releaseStatus
    if (typeof weekNumber !== 'number' || !Number.isInteger(weekNumber) || weekNumber < 1) {
      issues.push({ code: 'malformed', message: `weeks[${index}].week must be a positive integer` })
    }
    if (!title) issues.push({ code: 'malformed', message: `weeks[${index}].title is required` })
    if (typeof durationMinutes !== 'number' || durationMinutes <= 0) {
      issues.push({ code: 'malformed', message: `weeks[${index}].durationMinutes must be positive` })
    }
    if (!objectives || objectives.length === 0) {
      issues.push({ code: 'malformed', message: `weeks[${index}].objectives are required` })
    }
    if (!RELEASE_STATUSES.includes(releaseStatus as ReleaseStatus)) {
      issues.push({ code: 'malformed', message: `weeks[${index}].releaseStatus is invalid` })
    }
    if (!Array.isArray(weekInput.segments) || weekInput.segments.length === 0) {
      issues.push({ code: 'malformed', message: `weeks[${index}].segments must be a non-empty array` })
    }

    const segments = Array.isArray(weekInput.segments) ? weekInput.segments : []
    const parsedSegments = segments.map((segmentInput, segmentIndex) => {
      if (!isRecord(segmentInput)) {
        issues.push({
          code: 'malformed',
          message: `weeks[${index}].segments[${segmentIndex}] must be an object`,
        })
        return null
      }
      const id = asString(segmentInput.id)
      const segmentTitle = asString(segmentInput.title)
      const minutes = segmentInput.minutes
      const learnerSummary = asString(segmentInput.learnerSummary)
      if (!id || !segmentTitle || !learnerSummary) {
        issues.push({
          code: 'malformed',
          message: `weeks[${index}].segments[${segmentIndex}] is missing required fields`,
        })
      }
      if (typeof minutes !== 'number' || minutes <= 0) {
        issues.push({
          code: 'malformed',
          message: `weeks[${index}].segments[${segmentIndex}].minutes must be positive`,
        })
      }
      return {
        id: id || '',
        title: segmentTitle || '',
        minutes: typeof minutes === 'number' ? minutes : 0,
        learnerSummary: learnerSummary || '',
      }
    })

    const total = parsedSegments.reduce((sum, segment) => sum + (segment?.minutes || 0), 0)
    if (typeof durationMinutes === 'number' && total !== durationMinutes) {
      issues.push({
        code: 'duration-mismatch',
        message: `weeks[${index}] segments sum to ${total}, declared ${durationMinutes}`,
      })
    }

    if (releaseStatus === 'published' && weekInput.privateNotes && typeof weekInput.privateNotes !== 'string') {
      issues.push({ code: 'malformed', message: `weeks[${index}].privateNotes must be a string` })
    }

    return {
      week: typeof weekNumber === 'number' ? weekNumber : 0,
      title: title || '',
      durationMinutes: typeof durationMinutes === 'number' ? durationMinutes : 0,
      objectives: objectives || [],
      releaseStatus: (RELEASE_STATUSES.includes(releaseStatus as ReleaseStatus)
        ? releaseStatus
        : 'draft') as ReleaseStatus,
      segments: parsedSegments.filter((segment): segment is NonNullable<typeof segment> => Boolean(segment)),
      privateNotes: typeof weekInput.privateNotes === 'string' ? weekInput.privateNotes : undefined,
      sources: asStringArray(weekInput.sources) || undefined,
    }
  })

  if (!Array.isArray(input.resources)) {
    issues.push({ code: 'malformed', message: 'resources must be an array' })
  }

  const resources = Array.isArray(input.resources) ? input.resources : []
  const parsedResources = resources.map((resourceInput, index) => {
    if (!isRecord(resourceInput)) {
      issues.push({ code: 'malformed', message: `resources[${index}] must be an object` })
      return null
    }
    const id = asString(resourceInput.id)
    const title = asString(resourceInput.title)
    const accessibleName = asString(resourceInput.accessibleName)
    const kind = resourceInput.kind
    const audience = resourceInput.audience
    const releaseStatus = resourceInput.releaseStatus
    const version = asString(resourceInput.version)
    const hash = asString(resourceInput.hash)
    const href = resourceInput.href === null ? null : asString(resourceInput.href)

    if (!id || !title || !accessibleName || !version) {
      issues.push({ code: 'malformed', message: `resources[${index}] is missing required fields` })
    }
    if (!KINDS.includes(kind as ResourceKind)) {
      issues.push({ code: 'malformed', message: `resources[${index}].kind is invalid` })
    }
    if (!AUDIENCES.includes(audience as ResourceAudience)) {
      issues.push({ code: 'malformed', message: `resources[${index}].audience is invalid` })
    }
    if (!RELEASE_STATUSES.includes(releaseStatus as ReleaseStatus)) {
      issues.push({ code: 'malformed', message: `resources[${index}].releaseStatus is invalid` })
    }
    if (!isSha256Hex(hash)) {
      issues.push({ code: 'malformed', message: `resources[${index}].hash must be sha256 hex` })
    }
    if (href && !isSafeRelativeAssetPath(href)) {
      issues.push({ code: 'unsafe-path', message: `resources[${index}].href is not a safe relative path` })
    }
    if (releaseStatus === 'published' && audience === 'learner' && kind !== 'pdf' && !href) {
      issues.push({
        code: 'malformed',
        message: `resources[${index}] published learner files need a safe href or an explicit PDF placeholder`,
      })
    }

    return {
      id: id || '',
      title: title || '',
      accessibleName: accessibleName || '',
      kind: (KINDS.includes(kind as ResourceKind) ? kind : 'printable') as ResourceKind,
      audience: (AUDIENCES.includes(audience as ResourceAudience) ? audience : 'instructor') as ResourceAudience,
      releaseStatus: (RELEASE_STATUSES.includes(releaseStatus as ReleaseStatus)
        ? releaseStatus
        : 'draft') as ReleaseStatus,
      version: version || '',
      hash: hash || '',
      href,
    }
  })

  if (issues.length > 0) {
    throw new EduLibraryValidationError(issues)
  }

  return {
    schemaVersion: EDU_LIBRARY_SCHEMA_VERSION,
    tenantSlug: tenantSlug as string,
    tenantName: tenantName as string,
    courseId: courseId as string,
    courseTitle: courseTitle as string,
    courseSummary: courseSummary as string,
    rights: {
      holder: holder as string,
      license: license as string,
      provenance: provenance as string,
    },
    accessible: {
      language: language as string,
      textAlternative: textAlternative as string,
    },
    weeks: parsedWeeks.filter((week): week is NonNullable<typeof week> => Boolean(week)),
    resources: parsedResources.filter((resource): resource is NonNullable<typeof resource> => Boolean(resource)),
    facilitatorGuide:
      isRecord(input.facilitatorGuide) &&
      asString(input.facilitatorGuide.title) &&
      asString(input.facilitatorGuide.body)
        ? {
            title: asString(input.facilitatorGuide.title) as string,
            body: asString(input.facilitatorGuide.body) as string,
          }
        : undefined,
  }
}

export function assertManifestTenant(manifest: EduLibraryManifest, expectedTenant: string): void {
  if (manifest.tenantSlug !== expectedTenant) {
    throw new EduLibraryValidationError([
      {
        code: 'tenant-mismatch',
        message: `Manifest tenant ${manifest.tenantSlug} does not match ${expectedTenant}`,
      },
    ])
  }
}

export function assertPublishedLearnerResource(manifest: EduLibraryManifest, resourceId: string): void {
  const resource = manifest.resources.find((item) => item.id === resourceId)
  if (!resource) {
    throw new EduLibraryValidationError([{ code: 'missing-resource', message: `Unknown resource ${resourceId}` }])
  }
  if (resource.audience !== 'learner') {
    throw new EduLibraryValidationError([
      { code: 'instructor-audience', message: `Resource ${resourceId} is instructor-only` },
    ])
  }
  if (resource.releaseStatus !== 'published') {
    throw new EduLibraryValidationError([
      { code: 'unapproved-content', message: `Resource ${resourceId} is not published` },
    ])
  }
}
