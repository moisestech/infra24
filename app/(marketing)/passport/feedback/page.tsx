import type { Metadata } from 'next'
import { PassportFeedbackForm } from '@/components/dcc/passport/PassportFeedbackForm'

export const metadata: Metadata = {
  title: 'Passport feedback',
  robots: { index: false, follow: false },
}

export default function PassportFeedbackPage() {
  return <PassportFeedbackForm />
}
