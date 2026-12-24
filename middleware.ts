import { NextResponse } from 'next/server'
import { clerkMiddleware } from '@clerk/nextjs/server'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { mutableRedirect, withPrivateReportHeaders } from '@/lib/http/mutable-redirect'
import { getDccCanonicalRedirectUrl } from '@/lib/marketing/canonical-request-url'

function isWorkshopLiveSessionRoute(pathname: string): boolean {
  return pathname === '/api/workshop-live-sessions' || pathname.startsWith('/api/workshop-live-sessions/')
}

export default clerkMiddleware(async (auth, req) => {
  const canonicalRedirect = getDccCanonicalRedirectUrl(req.nextUrl)

  if (canonicalRedirect) {
    return mutableRedirect(canonicalRedirect, 308)
  }

  const { pathname } = req.nextUrl

  // Clerk 4 ignored these live-session APIs. They stay public join/facilitate sync.
  if (isWorkshopLiveSessionRoute(pathname)) {
    return NextResponse.next()
  }

  if (pathname === '/reports' || pathname.startsWith('/reports/')) {
    return withPrivateReportHeaders(NextResponse.next())
  }

  const { userId } = await auth()
  if (!isPublicRoute(pathname) && !userId) {
    const signIn = new URL('/sign-in', req.url)
    const returnPath = `${pathname}${req.nextUrl.search || ''}`
    signIn.searchParams.set('redirect_url', returnPath)
    return mutableRedirect(signIn)
  }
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
