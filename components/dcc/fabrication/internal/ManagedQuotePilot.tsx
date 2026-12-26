'use client'

import { useState } from 'react'
import { FOUNDER_MARGIN_WARNING_USD, PAYMENT_FEE_FIXED_USD, PAYMENT_FEE_RATE } from '@/lib/dcc/fabrication/economics-defaults'

const money = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
const fields = [
  { key: 'supplier', label: 'Written supplier quote (USD)' },
  { key: 'extras', label: 'Other direct costs (USD; enter 0 if none)' },
  { key: 'hours', label: 'Estimated DCC coordination hours' },
] as const

export function ManagedQuotePilot() {
  const [values, setValues] = useState({ supplier: '', extras: '', hours: '' })
  const [confirmed, setConfirmed] = useState(false)
  const [scope, setScope] = useState('')
  const valid = fields.every(({ key }) => values[key].trim() !== '' && Number.isFinite(Number(values[key])) && Number(values[key]) >= 0) &&
    Number(values.supplier) > 0 && Number(values.hours) > 0
  const costs = Number(values.supplier) + Number(values.extras)
  const hours = Number(values.hours)
  // Compare a proposed 10% markup on direct costs with a price covering the existing founder threshold.
  // Round upward to cents so the target is not underfunded by rounding.
  const simple = Math.ceil(costs * 1.1 * 100) / 100
  const target = Math.ceil((costs + hours * FOUNDER_MARGIN_WARNING_USD + PAYMENT_FEE_FIXED_USD) / (1 - PAYMENT_FEE_RATE) * 100) / 100
  const fee = (price: number) => price * PAYMENT_FEE_RATE + PAYMENT_FEE_FIXED_USD
  const contribution = (price: number) => price - costs - fee(price)
  const ready = valid && confirmed && scope.trim().length > 0
  return (
    <section className="mt-10 grid gap-8 lg:grid-cols-2">
      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Quote inputs</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Enter a non-identifying scope summary, dimensions, quantity, material, finish and delivery target. Keep private source files and client identities in the existing approved system.</p>
        <label className="block text-sm font-medium">
          Scope and assumptions
          <textarea value={scope} onChange={e => setScope(e.target.value)} rows={4} className="mt-2 block w-full rounded-lg border border-[var(--cdc-border)] bg-transparent p-3" />
        </label>
        {fields.map(({ key, label }) => (
          <label key={key} className="block text-sm font-medium">
            {label}
            <input type="number" min="0" step="0.01" value={values[key]} onChange={e => setValues(previous => ({ ...previous, [key]: e.target.value }))} className="mt-2 block w-full rounded-lg border border-[var(--cdc-border)] bg-transparent p-3 tabular-nums" />
          </label>
        ))}
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1" />
          Written supplier quote covers operator compensation, production scope and availability; remaining costs and exclusions reviewed.
        </label>
      </div>
      <div className="rounded-2xl border border-[var(--cdc-border)] p-5 sm:p-6">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--cdc-teal)]">Internal · not an issued quote</p>
        <h2 className="mt-3 text-2xl font-semibold">{ready ? 'Ready for manual review' : 'Awaiting verified inputs'}</h2>
        {!valid ? <p className="mt-4 text-sm text-neutral-500">Enter positive supplier cost and founder hours, and confirm all additional costs to compare scenarios.</p> : (
          <div className="mt-6 space-y-6">
            {[{ label: '10% coordination markup · experiment', price: simple }, { label: 'Founder-time target · comparison', price: target }].map(({ label, price }) => (
              <div key={label} className="border-t border-[var(--cdc-border)] pt-4">
                <p className="text-sm font-medium">{label}</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{money(price)}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  {[
                    ['Direct costs', costs],
                    ['Estimated payment fees', fee(price)],
                    ['DCC contribution before founder labor / overhead', contribution(price)],
                    ['Contribution per founder hour', contribution(price) / hours],
                  ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="shrink-0 tabular-nums">{money(Number(value))}</dd></div>)}
                </dl>
                {contribution(price) / hours < FOUNDER_MARGIN_WARNING_USD && <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">Below existing founder-hour warning threshold.</p>}
              </div>
            ))}
          </div>
        )}
        <p className="mt-6 text-xs leading-relaxed text-neutral-500">Illustrative comparison only. The 10% markup is a test, not an approved universal rate. Prices exclude tax and require manual review of contingency, payment terms and delivery. Values are not saved or transmitted by this worksheet.</p>
      </div>
    </section>
  )
}
