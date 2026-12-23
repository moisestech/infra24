import { createHash, randomBytes } from 'node:crypto'
import { accessDecision } from './client-report.mjs'

const failures = new Map()
const WINDOW_MS = 10 * 60 * 1000
const LIMIT = 10

export function mintReportToken() {
  return randomBytes(32).toString('base64url')
}

export function hashReportToken(token) {
  return createHash('sha256').update(String(token)).digest('hex')
}

export function reportAccessDecision(grant, nowIso) {
  return accessDecision(grant, nowIso)
}

export function noteReportFailure(key, now = Date.now()) {
  const recent = (failures.get(key) || []).filter((stamp) => now - stamp < WINDOW_MS)
  recent.push(now)
  failures.set(key, recent)
  return recent.length
}

export function reportExchangeLimited(key, now = Date.now()) {
  const recent = (failures.get(key) || []).filter((stamp) => now - stamp < WINDOW_MS)
  failures.set(key, recent)
  return recent.length >= LIMIT
}

export function resetReportFailures() {
  failures.clear()
}
