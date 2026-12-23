/**
 * Host half of dsh-antdigital-credits.
 *
 * Keeps the AntDigital MaaS console Cookie in a plugin-owned credential
 * record (`dsh-antdigital-credits/console-cookie`) and answers the plugin
 * routes for the Client: `GET /status` reads the Token Plan credit overview,
 * `POST /cookie` validates and stores or clears a pasted Cookie, and
 * `POST /login` starts a dedicated Edge/Chrome window that signs in to the
 * console, captures its Cookie through the Chrome DevTools pipe (`--remote-
 * debugging-pipe`; a loopback debugging port is only a per-login fallback
 * when the pipe is unavailable), verifies it and stores it. The Cookie never travels back to the browser and the console is
 * only ever contacted from the Host. Every route requires an authenticated
 * DSH owner request through `ctx.connection.admit()`; there is no
 * unauthenticated local fallback.
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const CONSOLE_BASE = 'https://maas.antdigital.com'
const CONSOLE_LOGIN_URL = CONSOLE_BASE + '/console'
const CONSOLE_COOKIE_URLS = [
  CONSOLE_BASE + '/',
  CONSOLE_LOGIN_URL,
  CONSOLE_BASE + '/onexapi/common/spi/userInfo',
]
const ROUTE_BASE = '/plugins/dsh-antdigital-credits'
const COOKIE_RECORD = 'dsh-antdigital-credits/console-cookie'
const LEGACY_COOKIE_REF = 'ANTDIGITAL_CONSOLE_COOKIE'
const PLUGIN_VERSION = '1.3.4'
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000
const LOGIN_POLL_MS = 2000
const LOGIN_RECHECK_MS = 10000
const LOGIN_START_TIMEOUT_MS = 20000
const LOGIN_PIPE_PROBE_TIMEOUT_MS = 5000
const STATUS_CACHE_TTL_MS = 15000
const STATUS_FRESH_THROTTLE_MS = 2000
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const FETCH_TIMEOUT_MS = 15000
const BODY_LIMIT_BYTES = 128 * 1024
const CONSOLE_RESPONSE_LIMIT_BYTES = 8 * 1024 * 1024
const DEVTOOLS_PATH_LIMIT = 256

export const name = 'dsh-antdigital-credits'
export const inject = ['webServer', 'credentials', 'connection']

// --- HTTP helpers ----------------------------------------------------------

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(payload)
}

function isJsonContentType(value) {
  return typeof value === 'string' && value.split(';', 1)[0].trim().toLowerCase() === 'application/json'
}

function isLocalHostname(name) {
  let host = String(name).toLowerCase().replace(/^\[|\]$/g, '')
  const zoneAt = host.indexOf('%')
  if (zoneAt !== -1) host = host.slice(0, zoneAt)
  if (host.startsWith('::ffff:')) {
    const tail = host.slice('::ffff:'.length)
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(tail)) host = tail
  }
  return host === 'localhost' || host === '::1' || /^127(?:\.\d{1,3}){3}$/.test(host)
}

function isLoopbackRemote(req) {
  const address = req?.socket?.remoteAddress
  return typeof address === 'string' && address !== '' && isLocalHostname(address)
}

/**
 * Route owners are responsible for the owner principal check on both host
 * generations. DSH 0.3.0+ performs source and credential verification for the
 * route's declared `auth` policy inside WebServer and hands the admitted Peer
 * to the handler; the plugin then only narrows to the owner principal. On
 * DSH 0.2.2-rc.5 the webServer has no route-level auth and passes no peer, so
 * the plugin asks `connection.admit` for the same browser/API authentication
 * and Host/Origin trust fence the `/api` bridge uses. There is deliberately
 * no unauthenticated fallback on either generation.
 */
function authorizeRequest(ctx, req, peer) {
  if (peer !== undefined) {
    if (peer?.principal?.kind !== 'owner') {
      return { ok: false, status: 403, code: 'owner-required', message: '仅允许 DSH 所有者访问' }
    }
    return { ok: true }
  }
  let admission
  try {
    admission = ctx.connection.admit(req)
  } catch (error) {
    ctx.logger?.warn?.('antdigital-credits: request admission failed', error)
    return { ok: false, status: 401, code: 'auth-required', message: 'DSH 登录态不可用，请重新打开 DSH 页面' }
  }
  if (admission !== null && typeof admission === 'object' && 'rejection' in admission) {
    const status = admission.rejection === 401 ? 401 : 403
    return status === 401
      ? { ok: false, status, code: 'auth-required', message: 'DSH 登录态已失效，请重新打开 DSH 页面' }
      : { ok: false, status, code: 'forbidden', message: '仅允许来自 DSH 页面的请求' }
  }
  if (admission?.peer?.principal?.kind !== 'owner') {
    return { ok: false, status: 403, code: 'owner-required', message: '仅允许 DSH 所有者访问' }
  }
  return { ok: true }
}

function rejectRequest(res, auth) {
  return sendJson(res, auth.status, { ok: false, code: auth.code, message: auth.message })
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > BODY_LIMIT_BYTES) {
        settled = true
        reject(new Error('request body too large'))
        req.pause()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (settled) return
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        const value = text === '' ? {} : JSON.parse(text)
        if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('request body must be a JSON object')
        settled = true
        resolve(value)
      } catch (error) {
        settled = true
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
    req.on('error', (error) => {
      if (!settled) {
        settled = true
        reject(error)
      }
    })
  })
}

// --- Console helpers -------------------------------------------------------

/**
 * Read a Cookie value out of whatever the user pasted: a bare Cookie value, a
 * `Cookie: ...` header line, a whole "Copy request headers" block, or a cURL /
 * PowerShell request snippet. Everything after a line break is not part of the
 * Cookie value, so a multi-line paste must be narrowed to its cookie line.
 *
 * Parsing is line-scoped on purpose: every pattern runs per line with
 * non-backtracking character classes, so a pathological multi-megabyte paste
 * costs linear time instead of the quadratic backtracking a whole-input
 * `[\s\S]*?` scan would risk.
 */
function normalizeCookie(value) {
  if (typeof value !== 'string') return ''
  const lines = value.replace(/\r\n?/g, '\n').split('\n')
  const findInLines = (pattern) => {
    for (const line of lines) {
      const match = pattern.exec(line)
      if (match !== null) return match
    }
    return null
  }
  let match = findInLines(/(?:^|\s)(?:-H|--header)\s+(['"])cookie\s*:\s*([^'"\n]*)\1/i)
  let captured = match !== null ? match[2] : null
  if (captured === null) {
    match = findInLines(/(?:^|\s)(?:-b|--cookie)\s+(['"])([^'"\n]*)\1/i)
    if (match !== null) captured = match[2]
  }
  if (captured === null) {
    match = findInLines(/["']cookie["']\s*=\s*["']([^"'\n]*)["']/i)
    if (match !== null) captured = match[1]
  }
  if (captured === null) {
    // PowerShell hashtable form with a bare key: `@{ cookie = "…" }`.
    match = findInLines(/(?:^|\s)cookie\s*=\s*["']([^"'\n]*)["']/i)
    if (match !== null) captured = match[1]
  }
  if (captured === null) {
    match = findInLines(/^\s*cookie\s*:\s*(.+)$/i)
    if (match !== null) captured = match[1]
  }
  if (captured === null) captured = value
  let raw = captured.trim().replace(/^cookie\s*:\s*/i, '')
  return raw.replace(/\s+/g, ' ').trim()
}

function num(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function findTenantId(json) {
  const seen = new Set()
  const walk = (value, depth) => {
    if (depth > 8 || value === null || typeof value !== 'object') return ''
    if (seen.has(value)) return ''
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = walk(item, depth + 1)
        if (found) return found
      }
      return ''
    }
    for (const [key, entry] of Object.entries(value)) {
      if (/^tenantid$/i.test(key) && (typeof entry === 'string' || typeof entry === 'number')) {
        const id = String(entry).trim()
        if (id) return id
      }
    }
    for (const entry of Object.values(value)) {
      const found = walk(entry, depth + 1)
      if (found) return found
    }
    return ''
  }
  return walk(json, 0)
}

/**
 * Read the response body with a size cap so a hostile console answer cannot
 * balloon Host memory; oversized or unreadable bodies surface as body `null`.
 */
async function readBoundedBodyText(response, maxBytes) {
  const reader = response.body?.getReader?.()
  if (typeof reader?.read !== 'function') {
    const text = await response.text()
    return text.length * 2 > maxBytes ? undefined : text
  }
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      try { await reader.cancel() } catch { /* ignore */ }
      return undefined
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

async function consoleGet(path, cookie) {
  const response = await fetch(CONSOLE_BASE + path, {
    method: 'GET',
    headers: {
      accept: 'application/json',
      cookie,
      referer: CONSOLE_BASE + '/',
      'user-agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  let body = null
  try {
    const text = await readBoundedBodyText(response, CONSOLE_RESPONSE_LIMIT_BYTES)
    if (text) body = JSON.parse(text)
  } catch {
    body = null
  }
  return { status: response.status, ok: response.ok, body }
}

function sessionInvalid(result) {
  if (result.status === 401 || result.status === 403) return true
  const body = result.body
  if (body && typeof body === 'object' && body.success === false) {
    if (Number(body.errorCode) === 10002) return true
    if (typeof body.errorMsg === 'string' && /^forbidden$/i.test(body.errorMsg.trim())) return true
    if (typeof body.errorDetail === 'string' && /verifyUserSession failed/i.test(body.errorDetail)) return true
  }
  return false
}

/** Ask the console who owns this Cookie; a tenant id proves the session works. */
async function probeCookie(cookie) {
  let user
  try {
    user = await consoleGet('/onexapi/common/spi/userInfo', cookie)
  } catch {
    noteConsoleFailure({ ok: false, code: 'network' })
    return { ok: false, code: 'network' }
  }
  if (sessionInvalid(user)) {
    noteConsoleReachable()
    return { ok: false, code: 'cookie-invalid' }
  }
  if (!user.ok) {
    if (user.status >= 500) noteConsoleFailure({ ok: false, code: 'console-error' })
    else noteConsoleReachable()
    return { ok: false, code: 'console-error', status: user.status }
  }
  noteConsoleReachable()
  const tenantId = findTenantId(user.body)
  if (tenantId === '') return { ok: false, code: 'no-tenant' }
  return { ok: true, tenantId }
}

/**
 * Only cookies a browser would send to maas.antdigital.com: the console's own
 * host-only cookies and cookies for the parent `.antdigital.com` domain. Cookies
 * of unrelated `*.antdigital.com` subdomains must not be replayed to the console.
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
 * returned them in the order it would send them, so keep that order instead of
 * re-sorting or reading the whole browser cookie jar.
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

function packagesArray(body) {
  const data = body && typeof body === 'object' ? body.data : undefined
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    for (const key of ['list', 'records', 'packages']) {
      if (Array.isArray(data[key])) return data[key]
    }
  }
  if (Array.isArray(body)) return body
  return []
}

function parseTime(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null
    return value < 1e11 ? value * 1000 : value
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const ms = Date.parse(value.trim())
    return Number.isFinite(ms) ? ms : null
  }
  return null
}

function earliestExpiry(packages, data, now) {
  let best = null
  const consider = (ms) => {
    if (ms !== null && (best === null || ms < best)) best = ms
  }
  for (const entry of packagesArray(packages && packages.body)) {
    if (!entry || typeof entry !== 'object') continue
    const remaining = num(entry.remainingCredit)
    const at = parseTime(entry.expireTime)
    if (remaining !== null && remaining > 0 && at !== null) consider(at)
  }
  if (best !== null) return new Date(best).toISOString()
  const active = data && Array.isArray(data.activePackages) ? data.activePackages : []
  for (const entry of active) {
    if (!entry || typeof entry !== 'object') continue
    const remaining = num(entry.remainingCredit)
    const days = num(entry.expireDays)
    if (remaining !== null && remaining > 0 && days !== null && days > 0) consider(now + days * 86400000)
  }
  if (best !== null) return new Date(best).toISOString()
  const days = data ? num(data.nearestExpireDays) : null
  if (days !== null && days > 0) return new Date(now + days * 86400000).toISOString()
  return undefined
}

function formatBalance(balance) {
  const data = balance && balance.body && typeof balance.body === 'object' ? balance.body.data : undefined
  if (!data || typeof data !== 'object') return undefined
  const amount = num(data.balance)
  if (amount === null) return undefined
  const code = data.currencyValue === undefined || data.currencyValue === null ? '' : String(data.currencyValue).trim()
  if (code === '' || code === '156') return { amount, text: '¥' + amount.toFixed(2), currency: 'CNY' }
  if (code === '840') return { amount, text: '$' + amount.toFixed(2), currency: 'USD' }
  return { amount, text: amount.toFixed(2) + ' ' + code, currency: code }
}

function summarize(overview, packages, balance) {
  const data = overview.body && typeof overview.body === 'object' ? overview.body.data : undefined
  if (!data || typeof data !== 'object') {
    return { ok: false, configured: true, code: 'unexpected', message: '控制台额度接口返回格式异常' }
  }
  let remaining = num(data.totalRemainingCredit)
  let consumed = num(data.totalConsumedCredit)
  let total = num(data.totalCredit)
  if (consumed === null && total !== null && remaining !== null) consumed = total - remaining
  if (total === null && consumed !== null && remaining !== null) total = consumed + remaining
  if (remaining === null || total === null || consumed === null) {
    return { ok: false, configured: true, code: 'unexpected', message: '控制台额度接口缺少额度数值' }
  }
  const credits = { remaining, total, consumed }
  if (total > 0) credits.usedPercent = Math.max(0, Math.round((consumed / total) * 1000) / 10)
  const expiresAt = earliestExpiry(packages, data, Date.now())
  if (expiresAt !== undefined) credits.expiresAt = expiresAt
  let plan = 'Token Plan for Agent'
  if (Array.isArray(data.activePackages) && data.activePackages.length > 0) {
    const first = data.activePackages[0]
    if (first && typeof first.packageDisplayName === 'string' && first.packageDisplayName.trim() !== '') {
      plan = first.packageDisplayName.trim()
    }
  }
  const result = { ok: true, configured: true, plan, credits, checkedAt: Date.now() }
  const balanceInfo = formatBalance(balance)
  if (balanceInfo !== undefined) result.balance = balanceInfo
  return result
}

let statusCache
let statusInFlight
let statusGeneration = 0
let statusLastFreshAt = 0

function invalidateStatusCache() {
  statusGeneration += 1
  statusCache = undefined
  statusInFlight = undefined
  statusLastFreshAt = 0
}

async function readStatus(ctx, fresh = false) {
  if (!fresh && statusCache !== undefined && Date.now() - statusCache.at < STATUS_CACHE_TTL_MS) {
    return statusCache.value
  }
  // Fresh reads bypass the cache but still share one in-flight fetch, so the
  // pill and the settings page refreshing together hit the console once.
  if (statusInFlight !== undefined) return statusInFlight
  const generation = statusGeneration
  const request = collectStatus(ctx)
    .then((value) => {
      if (generation === statusGeneration) statusCache = { at: Date.now(), value }
      return value
    })
    .finally(() => {
      if (statusInFlight === request) statusInFlight = undefined
    })
  statusInFlight = request
  return request
}

function cookieFromRecord(record) {
  if (record === undefined || record === null || record.kind !== 'grant') return ''
  if (record.payload === null || typeof record.payload !== 'object' || Array.isArray(record.payload)) return ''
  return typeof record.payload.cookie === 'string' ? record.payload.cookie : ''
}

async function readCookie(ctx) {
  let record
  try {
    record = await ctx.credentials.readRecord(COOKIE_RECORD)
  } catch {
    record = undefined
  }
  const cookie = cookieFromRecord(record)
  if (cookie !== '') {
    const storedAt = record && typeof record === 'object' && record.payload && typeof record.payload === 'object'
      && typeof record.payload.storedAt === 'number' ? record.payload.storedAt : undefined
    return { cookie, storedAt }
  }

  // One-time migration from the old environment-variable-shaped key. Only a
  // value stored in the local credential file is migrated; an environment
  // variable with the same name must never be sent to the console.
  try {
    const info = await ctx.credentials.describe(LEGACY_COOKIE_REF)
    if (!info || info.configured !== true || info.source !== 'file') return { cookie: '', storedAt: undefined }
    const hit = await ctx.credentials.resolve(LEGACY_COOKIE_REF)
    if (!hit || hit.source !== 'file' || typeof hit.value !== 'string' || hit.value === '') {
      return { cookie: '', storedAt: undefined }
    }
    try {
      await writeCookie(ctx, hit.value)
    } catch (error) {
      ctx.logger?.warn?.('antdigital-credits: legacy cookie migration failed', error)
    }
    return { cookie: hit.value, storedAt: undefined }
  } catch {
    return { cookie: '', storedAt: undefined }
  }
}

async function writeCookie(ctx, cookie) {
  await ctx.credentials.modifyRecord(COOKIE_RECORD, async () => ({ kind: 'grant', payload: { cookie, storedAt: Date.now() } }))
  try {
    await ctx.credentials.unset(LEGACY_COOKIE_REF)
  } catch { /* best effort; the scoped record is now authoritative */ }
}

// Console health tracking: after repeated unreachable answers the plugin stops
// hammering the console and replays the last failure until the backoff ends.
const CONSOLE_BACKOFF_BASE_MS = 60 * 1000
const CONSOLE_BACKOFF_MAX_MS = 4 * 60 * 1000
let consoleFailureStreak = 0
let consoleBackoffUntil = 0
let consoleLastFailure = undefined

function noteConsoleFailure(value) {
  consoleFailureStreak += 1
  if (consoleFailureStreak < 3) return
  const step = Math.min(consoleFailureStreak - 3, 2)
  consoleBackoffUntil = Date.now() + Math.min(CONSOLE_BACKOFF_BASE_MS * 2 ** step, CONSOLE_BACKOFF_MAX_MS)
  consoleLastFailure = value
}

function noteConsoleReachable() {
  consoleFailureStreak = 0
  consoleBackoffUntil = 0
  consoleLastFailure = undefined
}

function resetConsoleHealth() {
  consoleFailureStreak = 0
  consoleBackoffUntil = 0
  consoleLastFailure = undefined
}

async function clearCookie(ctx) {
  await ctx.credentials.deleteRecord(COOKIE_RECORD)
  await ctx.credentials.unset(LEGACY_COOKIE_REF)
}

async function collectStatus(ctx) {
  if (Date.now() < consoleBackoffUntil && consoleLastFailure !== undefined) {
    // Console unreachable several times in a row: replay the last failure
    // instead of another round of console calls until the backoff ends.
    return { ...consoleLastFailure, backoffUntil: consoleBackoffUntil }
  }
  const { cookie, storedAt } = await readCookie(ctx)
  if (cookie === '') return { ok: true, configured: false }

  let user
  try {
    user = await consoleGet('/onexapi/common/spi/userInfo', cookie)
  } catch {
    const failure = { ok: false, configured: true, code: 'network', message: '无法连接蚂蚁数科控制台' }
    noteConsoleFailure(failure)
    return failure
  }
  if (sessionInvalid(user)) {
    noteConsoleReachable()
    return { ok: false, configured: true, code: 'cookie-invalid', message: '控制台登录态已失效，请点击一键登录，或重新粘贴 Cookie' }
  }
  if (!user.ok) {
    const failure = { ok: false, configured: true, code: 'console-error', message: `控制台返回 HTTP ${user.status}` }
    noteConsoleFailure(failure)
    return failure
  }
  noteConsoleReachable()
  const tenantId = findTenantId(user.body)
  if (tenantId === '') return { ok: false, configured: true, code: 'no-tenant', message: '控制台账号信息中没有 tenantId' }

  const base = `/api/v1/tenants/${encodeURIComponent(tenantId)}`
  let overview
  try {
    overview = await consoleGet(base + '/credit/plan/overview', cookie)
  } catch {
    const failure = { ok: false, configured: true, code: 'network', message: '无法连接蚂蚁数科控制台' }
    noteConsoleFailure(failure)
    return failure
  }
  if (sessionInvalid(overview)) {
    noteConsoleReachable()
    return { ok: false, configured: true, code: 'cookie-invalid', message: '控制台登录态已失效，请点击一键登录，或重新粘贴 Cookie' }
  }
  if (!overview.ok) {
    const failure = { ok: false, configured: true, code: 'console-error', message: `控制台返回 HTTP ${overview.status}` }
    noteConsoleFailure(failure)
    return failure
  }
  noteConsoleReachable()

  let packages = null
  let balance = null
  const extras = await Promise.allSettled([
    consoleGet(base + '/credit/plan/packages', cookie),
    consoleGet(base + '/balance', cookie),
  ])
  if (extras[0].status === 'fulfilled' && extras[0].value.ok) packages = extras[0].value
  if (extras[1].status === 'fulfilled' && extras[1].value.ok) balance = extras[1].value

  const summary = summarize(overview, packages, balance)
  if (summary.ok === true && storedAt !== undefined) summary.savedAt = storedAt
  return summary
}

// --- One-click console login ------------------------------------------------

let loginSession
let loginSequence = 0

function loginSnapshot(session) {
  if (session === undefined) return { active: false, state: 'idle' }
  const active = session.state === 'starting' || session.state === 'waiting'
  const snapshot = { active, state: session.state }
  if (active) snapshot.transport = session.transport
  if (session.code !== undefined) snapshot.code = session.code
  if (session.message !== undefined) snapshot.message = session.message
  if (session.startedAt !== undefined) snapshot.startedAt = session.startedAt
  if (session.finishedAt !== undefined) snapshot.finishedAt = session.finishedAt
  return snapshot
}

function loginActive(session) {
  return session !== undefined && (session.state === 'starting' || session.state === 'waiting')
}

function setLoginState(session, state, code, message) {
  session.state = state
  session.code = code
  session.message = message
  if (state === 'starting' || state === 'waiting') {
    session.finishedAt = undefined
    return
  }
  session.finishedAt = Date.now()
  session.lastCookie = ''
  if (session.pollTimer !== undefined) {
    clearInterval(session.pollTimer)
    session.pollTimer = undefined
  }
  if (session.timeoutTimer !== undefined) {
    clearTimeout(session.timeoutTimer)
    session.timeoutTimer = undefined
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function browserCandidates() {
  const candidates = []
  if (process.platform === 'win32') {
    const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
      .filter((root) => typeof root === 'string' && root !== '')
    for (const root of roots) {
      candidates.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
      candidates.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium')
  } else {
    const dirs = (process.env.PATH || '').split(path.delimiter).filter((dir) => dir !== '')
    for (const dir of dirs) {
      for (const name of ['microsoft-edge', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
        candidates.push(path.join(dir, name))
      }
    }
  }
  return candidates
}

function findBrowser() {
  for (const candidate of browserCandidates()) {
    try {
      if (fs.statSync(candidate).isFile()) return candidate
    } catch { /* keep looking */ }
  }
  return undefined
}

/** Dedicated browser profile used only by the one-click login window. */
function loginProfileDir() {
  const home = os.homedir()
  let base
  if (process.platform === 'win32') base = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local')
  else if (process.platform === 'darwin') base = path.join(home, 'Library', 'Application Support')
  else base = process.env.XDG_CONFIG_HOME || path.join(home, '.config')
  return path.join(base, 'dsh-antdigital-credits', 'browser-profile')
}

/**
 * Tighten the dedicated profile directory to the current user (Windows only):
 * strip inherited ACLs and keep one full-control entry. Best effort — a
 * failure only logs, it never blocks the login.
 */
async function hardenProfileAcl(profileDir) {
  if (process.platform !== 'win32') return
  const user = process.env.USERDOMAIN && process.env.USERNAME
    ? `${process.env.USERDOMAIN}\\${process.env.USERNAME}`
    : os.userInfo().username
  const command = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'icacls.exe')
  const child = spawn(command, [profileDir, '/inheritance:r', '/grant:r', `${user}:(OI)(CI)F`], { stdio: 'ignore' })
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 5000)
    child.once('close', () => { clearTimeout(timer); resolve() })
    child.once('error', () => { clearTimeout(timer); resolve() })
  })
}

/**
 * Refuse to recursively delete a path that another process replaced with a
 * symlink or junction. Only the plugin's own app-data directory and its
 * `browser-profile` child are ever eligible for deletion.
 */
function loginProfilePathCheck() {
  const profileDir = loginProfileDir()
  for (const target of [path.dirname(profileDir), profileDir]) {
    try {
      if (fs.lstatSync(target).isSymbolicLink()) {
        return { ok: false, code: 'profile-path-unsafe' }
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') return { ok: false, code: 'profile-path-unsafe' }
    }
  }
  return { ok: true }
}

function removeLoginProfile() {
  const check = loginProfilePathCheck()
  if (!check.ok) return check
  try {
    // Re-check immediately before deleting to close the symlink-swap window.
    const recheck = loginProfilePathCheck()
    if (!recheck.ok) return recheck
    fs.rmSync(loginProfileDir(), { recursive: true, force: true, maxRetries: 3, retryDelay: 150 })
    return { ok: true }
  } catch {
    return { ok: false, code: 'profile-cleanup-failed' }
  }
}

/**
 * The DevToolsActivePort second line must be a plain `/devtools/…` URL path.
 * Anything else (an `@host` userinfo, a query, whitespace, controls) would let
 * a tampered port file point the CDP WebSocket at another endpoint.
 */
function isDevtoolsPath(value) {
  return typeof value === 'string'
    && value.length > 1 && value.length <= DEVTOOLS_PATH_LIMIT
    && /^\/devtools\/[A-Za-z0-9._/-]+$/.test(value)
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

/**
 * Chrome DevTools Protocol client over `--remote-debugging-pipe` stdio fds:
 * requests go to child fd 3, replies arrive on fd 4 as NUL-terminated JSON.
 * The pipes exist as soon as the child spawns, so readiness is decided by the
 * caller's probe call rather than by an open event.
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

/** Small Chrome DevTools Protocol client over the runtime's built-in WebSocket. */
function connectCdp(wsUrl) {  return new Promise((resolve, reject) => {
    if (typeof WebSocket !== 'function') {
      reject(new Error('WebSocket is unavailable in this runtime'))
      return
    }
    let socket
    try {
      socket = new WebSocket(wsUrl)
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)))
      return
    }
    const pending = new Map()
    let nextId = 1
    let closed = false
    let opened = false
    const settlePending = (error) => {
      for (const entry of pending.values()) entry.reject(error)
      pending.clear()
    }
    const connectTimer = setTimeout(() => {
      if (opened) return
      try { socket.close() } catch { /* ignore */ }
      reject(new Error('DevTools connection timed out'))
    }, 5000)
    socket.addEventListener('open', () => {
      opened = true
      clearTimeout(connectTimer)
      resolve({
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
              socket.send(JSON.stringify({ id, method, params }))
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
          try { socket.close() } catch { /* ignore */ }
        },
      })
    }, { once: true })
    socket.addEventListener('message', (event) => {
      let message
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'))
      } catch {
        return
      }
      if (message === null || typeof message !== 'object' || typeof message.id !== 'number') return
      const entry = pending.get(message.id)
      if (entry === undefined) return
      pending.delete(message.id)
      if (message.error !== undefined) entry.reject(new Error(message.error.message || 'DevTools call failed'))
      else entry.resolve(message.result)
    })
    socket.addEventListener('error', () => {
      if (!opened) {
        clearTimeout(connectTimer)
        reject(new Error('DevTools connection failed'))
      }
      settlePending(new Error('DevTools connection failed'))
    })
    socket.addEventListener('close', () => {
      closed = true
      clearTimeout(connectTimer)
      if (!opened) reject(new Error('DevTools connection closed'))
      settlePending(new Error('DevTools connection closed'))
    })
  })
}

async function closeLoginBrowser(session) {
  if (session.closing === true) return
  session.closing = true
  const cdp = session.cdp
  if (cdp !== undefined) {
    try { await Promise.race([cdp.call('Browser.close'), delay(2000)]) } catch { /* ignore */ }
    try { cdp.close() } catch { /* ignore */ }
    session.cdp = undefined
  }
  if (session.child !== undefined && session.exited !== true) {
    await Promise.race([session.exitedPromise, delay(2500)])
    if (session.exited !== true) {
      try { session.child.kill() } catch { /* ignore */ }
      await Promise.race([session.exitedPromise, delay(1000)])
    }
  }
}

function stopLoginNow() {
  const session = loginSession
  if (session === undefined) return
  if (loginActive(session)) setLoginState(session, 'cancelled', 'cancelled', '已取消登录')
  const cdp = session.cdp
  if (cdp !== undefined) {
    try { void cdp.call('Browser.close').catch(() => {}) } catch { /* ignore */ }
    try { cdp.close() } catch { /* ignore */ }
    session.cdp = undefined
  }
  if (session.child !== undefined && session.exited !== true) {
    try { session.child.kill() } catch { /* ignore */ }
  }
  session.lastCookie = ''
  loginSession = undefined
}

async function pollLogin(ctx, session) {
  if (loginSession !== session || session.state !== 'waiting' || session.polling === true) return
  session.polling = true
  try {
    const cdp = session.cdp
    if (cdp === undefined) return
    // Browser-level cookie store: `Storage.getCookies` exists on every browser
    // connection — WebSocket and pipe alike — and needs no domain enable.
    // `Network.getCookies` is page-scoped on recent Chromium builds (it does
    // not exist at the browser target) and stays only as a legacy fallback.
    let result
    try {
      result = await cdp.call('Storage.getCookies')
    } catch {
      result = await cdp.call('Network.getCookies', { urls: CONSOLE_COOKIE_URLS })
    }
    if (loginSession !== session || session.state !== 'waiting') return
    const cookie = cookieHeaderFromJar(result && result.cookies)
    if (cookie === '') return
    if (cookie === session.lastCookie && Date.now() - session.lastCheckAt < LOGIN_RECHECK_MS) return
    session.lastCookie = cookie
    session.lastCheckAt = Date.now()
    const check = await probeCookie(cookie)
    if (loginSession !== session || session.state !== 'waiting') return
    if (!check.ok) return
    try {
      await writeCookie(ctx, cookie)
    } catch (error) {
      ctx.logger?.warn?.('antdigital-credits: login cookie store failed', error)
      failLogin(ctx, session, 'storage', '无法保存到凭据存储')
      return
    }
    if (loginSession !== session || session.state !== 'waiting') return
    invalidateStatusCache()
    ctx.logger?.info?.('antdigital-credits: console cookie stored via one-click login')
    setLoginState(session, 'success', undefined, undefined)
    void finishLoginSuccess(ctx, session)
  } catch (error) {
    ctx.logger?.warn?.('antdigital-credits: login poll failed', error)
  } finally {
    session.polling = false
  }
}

/** Close the login browser, then optionally wipe its profile when the caller opted in. */
async function finishLoginSuccess(ctx, session) {
  await closeLoginBrowser(session)
  if (session.autoCleanupProfile !== true) return
  const profile = removeLoginProfile()
  if (profile.ok) ctx.logger?.info?.('antdigital-credits: login profile cleaned after successful sign-in')
  else ctx.logger?.warn?.('antdigital-credits: post-login profile cleanup failed', profile.code)
}

function failLogin(ctx, session, code, message) {
  if (loginSession !== session || !loginActive(session)) return
  setLoginState(session, 'failed', code, message)
  void closeLoginBrowser(session)
}

function loginSpawnArgs(mode, profileDir) {
  const baseArgs = [
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--window-size=1180,860',
    '--new-window',
    CONSOLE_LOGIN_URL,
  ]
  return mode === 'pipe'
    ? ['--remote-debugging-pipe', ...baseArgs]
    : ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', ...baseArgs]
}

function spawnLoginBrowser(mode, executable, profileDir) {
  const stdio = mode === 'pipe' ? ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] : 'ignore'
  return spawn(executable, loginSpawnArgs(mode, profileDir), { stdio, windowsHide: false })
}

function attachLoginChildHandlers(ctx, session) {
  const child = session.child
  child.once('error', (error) => {
    ctx.logger?.warn?.('antdigital-credits: login browser error', error)
    if (loginSession === session && loginActive(session)) {
      failLogin(ctx, session, 'browser-start', '无法启动登录浏览器')
    }
  })
  child.once('exit', () => {
    session.exited = true
    if (typeof session.resolveExit === 'function') session.resolveExit()
    if (loginSession !== session || session.closing || session.fallbackStarted) return
    if (session.state === 'starting') {
      failLogin(ctx, session, 'browser-start', '登录浏览器启动失败')
    } else if (session.state === 'waiting') {
      setLoginState(session, 'cancelled', 'login-closed', '登录窗口已关闭，登录未完成')
      if (session.cdp !== undefined) {
        try { session.cdp.close() } catch { /* ignore */ }
        session.cdp = undefined
      }
    }
  })
}

/** Prepare the session for a replacement child after the pipe fallback. */
function resetLoginChild(session) {
  session.child = undefined
  session.cdp = undefined
  session.exited = false
  session.closing = false
  session.fallbackStarted = false
  session.exitedPromise = new Promise((resolve) => { session.resolveExit = resolve })
}

/** Shared tail of every start path: wait for the Cookie. */
async function beginWaiting(ctx, session) {
  if (loginSession !== session || session.state !== 'starting') return
  session.state = 'waiting'
  session.lastCookie = ''
  session.lastCheckAt = 0
  session.pollTimer = setInterval(() => { void pollLogin(ctx, session) }, LOGIN_POLL_MS)
  session.timeoutTimer = setTimeout(() => {
    failLogin(ctx, session, 'login-timeout', '等待登录超时')
  }, LOGIN_TIMEOUT_MS)
  void pollLogin(ctx, session)
}

/** Pipe path: probe the stdio CDP pipe; on failure fall back to the debug port. */
async function runPipeLogin(ctx, session) {
  let cdp
  try {
    cdp = connectCdpPipe(session.child)
  } catch {
    return 'fallback'
  }
  session.cdp = cdp
  if (loginSession !== session || session.state !== 'starting') {
    try { cdp.close() } catch { /* ignore */ }
    return 'done'
  }
  let ready = false
  try {
    ready = await Promise.race([
      cdp.call('Browser.getVersion').then(() => true),
      delay(LOGIN_PIPE_PROBE_TIMEOUT_MS).then(() => false),
    ])
  } catch { ready = false }
  if (loginSession !== session || session.state !== 'starting') {
    try { cdp.close() } catch { /* ignore */ }
    return 'done'
  }
  if (ready) {
    await beginWaiting(ctx, session)
    return 'done'
  }
  ctx.logger?.warn?.('antdigital-credits: DevTools pipe unavailable; falling back to the debugging port')
  session.fallbackStarted = true
  try { cdp.close() } catch { /* ignore */ }
  await closeLoginBrowser(session)
  if (loginSession !== session || session.state !== 'starting') return 'done'
  resetLoginChild(session)
  session.transport = 'port'
  try {
    session.child = spawnLoginBrowser('port', session.executable, session.profileDir)
  } catch (error) {
    ctx.logger?.warn?.('antdigital-credits: login browser spawn failed', error)
    setLoginState(session, 'failed', 'browser-start', '无法启动登录浏览器')
    return 'done'
  }
  attachLoginChildHandlers(ctx, session)
  return 'fallback'
}

/** Port path (also the fallback): read DevToolsActivePort and connect by WebSocket. */
async function runPortLogin(ctx, session) {
  const portFile = path.join(session.profileDir, 'DevToolsActivePort')
  let port
  let wsPath
  const deadline = Date.now() + LOGIN_START_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (loginSession !== session || session.state !== 'starting') return
    if (session.exited === true) return
    try {
      if (fs.existsSync(portFile)) {
        const lines = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)
        const parsed = Number.parseInt(lines[0], 10)
        const candidate = typeof lines[1] === 'string' ? lines[1].trim() : undefined
        if (Number.isFinite(parsed) && parsed > 0 && isDevtoolsPath(candidate)) {
          port = parsed
          wsPath = candidate
          break
        }
      }
    } catch { /* keep polling */ }
    await delay(200)
  }
  if (port === undefined || wsPath === undefined) {
    failLogin(ctx, session, 'browser-start', '无法启动登录浏览器')
    return
  }
  let cdp
  try {
    cdp = await connectCdp(`ws://127.0.0.1:${port}${wsPath}`)
  } catch {
    failLogin(ctx, session, 'browser-start', '无法连接登录浏览器')
    return
  }
  if (loginSession !== session || session.state !== 'starting') {
    try { cdp.close() } catch { /* ignore */ }
    return
  }
  session.cdp = cdp
  await beginWaiting(ctx, session)
}

async function runLoginSession(ctx, session) {
  if (session.transport === 'pipe') {
    const outcome = await runPipeLogin(ctx, session)
    if (outcome === 'done') return
  }
  await runPortLogin(ctx, session)
}

async function startLogin(ctx, options = {}) {
  if (loginActive(loginSession)) return { ok: true, login: loginSnapshot(loginSession) }
  const session = {
    sequence: ++loginSequence,
    state: 'starting',
    startedAt: Date.now(),
    finishedAt: undefined,
    code: undefined,
    message: undefined,
    transport: 'pipe',
    autoCleanupProfile: options.autoCleanupProfile === true,
    child: undefined,
    cdp: undefined,
    profileDir: undefined,
    executable: undefined,
    exited: false,
    exitedPromise: undefined,
    resolveExit: undefined,
    closing: false,
    fallbackStarted: false,
    polling: false,
    lastCookie: '',
    lastCheckAt: 0,
    pollTimer: undefined,
    timeoutTimer: undefined,
  }
  session.exitedPromise = new Promise((resolve) => { session.resolveExit = resolve })
  loginSession = session
  ctx.logger?.info?.(`antdigital-credits: one-click login started (${session.autoCleanupProfile ? 'auto-cleanup on' : 'auto-cleanup off'})`)

  const executable = findBrowser()
  if (executable === undefined) {
    setLoginState(session, 'failed', 'browser-not-found', '未找到 Microsoft Edge 或 Google Chrome')
    return { ok: false, code: 'browser-not-found', message: '未找到 Microsoft Edge 或 Google Chrome' }
  }
  const profileDir = loginProfileDir()
  const profileCheck = loginProfilePathCheck()
  if (!profileCheck.ok) {
    setLoginState(session, 'failed', 'profile-path-unsafe', '登录浏览器配置目录不安全')
    return { ok: false, code: 'profile-path-unsafe', message: '登录浏览器配置目录不安全' }
  }
  try {
    fs.mkdirSync(profileDir, { recursive: true, mode: 0o700 })
  } catch {
    setLoginState(session, 'failed', 'browser-start', '无法创建登录浏览器配置目录')
    return { ok: false, code: 'browser-start', message: '无法创建登录浏览器配置目录' }
  }
  session.profileDir = profileDir
  session.executable = executable
  await hardenProfileAcl(profileDir)
  try {
    fs.rmSync(path.join(profileDir, 'DevToolsActivePort'), { force: true })
  } catch {
    setLoginState(session, 'failed', 'browser-start', '无法清理登录浏览器状态')
    return { ok: false, code: 'browser-start', message: '无法清理登录浏览器状态' }
  }

  try {
    session.child = spawnLoginBrowser('pipe', executable, profileDir)
  } catch (error) {
    ctx.logger?.warn?.('antdigital-credits: login browser spawn failed', error)
    setLoginState(session, 'failed', 'browser-start', '无法启动登录浏览器')
    return { ok: false, code: 'browser-start', message: '无法启动登录浏览器' }
  }
  attachLoginChildHandlers(ctx, session)
  void runLoginSession(ctx, session)
  return { ok: true, login: loginSnapshot(session) }
}

async function cancelLogin() {
  const session = loginSession
  if (session === undefined) return loginSnapshot(undefined)
  if (loginActive(session)) {
    setLoginState(session, 'cancelled', 'cancelled', '已取消登录')
    await closeLoginBrowser(session)
  }
  return loginSnapshot(session)
}

// --- Plugin entry ----------------------------------------------------------

export function apply(ctx) {
  const route = (spec) => ctx.effect(() => ctx.webServer.register({ ...spec, auth: 'required' }))
  const guard = (req, res, peer) => {
    const auth = authorizeRequest(ctx, req, peer)
    if (!auth.ok) {
      rejectRequest(res, auth)
      return false
    }
    return true
  }

  // A reload or disable must not leave the dedicated login browser running.
  ctx.effect(() => () => { stopLoginNow() })

  route({
    kind: 'exact',
    path: `${ROUTE_BASE}/status`,
    handler: async (req, res, peer) => {
      if (!guard(req, res, peer)) return
      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '仅支持 GET' })
      let fresh = false
      try {
        fresh = new URL(req.url ?? '/', 'http://localhost').searchParams.get('fresh') === '1'
      } catch { /* treat as a normal cached read */ }
      let throttled = false
      if (fresh) {
        // Rate-limit forced refreshes so a stuck UI cannot hammer the console;
        // within the window (or after save/clear/login invalidation) callers
        // get the cached snapshot plus a `throttled` marker.
        if (statusCache !== undefined && Date.now() - statusLastFreshAt < STATUS_FRESH_THROTTLE_MS) {
          fresh = false
          throttled = true
        } else {
          statusLastFreshAt = Date.now()
        }
      }
      try {
        const value = await readStatus(ctx, fresh)
        sendJson(res, 200, { ...value, ...(throttled ? { throttled: true } : {}), pluginVersion: PLUGIN_VERSION })
      } catch (error) {
        ctx.logger?.warn?.('antdigital-credits: status read failed', error)
        sendJson(res, 500, { ok: false, configured: true, code: 'internal', message: '读取积分失败' })
      }
    },
  })

  route({
    kind: 'exact',
    path: `${ROUTE_BASE}/cookie`,
    handler: async (req, res, peer) => {
      if (!guard(req, res, peer)) return
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '仅支持 POST' })
      if (!isJsonContentType(req.headers?.['content-type'])) {
        return sendJson(res, 415, { ok: false, code: 'unsupported-media-type', message: '请求必须使用 application/json' })
      }
      let body
      try {
        body = await readJsonBody(req)
      } catch (error) {
        if (error instanceof Error && error.message === 'request body too large') {
          return sendJson(res, 413, { ok: false, code: 'payload-too-large', message: '请求内容过大' })
        }
        return sendJson(res, 400, { ok: false, code: 'bad-request', message: '请求格式无效' })
      }
      if (!Object.prototype.hasOwnProperty.call(body, 'cookie') || typeof body.cookie !== 'string') {
        return sendJson(res, 400, { ok: false, code: 'bad-request', message: '请求必须包含字符串 cookie 字段' })
      }
      const cookie = normalizeCookie(body.cookie)
      if (loginActive(loginSession)) {
        return sendJson(res, 409, { ok: false, code: 'login-active', message: '请先完成或取消一键登录' })
      }
      if (cookie === '') {
        try {
          await clearCookie(ctx)
        } catch (error) {
          ctx.logger?.warn?.('antdigital-credits: cookie clear failed', error)
          return sendJson(res, 500, { ok: false, code: 'storage', message: '无法清除已保存的 Cookie' })
        }
        ctx.logger?.info?.('antdigital-credits: console cookie cleared')
        invalidateStatusCache()
        // Clear the dedicated browser session too, so "Clear Cookie" really signs out.
        const profile = removeLoginProfile()
        return sendJson(res, 200, {
          ok: true,
          configured: false,
          browserDataCleared: profile.ok,
          ...(profile.ok ? {} : { browserDataCode: profile.code }),
        })
      }
      if (cookie.length > 64 * 1024 || !cookie.includes('=')) {
        return sendJson(res, 400, { ok: false, code: 'invalid-cookie', message: '请粘贴完整的 Cookie 请求头' })
      }
      const check = await probeCookie(cookie)
      if (!check.ok) {
        if (check.code === 'network') return sendJson(res, 502, { ok: false, code: 'network', message: '无法连接蚂蚁数科控制台' })
        if (check.code === 'cookie-invalid') return sendJson(res, 400, { ok: false, code: 'cookie-invalid', message: 'Cookie 无效或已过期，请点击一键登录，或重新登录控制台后复制' })
        if (check.code === 'console-error') return sendJson(res, 502, { ok: false, code: 'console-error', message: `控制台返回 HTTP ${check.status}` })
        if (check.code === 'no-tenant') return sendJson(res, 400, { ok: false, code: 'no-tenant', message: '控制台账号信息中没有 tenantId' })
        return sendJson(res, 500, { ok: false, code: 'unexpected', message: '读取控制台账号信息失败' })
      }
      if (loginActive(loginSession)) {
        return sendJson(res, 409, { ok: false, code: 'login-active', message: '请先完成或取消一键登录' })
      }
      try {
        await writeCookie(ctx, cookie)
      } catch (error) {
        ctx.logger?.warn?.('antdigital-credits: cookie store failed', error)
        return sendJson(res, 500, { ok: false, code: 'storage', message: '无法保存到凭据存储' })
      }
      ctx.logger?.info?.('antdigital-credits: console cookie stored (manual paste)')
      invalidateStatusCache()
      let profile = undefined
      if (body.resetLoginProfile === true) profile = removeLoginProfile()
      return sendJson(res, 200, {
        ok: true,
        configured: true,
        ...(profile === undefined ? {} : {
          browserDataCleared: profile.ok,
          ...(profile.ok ? {} : { browserDataCode: profile.code }),
        }),
      })
    },
  })

  route({
    kind: 'exact',
    path: `${ROUTE_BASE}/login`,
    handler: async (req, res, peer) => {
      if (!guard(req, res, peer)) return
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '仅支持 POST' })
      if (!isLoopbackRemote(req)) {
        return sendJson(res, 403, { ok: false, code: 'login-local-only', message: '一键登录只允许在运行 DSH 的本机页面使用' })
      }
      let autoCleanupProfile = false
      if (isJsonContentType(req.headers?.['content-type'])) {
        try {
          const body = await readJsonBody(req)
          if (body.autoCleanupProfile === true) autoCleanupProfile = true
        } catch {
          return sendJson(res, 400, { ok: false, code: 'bad-request', message: '请求格式无效' })
        }
      } else {
        req.resume()
      }
      try {
        const started = await startLogin(ctx, { autoCleanupProfile })
        if (!started.ok) return sendJson(res, 400, started)
        return sendJson(res, 200, { ok: true, login: started.login })
      } catch (error) {
        ctx.logger?.warn?.('antdigital-credits: login start failed', error)
        return sendJson(res, 500, { ok: false, code: 'internal', message: '无法启动一键登录' })
      }
    },
  })

  route({
    kind: 'exact',
    path: `${ROUTE_BASE}/login/status`,
    handler: (req, res, peer) => {
      if (!guard(req, res, peer)) return
      if (req.method !== 'GET') return sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '仅支持 GET' })
      // The Host verdict, not page-origin guessing: Desktop pages live on the
      // `dsh-app://` scheme, so only the request's socket address can decide
      // whether one-click login may open a browser here.
      return sendJson(res, 200, { ok: true, login: loginSnapshot(loginSession), local: isLoopbackRemote(req), pluginVersion: PLUGIN_VERSION })
    },
  })

  route({
    kind: 'exact',
    path: `${ROUTE_BASE}/login/cancel`,
    handler: async (req, res, peer) => {
      if (!guard(req, res, peer)) return
      if (req.method !== 'POST') return sendJson(res, 405, { ok: false, code: 'method-not-allowed', message: '仅支持 POST' })
      if (!isLoopbackRemote(req)) {
        return sendJson(res, 403, { ok: false, code: 'login-local-only', message: '一键登录只允许在运行 DSH 的本机页面使用' })
      }
      req.resume()
      try {
        const login = await cancelLogin()
        return sendJson(res, 200, { ok: true, login })
      } catch (error) {
        ctx.logger?.warn?.('antdigital-credits: login cancel failed', error)
        return sendJson(res, 500, { ok: false, code: 'internal', message: '无法取消一键登录' })
      }
    },
  })
}

/** Pure helpers exported for tests; not part of the runtime surface. */
export const _internal = {
  normalizeCookie,
  findTenantId,
  summarize,
  formatBalance,
  earliestExpiry,
  packagesArray,
  sessionInvalid,
  isConsoleCookieDomain,
  cookieHeaderFromJar,
  cookieHeaderFromCookies,
  cookieFromRecord,
  readCookie,
  writeCookie,
  clearCookie,
  readStatus,
  invalidateStatusCache,
  authorizeRequest,
  isLoopbackRemote,
  isDevtoolsPath,
  parsePipeMessages,
  spawnLoginBrowser,
  loginSpawnArgs,
  hardenProfileAcl,
  resetConsoleHealth,
  browserCandidates,
  findBrowser,
  loginProfileDir,
  loginProfilePathCheck,
  removeLoginProfile,
  credentialKeys: { record: COOKIE_RECORD, legacy: LEGACY_COOKIE_REF },
}
