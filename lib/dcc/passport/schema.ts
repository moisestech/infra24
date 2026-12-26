import { z } from 'zod'
import { isInterestId } from '@/lib/dcc/community/atlas'
import { HELP_MODES } from './early-access'

export const DCC_PUBLIC_PROFILE_DISCLOSURE = 'dcc-public-profile-request-v1-2026-11-22'

const helpMode = z.enum(['tour', 'assisted', 'independent'])

export const ownerPassportSaveSchema = z.object({
  revision: z.number().int().min(0).max(2147483646),
  displayName: z.string().trim().max(80),
  website: z.string().trim().max(200),
  bio: z.string().trim().max(600),
  practice: z.string().trim().max(160),
  project: z.string().trim().max(240),
  offer: z.string().trim().max(240),
  need: z.string().trim().max(240),
  show: z.string().trim().max(240),
  interests: z.array(z.string().refine(isInterestId)).max(6)
    .transform((items) => Array.from(new Set(items))),
  helpMode: helpMode.nullable(),
  visibility: z.enum(['private', 'members', 'public']),
  publicationConsent: z.boolean(),
  completedAt: z.string().datetime().nullable(),
  tourCompleted: z.boolean(),
  tourSkipped: z.boolean(),
  dismissedMilestones: z.array(z.string().trim().max(40)).max(12),
  tooltipDismissed: z.array(z.string().trim().max(40)).max(20),
}).strict()

export const requestPublicPassportSchema = z.object({
  revision: z.number().int().min(1).max(2147483646),
  consent: z.literal(true),
  disclosureVersion: z.literal(DCC_PUBLIC_PROFILE_DISCLOSURE),
}).strict()

export type OwnerPassportSave = z.infer<typeof ownerPassportSaveSchema>

export function mayEditOwnerPassport(state: string) {
  return state === 'pending_reconciliation' || state === 'active'
}

export function mayRequestPublicPassport(state: string) {
  return state === 'active'
}

export const HELP_MODE_IDS = HELP_MODES.map((mode) => mode.id)
