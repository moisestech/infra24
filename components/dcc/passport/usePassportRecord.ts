'use client'

import { useUser } from '@clerk/nextjs'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  emptyPassport,
  readPassport,
  writePassport,
  type PassportRecord,
} from '@/lib/dcc/passport/early-access'

type ServerProfile = PassportRecord & { revision?: number }

export type PassportSaveResult = {
  record: PassportRecord | null
  persisted: boolean
}

function toSaveBody(record: PassportRecord, revision: number) {
  return {
    revision,
    displayName: record.displayName,
    website: record.website,
    bio: record.bio,
    practice: record.practice,
    project: record.project,
    offer: record.offer,
    need: record.need,
    show: record.show,
    interests: record.interests,
    helpMode: record.helpMode,
    visibility: record.visibility,
    publicationConsent: record.publicationConsent,
    completedAt: record.completedAt,
    tourCompleted: record.tourCompleted,
    tourSkipped: record.tourSkipped,
    dismissedMilestones: record.dismissedMilestones,
    tooltipDismissed: record.tooltipDismissed,
  }
}

export function usePassportRecord() {
  const { isLoaded, isSignedIn, user } = useUser()
  const ownerId = user?.id ?? ''
  const [record, setRecord] = useState<PassportRecord | null>(null)
  const [revision, setRevision] = useState(0)
  const [persistence, setPersistence] = useState<'server' | 'draft'>('draft')
  const revisionRef = useRef(0)
  const recordRef = useRef<PassportRecord | null>(null)

  useEffect(() => {
    recordRef.current = record
  }, [record])

  useEffect(() => {
    if (!isLoaded) return
    if (!ownerId) {
      setRecord(null)
      setPersistence('draft')
      return
    }

    let cancelled = false
    const draft = readPassport(ownerId)
    if (draft) {
      setRecord(draft)
      recordRef.current = draft
      setPersistence('draft')
    }

    async function load() {
      try {
        const response = await fetch('/api/dcc/passport', { cache: 'no-store' })
        if (!response.ok) {
          if (!draft) {
            const created = emptyPassport(ownerId)
            const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim()
            if (name) created.displayName = name
            writePassport(created)
            if (!cancelled) {
              setRecord(created)
              recordRef.current = created
              setPersistence('draft')
            }
          }
          return
        }
        const body = await response.json() as { profile?: ServerProfile }
        if (!body.profile || cancelled) return
        const next = { ...emptyPassport(ownerId), ...body.profile, ownerId, version: 1 as const }
        writePassport(next)
        setRecord(next)
        recordRef.current = next
        const nextRevision = typeof body.profile.revision === 'number' ? body.profile.revision : 0
        revisionRef.current = nextRevision
        setRevision(nextRevision)
        setPersistence('server')
      } catch {
        if (!draft && !cancelled) {
          const created = emptyPassport(ownerId)
          writePassport(created)
          setRecord(created)
          recordRef.current = created
          setPersistence('draft')
        }
      }
    }

    void load()
    return () => { cancelled = true }
  }, [isLoaded, ownerId, user?.firstName, user?.lastName])

  const save = useCallback(async (patch: Partial<PassportRecord>): Promise<PassportSaveResult> => {
    const current = recordRef.current
    if (!current) return { record: null, persisted: false }
    const next = { ...current, ...patch, ownerId: current.ownerId, version: 1 as const }
    writePassport(next)
    setRecord(next)
    recordRef.current = next
    try {
      const response = await fetch('/api/dcc/passport', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toSaveBody(next, revisionRef.current)),
      })
      if (!response.ok) {
        setPersistence('draft')
        return { record: next, persisted: false }
      }
      const body = await response.json() as { revision?: number; profile?: ServerProfile }
      if (typeof body.revision === 'number') {
        revisionRef.current = body.revision
        setRevision(body.revision)
      }
      if (body.profile) {
        const restored = { ...emptyPassport(next.ownerId), ...body.profile, ownerId: next.ownerId, version: 1 as const }
        writePassport(restored)
        setRecord(restored)
        recordRef.current = restored
        setPersistence('server')
        return { record: restored, persisted: true }
      }
      setPersistence('server')
      return { record: next, persisted: true }
    } catch {
      setPersistence('draft')
      return { record: next, persisted: false }
    }
  }, [])

  return { isLoaded, isSignedIn: Boolean(isSignedIn), ownerId, record, save, persistence, revision }
}
