import { EDU_LIBRARY_TENANT_SLUGS } from '@/lib/edu-library/types'

const TENANT_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const COURSE_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const SAFE_RELATIVE_PATH = /^(?:assets|print)\/[a-zA-Z0-9._/-]+$/
const HASH_PATTERN = /^[a-f0-9]{64}$/

const BLOCKED_PATH_PREFIXES = [
  '/api',
  '/o',
  '/passport',
  '/sign-in',
  '/sign-up',
  '/admin',
  '/facilitate',
  '/present',
  '/session',
  '/learn',
]

export function isAllowedTenantSlug(slug: string | null | undefined): boolean {
  return Boolean(
    slug &&
      TENANT_SLUG_PATTERN.test(slug) &&
      (EDU_LIBRARY_TENANT_SLUGS as readonly string[]).includes(slug)
  )
}

export function isAllowedCourseId(courseId: string | null | undefined): boolean {
  return Boolean(courseId && COURSE_ID_PATTERN.test(courseId))
}

export function isSha256Hex(value: string | null | undefined): boolean {
  return Boolean(value && HASH_PATTERN.test(value))
}

export function isSafeRelativeAssetPath(href: string | null | undefined): boolean {
  if (!href) return false
  if (href.includes('..') || href.includes('\\') || href.includes('://') || href.includes(':')) {
    return false
  }
  if (href.startsWith('/') || href.startsWith('//') || href.includes('//')) {
    return false
  }
  return SAFE_RELATIVE_PATH.test(href)
}

export function normalizeLibraryPath(pathname: string): string {
  const raw = (pathname.split('?')[0] || '/').split('#')[0] || '/'
  if (raw.includes('..') || raw.includes('\\') || raw.includes('%2e') || raw.includes('%2E')) {
    return ''
  }
  if (raw.length > 1 && raw.endsWith('/')) return raw.slice(0, -1)
  return raw || '/'
}

export function isBlockedMainAppPath(pathname: string): boolean {
  const path = normalizeLibraryPath(pathname)
  if (!path) return true
  return BLOCKED_PATH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

export type EduLibraryRoute =
  | { type: 'root' }
  | { type: 'catalog'; tenantSlug: string }
  | { type: 'course'; tenantSlug: string; courseId: string }
  | { type: 'week'; tenantSlug: string; courseId: string; week: string }
  | { type: 'resources'; tenantSlug: string; courseId: string; week: string }
  | { type: 'print'; tenantSlug: string; courseId: string; week: string }
  | { type: 'presenter'; tenantSlug: string; courseId: string }
  | { type: 'asset'; tenantSlug: string; relativePath: string }
  | { type: 'notFound'; reason: string }

export function resolveEduLibraryPath(pathname: string): EduLibraryRoute {
  const path = normalizeLibraryPath(pathname)
  if (!path) return { type: 'notFound', reason: 'unsafe-path' }
  if (isBlockedMainAppPath(path)) return { type: 'notFound', reason: 'blocked-main-app-path' }
  if (path === '/') return { type: 'root' }

  const parts = path.split('/').filter(Boolean)
  const tenantSlug = parts[0]
  if (!isAllowedTenantSlug(tenantSlug)) {
    return { type: 'notFound', reason: 'unknown-tenant' }
  }

  if (parts.length === 1) return { type: 'catalog', tenantSlug }

  if (parts[1] === 'presenter' && parts.length === 3 && isAllowedCourseId(parts[2])) {
    return { type: 'presenter', tenantSlug, courseId: parts[2] }
  }

  if (parts[1] === 'assets' && parts.length >= 3) {
    const relativePath = parts.slice(1).join('/')
    if (!isSafeRelativeAssetPath(relativePath)) {
      return { type: 'notFound', reason: 'unsafe-asset' }
    }
    return { type: 'asset', tenantSlug, relativePath }
  }

  if (parts[1] !== 'learn' || !isAllowedCourseId(parts[2])) {
    return { type: 'notFound', reason: 'unknown-path' }
  }

  const courseId = parts[2]
  if (parts.length === 3) return { type: 'course', tenantSlug, courseId }

  if (parts[3] !== 'weeks' || !/^\d{2}$/.test(parts[4] || '')) {
    return { type: 'notFound', reason: 'unknown-path' }
  }

  const week = parts[4]
  if (parts.length === 5) return { type: 'week', tenantSlug, courseId, week }
  if (parts.length === 6 && parts[5] === 'resources') {
    return { type: 'resources', tenantSlug, courseId, week }
  }
  if (parts.length === 6 && parts[5] === 'print') {
    return { type: 'print', tenantSlug, courseId, week }
  }

  return { type: 'notFound', reason: 'unknown-path' }
}

export type EduLibraryHostDecision =
  | { type: 'allow'; hostname: string }
  | { type: 'notFound'; reason: string }

export function decideEduLibraryHost(hostname: string | null | undefined): EduLibraryHostDecision {
  const host = (hostname || '').trim().toLowerCase().replace(/\.$/, '').split(':')[0] || ''
  if (!host) return { type: 'notFound', reason: 'missing-host' }
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
    return { type: 'allow', hostname: host }
  }
  return { type: 'notFound', reason: 'unknown-host' }
}
