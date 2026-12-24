/**
 * Hostname tenancy for {slug}.dcc.miami.
 * Apex and www stay the DCC marketing site. Tenant hosts map to one organization slug.
 */

export const DCC_ROOT_DOMAIN = 'dcc.miami'

export const RESERVED_DCC_SUBDOMAINS = new Set([
  'www',
  'mail',
  'email',
  'webmail',
  'smtp',
  'imap',
  'pop',
  'ftp',
  'cpanel',
  'clerk',
  'accounts',
  'clkmail',
  'api',
  'app',
  'admin',
  'cdn',
  'static',
  'assets',
  'status',
  'ns',
  'ns1',
  'ns2',
  'autodiscover',
  '_acme-challenge',
  '_vercel',
  '_dmarc',
])

const TENANT_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export type DccHostKind = 'apex' | 'www' | 'tenant' | 'reserved' | 'other'

export interface DccHostResolution {
  kind: DccHostKind
  hostname: string
  slug: string | null
}

export type TenantHostDecision =
  | { type: 'none' }
  | { type: 'notFound' }
  | { type: 'rewrite'; pathname: string; slug: string }

export function normalizeHostname(hostname: string | null | undefined): string {
  return (hostname || '').trim().toLowerCase().replace(/\.$/, '').split(':')[0] || ''
}

export function isValidTenantSlug(slug: string | null | undefined): boolean {
  return Boolean(slug && TENANT_SLUG_PATTERN.test(slug) && !RESERVED_DCC_SUBDOMAINS.has(slug))
}

export function resolveDccHost(hostname: string | null | undefined): DccHostResolution {
  const host = normalizeHostname(hostname)

  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.vercel.app')) {
    return { kind: 'other', hostname: host, slug: null }
  }

  if (host === DCC_ROOT_DOMAIN) {
    return { kind: 'apex', hostname: host, slug: null }
  }

  if (host === `www.${DCC_ROOT_DOMAIN}`) {
    return { kind: 'www', hostname: host, slug: null }
  }

  if (!host.endsWith(`.${DCC_ROOT_DOMAIN}`)) {
    return { kind: 'other', hostname: host, slug: null }
  }

  const labels = host.slice(0, -(DCC_ROOT_DOMAIN.length + 1)).split('.').filter(Boolean)
  if (labels.length !== 1) {
    return { kind: 'reserved', hostname: host, slug: null }
  }

  const slug = labels[0]
  if (!isValidTenantSlug(slug)) {
    return { kind: 'reserved', hostname: host, slug: null }
  }

  return { kind: 'tenant', hostname: host, slug }
}

export function isTenantPassthroughPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/') ||
    pathname === '/api' ||
    pathname.startsWith('/trpc/') ||
    pathname === '/trpc' ||
    pathname.startsWith('/__clerk/') ||
    pathname === '/__clerk' ||
    pathname.startsWith('/_next/') ||
    pathname === '/sign-in' ||
    pathname.startsWith('/sign-in/') ||
    pathname === '/sign-up' ||
    pathname.startsWith('/sign-up/')
  )
}

function pathOrgSlug(pathname: string): string | null {
  const segments = pathname.split('/').filter(Boolean)
  if (segments[0] === 'o' && segments[1]) return segments[1]
  return null
}

function apiOrgSlug(pathname: string): string | null {
  const match = pathname.match(/^\/api\/organizations\/by-slug\/([^/]+)/)
  return match?.[1] || null
}

export function decideTenantHostRequest(
  hostname: string | null | undefined,
  pathname: string
): TenantHostDecision {
  const host = resolveDccHost(hostname)

  if (host.kind === 'apex' || host.kind === 'www' || host.kind === 'other') {
    return { type: 'none' }
  }

  if (host.kind === 'reserved' || !host.slug) {
    return { type: 'notFound' }
  }

  const slug = host.slug
  const pathSlug = pathOrgSlug(pathname)
  if (pathSlug && pathSlug !== slug) {
    return { type: 'notFound' }
  }

  const apiSlug = apiOrgSlug(pathname)
  if (apiSlug && apiSlug !== slug) {
    return { type: 'notFound' }
  }

  if (isTenantPassthroughPath(pathname) || pathSlug === slug) {
    return { type: 'none' }
  }

  const rewritten = pathname === '/' ? `/o/${slug}` : `/o/${slug}${pathname}`
  return { type: 'rewrite', pathname: rewritten, slug }
}

export function resolveClientTenantId(pathname: string, hostname: string | null | undefined): string | null {
  const segments = pathname.split('/').filter(Boolean)
  if (segments[0] === 'o' && segments[1]) {
    return segments[1]
  }

  const host = resolveDccHost(hostname)
  if (host.kind === 'tenant') {
    return host.slug
  }

  return null
}
