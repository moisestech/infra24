import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Client report',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return children
}
