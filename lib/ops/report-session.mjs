import { grantMatchesTenant, presentReport } from './client-report.mjs'
import { readGrantByHash, readGrantById, readLatestReport, setTenant, withRestrictedSession } from './local-store.mjs'
import { hashReportToken, reportAccessDecision } from './report-access.mjs'

function nowStamp() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

export async function openReportGrant(token, nowIso = nowStamp()) {
  const grant = await withRestrictedSession(() => readGrantByHash(hashReportToken(token)))
  const decision = reportAccessDecision(grant, nowIso)
  if (decision !== 'ok' || !grantMatchesTenant(grant, grant.orgId)) return { decision, grant: null }
  return { decision, grant }
}

export async function loadClientReport(grantId, nowIso = nowStamp()) {
  if (!grantId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(grantId))) {
    return { decision: 'missing', report: null }
  }
  return withRestrictedSession(async () => {
    const grant = await readGrantById(grantId)
    const decision = reportAccessDecision(grant, nowIso)
    if (decision !== 'ok') return { decision, report: null }
    await setTenant(grant.orgId, 'report-reader', '')
    const stored = await readLatestReport(grant.orgId, grant.startsOn, grant.endsOn)
    if (!stored) return { decision: 'empty', report: null }
    return { decision: 'ok', report: presentReport(stored, grant) }
  })
}
