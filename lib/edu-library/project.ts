import { assertManifestTenant } from '@/lib/edu-library/validate'
import {
  EduLibraryManifest,
  EduLibraryValidationError,
  LearnerCourseProjection,
  LearnerResource,
} from '@/lib/edu-library/types'

export function projectLearnerCourse(
  manifest: EduLibraryManifest,
  expectedTenant: string
): LearnerCourseProjection {
  assertManifestTenant(manifest, expectedTenant)

  const publishedWeeks = manifest.weeks.filter((week) => week.releaseStatus === 'published')
  if (publishedWeeks.length !== 1) {
    throw new EduLibraryValidationError([
      {
        code: 'unapproved-content',
        message: 'Learner projection requires exactly one published week for this preview',
      },
    ])
  }

  const publishedWeek = publishedWeeks[0]
  const resources: LearnerResource[] = manifest.resources
    .filter((resource) => resource.audience === 'learner' && resource.releaseStatus === 'published')
    .map((resource) => ({
      id: resource.id,
      title: resource.title,
      accessibleName: resource.accessibleName,
      kind: resource.kind,
      audience: 'learner',
      releaseStatus: 'published',
      version: resource.version,
      hash: resource.hash,
      href: resource.href,
      availability: resource.href ? 'available' : 'placeholder',
    }))

  return {
    schemaVersion: manifest.schemaVersion,
    tenantSlug: manifest.tenantSlug,
    tenantName: manifest.tenantName,
    courseId: manifest.courseId,
    courseTitle: manifest.courseTitle,
    courseSummary: manifest.courseSummary,
    rights: manifest.rights,
    accessible: manifest.accessible,
    weeks: manifest.weeks.map((week) => {
      const available = week.releaseStatus === 'published'
      return {
        week: week.week,
        available,
        title: available ? week.title : null,
        durationMinutes: available ? week.durationMinutes : null,
      }
    }),
    publishedWeek: {
      week: publishedWeek.week,
      title: publishedWeek.title,
      durationMinutes: publishedWeek.durationMinutes,
      objectives: publishedWeek.objectives,
      segments: publishedWeek.segments.map((segment) => ({
        id: segment.id,
        title: segment.title,
        minutes: segment.minutes,
        learnerSummary: segment.learnerSummary,
      })),
    },
    resources,
  }
}

export function learnerProjectionJson(projection: LearnerCourseProjection): string {
  return JSON.stringify(projection)
}
