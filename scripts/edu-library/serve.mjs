import { createReadStream, existsSync, statSync } from 'fs'
import { createServer } from 'http'
import { extname, join, normalize, resolve, sep } from 'path'
import { fileURLToPath } from 'url'

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const DIST = resolve(process.env.EDU_LIBRARY_DIST || join(ROOT, 'previews/edu-library/dist'))
const PORT = Number(process.env.EDU_LIBRARY_PORT || 4179)
const HOST = '127.0.0.1'

const BLOCKED = ['/api', '/o', '/passport', '/sign-in', '/sign-up', '/admin', '/facilitate', '/present', '/session', '/learn']
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function isBlocked(pathname) {
  return BLOCKED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

function safeJoin(requestPath) {
  const decoded = decodeURIComponent(requestPath.split('?')[0] || '/')
  if (decoded.includes('\0') || decoded.includes('..')) return null
  const normalized = normalize(decoded).replace(/^(\.\.[/\\])+/, '')
  const absolute = resolve(DIST, `.${normalized}`)
  if (absolute !== DIST && !absolute.startsWith(DIST + sep)) return null
  return absolute
}

function send(res, status, filePath) {
  res.writeHead(status, {
    'Content-Type': TYPES[extname(filePath)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  createReadStream(filePath).pipe(res)
}

function sendNotFound(res) {
  const notFound = join(DIST, '404.html')
  if (existsSync(notFound)) {
    send(res, 404, notFound)
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not Found')
}

const server = createServer((req, res) => {
  const host = (req.headers.host || '').split(':')[0]
  if (host !== '127.0.0.1' && host !== 'localhost') {
    sendNotFound(res)
    return
  }

  const urlPath = (req.url || '/').split('?')[0] || '/'
  if (urlPath.includes('..') || isBlocked(urlPath)) {
    sendNotFound(res)
    return
  }

  const target = safeJoin(urlPath)
  if (!target) {
    sendNotFound(res)
    return
  }

  let filePath = target
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = join(filePath, 'index.html')
  } else if (!extname(filePath) && existsSync(`${filePath}/index.html`)) {
    filePath = `${filePath}/index.html`
  }

  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    sendNotFound(res)
    return
  }

  send(res, 200, filePath)
})

server.listen(PORT, HOST, () => {
  console.log(`EDU library preview http://${HOST}:${PORT}`)
})
