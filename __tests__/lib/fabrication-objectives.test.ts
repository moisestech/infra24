import { clientObjectiveView, operatorObjectiveView, staffJobObjective, objectiveForStage } from '@/lib/dcc/fabrication-os/objectives'
import { OPERATING_STAGES, OPERATING_STAGE_EXCEPTIONS, type FabricationJob, type FabricationRun, type QuoteLine } from '@/lib/dcc/fabrication-os/domain'

const job: FabricationJob = {
  id: 'job-a', jobCode: 'DEMO-A', jobName: 'Internal title', projectTitle: 'Example prototype',
  customerId: 'client-a', operatingStage: 'Assigned / Claimed', serviceIds: [], intendedMachineIds: ['secret-machine'],
  internalNotes: 'SECRET_MARGIN', clientNotes: 'Client-approved note', scope: 'One prototype',
  paymentState: 'Paid', documentationPermission: false, portfolioPermission: false,
  fileReceived: true, technicalReview: true, materialConfirmation: true, prototypeScoping: true,
}
const run: FabricationRun = {
  id: 'run-a', jobId: job.id, runNumber: 1, operatorId: 'operator-a', status: 'Assigned',
  fileVersion: 'v01', material: 'PLA', notes: 'SECRET_RUN_NOTE', settingsRef: 'SECRET_SETTINGS_REF',
}
const line: QuoteLine = { id: 'line-b', jobId: 'job-b', label: 'OTHER_CLIENT_QUOTE', category: 'fabrication', quantity: 1, unitAmount: 20, amount: 20, sort: 1 }

describe('fabrication objective projections', () => {
  it('covers all domain stages with an owner and evidence criterion', () => {
    for (const stage of [...OPERATING_STAGES, ...OPERATING_STAGE_EXCEPTIONS]) {
      expect(objectiveForStage(stage).owner).toBeTruthy()
      expect(objectiveForStage(stage).evidence).toBeTruthy()
    }
  })
  it('never interprets legacy Paid as a production milestone', () => {
    const view = staffJobObjective({ stage: 'Paid' })
    expect(view.stage).toBeNull()
    expect(view.evidenceVerified).toBe(false)
  })
  it('maps known scoping labels without certifying evidence', () => {
    const view = staffJobObjective({ stage: 'Scoping', blocker: 'Model not confirmed' })
    expect(view.stage).toBe('Scoped')
    expect(view.recordedBlocker).toBe('Model not confirmed')
    expect(view.evidenceVerified).toBe(false)
  })
  it('fails closed for unknown legacy statuses', () => {
    expect(staffJobObjective({ stage: 'unrecognized' }).stage).toBeNull()
  })
  it('requires exact client ownership and excludes foreign quote lines and internal fields', () => {
    expect(clientObjectiveView(undefined, job)).toBeNull()
    expect(clientObjectiveView('other-client', job)).toBeNull()
    const view = clientObjectiveView('client-a', job, [line])
    expect(view?.quoteLines).toEqual([])
    expect(JSON.stringify(view)).not.toContain('SECRET_MARGIN')
    expect(JSON.stringify(view)).not.toContain('secret-machine')
  })
  it('limits operators to exact run assignment and same job', () => {
    expect(operatorObjectiveView(undefined, job, [run])).toEqual([])
    expect(operatorObjectiveView('other-operator', job, [run])).toEqual([])
    expect(operatorObjectiveView('operator-a', job, [run, { ...run, id: 'foreign', jobId: 'job-b' }, { ...run, id: 'unassigned', operatorId: undefined }])).toHaveLength(1)
    const view = JSON.stringify(operatorObjectiveView('operator-a', job, [run]))
    expect(view).not.toContain('SECRET')
    expect(view).not.toContain('client-a')
    expect(view).not.toContain('paymentState')
  })
  it('shows holds explicitly and prevents restart instructions for held runs', () => {
    const held: FabricationJob = { ...job, operatingStage: 'On Hold', heldStage: 'Assigned / Claimed' }
    expect(clientObjectiveView('client-a', held)?.onHold).toBe(true)
    expect(operatorObjectiveView('operator-a', held, [run])[0].nextAction).toMatch(/Do not start/)
  })
})
