import { NextResponse } from 'next/server'
import { clerkMiddleware } from '@clerk/nextjs/server'
import { isPublicRoute } from '@/lib/auth/public-routes'

export default clerkMiddleware(async (auth, req) => {
  const { pathname } = req.nextUrl
  if (pathname.startsWith('/api/workshop-live-sessions')) return
  if (pathname === '/reports' || pathname.startsWith('/reports/')) {
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'private, no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
    response.headers.set('X-Robots-Tag', 'noindex')
    return response
  }
  if (isPublicRoute(pathname)) return
  const { userId } = await auth()
  if (!userId) {
    if (pathname.startsWith('/api/') || pathname.startsWith('/trpc/')) {
      return NextResponse.json({ error: 'Sign in required' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } })
    }
    const signIn = new URL('/sign-in', req.url)
    signIn.searchParams.set('redirect_url', pathname + (req.nextUrl.search || ''))
    return NextResponse.redirect(signIn)
  }
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
