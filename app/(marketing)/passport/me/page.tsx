import type { Metadata } from 'next'
import { PassportProfile } from '@/components/dcc/passport/PassportProfile'

export const metadata: Metadata = {
  title: 'Your Passport',
  robots: { index: false, follow: false },
}

export default function PassportProfilePage() {
  return <PassportProfile />
}
