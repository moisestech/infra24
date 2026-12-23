import { cookies } from 'next/headers'
import { ClientReport } from '@/components/ops/ClientReport'
import { loadClientReport } from '@/lib/ops/report-session.mjs'

export const dynamic = 'force-dynamic'

function Unavailable() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl overflow-x-hidden px-4 py-6">
      <h1 className="text-2xl font-semibold">Report unavailable</h1>
      <p className="mt-3 text-sm leading-6">This report is not available.</p>
    </main>
  )
}

export default async function ReportViewPage() {
  const cookieStore = await cookies()
  const grantId = cookieStore.get('ops_report')?.value || ''
  let loaded: { decision: string; report: unknown } = { decision: 'missing', report: null }
  try {
    loaded = await loadClientReport(grantId)
  } catch {
    loaded = { decision: 'missing', report: null }
  }
  if (loaded.decision !== 'ok' || !loaded.report) return <Unavailable />
  return <ClientReport report={loaded.report as Parameters<typeof ClientReport>[0]['report']} />
}
