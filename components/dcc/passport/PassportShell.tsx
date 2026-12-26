'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import styles from './passport.module.css'

const NAV = [
  { href: '/passport/home', label: 'Home' },
  { href: '/network/community', label: 'Network' },
  { href: '/passport/learn', label: 'Learn' },
  { href: '/passport/me', label: 'Passport' },
]

export function PassportShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  return (
    <div className={styles.shell}>
      <p className={styles.kicker}>DCC Passport · Early access</p>
      <nav className={styles.nav} aria-label="Passport">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={styles.navLink}
            aria-current={pathname === item.href ? 'page' : undefined}
          >
            {item.label}
          </Link>
        ))}
        <Link href="/passport/feedback" className={styles.navLink} aria-current={pathname === '/passport/feedback' ? 'page' : undefined}>
          Feedback
        </Link>
      </nav>
      {children}
    </div>
  )
}
