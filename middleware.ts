import { NextResponse } from 'next/server'
import { authMiddleware } from '@clerk/nextjs'
import { isPublicRoute } from '@/lib/auth/public-routes'
import { getDccCanonicalRedirectUrl } from '@/lib/marketing/canonical-request-url'

export default authMiddleware({
  publicRoutes: (req) => isPublicRoute(req.nextUrl.pathname),
  // Bypass Clerk entirely for live-session APIs (public join/facilitate sync).
  ignoredRoutes: ['/api/workshop-live-sessions(.*)'],
  beforeAuth: (req) => {
    const canonicalRedirect = getDccCanonicalRedirectUrl(req.nextUrl)

    if (canonicalRedirect) {
      return Response.redirect(canonicalRedirect, 308)
    }
  },
  afterAuth: (auth, req) => {
    const { pathname } = req.nextUrl
    const { userId } = auth

    if (pathname === '/reports' || pathname.startsWith('/reports/')) {
      const response = NextResponse.next()
      response.headers.set('Cache-Control', 'private, no-store')
      response.headers.set('Referrer-Policy', 'no-referrer')
      response.headers.set('X-Robots-Tag', 'noindex')
      return response
    }

    if (!isPublicRoute(pathname) && !userId) {
      const signIn = new URL('/sign-in', req.url)
      const returnPath = `${pathname}${req.nextUrl.search || ''}`
      signIn.searchParams.set('redirect_url', returnPath)
      return Response.redirect(signIn)
    }
  },
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
