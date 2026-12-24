import { NextResponse } from 'next/server'

/**
 * Clerk middleware mutates response headers after beforeAuth/afterAuth.
 * Response.redirect() returns immutable headers on the Edge runtime, which
 * throws TypeError: immutable and becomes MIDDLEWARE_INVOCATION_FAILED.
 */
export function mutableRedirect(url: string | URL, status = 307): NextResponse {
  const location = typeof url === 'string' ? url : url.toString()
  const headers = new Headers()
  headers.set('Location', location)
  return new NextResponse(null, { status, headers })
}

export function withPrivateReportHeaders(response: NextResponse): NextResponse {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'private, no-store')
  headers.set('Referrer-Policy', 'no-referrer')
  headers.set('X-Robots-Tag', 'noindex')
  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}
