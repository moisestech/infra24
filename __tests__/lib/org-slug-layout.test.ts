/** @jest-environment node */
import OrganizationSlugLayout from '@/app/o/[slug]/layout'

const notFound = jest.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
const maybeSingle = jest.fn()

jest.mock('next/navigation', () => ({
  notFound: () => notFound(),
}))

jest.mock('@/lib/supabase/server', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle,
        }),
      }),
    }),
  }),
}))

describe('OrganizationSlugLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('404s reserved or invalid slugs before any database lookup', async () => {
    await expect(
      OrganizationSlugLayout({
        children: 'ok',
        params: Promise.resolve({ slug: 'mail' }),
      })
    ).rejects.toThrow('NEXT_NOT_FOUND')
    expect(maybeSingle).not.toHaveBeenCalled()
  })

  it('404s unknown or inactive organizations', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    await expect(
      OrganizationSlugLayout({
        children: 'ok',
        params: Promise.resolve({ slug: 'unknown-org' }),
      })
    ).rejects.toThrow('NEXT_NOT_FOUND')

    maybeSingle.mockResolvedValueOnce({ data: { slug: 'dminti', is_active: false }, error: null })
    await expect(
      OrganizationSlugLayout({
        children: 'ok',
        params: Promise.resolve({ slug: 'dminti' }),
      })
    ).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('renders an active organization slug from the database', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { slug: 'dminti', is_active: true }, error: null })
    await expect(
      OrganizationSlugLayout({
        children: 'ok',
        params: Promise.resolve({ slug: 'dminti' }),
      })
    ).resolves.toBe('ok')
  })
})
