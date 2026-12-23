/**
 * One-click login bridge for dsh-antdigital-credits (spawned by the Host).
 *
 * The DSH sandbox confines children that plugin Host code spawns directly to
 * a read-only restricted token, so Edge cannot create its profile there. The
 * Host therefore launches this helper through `ctx.subprocess` — the local
 * subprocess seam runs on the harness's current (unrestricted) token inside a
 * kill-on-close Job — and this helper starts Edge with the Chrome DevTools
 * pipe (`--remote-debugging-pipe`; no TCP debugging port is ever opened),
 * polls the console cookie jar, and reports candidate Cookie headers on
 * stdout as single-line JSON events:
 *
 *   {"type":"ready"}
 *   {"type":"candidate","cookie":"a=1; b=2"}
 *   {"type":"browser-exit"}
 *   {"type":"error","code":"pipe-unavailable"}
 *
 * The Host validates every candidate against the console and stops this
 * helper (terminate → Job kill closes Edge) once one is accepted.
 */
'use strict'

const { spawn } = require('node:child_process')

const CONSOLE_BASE = 'https://maas.antdigital.com'
const CONSOLE_LOGIN_URL = CONSOLE_BASE + '/console'
const CONSOLE_COOKIE_URLS = [
  CONSOLE_BASE + '/',
  CONSOLE_LOGIN_URL,
  CONSOLE_BASE + '/onexapi/common/spi/userInfo',
]
const LOGIN_POLL_MS = 2000
const LOGIN_RECHECK_MS = 10000
const LOGIN_PIPE_PROBE_TIMEOUT_MS = 5000

/**
 * Only cookies a browser would send to maas.antdigital.com: the console's own
 * host-only cookies and cookies for the parent `.antdigital.com` domain.
 * Cookies of unrelated `*.antdigital.com` subdomains must not be replayed.
 */
function isConsoleCookieDomain(domain) {
  if (typeof domain !== 'string') return false
  const normalized = domain.toLowerCase()
  if (normalized === '.antdigital.com') return true
  const host = normalized.replace(/^\./, '')
  return host === 'maas.antdigital.com'
}

/**
 * Build a Cookie request header from the browser's cookie jar. Only cookies
 * belonging to antdigital.com are kept; duplicate names prefer the longest
 * (most specific) path, and expired entries are dropped.
 */
function cookieHeaderFromJar(cookies) {
  if (!Array.isArray(cookies)) return ''
  const now = Date.now()
  const byName = new Map()
  for (const cookie of cookies) {
    if (!cookie || typeof cookie.name !== 'string' || typeof cookie.value !== 'string') continue
    if (cookie.name === '' || cookie.value === '') continue
    if (!isConsoleCookieDomain(cookie.domain)) continue
    if (typeof cookie.expires === 'number' && cookie.expires > 0 && cookie.expires * 1000 <= now) continue
    const cookiePath = typeof cookie.path === 'string' && cookie.path !== '' ? cookie.path : '/'
    const score = cookiePath === '/' ? 100000 : cookiePath.length
    const previous = byName.get(cookie.name)
    if (previous === undefined || score > previous.score) byName.set(cookie.name, { cookie, score })
  }
  return [...byName.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([cookieName, entry]) => cookieName + '=' + entry.cookie.value)
    .join('; ')
}

/**
 * Build the Cookie header from Network.getCookies' answer for the console
 * URLs. The browser already selected path/secure-appropriate cookies and
 * returned them in the order it would send them, so keep that order instead
 * of re-sorting or reading the whole browser cookie jar.
 */
function cookieHeaderFromCookies(cookies) {
  if (!Array.isArray(cookies)) return ''
  const now = Date.now()
  const parts = []
  for (const cookie of cookies) {
    if (!cookie || typeof cookie.name !== 'string' || typeof cookie.value !== 'string') continue
    if (cookie.name === '' || cookie.value === '') continue
    if (!isConsoleCookieDomain(cookie.domain)) continue
    if (typeof cookie.expires === 'number' && cookie.expires > 0 && cookie.expires * 1000 <= now) continue
    parts.push(cookie.name + '=' + cookie.value)
  }
  return parts.join('; ')
}

/** Split NUL-delimited CDP pipe messages; leftover bytes come back as `rest`. */
function parsePipeMessages(buffered, chunk) {
  const data = buffered.length === 0 ? chunk : Buffer.concat([buffered, chunk])
  const messages = []
  let start = 0
  while (true) {
    const at = data.indexOf(0, start)
    if (at === -1) break
    if (at > start) messages.push(data.subarray(start, at).toString('utf8'))
    start = at + 1
  }
  return { messages, rest: start === 0 ? data : (start < data.length ? data.subarray(start) : Buffer.alloc(0)) }
}

/** Edge/Chrome argv: the DevTools pipe and a dedicated profile, nothing else. */
function loginBrowserArgs(profileDir, consoleUrl) {
  return [
    '--remote-debugging-pipe',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--window-size=1180,860',
    '--new-window',
    consoleUrl,
  ]
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Chrome DevTools Protocol client over `--remote-debugging-pipe` stdio fds:
 * requests go to child fd 3, replies arrive on fd 4 as NUL-terminated JSON.
 */
function connectCdpPipe(child) {
  const writeStream = child.stdio[3]
  const readStream = child.stdio[4]
  if (!writeStream || !readStream) throw new Error('DevTools pipe descriptors are unavailable')
  const pending = new Map()
  let nextId = 1
  let buffered = Buffer.alloc(0)
  let closed = false
  const settlePending = (error) => {
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
  }
  const destroy = () => {
    for (const stream of [writeStream, readStream]) {
      try { stream.destroy() } catch { /* ignore */ }
    }
  }
  readStream.on('data', (chunk) => {
    const { messages, rest } = parsePipeMessages(buffered, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    buffered = rest
    for (const text of messages) {
      let message
      try { message = JSON.parse(text) } catch { continue }
      if (message === null || typeof message !== 'object' || typeof message.id !== 'number') continue
      const entry = pending.get(message.id)
      if (entry === undefined) continue
      pending.delete(message.id)
      if (message.error !== undefined) entry.reject(new Error(message.error.message || 'DevTools call failed'))
      else entry.resolve(message.result)
    }
  })
  readStream.on('error', () => { closed = true; settlePending(new Error('DevTools connection failed')) })
  writeStream.on('error', () => { closed = true; settlePending(new Error('DevTools connection failed')) })
  readStream.on('close', () => { closed = true; settlePending(new Error('DevTools connection closed')) })
  return {
    call(method, params = {}) {
      if (closed) return Promise.reject(new Error('DevTools connection closed'))
      const id = nextId
      nextId += 1
      return new Promise((resolveCall, rejectCall) => {
        const callTimer = setTimeout(() => {
          pending.delete(id)
          rejectCall(new Error('DevTools call timed out'))
        }, 5000)
        pending.set(id, {
          resolve: (value) => { clearTimeout(callTimer); resolveCall(value) },
          reject: (error) => { clearTimeout(callTimer); rejectCall(error) },
        })
        try {
          writeStream.write(Buffer.from(JSON.stringify({ id, method, params }) + '\0', 'utf8'))
        } catch (error) {
          clearTimeout(callTimer)
          pending.delete(id)
          rejectCall(error instanceof Error ? error : new Error(String(error)))
        }
      })
    },
    close() {
      if (closed) return
      closed = true
      destroy()
    },
  }
}

function emit(event) {
  try { process.stdout.write(JSON.stringify(event) + '\n') } catch { /* the Host is gone; nothing to report to */ }
}

async function run() {
  const [edgeExe, profileDir, consoleUrl] = process.argv.slice(2)
  if (!edgeExe || !profileDir || !consoleUrl) {
    emit({ type: 'error', code: 'bad-args' })
    process.exit(1)
  }
  let child
  try {
    child = spawn(edgeExe, loginBrowserArgs(profileDir, consoleUrl), {
      stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
      windowsHide: false,
    })
  } catch {
    emit({ type: 'error', code: 'browser-start' })
    process.exit(1)
  }
  child.once('error', () => {
    emit({ type: 'error', code: 'browser-start' })
    process.exit(1)
  })
  let cdp
  try {
    cdp = connectCdpPipe(child)
  } catch {
    emit({ type: 'error', code: 'pipe-unavailable' })
    process.exit(1)
  }
  // Readiness is decided by the pipe itself: the fds exist as soon as the
  // child spawns, so a Browser.getVersion answer proves the pipe works.
  let ready = false
  try {
    ready = await Promise.race([
      cdp.call('Browser.getVersion').then(() => true),
      delay(LOGIN_PIPE_PROBE_TIMEOUT_MS).then(() => false),
    ])
  } catch { ready = false }
  if (!ready) {
    emit({ type: 'error', code: 'pipe-unavailable' })
    try { cdp.close() } catch { /* ignore */ }
    try { child.kill() } catch { /* ignore */ }
    process.exit(1)
  }
  emit({ type: 'ready' })
  child.once('exit', () => {
    emit({ type: 'browser-exit' })
    try { cdp.close() } catch { /* ignore */ }
    process.exit(0)
  })
  let lastCookie = ''
  let lastEmitAt = 0
  const poll = async () => {
    try {
      // Browser-level cookie store: `Storage.getCookies` exists on every
      // browser connection — WebSocket and pipe alike — and needs no domain
      // enable. `Network.getCookies` is page-scoped on recent Chromium builds
      // (it does not exist at the browser target) and stays as a legacy fallback.
      let result
      try {
        result = await cdp.call('Storage.getCookies')
      } catch {
        result = await cdp.call('Network.getCookies', { urls: CONSOLE_COOKIE_URLS })
      }
      const cookie = cookieHeaderFromJar(result && result.cookies)
      if (cookie !== '' && (cookie !== lastCookie || Date.now() - lastEmitAt >= LOGIN_RECHECK_MS)) {
        lastCookie = cookie
        lastEmitAt = Date.now()
        emit({ type: 'candidate', cookie })
      }
    } catch { /* keep polling until the browser exits or the Host stops us */ }
  }
  setInterval(() => { void poll() }, LOGIN_POLL_MS)
  void poll()
}

if (require.main === module) {
  run().catch(() => process.exit(1))
}

module.exports = {
  isConsoleCookieDomain,
  cookieHeaderFromJar,
  cookieHeaderFromCookies,
  parsePipeMessages,
  loginBrowserArgs,
}
