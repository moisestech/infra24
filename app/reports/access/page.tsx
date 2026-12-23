'use client'

import { useEffect } from 'react'
import { exchangeFragmentInBrowser } from '@/lib/ops/report-fragment-exchange.mjs'

export default function ReportAccessPage() {
  useEffect(() => {
    void exchangeFragmentInBrowser({
      hash: window.location.hash,
      replaceState: (path: string) => {
        window.history.replaceState(null, '', path)
      },
      postToken: async (token: string) => {
        await fetch('/reports/access/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          cache: 'no-store',
          body: JSON.stringify({ token }),
        })
      },
      assign: (path: string) => {
        window.location.replace(path)
      },
    })
  }, [])

  return (
    <main className="mx-auto min-h-screen max-w-3xl overflow-x-hidden px-4 py-6">
      <h1 className="text-2xl font-semibold">Opening report</h1>
      <p className="mt-3 text-sm leading-6">This report is being opened.</p>
    </main>
  )
}
