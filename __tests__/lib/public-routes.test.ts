import { isPublicRoute } from '@/lib/auth/public-routes'

describe('isPublicRoute', () => {
  it('keeps DCC artist pages public without sign-in', () => {
    expect(isPublicRoute('/artists')).toBe(true)
    expect(isPublicRoute('/artists/')).toBe(true)
    expect(isPublicRoute('/artists/moises-sanabria')).toBe(true)
    expect(isPublicRoute('/for-artists')).toBe(true)
  })

  it('keeps DCC workshop catalog pages public without sign-in', () => {
    expect(isPublicRoute('/workshops')).toBe(true)
    expect(isPublicRoute('/workshops/')).toBe(true)
    expect(isPublicRoute('/workshops/ip-age-of-ai')).toBe(true)
    expect(isPublicRoute('/workshop/saturday-lab')).toBe(true)
    expect(isPublicRoute('/workshop/resin-printing')).toBe(true)
    expect(isPublicRoute('/workshop/3d-printing-for-artists')).toBe(true)
    expect(isPublicRoute('/workshop/ai-3d-physical-object')).toBe(true)
    expect(isPublicRoute('/workshop/3d-school')).toBe(true)
    expect(isPublicRoute('/workshop/3d-school/blender-for-artists')).toBe(true)
  })

  it('keeps DCC fabricate pages public, including the /fabrication alias', () => {
    expect(isPublicRoute('/fabricate')).toBe(true)
    expect(isPublicRoute('/fabricate/pricing')).toBe(true)
    expect(isPublicRoute('/fabricate/quote')).toBe(true)
    expect(isPublicRoute('/fabricate/start')).toBe(true)
    expect(isPublicRoute('/fabricate/services/fabricate-my-file')).toBe(true)
    expect(isPublicRoute('/fabricate/proposals/heather-deitch')).toBe(true)
    expect(isPublicRoute('/api/dcc/fabricate/proposals/unlock')).toBe(true)
    expect(isPublicRoute('/api/dcc/fabricate/start')).toBe(true)
    expect(isPublicRoute('/api/dcc/fabricate/media/heather-deitch/hero.png')).toBe(true)
    expect(isPublicRoute('/fabricate/finishes')).toBe(true)
    expect(isPublicRoute('/fabricate/projects')).toBe(true)
    expect(isPublicRoute('/fabricate/estimate')).toBe(true)
    expect(isPublicRoute('/fabricate/field-lab')).toBe(true)
    expect(isPublicRoute('/backoffice')).toBe(true)
    expect(isPublicRoute('/fabricators')).toBe(true)
    expect(isPublicRoute('/fabricators/example')).toBe(true)
    expect(isPublicRoute('/portal/fabricator')).toBe(false)
    expect(isPublicRoute('/portal/projects/JOB')).toBe(false)
    expect(isPublicRoute('/fabrication')).toBe(true)
    expect(isPublicRoute('/fabrication/pricing')).toBe(true)
    expect(isPublicRoute('/make')).toBe(true)
  })

  it('keeps other DCC culture marketing pages public without sign-in', () => {
    expect(isPublicRoute('/programs')).toBe(true)
    expect(isPublicRoute('/programs/art-fairs/clandestine-art-fair-2026')).toBe(true)
    expect(isPublicRoute('/journal')).toBe(true)
    expect(isPublicRoute('/journal/conversations')).toBe(true)
    expect(isPublicRoute('/newsletter')).toBe(true)
    expect(isPublicRoute('/now')).toBe(true)
    expect(isPublicRoute('/institutions')).toBe(true)
    expect(isPublicRoute('/artist-infrastructure')).toBe(true)
  })
  it('still requires sign-in for tenant workshop admin surfaces', () => {
    expect(isPublicRoute('/o/oolite/workshops')).toBe(false)
    expect(isPublicRoute('/o/oolite/workshop/ip-age-of-ai')).toBe(false)
  })

  it('requires sign-in for institutional operations before the public tenant prefix', () => {
    expect(isPublicRoute('/o/dminti/operations')).toBe(false)
    expect(isPublicRoute('/o/dminti/operations/schedule')).toBe(false)
    expect(isPublicRoute('/api/organizations/dminti/operations')).toBe(false)
    expect(isPublicRoute('/o/dminti')).toBe(true)
    expect(isPublicRoute('/api/organizations/by-slug/dminti')).toBe(true)
  })
})
