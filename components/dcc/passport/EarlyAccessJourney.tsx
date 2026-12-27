'use client'

import Link from 'next/link'
import { SignInButton, useUser } from '@clerk/nextjs'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { capturePassportEvent } from '@/lib/dcc/passport/analytics'
import {
  HELP_MODES,
  INTEREST_CHOICES,
  onboardingComplete,
  type HelpMode,
  type OnboardingStep,
} from '@/lib/dcc/passport/early-access'
import type { InterestId } from '@/lib/dcc/community/atlas'
import { usePassportRecord } from './usePassportRecord'
import styles from './passport.module.css'

export function EarlyAccessJourney() {
  const router = useRouter()
  const { user } = useUser()
  const { isLoaded, isSignedIn, record, save } = usePassportRecord()
  const [step, setStep] = useState<OnboardingStep>('welcome')
  const [interests, setInterests] = useState<InterestId[]>([])
  const [helpMode, setHelpMode] = useState<HelpMode | null>(null)

  useEffect(() => {
    if (!record) return
    setInterests(record.interests)
    setHelpMode(record.helpMode)
    if (onboardingComplete(record)) router.replace('/passport/home')
  }, [record, router])

  useEffect(() => {
    if (step === 'identity' && isSignedIn) setStep('interests')
  }, [step, isSignedIn])

  const progress = useMemo(() => `${['welcome', 'identity', 'interests', 'help'].indexOf(step) + 1} of 4`, [step])

  async function start() {
    await capturePassportEvent('passport_onboarding_started', { onboarding_step: 'welcome' }, user?.id)
    setStep(isSignedIn ? 'interests' : 'identity')
  }

  async function completeIdentity() {
    await capturePassportEvent('passport_onboarding_step_completed', { onboarding_step: 'identity' }, user?.id)
    setStep('interests')
  }

  async function completeInterests() {
    const saved = await save({ interests })
    await capturePassportEvent('passport_onboarding_step_completed', {
      onboarding_step: 'interests',
      persistence: saved.persisted ? 'server' : 'draft',
    }, user?.id)
    setStep('help')
  }

  async function finish(mode: HelpMode | null) {
    const chosen = mode ?? 'independent'
    const saved = await save({
      interests,
      helpMode: chosen,
      completedAt: new Date().toISOString(),
      tourSkipped: chosen !== 'tour',
    })
    if (saved.persisted) {
      await capturePassportEvent('passport_help_mode_selected', { help_mode: chosen, onboarding_step: 'help', persistence: 'server' }, user?.id)
      await capturePassportEvent('passport_onboarding_completed', { help_mode: chosen, onboarding_step: 'help', persistence: 'server' }, user?.id)
    }
    router.push('/passport/home')
  }

  if (!isLoaded) {
    return <main className={styles.shell}><p>Loading Passport…</p></main>
  }

  return (
    <main className={styles.shell}>
      <p className={styles.kicker}>DCC Passport · {progress}</p>

      {step === 'welcome' && (
        <section className={styles.stack} aria-labelledby="welcome-title">
          <h1 id="welcome-title" className={styles.title}>Explore digital culture.</h1>
          <p className={styles.lead}>
            Digital Culture Center connects artists, makers, technologists and curious people with creative resources, learning opportunities and one another.
          </p>
          <p className={styles.lead}>
            Your Passport helps you discover what’s relevant to your interests, share your practice and find support for what you’re working on.
          </p>
          <div className={styles.footerBar}>
            <button type="button" className={styles.primary} onClick={start}>Get Started</button>
            <Link href="/network/community" className={styles.secondary}>Explore the Atlas first</Link>
          </div>
        </section>
      )}

      {step === 'identity' && (
        <section className={styles.stack} aria-labelledby="identity-title">
          <h1 id="identity-title" className={styles.title}>Sign in to keep your Passport.</h1>
          <p className={styles.lead}>Use one verified account. DCC will not create a second identity from this page, and your profile stays private unless you later choose to share it.</p>
          {isSignedIn ? (
            <button type="button" className={styles.primary} onClick={completeIdentity}>Continue</button>
          ) : (
            <SignInButton mode="modal" forceRedirectUrl="/passport">
              <button type="button" className={styles.primary}>Sign in or create an account</button>
            </SignInButton>
          )}
          <p className={styles.muted}>You can return later with the same account. No extra registration fields are required here.</p>
        </section>
      )}

      {step === 'interests' && (
        <section className={styles.stack} aria-labelledby="interests-title">
          <h1 id="interests-title" className={styles.title}>What are you interested in?</h1>
          <p className={styles.lead}>Choose any that fit. You can change these later. Skipping is allowed.</p>
          <div className={styles.grid} role="group" aria-label="Interest categories">
            {INTEREST_CHOICES.map((choice) => {
              const pressed = interests.includes(choice.id)
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={styles.choice}
                  aria-pressed={pressed}
                  onClick={() => setInterests((current) => pressed ? current.filter((id) => id !== choice.id) : [...current, choice.id])}
                >
                  <strong>{choice.title}</strong>
                  <span className={styles.muted}>{choice.detail}</span>
                </button>
              )
            })}
          </div>
          <div className={styles.footerBar}>
            <button type="button" className={styles.primary} onClick={completeInterests}>Continue</button>
            <button type="button" className={styles.secondary} onClick={() => { setInterests([]); void completeInterests() }}>Skip for now</button>
          </div>
        </section>
      )}

      {step === 'help' && (
        <section className={styles.stack} aria-labelledby="help-title">
          <h1 id="help-title" className={styles.title}>How would you like to explore?</h1>
          <p className={styles.lead}>This is optional. Nothing is blocked behind a tutorial.</p>
          <div className={styles.grid} role="group" aria-label="Assistance preference">
            {HELP_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={styles.choice}
                aria-pressed={helpMode === mode.id}
                onClick={() => setHelpMode(mode.id)}
              >
                <strong>{mode.title}</strong>
                <span className={styles.muted}>{mode.detail}</span>
              </button>
            ))}
          </div>
          <div className={styles.footerBar}>
            <button type="button" className={styles.primary} onClick={() => finish(helpMode)} disabled={!helpMode}>Continue</button>
            <button type="button" className={styles.secondary} onClick={() => finish('independent')}>Skip and explore</button>
          </div>
        </section>
      )}
    </main>
  )
}
