import type { Metadata } from 'next'
import { PassportHome } from '@/components/dcc/passport/PassportHome'

export const metadata: Metadata = {
  title: 'Passport home',
  robots: { index: false, follow: false },
}

export default function PassportHomePage() {
  return <PassportHome />
}
