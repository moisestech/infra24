import type { Metadata } from 'next'
import { PassportLearn } from '@/components/dcc/passport/PassportLearn'

export const metadata: Metadata = {
  title: 'Passport learn',
  robots: { index: false, follow: false },
}

export default function PassportLearnPage() {
  return <PassportLearn />
}
