import { PILOT_PREVIEWS, type AtlasProfile, type InterestId } from '@/lib/dcc/community/atlas'

export type PeopleRecommendation = {
  slug: string
  name: string
  summary: string
  interests: InterestId[]
  label: 'editorial-preview'
}

/** Only labeled editorial previews. Never invent matches or expose private CRM identities. */
export function recommendPeople(interests: readonly InterestId[], limit = 3): PeopleRecommendation[] {
  const selected = new Set(interests)
  return PILOT_PREVIEWS
    .filter((profile) => selected.size === 0 || profile.interests.some((interest) => selected.has(interest)))
    .slice(0, limit)
    .map((profile: AtlasProfile) => ({
      slug: profile.slug,
      name: profile.name,
      summary: profile.summary,
      interests: profile.interests,
      label: 'editorial-preview' as const,
    }))
}
