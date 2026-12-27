'use client'

import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { useEffect, useState } from 'react'
import { capturePassportEvent } from '@/lib/dcc/passport/analytics'
import { onboardingComplete, progressiveMilestones } from '@/lib/dcc/passport/early-access'
import { recommendPeople } from '@/lib/dcc/passport/recommendations'
import { recommendResources } from '@/lib/dcc/passport/resources'
import { PassportShell } from './PassportShell'
import { usePassportRecord } from './usePassportRecord'
import styles from './passport.module.css'

const TOUR = [
  { id: 'home', title: 'Home', text: 'Start here for resources, people and current opportunities.' },
  { id: 'network', title: 'Network', text: 'Open the living Atlas. Introductions stay human-reviewed and need mutual consent.' },
  { id: 'learn', title: 'Learn', text: 'Find workshops, DCC pages and curated learning materials.' },
  { id: 'passport', title: 'Passport', text: 'Update your practice, visibility and account preferences.' },
]

export function PassportHome() {
  const { user } = useUser()
  const { isLoaded, isSignedIn, record, save } = usePassportRecord()
  const [tourIndex, setTourIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!record || record.helpMode !== 'tour' || record.tourCompleted || record.tourSkipped) return
    setTourIndex(0)
    void capturePassportEvent('passport_tour_started', { help_mode: 'tour' }, user?.id)
  }, [record, user?.id])

  if (!isLoaded) return <PassportShell><p>Loading your home…</p></PassportShell>
  if (!isSignedIn) {
    return <PassportShell><p>Sign in to open your Passport home.</p><Link className={styles.primary} href="/passport">Get Started</Link></PassportShell>
  }
  if (!record || !onboardingComplete(record)) {
    return <PassportShell><p>Finish the short welcome first.</p><Link className={styles.primary} href="/passport">Continue</Link></PassportShell>
  }

  const resources = recommendResources(record.interests, 3)
  const people = recommendPeople(record.interests, 3)
  const milestones = progressiveMilestones(record)
  const showHint = record.helpMode === 'assisted' && !record.tooltipDismissed.includes('home')

  return (
    <PassportShell>
      <h1 className={styles.title}>Welcome{record.displayName ? `, ${record.displayName}` : ''}.</h1>
      <p className={styles.lead}>Here are a few useful places to start. You can change your interests at any time.</p>

      {showHint && (
        <div className={styles.hint} role="status">
          <p>Hint: open Learn for workshops and resources, or Passport to add a website.</p>
          <button type="button" className={styles.secondary} onClick={() => {
            void save({ tooltipDismissed: [...record.tooltipDismissed, 'home'] })
          }}>Dismiss hint</button>
          <button type="button" className={styles.secondary} onClick={() => {
            void capturePassportEvent('passport_tooltip_opened', { help_mode: record.helpMode || '' }, user?.id)
          }}>Why this hint?</button>
        </div>
      )}

      <section className={styles.stack} aria-labelledby="resources-title">
        <h2 id="resources-title">Resources for you</h2>
        {resources.map((resource) => (
          <article key={resource.id} className={styles.card}>
            <h3>{resource.title}</h3>
            <p className={styles.muted}>{resource.publisher} · {resource.description}</p>
            <a
              className={styles.secondary}
              href={resource.url}
              target="_blank"
              rel="noreferrer"
              onClick={() => { void capturePassportEvent('passport_resource_opened', { resource_id: resource.id, help_mode: record.helpMode || '' }, user?.id) }}
            >
              Open resource
            </a>
          </article>
        ))}
      </section>

      <section className={styles.stack} aria-labelledby="people-title">
        <h2 id="people-title">People</h2>
        {people.length === 0 ? (
          <p className={styles.muted}>No public or consented profiles match these interests yet. Private identities stay hidden.</p>
        ) : (
          people.map((person) => (
            <article key={person.slug} className={styles.card}>
              <h3>{person.name}</h3>
              <p className={styles.muted}>{person.summary}</p>
              <p className={styles.muted}>Labeled editorial preview. This is not a live consent record.</p>
              <Link className={styles.secondary} href={`/network/community?profile=${person.slug}`}>View in Atlas</Link>
            </article>
          ))
        )}
        <p className={styles.muted}>Introductions are human-reviewed and require mutual consent. None are started from this page.</p>
      </section>

      <section className={styles.stack} aria-labelledby="learn-title">
        <h2 id="learn-title">Learning and gatherings</h2>
        <article className={styles.card}>
          <h3>A short pathway</h3>
          <p className={styles.muted}>Start with one resource above, then check current DCC workshops.</p>
          <div className={styles.footerBar}>
            <Link className={styles.primary} href="/passport/learn">Open Learn</Link>
            <Link className={styles.secondary} href="/workshops">See workshops</Link>
            <Link className={styles.secondary} href="/network/community">Enter the Atlas</Link>
          </div>
        </article>
      </section>

      {milestones.length > 0 && (
        <section className={styles.stack} aria-labelledby="milestones-title">
          <h2 id="milestones-title">Optional next steps</h2>
          {milestones.map((item) => (
            <article key={item.id} className={styles.card}>
              <p>{item.title}</p>
              <div className={styles.footerBar}>
                <Link className={styles.secondary} href={item.href}>Open Passport</Link>
                <button type="button" className={styles.secondary} onClick={() => { void save({ dismissedMilestones: [...record.dismissedMilestones, item.id] }) }}>Dismiss</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {tourIndex !== null && (
        <div className={styles.tour} role="dialog" aria-labelledby="tour-title" aria-modal="true">
          <h2 id="tour-title">{TOUR[tourIndex].title}</h2>
          <p>{TOUR[tourIndex].text}</p>
          <div className={styles.footerBar}>
            {tourIndex < TOUR.length - 1 ? (
              <button type="button" className={styles.primary} onClick={() => setTourIndex(tourIndex + 1)}>Next</button>
            ) : (
              <button type="button" className={styles.primary} onClick={() => {
                void save({ tourCompleted: true }).then((saved) => {
                  if (saved.persisted) {
                    void capturePassportEvent('passport_tour_completed', { help_mode: 'tour', persistence: 'server' }, user?.id)
                  }
                })
                setTourIndex(null)
              }}>Finish tour</button>
            )}
            <button type="button" className={styles.secondary} onClick={() => {
              void save({ tourSkipped: true }).then((saved) => {
                if (saved.persisted) {
                  void capturePassportEvent('passport_tour_skipped', { help_mode: 'tour', persistence: 'server' }, user?.id)
                }
              })
              setTourIndex(null)
            }}>Skip tour</button>
          </div>
        </div>
      )}
    </PassportShell>
  )
}
