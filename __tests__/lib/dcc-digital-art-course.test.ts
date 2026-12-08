import { digitalArtCourse } from '@/lib/dcc/education/digital-art-course'
import { isPublicRoute } from '@/lib/auth/public-routes'

describe('digital art course preview', () => {
  it('has 19 ordered unique weeks and explicit draft states', () => {
    expect(digitalArtCourse.map(x => x.week)).toEqual(Array.from({length:19}, (_, i) => i + 1))
    expect(new Set(digitalArtCourse.map(x => x.slug)).size).toBe(19)
    expect(digitalArtCourse.filter(x => x.status === 'source-linked-draft')).toHaveLength(4)
    for (const lesson of digitalArtCourse) {
      expect(lesson.assignment.length).toBeGreaterThan(0)
      if (lesson.status === 'source-linked-draft') expect(lesson.sources.length).toBeGreaterThan(0)
      else expect(lesson.sources).toHaveLength(0)
    }
  })
  it('uses the existing public workshop prefix', () => {
    expect(isPublicRoute('/workshop/the-future-has-a-history')).toBe(true)
  })
})
