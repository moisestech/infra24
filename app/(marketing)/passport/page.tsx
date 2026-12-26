import type { Metadata } from 'next'
import { EarlyAccessJourney } from '@/components/dcc/passport/EarlyAccessJourney'

export const metadata: Metadata = {
  title: 'DCC Passport',
  description: 'Explore digital culture with a private DCC Passport.',
  robots: { index: false, follow: false },
}

export default function PassportWelcomePage() {
  return <EarlyAccessJourney />
}
