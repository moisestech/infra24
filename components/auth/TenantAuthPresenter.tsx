'use client'

import { SignIn, SignUp } from '@clerk/nextjs'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { useTheme } from '@/contexts/ThemeContext'
import { resolveAuthRedirect } from '@/lib/auth/auth-redirect'
import {
  getAuthAppearance,
  getAuthPresentation,
} from '@/lib/auth/tenant-auth-presentation'
import '@/app/(marketing)/dcc-network-theme.css'

export function TenantAuthPresenter({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const searchParams = useSearchParams()
  const { resolvedTheme } = useTheme()
  const hostname = typeof window === 'undefined' ? null : window.location.hostname
  const redirect = resolveAuthRedirect({
    mode,
    tenantQuery: searchParams.get('tenant'),
    redirectUrl: searchParams.get('redirect_url'),
    hostname,
  })
  const tenant = redirect.tenant
  const presentation = useMemo(() => getAuthPresentation(tenant, mode), [tenant, mode])
  const appearance = useMemo(
    () => getAuthAppearance(tenant, resolvedTheme, redirect.logoUrl),
    [tenant, resolvedTheme, redirect.logoUrl],
  )

  const shellClass =
    tenant === 'dcc'
      ? 'dcc-network-theme min-h-screen bg-[var(--dn-bg)] text-[color:var(--dn-ink)]'
      : tenant === 'lab'
        ? resolvedTheme === 'dark'
          ? 'min-h-screen bg-slate-950 text-slate-100'
          : 'min-h-screen bg-slate-50 text-slate-900'
        : resolvedTheme === 'dark'
          ? 'relative min-h-screen overflow-hidden bg-black text-white'
          : 'relative min-h-screen overflow-hidden bg-gray-50 text-gray-900'

  return (
    <div
      className={shellClass}
      data-auth-tenant={tenant}
      data-auth-membership="none"
      data-auth-redirect={redirect.redirectUrl}
      data-auth-fail-closed={redirect.failClosed ? 'true' : 'false'}
    >
      {tenant === 'smart-sign' && resolvedTheme === 'dark' ? (
        <>
          <div className="fixed inset-0 bg-gradient-to-br from-gray-900 via-black to-gray-900" />
          <div className="fixed inset-0 opacity-10">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.1'%3E%3Ccircle cx='30' cy='30' r='2'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
                backgroundSize: '60px 60px',
              }}
            />
          </div>
        </>
      ) : null}

      <div className="absolute right-4 top-4 z-30">
        <ThemeToggle />
      </div>

      <div className="relative z-20 flex min-h-screen items-center justify-center px-4">
        <div className="w-full max-w-md">
          {!presentation.hideOuterHeading && presentation.outerTitle ? (
            <div className="mb-8 text-center">
              <h1 className="mb-2 text-4xl font-bold">{presentation.outerTitle}</h1>
              {presentation.outerSubtitle ? (
                <p className={resolvedTheme === 'dark' ? 'text-gray-400' : 'text-gray-500'}>
                  {presentation.outerSubtitle}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mb-6 text-center text-sm uppercase tracking-[0.18em] opacity-80">
              <Link href={redirect.logoUrl}>{presentation.brand}</Link>
            </p>
          )}

          {mode === 'sign-in' ? (
            <SignIn
              forceRedirectUrl={redirect.signInRedirectUrl}
              signUpForceRedirectUrl={redirect.signUpRedirectUrl}
              fallbackRedirectUrl={redirect.signInRedirectUrl}
              signUpFallbackRedirectUrl={redirect.signUpRedirectUrl}
              afterSignOutUrl={redirect.signOutUrl}
              appearance={appearance}
            />
          ) : (
            <SignUp
              forceRedirectUrl={redirect.signUpRedirectUrl}
              signInForceRedirectUrl={redirect.signInRedirectUrl}
              fallbackRedirectUrl={redirect.signUpRedirectUrl}
              signInFallbackRedirectUrl={redirect.signInRedirectUrl}
              afterSignOutUrl={redirect.signOutUrl}
              appearance={appearance}
            />
          )}

          {presentation.poweredBy ? (
            <p className="mt-6 text-center text-xs opacity-70">{presentation.poweredBy}</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
