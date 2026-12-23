import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

let hostedChain: Promise<void> = Promise.resolve()

export function enqueueHostedCrm<T>(work: () => Promise<T>): Promise<T> {
  const run = hostedChain.then(work, work)
  hostedChain = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function supabaseWorkdir(): string {
  return process.env.DCC_CRM_SUPABASE_WORKDIR?.trim() || process.cwd()
}

export function hostedDatabaseUrl(
  env: Record<string, string | undefined> = process.env
): string | undefined {
  return env.DCC_CRM_DATABASE_URL?.trim() || undefined
}

export function hostedCrmProductionConnReady(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(hostedDatabaseUrl(env))
}

export function envFromDatabaseUrl(url: string): NodeJS.ProcessEnv {
  const parsed = new URL(url)
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('Hosted CRM connection is unavailable')
  }
  const env: NodeJS.ProcessEnv = { ...process.env }
  env.PGHOST = parsed.hostname
  env.PGPORT = parsed.port || '5432'
  env.PGUSER = decodeURIComponent(parsed.username)
  env.PGPASSWORD = decodeURIComponent(parsed.password)
  env.PGDATABASE = decodeURIComponent(parsed.pathname.replace(/^\//, '') || 'postgres')
  env.PGSSLMODE = parsed.searchParams.get('sslmode') || 'require'
  env.PGCONNECT_TIMEOUT = '20'
  if (!env.PGHOST || !env.PGUSER || !env.PGDATABASE) {
    throw new Error('Hosted CRM connection is unavailable')
  }
  return env
}

export function psqlBin(): string {
  return process.env.DCC_CRM_PSQL?.trim() || '/opt/homebrew/opt/postgresql@17/bin/psql'
}

export function parseDumpEnv(script: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const line of script.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('export PG') || !trimmed.includes('=')) continue
    const assignment = trimmed.slice('export '.length)
    const eq = assignment.indexOf('=')
    const key = assignment.slice(0, eq)
    const raw = assignment.slice(eq + 1).trim()
    env[key] = raw.replace(/^"/, '').replace(/"$/, '')
  }
  if (!env.PGHOST || !env.PGUSER || !env.PGPASSWORD || !env.PGDATABASE) {
    throw new Error('Hosted CRM connection is unavailable')
  }
  env.PGSSLMODE = 'require'
  env.PGCONNECT_TIMEOUT = '20'
  return env
}

export async function hostedConnectionEnv(): Promise<NodeJS.ProcessEnv> {
  const url = hostedDatabaseUrl()
  if (url) return envFromDatabaseUrl(url)
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
    throw new Error('Hosted CRM connection is unavailable')
  }
  const { stdout } = await execFileAsync(
    'supabase',
    ['db', 'dump', '--workdir', supabaseWorkdir(), '--linked', '--yes', '--dry-run'],
    { timeout: 20000, maxBuffer: 1_000_000 }
  )
  return parseDumpEnv(stdout)
}

export function sanitizeHostedError(message: string): string {
  return message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[db-url]')
    .replace(/[A-Za-z0-9._-]+\.supabase\.(co|com)/gi, '[host]')
    .replace(/password=\S+/gi, 'password=[redacted]')
    .replace(/PGPASSWORD=\S+/gi, 'PGPASSWORD=[redacted]')
    .slice(0, 180)
}

export function pgConfigFromEnv(
  env: Record<string, string | undefined>
): Record<string, unknown> {
  if (!env.PGHOST || !env.PGUSER || !env.PGDATABASE) {
    throw new Error('Hosted CRM connection is unavailable')
  }
  return {
    host: env.PGHOST,
    port: Number(env.PGPORT || '5432'),
    user: env.PGUSER,
    password: env.PGPASSWORD,
    database: env.PGDATABASE,
    ssl: env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: Number(env.PGCONNECT_TIMEOUT || '20') * 1000,
  }
}

function firstResultText(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return ''
  const value = Object.values(rows[0] ?? {})[0]
  return value == null ? '' : String(value)
}

export async function execHostedSql(sql: string, timeout = 15000): Promise<string> {
  const env = await hostedConnectionEnv()
  const { Client } = await import('pg')
  const client = new Client({
    ...pgConfigFromEnv(env),
    connectionTimeoutMillis: timeout,
  })
  await client.connect()
  try {
    await client.query('SET ROLE postgres')
    const cleaned = sql.replace(/SET ROLE postgres\s*;/gi, '').trim()
    const result = await client.query(cleaned)
    const results = Array.isArray(result) ? result : [result]
    const last = results.at(-1)
    return firstResultText(last?.rows ?? [])
  } finally {
    await client.end()
  }
}

export async function execHostedPsql(sql: string, timeout = 15000): Promise<string> {
  return execHostedSql(sql, timeout)
}
