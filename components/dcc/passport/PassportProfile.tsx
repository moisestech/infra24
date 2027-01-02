'use client'

import { SignOutButton, useUser } from '@clerk/nextjs'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { capturePassportEvent } from '@/lib/dcc/passport/analytics'
import { HELP_MODES, INTEREST_CHOICES, httpsUrl, type HelpMode, type PassportRecord, type PassportVisibility } from '@/lib/dcc/passport/early-access'
import { passportFieldValue, passportPersistenceStatus } from '@/lib/dcc/passport/profile-view'
import type { InterestId } from '@/lib/dcc/community/atlas'
import { PassportShell } from './PassportShell'
import { usePassportRecord } from './usePassportRecord'
import styles from './passport.module.css'

function visibilityLabel(visibility: PassportVisibility): string {
  if (visibility === 'members') return 'Members only'
  if (visibility === 'public') return 'Public, after explicit consent'
  return 'Private'
}

function helpLabel(helpMode: HelpMode | null): string {
  return HELP_MODES.find((mode) => mode.id === (helpMode ?? 'independent'))?.title || 'I’ll explore on my own'
}

function interestLabels(interests: InterestId[]): string {
  if (interests.length === 0) return 'Not added yet'
  return interests
    .map((id) => INTEREST_CHOICES.find((choice) => choice.id === id)?.title || id)
    .join(', ')
}

export function PassportProfile() {
  const { user } = useUser()
  const { isLoaded, isSignedIn, record, save, persistence } = usePassportRecord()
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState(record)
  const [editing, setEditing] = useState(false)

  useEffect(() => { setDraft(record) }, [record])

  if (!isLoaded) return <PassportShell><p>Loading Passport…</p></PassportShell>
  if (!isSignedIn || !draft) {
    return (
      <PassportShell>
        <p>Sign in to view your private Passport.</p>
        <p className={styles.lead}>
          <Link href="/sign-in?redirect_url=%2Fpassport%2Fme">Sign in</Link>
          {' '}or <Link href="/passport">start your Passport</Link>.
        </p>
      </PassportShell>
    )
  }

  function update<K extends keyof PassportRecord>(key: K, value: PassportRecord[K]) {
    setDraft((current) => current ? { ...current, [key]: value } : current)
  }

  async function persist() {
    if (!draft) return
    const website = draft.website.trim() ? httpsUrl(draft.website) : ''
    if (draft.website.trim() && !website) {
      setStatus('Use an https:// website address, or leave the field empty.')
      return
    }
    const visibility: PassportVisibility = draft.publicationConsent ? draft.visibility : (draft.visibility === 'public' ? 'private' : draft.visibility)
    const saved = await save({ ...draft, website, visibility, publicationConsent: draft.publicationConsent && visibility === 'public' })
    setStatus(saved.persisted
      ? 'Saved to your private Passport. Public listing still requires explicit consent and review.'
      : 'Saved as a local draft. Server membership storage is not available yet.')
    if (saved.persisted) {
      setEditing(false)
      await capturePassportEvent('passport_profile_saved', { help_mode: draft.helpMode || '', persistence: 'server' }, user?.id)
    }
  }

  const persistenceCopy = passportPersistenceStatus(persistence)

  return (
    <PassportShell>
      <h1 className={styles.title}>Your Passport</h1>
      <p className={styles.lead}>Private by default. Public listing stays off unless you give explicit publication consent.</p>
      <p className={styles.hint} role="status" data-passport-persistence={persistence}>{persistenceCopy}</p>

      {editing ? (
        <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); void persist() }}>
          <label className={styles.field}>Name and practice
            <input value={draft.displayName} onChange={(event) => update('displayName', event.target.value)} maxLength={80} />
          </label>
          <label className={styles.field}>Practice
            <input value={draft.practice} onChange={(event) => update('practice', event.target.value)} maxLength={160} />
          </label>
          <label className={styles.field}>Website or portfolio
            <input value={draft.website} onChange={(event) => update('website', event.target.value)} inputMode="url" placeholder="https://" />
          </label>
          <fieldset className={styles.field}>
            <legend>Interests</legend>
            <div className={styles.grid}>
              {INTEREST_CHOICES.map((choice) => {
                const pressed = draft.interests.includes(choice.id)
                return (
                  <button key={choice.id} type="button" className={styles.chip} aria-pressed={pressed} onClick={() => {
                    const next = pressed ? draft.interests.filter((id) => id !== choice.id) : [...draft.interests, choice.id]
                    update('interests', next as InterestId[])
                  }}>{choice.title}</button>
                )
              })}
            </div>
          </fieldset>
          <label className={styles.field}>Optional biography
            <textarea value={draft.bio} onChange={(event) => update('bio', event.target.value)} rows={4} maxLength={600} />
          </label>
          <label className={styles.field}>Current project
            <textarea value={draft.project} onChange={(event) => update('project', event.target.value)} rows={3} maxLength={240} />
          </label>
          <label className={styles.field}>What you can offer
            <textarea value={draft.offer} onChange={(event) => update('offer', event.target.value)} rows={3} maxLength={240} />
          </label>
          <label className={styles.field}>What you need
            <textarea value={draft.need} onChange={(event) => update('need', event.target.value)} rows={3} maxLength={240} />
          </label>
          <label className={styles.field}>What you want to show
            <textarea value={draft.show} onChange={(event) => update('show', event.target.value)} rows={3} maxLength={240} />
          </label>
          <label className={styles.field}>Visibility
            <select value={draft.visibility} onChange={(event) => update('visibility', event.target.value as PassportVisibility)}>
              <option value="private">Private</option>
              <option value="members">Members only</option>
              <option value="public">Public, after explicit consent</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>
              <input
                type="checkbox"
                checked={draft.publicationConsent}
                onChange={(event) => update('publicationConsent', event.target.checked)}
              />{' '}
              I consent to a later public listing review. This does not publish anything now.
            </span>
          </label>
          <label className={styles.field}>Help preference
            <select value={draft.helpMode ?? 'independent'} onChange={(event) => update('helpMode', event.target.value as HelpMode)}>
              {HELP_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.title}</option>)}
            </select>
          </label>
          <div className={styles.footerBar}>
            <button type="submit" className={styles.primary}>Save Passport</button>
            <button type="button" className={styles.secondary} onClick={() => { setDraft(record); setEditing(false); setStatus('') }}>Cancel</button>
            <button type="button" className={styles.secondary} onClick={() => { void save({ tourCompleted: false, tourSkipped: false, helpMode: 'tour' }) }}>Restart tour</button>
            <SignOutButton redirectUrl="/passport">
              <button type="button" className={styles.secondary}>Sign out</button>
            </SignOutButton>
          </div>
          {status ? <p role="status">{status}</p> : null}
          <p className={styles.muted}>Account email stays with Clerk and is not copied into this Passport draft.</p>
        </form>
      ) : (
        <div className={styles.stack} data-passport-mode="view">
          <dl className={styles.viewList}>
            <div><dt>Name and practice</dt><dd>{passportFieldValue(draft.displayName)}</dd></div>
            <div><dt>Practice</dt><dd>{passportFieldValue(draft.practice)}</dd></div>
            <div><dt>Website or portfolio</dt><dd>{passportFieldValue(draft.website)}</dd></div>
            <div><dt>Interests</dt><dd>{interestLabels(draft.interests)}</dd></div>
            <div><dt>Biography</dt><dd>{passportFieldValue(draft.bio)}</dd></div>
            <div><dt>Current project</dt><dd>{passportFieldValue(draft.project)}</dd></div>
            <div><dt>What you can offer</dt><dd>{passportFieldValue(draft.offer)}</dd></div>
            <div><dt>What you need</dt><dd>{passportFieldValue(draft.need)}</dd></div>
            <div><dt>What you want to show</dt><dd>{passportFieldValue(draft.show)}</dd></div>
            <div><dt>Visibility</dt><dd>{visibilityLabel(draft.visibility)}</dd></div>
            <div><dt>Public listing consent</dt><dd>{draft.publicationConsent ? 'Consent recorded for a later review. This does not publish anything now.' : 'No public listing consent.'}</dd></div>
            <div><dt>Help preference</dt><dd>{helpLabel(draft.helpMode)}</dd></div>
          </dl>
          <div className={styles.footerBar}>
            <button type="button" className={styles.primary} onClick={() => { setEditing(true); setStatus('') }}>Edit</button>
            <SignOutButton redirectUrl="/passport">
              <button type="button" className={styles.secondary}>Sign out</button>
            </SignOutButton>
          </div>
          {status ? <p role="status">{status}</p> : null}
          <p className={styles.muted}>Account email stays with Clerk and is not copied into this Passport.</p>
        </div>
      )}
    </PassportShell>
  )
}
