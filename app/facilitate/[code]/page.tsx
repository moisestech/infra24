import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FacilitatorConsole } from '@/components/workshop-engine/FacilitatorConsole'
import { getLiveSessionByCode } from '@/lib/workshop-engine/session-store'
import { normalizeJoinCode } from '@/lib/workshop-engine/join-code'
import { headers } from 'next/headers'

type Props = { params: Promise<{ code: string }> }

function originFromHeaders(h: Headers): string {
  const host = h.get('x-forwarded-host') || h.get('host')
  const proto = h.get('x-forwarded-proto') || 'https'
  if (!host) return process.env.NEXT_PUBLIC_APP_URL || 'https://www.dcc.miami'
  return `${proto}://${host}`
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { code } = await props.params
  return {
    title: `Facilitate ${normalizeJoinCode(code)}`,
    robots: { index: false, follow: false },
  }
}

export default async function FacilitatePage(props: Props) {
  const { code: raw } = await props.params
  const code = normalizeJoinCode(raw)
  const session = await getLiveSessionByCode(code)
  if (!session) notFound()
  const h = await headers()
  const origin = originFromHeaders(h)

  return (
    <FacilitatorConsole code={session.joinCode} initialSession={session} origin={origin} />
  )
}
