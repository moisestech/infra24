import { isPublicRoute } from '@/lib/auth/public-routes'
import sitemap from '@/app/sitemap'
import {
  OPPORTUNITY_ENTRIES,
  getIndexableOpportunityPaths,
} from '@/lib/marketing/opportunities-index'
import { resolveSuggestedQuestionHandoff } from '@/lib/memory-agent/suggested-question-handoff'
import { applyShowcaseExhibitionResponse } from '@/lib/memory-agent/apply-showcase-exhibition-response'
import { dccInstitutionalMemorySuggestedQuestions } from '@/lib/dcc/dcc-institutional-memory-chips'
import { readFileSync } from 'fs'
import { join } from 'path'
import nextConfig from '../../next.config.js'

describe('withdrawn Edge Zones public surfaces', () => {
  it('keeps the withdrawn paths reachable so they can return 404 without a sign-in wall', () => {
    expect(isPublicRoute('/edgezones')).toBe(true)
    expect(isPublicRoute('/edgezones/qr')).toBe(true)
    expect(isPublicRoute('/o/edgezones/map')).toBe(true)
  })

  it('does not advertise withdrawn Edge Zones paths in the sitemap or opportunities index', () => {
    const urls = sitemap().map((entry) => entry.url)
    expect(urls.some((url) => url.includes('/edgezones'))).toBe(false)
    expect(getIndexableOpportunityPaths()).not.toContain('/edgezones')
  })

  it('removes the Touching Grass opportunities card and DCC partnership claim', () => {
    expect(OPPORTUNITY_ENTRIES.some((entry) => entry.id === 'touching_grass')).toBe(false)
    expect(
      OPPORTUNITY_ENTRIES.some((entry) =>
        /DCC Miami|Edge Zones|Touching Grass/i.test(`${entry.title} ${entry.description} ${entry.href}`)
      )
    ).toBe(false)
    const opportunitiesPage = readFileSync(
      join(process.cwd(), 'app/(marketing)/opportunities/page.tsx'),
      'utf8'
    )
    expect(opportunitiesPage).not.toMatch(/Touching Grass|DCC partnership|Edge Zones/i)
  })

  it('does not hand off Touching Grass as a DCC-supported exhibition', () => {
    const lines = resolveSuggestedQuestionHandoff(
      'dcc',
      'Tell me about the Touching Grass exhibition.'
    )
    expect(lines.prefaceLine).not.toMatch(/supported by DCC Miami/i)
    expect(dccInstitutionalMemorySuggestedQuestions()).not.toContain(
      'Tell me about the Touching Grass exhibition.'
    )
    const result = applyShowcaseExhibitionResponse({
      orgSlug: 'dcc',
      question: 'Tell me about the Touching Grass exhibition.',
      result: {
        answer: 'placeholder',
        artists: [],
        followUps: [],
        dataGaps: ['should clear'],
      },
    })
    expect(result.answer).toBe('placeholder')
  })

  it('does not redirect former Edge Zones partnership pathways', async () => {
    const redirects = await nextConfig.redirects()
    const sources = redirects.map((entry: { source: string }) => entry.source)
    expect(sources).not.toContain('/edgezones/support')
    expect(sources).not.toContain('/edgezones/artists')
    expect(sources).not.toContain('/edgezones/programs')
    expect(sources).not.toContain('/edgezones/archive')
  })
})
