import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Client report',
  robots: { index: false, follow: false },
}

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  return children
}
