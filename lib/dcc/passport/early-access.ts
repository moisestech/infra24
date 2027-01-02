import { INTERESTS, isInterestId, type InterestId } from '@/lib/dcc/community/atlas'
import { passportReleaseVersion } from '@/lib/dcc/passport/release-attribution'

export const PASSPORT_STORAGE_KEY = 'dcc-passport-early-access-v1'

export function PASSPORT_RELEASE(tenant?: string | null) {
  return passportReleaseVersion(tenant)
}

export const ONBOARDING_STEPS = ['welcome', 'identity', 'interests', 'help'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

export const HELP_MODES = [
  {
    id: 'tour',
    title: 'Show me around',
    detail: 'A short optional tour of Home, Network, Learn and Passport.',
  },
  {
    id: 'assisted',
    title: 'Help me as I go',
    detail: 'Occasional hints you can dismiss at any time.',
  },
  {
    id: 'independent',
    title: 'I’ll explore on my own',
    detail: 'No tour. You can turn help on later.',
  },
] as const
export type HelpMode = (typeof HELP_MODES)[number]['id']

export const INTEREST_CHOICES = [
  { id: 'making' as const, title: 'Making and fabrication', detail: INTERESTS[0].label },
  { id: 'image-sound' as const, title: 'Image and sound', detail: INTERESTS[1].label },
  { id: 'interactive' as const, title: 'Interactive experiences', detail: INTERESTS[2].label },
  { id: 'code-ai' as const, title: 'Code and AI', detail: INTERESTS[3].label },
  { id: 'culture' as const, title: 'Culture', detail: INTERESTS[4].label },
  { id: 'exploring' as const, title: 'Exploring', detail: INTERESTS[5].label },
]

export type PassportVisibility = 'private' | 'members' | 'public'

export type PassportRecord = {
  version: 1
  ownerId: string
  startedAt: string
  completedAt: string | null
  displayName: string
  website: string
  bio: string
  practice: string
  project: string
  offer: string
  need: string
  show: string
  interests: InterestId[]
  helpMode: HelpMode | null
  visibility: PassportVisibility
  publicationConsent: boolean
  dismissedMilestones: string[]
  tourCompleted: boolean
  tourSkipped: boolean
  tooltipDismissed: string[]
}

export function emptyPassport(ownerId: string, now = new Date().toISOString()): PassportRecord {
  return {
    version: 1,
    ownerId,
    startedAt: now,
    completedAt: null,
    displayName: '',
    website: '',
    bio: '',
    practice: '',
    project: '',
    offer: '',
    need: '',
    show: '',
    interests: [],
    helpMode: null,
    visibility: 'private',
    publicationConsent: false,
    dismissedMilestones: [],
    tourCompleted: false,
    tourSkipped: false,
    tooltipDismissed: [],
  }
}

function asString(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function asStringList(value: unknown, maxItems: number, maxLen: number) {
  if (!Array.isArray(value)) return []
  return Array.from(new Set(value.filter((item): item is string => typeof item === 'string').map((item) => item.trim().slice(0, maxLen)).filter(Boolean))).slice(0, maxItems)
}

export function parsePassportRecord(raw: string | null, expectedOwnerId?: string): PassportRecord | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const v = value as Record<string, unknown>
    if (v.version !== 1 || typeof v.ownerId !== 'string' || !v.ownerId) return null
    if (expectedOwnerId && v.ownerId !== expectedOwnerId) return null
    const helpMode = HELP_MODES.some((mode) => mode.id === v.helpMode) ? (v.helpMode as HelpMode) : null
    const visibility: PassportVisibility = v.visibility === 'members' || v.visibility === 'public' ? v.visibility : 'private'
    return {
      version: 1,
      ownerId: v.ownerId,
      startedAt: typeof v.startedAt === 'string' ? v.startedAt : new Date().toISOString(),
      completedAt: typeof v.completedAt === 'string' ? v.completedAt : null,
      displayName: asString(v.displayName, 80),
      website: asString(v.website, 200),
      bio: asString(v.bio, 600),
      practice: asString(v.practice, 160),
      project: asString(v.project, 240),
      offer: asString(v.offer, 240),
      need: asString(v.need, 240),
      show: asString(v.show, 240),
      interests: Array.isArray(v.interests) ? Array.from(new Set(v.interests.filter((item): item is InterestId => typeof item === 'string' && isInterestId(item)))) : [],
      helpMode,
      visibility,
      publicationConsent: v.publicationConsent === true && visibility === 'public',
      dismissedMilestones: asStringList(v.dismissedMilestones, 12, 40),
      tourCompleted: v.tourCompleted === true,
      tourSkipped: v.tourSkipped === true,
      tooltipDismissed: asStringList(v.tooltipDismissed, 20, 40),
    }
  } catch {
    return null
  }
}

export function storageKeyFor(ownerId: string) {
  return `${PASSPORT_STORAGE_KEY}:${ownerId}`
}

export function readPassport(ownerId: string, storage: Pick<Storage, 'getItem'> | null = typeof window === 'undefined' ? null : window.localStorage) {
  if (!storage || !ownerId) return null
  return parsePassportRecord(storage.getItem(storageKeyFor(ownerId)), ownerId)
}

export function writePassport(record: PassportRecord, storage: Pick<Storage, 'setItem'> | null = typeof window === 'undefined' ? null : window.localStorage) {
  if (!storage || !record.ownerId) return false
  const safe: PassportRecord = {
    ...record,
    visibility: record.publicationConsent && record.visibility === 'public' ? 'public' : record.visibility === 'members' ? 'members' : 'private',
    publicationConsent: record.publicationConsent === true && record.visibility === 'public',
  }
  storage.setItem(storageKeyFor(record.ownerId), JSON.stringify(safe))
  return true
}

export function onboardingComplete(record: PassportRecord | null) {
  return Boolean(record?.completedAt && record.helpMode)
}

export function httpsUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    return url.protocol === 'https:' ? url.toString() : ''
  } catch {
    return ''
  }
}

export type Milestone = { id: string; title: string; href: string }

export function progressiveMilestones(record: PassportRecord): Milestone[] {
  const items: Milestone[] = []
  if (!httpsUrl(record.website)) items.push({ id: 'website', title: 'Add your website to help others discover your work.', href: '/passport/me' })
  if (!record.project.trim()) items.push({ id: 'project', title: 'Share a current project to find relevant support.', href: '/passport/me' })
  if (!record.offer.trim()) items.push({ id: 'offer', title: 'Tell us what you can offer.', href: '/passport/me' })
  if (!record.need.trim()) items.push({ id: 'need', title: 'Tell us what you need.', href: '/passport/me' })
  return items.filter((item) => !record.dismissedMilestones.includes(item.id))
}

export function deviceCategory(width: number) {
  if (width < 768) return 'mobile'
  if (width < 1280) return 'tablet'
  return 'desktop'
}
