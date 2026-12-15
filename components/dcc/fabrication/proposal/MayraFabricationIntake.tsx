'use client'

import { useState, useTransition } from 'react'

type SubmissionResult = { jobId?: string | null; fallback?: boolean; error?: string }

const inputClass = 'mt-2 w-full rounded-xl border border-[var(--cdc-border)] bg-white px-3 py-3 text-sm text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100'

export function MayraFabricationIntake() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [organization, setOrganization] = useState('')
  const [projectTitle, setProjectTitle] = useState('')
  const [description, setDescription] = useState('')
  const [goal, setGoal] = useState('')
  const [dimensions, setDimensions] = useState('')
  const [quantity, setQuantity] = useState('')
  const [materials, setMaterials] = useState('')
  const [deadline, setDeadline] = useState('')
  const [referenceLinks, setReferenceLinks] = useState('')
  const [projectStage, setProjectStage] = useState<'unsure' | 'sketch_reference' | 'finished_3d_file' | 'partial_3d_file' | 'physical_object'>('unsure')
  const [consentUpdates, setConsentUpdates] = useState(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [received, setReceived] = useState<string | null>(null)

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim() || !projectTitle.trim() || description.trim().length < 10 || goal.trim().length < 4) {
      setError('Please complete the required fields so we can review the client brief.')
      return
    }
    startTransition(async () => {
      try {
        const response = await fetch('/api/dcc/fabricate/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            organization: organization.trim() || undefined,
            projectTitle: projectTitle.trim(),
            projectStage,
            description: description.trim(),
            prototypeLearning: goal.trim(),
            dimensions: dimensions.trim() || undefined,
            quantity: quantity.trim() || undefined,
            materialPreference: materials.trim() || undefined,
            deadline: deadline.trim() || undefined,
            referenceLinks: referenceLinks.trim() || undefined,
            objectIntent: 'unsure',
            isAssociate: false,
            consentUpdates,
            landingPage: '/fabricate/proposals/anthony-magnetti',
          }),
        })
        const result = (await response.json().catch(() => null)) as SubmissionResult | null
        if (!response.ok) {
          setError(result?.error ?? 'We could not submit your inquiry. Please try again.')
          return
        }
        if (!result || result.fallback || !result.jobId) {
          setError('We could not verify that this inquiry was saved. Please contact DCC directly rather than resubmitting.')
          return
        }
        setReceived(result.jobId)
      } catch {
        setError('We could not connect. Please check your connection and try again.')
      }
    })
  }

  if (received) {
    return (
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-900 dark:bg-emerald-950/30" role="status">
        <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">Client brief received</h3>
        <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">Thank you. The DCC team will review the client details before recommending production options or issuing a quote.</p>
        <p className="mt-3 font-mono text-xs text-neutral-500">Reference: {received}</p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-[var(--cdc-border)] p-5 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Client name *
          <input required maxLength={200} autoComplete="name" value={name} onChange={e => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">Email *
          <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={inputClass} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Organization (optional)
          <input maxLength={200} value={organization} onChange={e => setOrganization(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">Project name *
          <input required maxLength={200} value={projectTitle} onChange={e => setProjectTitle(e.target.value)} className={inputClass} />
        </label>
      </div>
      <label className="block text-sm font-medium">What does the client want to make? *
        <textarea required minLength={10} maxLength={4000} rows={4} value={description} onChange={e => setDescription(e.target.value)} className={inputClass} />
      </label>
      <label className="block text-sm font-medium">What should the first step learn, validate or achieve? *
        <textarea required minLength={4} maxLength={4000} rows={3} value={goal} onChange={e => setGoal(e.target.value)} className={inputClass} />
      </label>
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">What does the client have so far?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {([
            ['unsure', 'Just an idea / not sure'],
            ['sketch_reference', 'Sketches or references'],
            ['partial_3d_file', 'Partial digital model'],
            ['finished_3d_file', 'Finished 3D file'],
            ['physical_object', 'Physical sample or object'],
          ] as const).map(([value,label]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input type="radio" name="client-project-stage" checked={projectStage === value} onChange={() => setProjectStage(value)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Approximate dimensions (optional)
          <input maxLength={200} value={dimensions} onChange={e => setDimensions(e.target.value)} className={inputClass} placeholder="e.g. W × D × H, with units" />
        </label>
        <label className="block text-sm font-medium">Quantity (optional)
          <input maxLength={40} value={quantity} onChange={e => setQuantity(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">Materials or finish (optional)
          <input maxLength={500} value={materials} onChange={e => setMaterials(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm font-medium">Desired date (optional)
          <input maxLength={80} value={deadline} onChange={e => setDeadline(e.target.value)} className={inputClass} placeholder="If timing matters" />
        </label>
      </div>
      <label className="block text-sm font-medium">Reference links (optional)
        <textarea maxLength={2000} rows={2} value={referenceLinks} onChange={e => setReferenceLinks(e.target.value)} className={inputClass} placeholder="Links to reference images or files you are authorized to share" />
      </label>
      <p className="text-xs text-neutral-500">No direct file upload is available. Share only materials you have permission to provide. DCC will review the request before assigning anyone or issuing a quote.</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consentUpdates} onChange={e => setConsentUpdates(e.target.checked)} />
        The client would also like optional DCC fabrication updates. This is not required to request a quote.
      </label>
      {error ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p> : null}
      <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-full bg-neutral-900 px-6 py-3 text-sm font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
        {pending ? 'Submitting…' : 'Submit client brief'}
      </button>
      <p className="text-xs text-neutral-500">A submission is a request for review, not an order, deposit authorization or automatic DCC membership.</p>
    </form>
  )
}
