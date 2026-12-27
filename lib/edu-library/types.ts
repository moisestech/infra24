export const EDU_LIBRARY_SCHEMA_VERSION = 'edu-library.v1' as const

export const EDU_LIBRARY_TENANT_SLUGS = ['harbor-lab', 'cedar-annex'] as const

export type EduLibraryTenantSlug = (typeof EDU_LIBRARY_TENANT_SLUGS)[number]

export type ReleaseStatus = 'published' | 'draft' | 'restricted' | 'unavailable'

export type ResourceAudience = 'learner' | 'instructor'

export type ResourceKind = 'printable' | 'pdf' | 'slides' | 'worksheet' | 'guide'

export interface EduLibraryRights {
  holder: string
  license: string
  provenance: string
}

export interface EduLibraryAccessibleMeta {
  language: string
  textAlternative: string
}

export interface EduLibrarySegment {
  id: string
  title: string
  minutes: number
  learnerSummary: string
}

export interface EduLibraryResource {
  id: string
  title: string
  accessibleName: string
  kind: ResourceKind
  audience: ResourceAudience
  releaseStatus: ReleaseStatus
  version: string
  hash: string
  href: string | null
}

export interface EduLibraryWeek {
  week: number
  title: string
  durationMinutes: number
  objectives: string[]
  releaseStatus: ReleaseStatus
  segments: EduLibrarySegment[]
  privateNotes?: string
  sources?: string[]
}

export interface EduLibraryManifest {
  schemaVersion: typeof EDU_LIBRARY_SCHEMA_VERSION
  tenantSlug: string
  tenantName: string
  courseId: string
  courseTitle: string
  courseSummary: string
  rights: EduLibraryRights
  accessible: EduLibraryAccessibleMeta
  weeks: EduLibraryWeek[]
  resources: EduLibraryResource[]
  facilitatorGuide?: {
    title: string
    body: string
  }
}

export interface LearnerResource {
  id: string
  title: string
  accessibleName: string
  kind: ResourceKind
  audience: 'learner'
  releaseStatus: 'published'
  version: string
  hash: string
  href: string | null
  availability: 'available' | 'placeholder'
}

export interface LearnerWeekSummary {
  week: number
  available: boolean
  title: string | null
  durationMinutes: number | null
}

export interface LearnerWeekDetail {
  week: number
  title: string
  durationMinutes: number
  objectives: string[]
  segments: EduLibrarySegment[]
}

export interface LearnerCourseProjection {
  schemaVersion: typeof EDU_LIBRARY_SCHEMA_VERSION
  tenantSlug: string
  tenantName: string
  courseId: string
  courseTitle: string
  courseSummary: string
  rights: EduLibraryRights
  accessible: EduLibraryAccessibleMeta
  weeks: LearnerWeekSummary[]
  publishedWeek: LearnerWeekDetail | null
  resources: LearnerResource[]
}

export interface EduLibraryIssue {
  code: string
  message: string
}

export class EduLibraryValidationError extends Error {
  readonly issues: EduLibraryIssue[]

  constructor(issues: EduLibraryIssue[]) {
    super(issues.map((issue) => `${issue.code}: ${issue.message}`).join('; '))
    this.name = 'EduLibraryValidationError'
    this.issues = issues
  }
}
