/** @jest-environment node */
import { NextRequest } from 'next/server'
import { GET as denyPathToken, POST as denyPathTokenPost } from '@/app/reports/access/[token]/route'
import { POST as exchangeReportToken, GET as denyExchangeGet } from '@/app/reports/access/exchange/route'
import { GET as exportReportCsv } from '@/app/reports/view/export/route'
import { openReportGrant, loadClientReport } from '@/lib/ops/report-session.mjs'
import { issuedReportAccessPath, exchangeFragmentInBrowser } from '@/lib/ops/report-fragment-exchange.mjs'
import { resetReportFailures } from '@/lib/ops/report-access.mjs'
import { grantMatchesTenant, presentReport } from '@/lib/ops/client-report.mjs'

jest.mock('@/lib/ops/report-session.mjs', () => ({
  openReportGrant: jest.fn(),
  loadClientReport: jest.fn(),
}))

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({
    get: (name: string) => (name === 'ops_report' ? { value: '11111111-1111-4111-8111-111111111111' } : undefined),
  })),
}))

const openGrant = openReportGrant as jest.Mock
const loadReport = loadClientReport as jest.Mock
const syntheticToken = 'synthetic-report-token-not-real'
const grantId = '11111111-1111-4111-8111-111111111111'

function exchangeRequest(body: unknown, origin = 'https://example.test') {
  return new NextRequest('https://example.test/reports/access/exchange', {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
}

describe('client report token exchange', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    resetReportFailures()
  })

  it('issues a fragment path so the raw token never enters the server request path', () => {
    const issued = issuedReportAccessPath(syntheticToken)
    expect(issued).toBe(`/reports/access#${syntheticToken}`)
    expect(issued.split('#')[0]).toBe('/reports/access')
    expect(issued.split('#')[0]).not.toContain(syntheticToken)
  })

  it('exchanges a synthetic fragment token through POST and isolates the cookie', async () => {
    openGrant.mockResolvedValue({
      decision: 'ok',
      grant: { id: grantId, expiresAt: '2026-12-31T23:00:00Z' },
    })
    const response = await exchangeReportToken(exchangeRequest({ token: syntheticToken }))
    expect(response.status).toBe(204)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(response.headers.get('location')).toBeNull()
    const cookie = response.cookies.get('ops_report')
    expect(cookie?.value).toBe(grantId)
    expect(cookie?.httpOnly).toBe(true)
    expect(cookie?.path).toBe('/reports')
    expect(cookie?.sameSite).toBe('lax')
    expect(openGrant).toHaveBeenCalledWith(syntheticToken)
    expect(JSON.stringify([...response.headers.entries()])).not.toContain(syntheticToken)
  })

  it.each(['expired', 'revoked', 'missing'])('denies a %s synthetic grant and clears the cookie', async (decision) => {
    openGrant.mockResolvedValue({ decision, grant: null })
    const response = await exchangeReportToken(exchangeRequest({ token: syntheticToken }))
    expect(response.status).toBe(403)
    expect(response.cookies.get('ops_report')?.value).toBe('')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  })

  it('fails closed when a raw token is placed in the old path or query', async () => {
    const pathResponse = await denyPathToken(
      new NextRequest(`https://example.test/reports/access/${syntheticToken}`),
      { params: Promise.resolve({ token: syntheticToken }) },
    )
    expect(pathResponse.status).toBe(404)
    expect(pathResponse.cookies.get('ops_report')?.value).toBe('')
    expect(openGrant).not.toHaveBeenCalled()

    const pathPost = await denyPathTokenPost(
      new NextRequest(`https://example.test/reports/access/${syntheticToken}`, { method: 'POST' }),
      { params: Promise.resolve({ token: syntheticToken }) },
    )
    expect(pathPost.status).toBe(404)
    expect(openGrant).not.toHaveBeenCalled()

    const queryResponse = await denyExchangeGet()
    expect(queryResponse.status).toBe(404)
    expect(openGrant).not.toHaveBeenCalled()

    const queryPost = await exchangeReportToken(
      new NextRequest(`https://example.test/reports/access/exchange?token=${syntheticToken}`, {
        method: 'POST',
        headers: {
          origin: 'https://example.test',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ token: syntheticToken }),
      }),
    )
    expect(queryPost.status).toBe(404)
    expect(openGrant).not.toHaveBeenCalled()
  })

  it('rejects a cross-origin POST and a missing origin', async () => {
    const cross = await exchangeReportToken(exchangeRequest({ token: syntheticToken }, 'https://evil.test'))
    expect(cross.status).toBe(403)
    expect(openGrant).not.toHaveBeenCalled()

    const missing = new NextRequest('https://example.test/reports/access/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: syntheticToken }),
    })
    const missingResponse = await exchangeReportToken(missing)
    expect(missingResponse.status).toBe(403)
    expect(openGrant).not.toHaveBeenCalled()
  })

  it('does not export CSV without a valid grant cookie', async () => {
    loadReport.mockResolvedValue({ decision: 'missing', report: null })
    const response = await exportReportCsv()
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await response.text()).toBe('')
  })

  it('keeps the report cookie scoped to /reports so other paths stay isolated', async () => {
    openGrant.mockResolvedValue({
      decision: 'ok',
      grant: { id: grantId, expiresAt: '2026-12-31T23:00:00Z' },
    })
    const response = await exchangeReportToken(exchangeRequest({ token: syntheticToken }))
    expect(response.cookies.get('ops_report')?.path).toBe('/reports')
    expect(response.cookies.get('ops_report')?.path).not.toBe('/')
  })

  it('denies a grant that does not match the requested tenant', () => {
    const grant = { orgId: '11111111-1111-4111-8111-111111111111' }
    expect(grantMatchesTenant(grant, grant.orgId)).toBe(true)
    expect(grantMatchesTenant(grant, '22222222-2222-4222-8222-222222222222')).toBe(false)
    const otherTenant = presentReport(
      { startsOn: '2026-12-01', endsOn: '2026-12-31', sessions: [{ displayName: 'Other tenant' }] },
      { startsOn: '2026-11-01', endsOn: '2026-11-30', includeHours: false },
    )
    expect(otherTenant?.sessions).toHaveLength(0)
  })

  it('strips the fragment from history before navigation and never puts the token in the POST URL', async () => {
    const history: string[] = []
    const posts: Array<{ url: string; token: string }> = []
    const result = await exchangeFragmentInBrowser({
      hash: `#${syntheticToken}`,
      replaceState: (path: string) => {
        history.push(path)
      },
      postToken: async (token: string) => {
        posts.push({ url: '/reports/access/exchange', token })
      },
      assign: (path: string) => {
        history.push(path)
      },
    })
    expect(result.exchanged).toBe(true)
    expect(history[0]).toBe('/reports/access')
    expect(history.join('')).not.toContain(syntheticToken)
    expect(posts).toEqual([{ url: '/reports/access/exchange', token: syntheticToken }])
    expect(posts[0].url).not.toContain(syntheticToken)
  })
})
