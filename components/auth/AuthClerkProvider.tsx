'use client'

import { ClerkProvider } from '@clerk/nextjs'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  getAuthPresentation,
  resolveAuthPresentationTenant,
} from '@/lib/auth/tenant-auth-presentation'

function localizationFromLocation(pathname: string | null) {
  if (!pathname || typeof window === 'undefined') return undefined
  const isSignIn = pathname === '/sign-in' || pathname.startsWith('/sign-in/')
  const isSignUp = pathname === '/sign-up' || pathname.startsWith('/sign-up/')
  if (!isSignIn && !isSignUp) return undefined

  const params = new URLSearchParams(window.location.search)
  const tenant = resolveAuthPresentationTenant({
    tenantQuery: params.get('tenant'),
    redirectUrl: params.get('redirect_url'),
    hostname: window.location.hostname,
  })
  return getAuthPresentation(tenant, isSignUp ? 'sign-up' : 'sign-in').localization
}

export function AuthClerkProvider({
  allowedRedirectOrigins,
  children,
}: {
  allowedRedirectOrigins: string[]
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [search, setSearch] = useState('')

  useEffect(() => {
    setSearch(window.location.search)
  }, [pathname])

  const localization = useMemo(
    () => localizationFromLocation(pathname),
    [pathname, search],
  )

  return (
    <ClerkProvider allowedRedirectOrigins={allowedRedirectOrigins} localization={localization}>
      {children}
    </ClerkProvider>
  )
}
