import { NextResponse } from 'next/server'
import { clerkMiddleware } from '@clerk/nextjs/server'
import { cleanedAuthPageSearch } from '@/lib/auth/auth-redirect'
import { getClerkAuthorizedParties } from '@/lib/auth/clerk-authorized-parties'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { mutableRedirect, withPrivateReportHeaders } from '@/lib/http/mutable-redirect'
import { getDccCanonicalRedirectUrl } from '@/lib/marketing/canonical-request-url'
import { decideTenantHostRequest } from '@/lib/tenant-host'

function isWorkshopLiveSessionRoute(pathname: string): boolean {
  return pathname === '/api/workshop-live-sessions' || pathname.startsWith('/api/workshop-live-sessions/')
}

function tenantHostNotFound(): NextResponse {
  return new NextResponse('Not Found', {
    status: 404,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

export default clerkMiddleware(async (auth, req) => {
  const canonicalRedirect = getDccCanonicalRedirectUrl(req.nextUrl)

  if (canonicalRedirect) {
    return mutableRedirect(canonicalRedirect, 308)
  }

  const hostname = (req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.hostname)
    .split(',')[0]
    .trim()
  const tenantDecision = decideTenantHostRequest(hostname, req.nextUrl.pathname)

  if (tenantDecision.type === 'notFound') {
    return tenantHostNotFound()
  }

  const pathname = tenantDecision.type === 'rewrite' ? tenantDecision.pathname : req.nextUrl.pathname
  const rewriteUrl = tenantDecision.type === 'rewrite' ? req.nextUrl.clone() : null
  if (rewriteUrl && tenantDecision.type === 'rewrite') {
    rewriteUrl.pathname = tenantDecision.pathname
  }

  // Clerk 4 ignored these live-session APIs. They stay public join/facilitate sync.
  if (isWorkshopLiveSessionRoute(req.nextUrl.pathname) || isWorkshopLiveSessionRoute(pathname)) {
    return rewriteUrl ? NextResponse.rewrite(rewriteUrl) : NextResponse.next()
  }

  if (pathname === '/reports' || pathname.startsWith('/reports/')) {
    return withPrivateReportHeaders(rewriteUrl ? NextResponse.rewrite(rewriteUrl) : NextResponse.next())
  }

  const { userId } = await auth()
  if (!isPublicRoute(pathname) && !userId) {
    const signIn = new URL('/sign-in', req.url)
    const returnPath = `${req.nextUrl.pathname}${req.nextUrl.search || ''}`
    signIn.searchParams.set('redirect_url', returnPath)
    return mutableRedirect(signIn)
  }

  const authMode = pathname === '/sign-in' || pathname.startsWith('/sign-in/')
    ? 'sign-in'
    : pathname === '/sign-up' || pathname.startsWith('/sign-up/')
      ? 'sign-up'
      : null
  if (authMode) {
    const cleaned = cleanedAuthPageSearch({
      mode: authMode,
      searchParams: req.nextUrl.searchParams,
      hostname,
    })
    if (cleaned) {
      const nextUrl = req.nextUrl.clone()
      nextUrl.search = cleaned.toString()
      return mutableRedirect(nextUrl)
    }
  }

  if (rewriteUrl) {
    return NextResponse.rewrite(rewriteUrl)
  }
}, {
  authorizedParties: getClerkAuthorizedParties(),
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
    // Always run for Clerk-specific frontend API routes
    '/__clerk/(.*)',
  ],
}
