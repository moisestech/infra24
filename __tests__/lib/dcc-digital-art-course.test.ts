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

import { digitalArtStudioPlan } from '@/lib/dcc/education/digital-art-studio-plan'

describe('digital art studio plan', () => {
  it('matches the course index and has complete public fields', () => {
    expect(digitalArtStudioPlan.map(p => [p.week, p.slug, p.title])).toEqual(digitalArtCourse.map(p => [p.week, p.slug, p.title]))
    for (const plan of digitalArtStudioPlan) {
      expect(Object.keys(plan).sort()).toEqual(['week','slug','title','objective','question','classA','classB','assignment','evidence','alternative'].sort())
      expect([plan.objective, plan.question, plan.classA, plan.classB, plan.assignment, plan.evidence, plan.alternative].every(value => value.trim().length > 0)).toBe(true)
    }
    expect(digitalArtStudioPlan.filter(p => /^P0[1-5] —/.test(p.assignment)).map(p => p.week)).toEqual([4,8,12,16,19])
  })
})
