'use client'

import { useState } from 'react'
import { OPS_BUILD } from '@/lib/ops/build-info'

const VIEWS = ['Schedule', 'Availability', 'Actions'] as const

export function OperationsWorkspace({ slug }: { slug: string }) {
  const [view, setView] = useState<(typeof VIEWS)[number]>('Schedule')
  const [message, setMessage] = useState('No local operations database is connected from this browser session.')

  async function submit(action: string, body: Record<string, string>) {
    const response = await fetch(`/api/organizations/${slug}/operations`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...body }),
    })
    const payload = await response.json()
    setMessage(response.ok ? 'Saved to the local operations database.' : payload.error || 'Request denied')
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-6">
      <p className="text-sm text-neutral-500">DMINTI institutional operations</p>
      <h1 className="mt-1 text-2xl font-semibold">Coordinator workspace</h1>
      <p className="mt-3 text-sm leading-6">{message}</p>
      <div className="mt-4 flex gap-2" role="tablist">
        {VIEWS.map((item) => (
          <button
            key={item}
            type="button"
            className="rounded-md border px-4 py-3 text-sm"
            aria-selected={view === item}
            onClick={() => setView(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {view === 'Schedule' && (
        <form
          className="mt-6 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            void submit('propose', {
              subjectId: String(data.get('subjectId') || ''),
              startsAt: String(data.get('startsAt') || ''),
              endsAt: String(data.get('endsAt') || ''),
            })
          }}
        >
          <h2 className="text-lg font-medium">Schedule</h2>
          <input name="subjectId" placeholder="Synthetic fellow id" className="w-full rounded-md border px-3 py-3" />
          <input name="startsAt" placeholder="2026-12-12T16:00:00Z" className="w-full rounded-md border px-3 py-3" />
          <input name="endsAt" placeholder="2026-12-12T21:00:00Z" className="w-full rounded-md border px-3 py-3" />
          <button type="submit" className="rounded-md border px-4 py-3 text-sm">Propose assignment</button>
        </form>
      )}
      {view === 'Availability' && (
        <form
          className="mt-6 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            void submit('availability', {
              subjectId: String(data.get('subjectId') || ''),
              sourceKey: String(data.get('sourceKey') || ''),
              weekday: String(data.get('weekday') || ''),
            })
          }}
        >
          <h2 className="text-lg font-medium">Availability</h2>
          <p className="text-sm">Unknown availability stays unknown. A row here is not an accepted shift.</p>
          <input name="subjectId" placeholder="Synthetic fellow id" className="w-full rounded-md border px-3 py-3" />
          <input name="sourceKey" placeholder="source key" className="w-full rounded-md border px-3 py-3" />
          <input name="weekday" placeholder="weekday 0-6" className="w-full rounded-md border px-3 py-3" />
          <button type="submit" className="rounded-md border px-4 py-3 text-sm">Save availability</button>
        </form>
      )}
      {view === 'Actions' && (
        <section className="mt-6 space-y-2 text-sm leading-6">
          <h2 className="text-lg font-medium">Actions</h2>
          <p>Missing availability, unconfirmed assignments, uncovered intervals, and pending approvals are derived from the saved records.</p>
        </section>
      )}
      <footer className="mt-8 text-xs text-neutral-500">
        {OPS_BUILD.version} · {OPS_BUILD.commit} · {OPS_BUILD.environment} · schema {OPS_BUILD.schema}
      </footer>
    </main>
  )
}
