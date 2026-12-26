'use client'

import { SignOutButton, useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'
import { capturePassportEvent } from '@/lib/dcc/passport/analytics'
import { HELP_MODES, INTEREST_CHOICES, httpsUrl, type HelpMode, type PassportRecord, type PassportVisibility } from '@/lib/dcc/passport/early-access'
import type { InterestId } from '@/lib/dcc/community/atlas'
import { PassportShell } from './PassportShell'
import { usePassportRecord } from './usePassportRecord'
import styles from './passport.module.css'

export function PassportProfile() {
  const { user } = useUser()
  const { isLoaded, isSignedIn, record, save, persistence } = usePassportRecord()
  const [status, setStatus] = useState('')
  const [draft, setDraft] = useState(record)

  useEffect(() => { setDraft(record) }, [record])

  if (!isLoaded) return <PassportShell><p>Loading Passport…</p></PassportShell>
  if (!isSignedIn || !draft) {
    return <PassportShell><p>Sign in to edit your private Passport.</p></PassportShell>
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
    await save({ ...draft, website, visibility, publicationConsent: draft.publicationConsent && visibility === 'public' })
    const confirmed = await fetch('/api/dcc/passport', { cache: 'no-store' })
    const durable = confirmed.ok
    setStatus(durable
      ? 'Saved to your private Passport. Public listing still requires explicit consent and review.'
      : 'Saved as a local draft. Server membership storage is not available yet.')
    await capturePassportEvent('passport_profile_saved', { help_mode: draft.helpMode || '', persistence: durable ? 'server' : 'draft' }, user?.id)
  }

  return (
    <PassportShell>
      <h1 className={styles.title}>Your Passport</h1>
      <p className={styles.lead}>Private by default. Public listing stays off unless you give explicit publication consent.</p>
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
          <button type="button" className={styles.secondary} onClick={() => save({ tourCompleted: false, tourSkipped: false, helpMode: 'tour' })}>Restart tour</button>
          <SignOutButton>
            <button type="button" className={styles.secondary}>Sign out</button>
          </SignOutButton>
        </div>
        {status ? <p role="status">{status}</p> : null}
        <p className={styles.muted}>Account email stays with Clerk and is not copied into this Passport draft.</p>
      </form>
    </PassportShell>
  )
}
