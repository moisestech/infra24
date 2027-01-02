import { deviceCategory } from './early-access'
import { currentPassportReleaseAttribution } from './release-attribution'

export const PASSPORT_EVENTS = [
  'passport_onboarding_started',
  'passport_onboarding_step_completed',
  'passport_onboarding_completed',
  'passport_help_mode_selected',
  'passport_tour_started',
  'passport_tour_completed',
  'passport_tour_skipped',
  'passport_tooltip_opened',
  'passport_profile_saved',
  'passport_resource_opened',
  'passport_introduction_requested',
  'passport_feedback_submitted',
] as const

export type PassportEventName = (typeof PASSPORT_EVENTS)[number]

const BLOCKED_PROPERTY = /(email|bio|biography|feedback|project|need|offer|secret|token|password|phone|address)/i

export type PassportEventProperties = {
  environment?: string
  release_version?: string
  git_sha?: string
  worktree?: string
  release_source?: string
  activation?: boolean
  device_category?: string
  help_mode?: string
  onboarding_step?: string
  tenant?: string
  resource_id?: string
  persistence?: string
}

export function sanitizePassportProperties(input: Record<string, unknown> = {}): Record<string, string | number | boolean> {
  const output: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(input)) {
    if (BLOCKED_PROPERTY.test(key)) continue
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      output[key] = typeof value === 'string' ? value.slice(0, 80) : value
    }
  }
  return output
}

export function defaultPassportProperties(tenant?: string | null): PassportEventProperties {
  const width = typeof window === 'undefined' ? 1440 : window.innerWidth
  const attribution = currentPassportReleaseAttribution(tenant)
  return {
    environment: attribution.environment,
    release_version: attribution.release_version,
    git_sha: attribution.git_sha,
    worktree: attribution.worktree,
    release_source: attribution.release_source,
    activation: attribution.activation,
    device_category: deviceCategory(width),
    tenant: attribution.tenant,
  }
}

export async function capturePassportEvent(
  event: PassportEventName,
  properties: PassportEventProperties = {},
  distinctId?: string | null,
) {
  if (typeof window === 'undefined') return { sent: false, reason: 'server' as const }
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
  const host = (process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').replace(/\/$/, '')
  if (!key) return { sent: false, reason: 'unconfigured' as const }
  const payload = {
    api_key: key,
    event,
    distinct_id: distinctId || `anon:${window.localStorage.getItem('dcc-passport-anon') || createAnonId()}`,
    properties: sanitizePassportProperties({
      ...defaultPassportProperties(),
      ...properties,
      $lib: 'dcc-passport-local',
    }),
  }
  try {
    const response = await fetch(`${host}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    })
    return { sent: response.ok, reason: response.ok ? 'ok' as const : 'rejected' as const }
  } catch {
    return { sent: false, reason: 'network' as const }
  }
}

function createAnonId() {
  const id = `passport-${Math.random().toString(36).slice(2, 10)}`
  try { window.localStorage.setItem('dcc-passport-anon', id) } catch { /* private mode */ }
  return id
}
