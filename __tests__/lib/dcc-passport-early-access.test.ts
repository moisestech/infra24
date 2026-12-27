import {
  emptyPassport,
  httpsUrl,
  parsePassportRecord,
  progressiveMilestones,
  writePassport,
} from '@/lib/dcc/passport/early-access'
import { sanitizePassportProperties } from '@/lib/dcc/passport/analytics'
import { passportFeedbackSchema } from '@/lib/dcc/passport/feedback'
import { recommendPeople } from '@/lib/dcc/passport/recommendations'
import { PASSPORT_RESOURCES, recommendResources } from '@/lib/dcc/passport/resources'
import { PA05_COHORT } from '@/lib/dcc/passport/seed-manifest'
import { isPublicRoute } from '@/lib/auth/public-routes'

describe('DCC Passport early access', () => {
  it('keeps the welcome journey public and the feedback API signed-in', () => {
    expect(isPublicRoute('/passport')).toBe(true)
    expect(isPublicRoute('/passport/home')).toBe(true)
    expect(isPublicRoute('/passport/feedback')).toBe(true)
    expect(isPublicRoute('/api/dcc/passport/feedback')).toBe(false)
    expect(isPublicRoute('/api/dcc/passport')).toBe(false)
    expect(isPublicRoute('/api/dcc/passport/members')).toBe(false)
    expect(isPublicRoute('/api/dcc/passport/public')).toBe(true)
    expect(isPublicRoute('/api/dcc/passport/steward')).toBe(false)
  })

  it('rejects another owner and keeps publication private without consent', () => {
    const record = emptyPassport('user_a')
    record.visibility = 'public'
    record.publicationConsent = false
    const store = new Map<string, string>()
    writePassport(record, { setItem: (key, value) => { store.set(key, value) } })
    const raw = store.get('dcc-passport-early-access-v1:user_a') ?? null
    expect(parsePassportRecord(raw, 'user_b')).toBeNull()
    expect(parsePassportRecord(raw, 'user_a')?.visibility).toBe('private')
    expect(parsePassportRecord(raw, 'user_a')?.publicationConsent).toBe(false)
  })

  it('recommends three catalog resources and only editorial people', () => {
    expect(PASSPORT_RESOURCES).toHaveLength(36)
    expect(recommendResources(['making'], 3)).toHaveLength(3)
    expect(recommendResources(['making'], 3).every((resource) => resource.interests.includes('making') || resource.interests.includes('exploring'))).toBe(true)
    const people = recommendPeople(['making'], 3)
    expect(people.every((person) => person.label === 'editorial-preview')).toBe(true)
    expect(people.some((person) => person.slug === 'angelo-caruso')).toBe(true)
  })

  it('strips private analytics properties and validates feedback', () => {
    expect(sanitizePassportProperties({
      help_mode: 'tour',
      email: 'hidden@example.com',
      biography: 'private',
      feedback: 'do not send',
    })).toEqual({ help_mode: 'tour' })
    expect(passportFeedbackSchema.safeParse({ ease: 'easy', relevance: 'relevant' }).success).toBe(true)
    expect(passportFeedbackSchema.safeParse({ ease: 'easy' }).success).toBe(false)
    expect(httpsUrl('http://example.com')).toBe('')
    expect(httpsUrl('https://example.com')).toBe('https://example.com/')
  })

  it('keeps unresolved cohort identities unresolved and milestones dismissible', () => {
    expect(PA05_COHORT).toHaveLength(10)
    expect(PA05_COHORT.filter((person) => person.identityStatus === 'unresolved')).toEqual([])
    expect(PA05_COHORT.map((person) => person.id)).toEqual([
      'fabiola-larios',
      'angelo-caruso',
      'dimitry-chamy',
      'adriennerose-gionta',
      'valentina-echeverry',
      'katie-burge',
      'josh-eisenberg',
      'alian-rives',
      'augusto-esquivel',
      'elise-lopez',
    ])
    expect(PA05_COHORT.some((person) => person.id === 'adrian-roche' || person.id === 'batche')).toBe(false)
    expect(PA05_COHORT.every((person) => person.memberDeclaredInterests.length === 0)).toBe(true)
    expect(PA05_COHORT.find((person) => person.id === 'alian-rives')?.resourceIds).toEqual(['sfpc', 'rhizome-artbase', 'eai-collection'])
    expect(PA05_COHORT.find((person) => person.id === 'josh-eisenberg')?.researchDerivedInterests).toEqual(['image-sound', 'interactive'])
    expect(PA05_COHORT.find((person) => person.id === 'valentina-echeverry')?.researchDerivedInterests).toEqual(['making', 'interactive'])
    expect(PA05_COHORT.find((person) => person.id === 'adriennerose-gionta')?.researchDerivedInterests).toEqual(['interactive', 'culture'])
    const record = emptyPassport('user_a')
    expect(progressiveMilestones(record).map((item) => item.id)).toEqual(['website', 'project', 'offer', 'need'])
    record.dismissedMilestones = ['website']
    expect(progressiveMilestones(record).map((item) => item.id)).toEqual(['project', 'offer', 'need'])
  })
})
