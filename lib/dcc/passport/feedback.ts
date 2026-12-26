import { z } from 'zod'

export const FEEDBACK_STORAGE_KEY = 'dcc-passport-feedback-v1'

export const passportFeedbackSchema = z.object({
  ease: z.enum(['very-easy', 'easy', 'mixed', 'hard', 'very-hard']),
  relevance: z.enum(['very-relevant', 'relevant', 'mixed', 'not-relevant', 'unsure']),
  useful: z.string().trim().max(800).optional().default(''),
  confusing: z.string().trim().max(800).optional().default(''),
  returnReason: z.string().trim().max(800).optional().default(''),
  context: z.string().trim().max(80).optional().default('passport'),
  releaseVersion: z.string().trim().max(80).optional().default(''),
})

export type PassportFeedbackInput = z.infer<typeof passportFeedbackSchema>

export type StoredPassportFeedback = PassportFeedbackInput & {
  submittedAt: string
  status: 'saved-locally'
}

export function readLocalFeedback(storage: Pick<Storage, 'getItem'> | null = typeof window === 'undefined' ? null : window.localStorage): StoredPassportFeedback[] {
  if (!storage) return []
  try {
    const raw = storage.getItem(FEEDBACK_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is StoredPassportFeedback => Boolean(item && typeof item === 'object')) : []
  } catch {
    return []
  }
}

export function writeLocalFeedback(entry: StoredPassportFeedback, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window === 'undefined' ? null : window.localStorage) {
  if (!storage) return false
  const next = [...readLocalFeedback(storage), entry].slice(-20)
  storage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(next))
  return true
}
