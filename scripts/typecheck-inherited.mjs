import { readFileSync } from 'fs'
import { spawnSync } from 'child_process'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const baseline = new Set(
  readFileSync(join(root, 'scripts/typecheck-baseline.txt'), 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
)

const result = spawnSync('npx', ['tsc', '--noEmit', '--pretty', 'false', '--incremental', 'false'], {
  cwd: root,
  encoding: 'utf8',
})
const output = `${result.stdout || ''}\n${result.stderr || ''}`
const fresh = []
for (const line of output.split('\n')) {
  if (!line.includes('error TS') || line.includes('.next/')) continue
  const match = line.match(/^(.*)\(\d+,\d+\): error (TS\d+):/)
  if (!match) continue
  const key = `${match[1]}\t${match[2]}`
  if (!baseline.has(key)) fresh.push(line.trim())
}

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
if (result.status && result.status !== 2 && fresh.length === 0 && !output.includes('error TS')) {
  console.error(output.trim())
  process.exit(result.status)
}
if (fresh.length > 0) {
  console.error(fresh.join('\n'))
  console.error(`${fresh.length} new TypeScript error locations`)
  process.exit(1)
}
console.log(`type-check ok (${baseline.size} inherited locations, no new file errors)`)
