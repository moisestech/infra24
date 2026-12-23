export const REPORT_COOKIE = 'ops_report'

export function reportCookieOptions(expires) {
  return {
    name: REPORT_COOKIE,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/reports',
    expires,
  }
}

export function applyPrivateReportHeaders(response) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

export function clearReportCookie(response) {
  response.cookies.set({
    ...reportCookieOptions(new Date(0)),
    value: '',
  })
  return response
}
