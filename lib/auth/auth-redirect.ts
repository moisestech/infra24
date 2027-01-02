import { resolveDccHost } from '@/lib/tenant-host'

export type AuthRedirectMode = 'sign-in' | 'sign-up'
export type AuthRedirectTenant = 'dcc' | 'lab' | 'smart-sign'

export type AuthRedirectDecision = {
  tenant: AuthRedirectTenant
  redirectUrl: string
  signInRedirectUrl: string
  signUpRedirectUrl: string
  logoUrl: string
  signOutUrl: string
  failClosed: boolean
  reason:
    | 'preserved'
    | 'dcc-new-member'
    | 'dcc-returning-member'
    | 'smart-sign-default'
    | 'lab-default'
    | 'invalid-tenant'
    | 'host-query-conflict'
    | 'rejected-redirect'
}

const CLOSED_FALLBACK = '/'
const SMART_SIGN_DEFAULT = '/dashboard'
const DCC_NEW_MEMBER = '/passport'
const DCC_RETURNING_MEMBER = '/passport/home'
const DCC_SIGN_OUT = '/passport'
const LOOP_PATHS = ['/sign-in', '/sign-up']
const AUTH_REDIRECT_QUERY_KEYS = [
  'redirect_url',
  'redirectUrl',
  'sign_in_force_redirect_url',
  'sign_up_force_redirect_url',
  'sign_in_fallback_redirect_url',
  'sign_up_fallback_redirect_url',
] as const

function pathOnly(value: string): string {
  return value.split('?')[0]?.split('#')[0] || ''
}

function isLoopPath(pathname: string): boolean {
  return LOOP_PATHS.some((loop) => pathname === loop || pathname.startsWith(`${loop}/`))
}

export function sanitizeAuthRedirectPath(raw: string | null | undefined): string | null {
  if (raw == null) return null
  if (/[\u0000-\u001F\u007F]/.test(raw)) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/\s/.test(trimmed)) return null
  if (trimmed.includes('\\') || trimmed.includes('@') || trimmed.includes('://')) return null
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
  if (trimmed.includes('%')) return null

  let parsed: URL
  try {
    parsed = new URL(trimmed, 'https://auth.invalid')
  } catch {
    return null
  }

  if (parsed.origin !== 'https://auth.invalid') return null
  if (parsed.username || parsed.password) return null
  if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return null
  if (parsed.pathname.includes('\\') || parsed.pathname.includes('@')) return null
  if (isLoopPath(parsed.pathname)) return null

  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}

export function hostAuthTenantHint(hostname: string | null | undefined): 'dcc' | 'lab' | null {
  const host = resolveDccHost(hostname)
  if (host.kind === 'apex' || host.kind === 'www') return 'dcc'
  if (host.kind === 'tenant' && host.slug === 'lab') return 'lab'
  return null
}

function queryTenant(raw: string | null | undefined): AuthRedirectTenant | 'invalid' | null {
  const value = raw?.trim().toLowerCase() || ''
  if (!value) return null
  if (value === 'dcc' || value === 'lab') return value
  return 'invalid'
}

function isPassportPath(pathname: string): boolean {
  return pathname === '/passport' || pathname.startsWith('/passport/')
}

function defaultsFor(tenant: AuthRedirectTenant, mode: AuthRedirectMode): string {
  if (tenant === 'dcc') return mode === 'sign-up' ? DCC_NEW_MEMBER : DCC_RETURNING_MEMBER
  if (tenant === 'lab') return CLOSED_FALLBACK
  return SMART_SIGN_DEFAULT
}

function signOutFor(tenant: AuthRedirectTenant): string {
  if (tenant === 'dcc') return DCC_SIGN_OUT
  if (tenant === 'smart-sign') return SMART_SIGN_DEFAULT
  return CLOSED_FALLBACK
}

function closedDecision(reason: 'invalid-tenant' | 'host-query-conflict'): AuthRedirectDecision {
  return {
    tenant: 'smart-sign',
    redirectUrl: CLOSED_FALLBACK,
    signInRedirectUrl: CLOSED_FALLBACK,
    signUpRedirectUrl: CLOSED_FALLBACK,
    logoUrl: CLOSED_FALLBACK,
    signOutUrl: CLOSED_FALLBACK,
    failClosed: true,
    reason,
  }
}

export function resolveAuthRedirect(input: {
  mode: AuthRedirectMode
  tenantQuery?: string | null
  redirectUrl?: string | null
  hostname?: string | null
}): AuthRedirectDecision {
  const tenantQuery = queryTenant(input.tenantQuery)
  const hostHint = hostAuthTenantHint(input.hostname)
  const sanitized = sanitizeAuthRedirectPath(input.redirectUrl)

  if (tenantQuery === 'invalid') return closedDecision('invalid-tenant')
  if (tenantQuery && hostHint && tenantQuery !== hostHint) return closedDecision('host-query-conflict')

  const passportRedirect = sanitized ? isPassportPath(pathOnly(sanitized)) : false
  const tenant: AuthRedirectTenant =
    tenantQuery === 'dcc' || tenantQuery === 'lab'
      ? tenantQuery
      : passportRedirect
        ? 'dcc'
        : hostHint && !input.redirectUrl
          ? hostHint
          : 'smart-sign'

  const signInDefault = defaultsFor(tenant, 'sign-in')
  const signUpDefault = defaultsFor(tenant, 'sign-up')
  const modeDefault = input.mode === 'sign-up' ? signUpDefault : signInDefault

  if (input.redirectUrl && !sanitized) {
    return {
      tenant,
      redirectUrl: modeDefault,
      signInRedirectUrl: signInDefault,
      signUpRedirectUrl: signUpDefault,
      logoUrl: CLOSED_FALLBACK,
      signOutUrl: signOutFor(tenant),
      failClosed: false,
      reason: 'rejected-redirect',
    }
  }

  if (sanitized) {
    return {
      tenant,
      redirectUrl: sanitized,
      signInRedirectUrl: sanitized,
      signUpRedirectUrl: sanitized,
      logoUrl: CLOSED_FALLBACK,
      signOutUrl: signOutFor(tenant),
      failClosed: false,
      reason: 'preserved',
    }
  }

  return {
    tenant,
    redirectUrl: modeDefault,
    signInRedirectUrl: signInDefault,
    signUpRedirectUrl: signUpDefault,
    logoUrl: CLOSED_FALLBACK,
    signOutUrl: signOutFor(tenant),
    failClosed: false,
    reason:
      tenant === 'dcc'
        ? input.mode === 'sign-up'
          ? 'dcc-new-member'
          : 'dcc-returning-member'
        : tenant === 'lab'
          ? 'lab-default'
          : 'smart-sign-default',
  }
}

export function cleanedAuthPageSearch(input: {
  mode: AuthRedirectMode
  searchParams: URLSearchParams
  hostname?: string | null
}): URLSearchParams | null {
  const current = new URLSearchParams(input.searchParams)
  const redirectCandidates = AUTH_REDIRECT_QUERY_KEYS
    .map((key) => current.get(key))
    .filter((value): value is string => Boolean(value))
  const decision = resolveAuthRedirect({
    mode: input.mode,
    tenantQuery: current.get('tenant'),
    redirectUrl: current.get('redirect_url') || redirectCandidates[0] || null,
    hostname: input.hostname,
  })

  const next = new URLSearchParams(current)
  let changed = false
  for (const key of AUTH_REDIRECT_QUERY_KEYS) {
    if (!next.has(key)) continue
    if (key === 'redirect_url' && next.get(key) === decision.redirectUrl) continue
    next.delete(key)
    changed = true
  }

  if (current.get('redirect_url') && current.get('redirect_url') !== decision.redirectUrl) {
    next.set('redirect_url', decision.redirectUrl)
    changed = true
  }

  return changed ? next : null
}

export function authRedirectSkipsAuthorization(): boolean {
  return false
}
