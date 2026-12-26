'use client'

import Link from 'next/link'
import { PASSPORT_RESOURCES } from '@/lib/dcc/passport/resources'
import { PassportShell } from './PassportShell'
import { usePassportRecord } from './usePassportRecord'
import styles from './passport.module.css'

export function PassportLearn() {
  const { record } = usePassportRecord()
  const interests = record?.interests ?? []
  const resources = interests.length
    ? PASSPORT_RESOURCES.filter((resource) => resource.interests.some((interest) => interests.includes(interest)))
    : PASSPORT_RESOURCES

  return (
    <PassportShell>
      <h1 className={styles.title}>Learn</h1>
      <p className={styles.lead}>External learning materials, DCC workshops and a simple pathway. Links are candidate resources until each URL is rechecked.</p>
      <div className={styles.footerBar}>
        <Link className={styles.primary} href="/workshops">DCC workshops</Link>
        <Link className={styles.secondary} href="/journal">DCC journal</Link>
      </div>
      <section className={styles.stack} aria-label="Learning resources">
        {resources.map((resource) => (
          <article key={resource.id} className={styles.card}>
            <h2>{resource.title}</h2>
            <p className={styles.muted}>{resource.publisher} · {resource.type} · {resource.difficulty} · {resource.access}</p>
            <p>{resource.description}</p>
            <a className={styles.secondary} href={resource.url} target="_blank" rel="noreferrer">Open</a>
          </article>
        ))}
      </section>
    </PassportShell>
  )
}
