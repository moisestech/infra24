import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HOSTED_CA_SHA256 = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
const HOSTED_CA_PATH = join(dirname(fileURLToPath(import.meta.url)), 'certs/prod-ca-2021.crt')

let hostedCa

function loadHostedCa() {
  if (hostedCa) return hostedCa
  const pem = readFileSync(HOSTED_CA_PATH)
  const digest = createHash('sha256').update(pem).digest('hex')
  if (digest !== HOSTED_CA_SHA256) {
    throw new Error('hosted database CA does not match the pinned Supabase certificate')
  }
  hostedCa = pem.toString('utf8')
  return hostedCa
}

export function sslForMode(mode) {
  if (mode !== 'hosted') return false
  return { rejectUnauthorized: true, ca: loadHostedCa() }
}
