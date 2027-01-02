'use client'

import { useUser } from '@clerk/nextjs'
import { useState } from 'react'
import { capturePassportEvent } from '@/lib/dcc/passport/analytics'
import { passportReleaseVersion } from '@/lib/dcc/passport/release-attribution'
import { writeLocalFeedback } from '@/lib/dcc/passport/feedback'
import { PassportShell } from './PassportShell'
import styles from './passport.module.css'

const EASE = [
  ['very-easy', 'Very easy'],
  ['easy', 'Easy'],
  ['mixed', 'Mixed'],
  ['hard', 'Hard'],
  ['very-hard', 'Very hard'],
] as const

const RELEVANCE = [
  ['very-relevant', 'Very relevant'],
  ['relevant', 'Relevant'],
  ['mixed', 'Mixed'],
  ['not-relevant', 'Not relevant'],
  ['unsure', 'Not sure yet'],
] as const

export function PassportFeedbackForm() {
  const { user, isSignedIn } = useUser()
  const [ease, setEase] = useState<(typeof EASE)[number][0] | ''>('')
  const [relevance, setRelevance] = useState<(typeof RELEVANCE)[number][0] | ''>('')
  const [useful, setUseful] = useState('')
  const [confusing, setConfusing] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [status, setStatus] = useState('')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!ease || !relevance) {
      setStatus('Choose how easy it was to start and whether the recommendations felt relevant.')
      return
    }
    const payload = {
      ease,
      relevance,
      useful,
      confusing,
      returnReason,
      context: 'passport-feedback',
      releaseVersion: passportReleaseVersion('dcc'),
    }
    writeLocalFeedback({ ...payload, submittedAt: new Date().toISOString(), status: 'saved-locally' })
    if (isSignedIn) {
      const response = await fetch('/api/dcc/passport/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        setStatus('Saved as a local draft. The signed-in receipt could not be recorded.')
        return
      }
      await capturePassportEvent('passport_feedback_submitted', { persistence: 'server' }, user?.id)
      setStatus('Thank you. Your written feedback stays private and is not sent as analytics text.')
      return
    }
    await capturePassportEvent('passport_feedback_submitted', { persistence: 'browser-local' }, null)
    setStatus('Thank you. Sign in to keep this feedback with your Passport.')
  }

  return (
    <PassportShell>
      <h1 className={styles.title}>Feedback</h1>
      <p className={styles.lead}>Five short questions. Written answers stay private.</p>
      <form className={styles.stack} onSubmit={(event) => { void submit(event) }}>
        <fieldset className={styles.field}>
          <legend>How easy was it to get started?</legend>
          {EASE.map(([value, label]) => (
            <label key={value}><input type="radio" name="ease" checked={ease === value} onChange={() => setEase(value)} /> {label}</label>
          ))}
        </fieldset>
        <fieldset className={styles.field}>
          <legend>Did the recommendations feel relevant?</legend>
          {RELEVANCE.map(([value, label]) => (
            <label key={value}><input type="radio" name="relevance" checked={relevance === value} onChange={() => setRelevance(value)} /> {label}</label>
          ))}
        </fieldset>
        <label className={styles.field}>What did you find useful?
          <textarea value={useful} onChange={(event) => setUseful(event.target.value)} rows={3} maxLength={800} />
        </label>
        <label className={styles.field}>What was confusing or missing?
          <textarea value={confusing} onChange={(event) => setConfusing(event.target.value)} rows={3} maxLength={800} />
        </label>
        <label className={styles.field}>What would make you return next week?
          <textarea value={returnReason} onChange={(event) => setReturnReason(event.target.value)} rows={3} maxLength={800} />
        </label>
        <button type="submit" className={styles.primary}>Send feedback</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </PassportShell>
  )
}
