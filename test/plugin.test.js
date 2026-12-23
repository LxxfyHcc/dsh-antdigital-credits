import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, _internal } from '../index.js'
import { createRequire } from 'node:module'

/** The login bridge is plain CJS; tests exercise its pure helpers directly. */
const require = createRequire(import.meta.url)
const bridge = require('../login-bridge.cjs')

const originalLocalAppData = process.env.LOCALAPPDATA
const originalXdgConfigHome = process.env.XDG_CONFIG_HOME
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-antdigital-credits-test-'))
if (process.platform === 'win32') process.env.LOCALAPPDATA = tempRoot
else process.env.XDG_CONFIG_HOME = tempRoot

after(() => {
  if (originalLocalAppData === undefined) delete process.env.LOCALAPPDATA
  else process.env.LOCALAPPDATA = originalLocalAppData
  if (originalXdgConfigHome === undefined) delete process.env.XDG_CONFIG_HOME
  else process.env.XDG_CONFIG_HOME = originalXdgConfigHome
  fs.rmSync(tempRoot, { recursive: true, force: true })
})

beforeEach(() => {
  _internal.invalidateStatusCache()
  _internal.resetConsoleHealth()
})

function fakeCredentials({ record, legacyFile, legacyEnv } = {}) {
  const state = { record, legacyFile, legacyEnv, unsetCalls: 0 }
  return {
    state,
    async readRecord() { return state.record },
    async modifyRecord(_key, mutate) {
      state.record = await mutate(state.record)
      return state.record
    },
    async deleteRecord() { state.record = undefined },
    async describe() {
      if (state.legacyFile !== undefined) return { configured: true, source: 'file' }
      if (state.legacyEnv !== undefined) return { configured: true, source: 'env' }
      return { configured: false }
    },
    async resolve() {
      if (state.legacyFile !== undefined) return { value: state.legacyFile, source: 'file' }
      if (state.legacyEnv !== undefined) return { value: state.legacyEnv, source: 'env' }
      return undefined
    },
    async unset() {
      state.unsetCalls += 1
      state.legacyFile = undefined
      state.legacyEnv = undefined
    },
  }
}

function mockReq({ method = 'GET', url = '/', headers = {}, remoteAddress = '127.0.0.1', body } = {}) {
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = headers
  req.socket = { remoteAddress, localAddress: '127.0.0.1' }
  req.resume = () => {}
  req.pause = () => {}
  if (body !== undefined) {
    setImmediate(() => {
      req.emit('data', Buffer.from(body))
      req.emit('end')
    })
  }
  return req
}

function mockRes() {
  return {
    status: undefined,
    headers: undefined,
    body: undefined,
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
    },
    end(body) {
      this.body = body === undefined ? '' : String(body)
    },
  }
}

function makeFixture({ admit, credentials = fakeCredentials() } = {}) {
  const routes = []
  const ctx = {
    webServer: {
      register(spec) {
        routes.push(spec)
        return () => {}
      },
    },
    credentials,
    connection: { admit: admit ?? (() => ({ peer: { principal: { kind: 'owner' } } })) },
    effect(fn) {
      const cleanup = fn()
      return typeof cleanup === 'function' ? cleanup : () => {}
    },
    logger: { warn() {} },
    inject() {},
  }
  apply(ctx)
  const handler = (routePath) => routes.find((route) => route.path === routePath)?.handler
  return { ctx, routes, handler }
}

test('normalizeCookie accepts cookie headers, cURL, PowerShell and bare values', () => {
  assert.equal(_internal.normalizeCookie('Cookie: a=b; c=d'), 'a=b; c=d')
  assert.equal(_internal.normalizeCookie("curl -H 'Cookie: x=1; y=2' https://maas.antdigital.com/console"), 'x=1; y=2')
  assert.equal(_internal.normalizeCookie('"cookie" = "z=3"'), 'z=3')
  assert.equal(_internal.normalizeCookie('bare=1; other=2'), 'bare=1; other=2')
  assert.equal(_internal.normalizeCookie(null), '')
})

test('normalizeCookie reads pasted header blocks and PowerShell header maps', () => {
  assert.equal(_internal.normalizeCookie('accept: application/json\nuser-agent: x\ncookie: s=7; t=8\n'), 's=7; t=8')
  assert.equal(_internal.normalizeCookie('Invoke-RestMethod -Headers @{ cookie = "a=1"; other = 2 }'), 'a=1')
  assert.equal(_internal.normalizeCookie("curl -b 'q=9' https://maas.antdigital.com/console"), 'q=9')
})

test('normalizeCookie parses pathological pastes in linear time', () => {
  const pathological = Array.from({ length: 8192 }, () => "-H 'cookie:").join('\n')
  const started = Date.now()
  const result = _internal.normalizeCookie(pathological)
  const elapsed = Date.now() - started
  assert.ok(elapsed < 500, 'normalizeCookie took ' + elapsed + 'ms')
  assert.equal(typeof result, 'string')
})

test('login route rejects a malformed JSON body without starting a browser', async () => {
  const fixture = makeFixture()
  const res = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/login')(
    mockReq({ method: 'POST', headers: { 'content-type': 'application/json' }, body: '{broken' }),
    res,
  )
  assert.equal(res.status, 400)
  assert.equal(JSON.parse(res.body).code, 'bad-request')
})

test('cookieHeaderFromCookies preserves order and keeps only console domains', () => {
  const now = Math.floor(Date.now() / 1000)
  const cookies = [
    { name: 'a', value: '1', domain: 'maas.antdigital.com', path: '/', expires: now + 3600 },
    { name: 'b', value: '2', domain: '.antdigital.com', path: '/', expires: now + 3600 },
    { name: 'evil', value: '3', domain: 'evil.antdigital.com', path: '/', expires: now + 3600 },
    { name: 'expired', value: '4', domain: 'maas.antdigital.com', path: '/', expires: now - 1 },
  ]
  assert.equal(bridge.cookieHeaderFromCookies(cookies), 'a=1; b=2')
})

test('summarize formats credits, plan, expiry and balance', () => {
  const result = _internal.summarize(
    { body: { data: { totalCredit: 100, totalRemainingCredit: 75, totalConsumedCredit: 25, activePackages: [{ packageDisplayName: 'Plan' }] } } },
    { body: { data: [] } },
    { body: { data: { balance: 5, currencyValue: '156' } } },
  )
  assert.equal(result.ok, true)
  assert.equal(result.credits.remaining, 75)
  assert.equal(result.credits.total, 100)
  assert.equal(result.credits.consumed, 25)
  assert.equal(result.credits.usedPercent, 25)
  assert.equal(result.plan, 'Plan')
  assert.equal(result.balance.text, '¥5.00')
})

test('earliestExpiry prefers console timestamps and normalises the day-count fallback', () => {
  // Exact console timestamps win: only packages with remaining > 0 count.
  const exact = _internal.earliestExpiry(
    { body: { data: [
      { remainingCredit: 0, expireTime: '2027-01-01T00:00:00Z' },
      { remainingCredit: 10, expireTime: '2027-02-01T08:30:00Z' },
    ] } },
    {},
    Date.parse('2026-12-23T08:00:00Z'),
  )
  assert.equal(exact, '2027-02-01T08:30:00.000Z')

  // nearestExpireDays is calendar-based: normalise to the end of that local
  // day instead of carrying the fetch's time-of-day (false precision).
  const now = Date.parse('2026-12-23T08:25:33Z')
  const estimated = _internal.earliestExpiry({ body: { data: [] } }, { nearestExpireDays: 26 }, now)
  const at = new Date(estimated)
  assert.equal(at.getHours(), 23)
  assert.equal(at.getMinutes(), 59)
  assert.equal(at.getSeconds(), 59)
  assert.equal(at.getMilliseconds(), 999)
})

test('credential helpers use a scoped record and migrate only a file-backed legacy value', async () => {
  const logger = { warn() {} }
  const recordCreds = fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'r=1' } } })
  const recorded = await _internal.readCookie({ credentials: recordCreds, logger })
  assert.equal(recorded.cookie, 'r=1')
  assert.equal(recorded.storedAt, undefined)

  const stampedCreds = fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'r=1', storedAt: 42 } } })
  const stamped = await _internal.readCookie({ credentials: stampedCreds, logger })
  assert.equal(stamped.cookie, 'r=1')
  assert.equal(stamped.storedAt, 42)

  const fileCreds = fakeCredentials({ legacyFile: 'f=1' })
  const migrated = await _internal.readCookie({ credentials: fileCreds, logger })
  assert.equal(migrated.cookie, 'f=1')
  assert.equal(migrated.storedAt, undefined)
  assert.equal(fileCreds.state.legacyFile, undefined)
  assert.equal(fileCreds.state.record.payload.cookie, 'f=1')
  assert.equal(typeof fileCreds.state.record.payload.storedAt, 'number')

  const envCreds = fakeCredentials({ legacyEnv: 'env=1' })
  const empty = await _internal.readCookie({ credentials: envCreds, logger })
  assert.equal(empty.cookie, '')
  assert.equal(envCreds.state.record, undefined)
  assert.equal(envCreds.state.unsetCalls, 0)

  const writeCreds = fakeCredentials({ legacyEnv: 'old=1' })
  await _internal.writeCookie({ credentials: writeCreds, logger }, 'w=1')
  assert.deepEqual(writeCreds.state.record, { kind: 'grant', payload: { cookie: 'w=1', storedAt: writeCreds.state.record.payload.storedAt } })
  assert.equal(writeCreds.state.legacyEnv, undefined)

  const clearCreds = fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'c=1' } }, legacyFile: 'c=1' })
  await _internal.clearCookie({ credentials: clearCreds, logger })
  assert.equal(clearCreds.state.record, undefined)
  assert.equal(clearCreds.state.legacyFile, undefined)
})

test('authorizeRequest maps rejections and requires an owner principal', () => {
  const ctx = (admit) => ({ connection: { admit }, logger: { warn() {} } })
  assert.deepEqual(_internal.authorizeRequest(ctx(() => ({ rejection: 401 })), {}), {
    ok: false, status: 401, code: 'auth-required', message: 'DSH 登录态已失效，请重新打开 DSH 页面',
  })
  assert.equal(_internal.authorizeRequest(ctx(() => ({ rejection: 403 })), {}).code, 'forbidden')
  assert.equal(_internal.authorizeRequest(ctx(() => ({ peer: { principal: { kind: 'api' } } })), {}).code, 'owner-required')
  assert.equal(_internal.authorizeRequest(ctx(() => ({ peer: { principal: { kind: 'owner' } } })), {}).ok, true)
})

test('isLoopbackRemote accepts loopback and mapped loopback addresses', () => {
  assert.equal(_internal.isLoopbackRemote({ socket: { remoteAddress: '127.0.0.1' } }), true)
  assert.equal(_internal.isLoopbackRemote({ socket: { remoteAddress: '::1' } }), true)
  assert.equal(_internal.isLoopbackRemote({ socket: { remoteAddress: '::ffff:127.0.0.1' } }), true)
  assert.equal(_internal.isLoopbackRemote({ socket: { remoteAddress: '192.168.1.20' } }), false)
  assert.equal(_internal.isLoopbackRemote({}), false)
})

test('routes require owner authentication before method or body handling', async () => {
  const fixture = makeFixture({ admit: () => ({ rejection: 401 }) })
  const res = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(mockReq(), res)
  assert.equal(res.status, 401)
  assert.equal(JSON.parse(res.body).code, 'auth-required')

  fixture.ctx.connection.admit = () => ({ rejection: 403 })
  const forbiddenRes = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(mockReq(), forbiddenRes)
  assert.equal(forbiddenRes.status, 403)

  fixture.ctx.connection.admit = () => ({ peer: { principal: { kind: 'api' } } })
  const ownerRes = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(mockReq(), ownerRes)
  assert.equal(ownerRes.status, 403)
  assert.equal(JSON.parse(ownerRes.body).code, 'owner-required')

  fixture.ctx.connection.admit = () => ({ peer: { principal: { kind: 'owner' } } })
  const okRes = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(mockReq(), okRes)
  assert.equal(okRes.status, 200)
  assert.equal(JSON.parse(okRes.body).configured, false)
})

test('routes declare auth required and accept the 0.3.0 webserver peer', async () => {
  const fixture = makeFixture()
  for (const route of fixture.routes) {
    assert.equal(route.auth, 'required', `route ${route.path} must declare auth`)
  }

  // 0.3.0: WebServer verified credentials for the auth policy and passes the
  // admitted peer; the plugin narrows to the owner principal without admit().
  const ownerRes = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(
    mockReq(),
    ownerRes,
    { principal: { kind: 'owner' } }
  )
  assert.equal(ownerRes.status, 200)
  assert.equal(JSON.parse(ownerRes.body).configured, false)

  const apiRes = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(
    mockReq(),
    apiRes,
    { principal: { kind: 'api' } }
  )
  assert.equal(apiRes.status, 403)
  assert.equal(JSON.parse(apiRes.body).code, 'owner-required')

  const missingPrincipal = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/status')(
    mockReq(),
    missingPrincipal,
    { principal: undefined }
  )
  assert.equal(missingPrincipal.status, 403)
})

test('cookie route rejects non-JSON, missing and malformed bodies, then clears', async () => {
  const credentials = fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'a=b' } } })
  const fixture = makeFixture({ credentials })
  const cookieRoute = fixture.handler('/plugins/dsh-antdigital-credits/cookie')

  const nonJson = mockRes()
  await cookieRoute(mockReq({ method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }), nonJson)
  assert.equal(nonJson.status, 415)

  const missing = mockRes()
  await cookieRoute(mockReq({ method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), missing)
  assert.equal(missing.status, 400)

  const malformed = mockRes()
  await cookieRoute(mockReq({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cookie: 'abc' }) }), malformed)
  assert.equal(malformed.status, 400)
  assert.equal(JSON.parse(malformed.body).code, 'invalid-cookie')

  const cleared = mockRes()
  await cookieRoute(mockReq({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cookie: '' }) }), cleared)
  assert.equal(cleared.status, 200)
  const body = JSON.parse(cleared.body)
  assert.equal(body.configured, false)
  assert.equal(body.browserDataCleared, true)
  assert.equal(credentials.state.record, undefined)
})

test('remote one-click login is refused without starting a browser', async () => {
  const fixture = makeFixture()
  const res = mockRes()
  await fixture.handler('/plugins/dsh-antdigital-credits/login')(
    mockReq({ method: 'POST', remoteAddress: '192.168.1.20' }), res,
  )
  assert.equal(res.status, 403)
  assert.equal(JSON.parse(res.body).code, 'login-local-only')
})

test('login status reports the Host-side local verdict to the owner', async () => {
  const fixture = makeFixture()
  const handler = fixture.handler('/plugins/dsh-antdigital-credits/login/status')

  const localRes = mockRes()
  await handler(mockReq({ remoteAddress: '127.0.0.1' }), localRes)
  assert.equal(localRes.status, 200)
  const localBody = JSON.parse(localRes.body)
  assert.equal(localBody.login.state, 'idle')
  assert.equal(localBody.local, true)

  const remoteRes = mockRes()
  await handler(mockReq({ remoteAddress: '192.168.1.20' }), remoteRes)
  assert.equal(remoteRes.status, 200)
  assert.equal(JSON.parse(remoteRes.body).local, false)
})

test('readStatus caches successful reads and fresh bypasses the cache', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async (url) => {
    calls += 1
    const pathname = new URL(url).pathname
    let body
    if (pathname.endsWith('/onexapi/common/spi/userInfo')) {
      body = { success: true, data: { tenantId: 't1' } }
    } else if (pathname.endsWith('/credit/plan/overview')) {
      body = { data: { totalCredit: 100, totalRemainingCredit: 75, totalConsumedCredit: 25, activePackages: [{ packageDisplayName: 'Plan' }] } }
    } else if (pathname.endsWith('/credit/plan/packages')) {
      body = { data: [] }
    } else if (pathname.endsWith('/balance')) {
      body = { data: { balance: 5, currencyValue: '156' } }
    } else {
      throw new Error(`unexpected URL ${url}`)
    }
    return { ok: true, status: 200, async text() { return JSON.stringify(body) } }
  }
  try {
    const ctx = { credentials: fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'a=b' } } }), logger: { warn() {} } }
    const first = await _internal.readStatus(ctx, true)
    assert.equal(calls, 4)
    assert.equal(first.ok, true)
    assert.equal(first.credits.remaining, 75)
    assert.equal(first.plan, 'Plan')
    assert.equal(first.balance.text, '¥5.00')

    const second = await _internal.readStatus(ctx, false)
    assert.equal(calls, 4)
    assert.equal(second.credits.remaining, 75)

    const third = await _internal.readStatus(ctx, true)
    assert.equal(calls, 8)
    assert.equal(third.credits.remaining, 75)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('login bridge spawns the browser through the DevTools pipe only, never a TCP port', () => {
  const args = bridge.loginBrowserArgs('C:/profiles/x', 'https://maas.antdigital.com/console')
  assert.ok(args.includes('--remote-debugging-pipe'))
  assert.deepEqual(
    args.filter((arg) => arg.startsWith('--remote')),
    ['--remote-debugging-pipe'],
  )
  assert.ok(args.some((arg) => arg.startsWith('--user-data-dir=C:/profiles/x')))
})

test('login helper spawn spec routes through the unrestricted subprocess seam', () => {
  const spec = _internal.buildLoginSpawnSpec('C:/edge.exe', 'C:/profiles/x')
  assert.equal(spec.argv[0], process.execPath)
  assert.ok(spec.argv[1].endsWith('login-bridge.cjs'))
  assert.deepEqual(spec.argv.slice(2), ['C:/edge.exe', 'C:/profiles/x', 'https://maas.antdigital.com/console'])
  assert.equal(spec.env.ELECTRON_RUN_AS_NODE, '1')
  assert.equal(spec.cwd, 'C:/profiles/x')
  assert.equal(spec.stdio.stdout, 'pipe')
  assert.ok(spec.graceMs > 0)
})

test('parsePipeMessages splits NUL-delimited CDP frames across chunks', () => {
  const frameA = Buffer.from(JSON.stringify({ id: 1, result: { a: 1 } }) + '\0', 'utf8')
  const frameB = Buffer.from(JSON.stringify({ id: 2 }) + '\0', 'utf8')
  const first = bridge.parsePipeMessages(Buffer.alloc(0), Buffer.concat([frameA, frameB.subarray(0, 7)]))
  assert.equal(first.messages.length, 1)
  assert.equal(JSON.parse(first.messages[0]).id, 1)
  const second = bridge.parsePipeMessages(first.rest, frameB.subarray(7))
  assert.equal(second.messages.length, 1)
  assert.equal(JSON.parse(second.messages[0]).id, 2)
  assert.equal(second.rest.length, 0)
  const empty = bridge.parsePipeMessages(second.rest, Buffer.from('\0\0'))
  assert.equal(empty.messages.length, 0)
  assert.equal(empty.rest.length, 0)
})

test('status route throttles rapid fresh reads behind a live cache', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async (url) => {
    calls += 1
    const pathname = new URL(url).pathname
    if (pathname.endsWith('/onexapi/common/spi/userInfo')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: { tenantId: 't1' } }) }
    }
    if (pathname.endsWith('/credit/plan/overview')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { totalCredit: 100, totalRemainingCredit: 75, totalConsumedCredit: 25 } }) }
    }
    if (pathname.endsWith('/credit/plan/packages')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [] }) }
    }
    if (pathname.endsWith('/balance')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { balance: 5, currencyValue: '156' } }) }
    }
    throw new Error(`unexpected URL ${url}`)
  }
  try {
    const credentials = fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'a=b' } } })
    const fixture = makeFixture({ credentials })
    const handler = fixture.handler('/plugins/dsh-antdigital-credits/status')

    const cold = mockRes()
    await handler(mockReq({ url: '/status?fresh=1' }), cold)
    assert.equal(calls, 4)
    assert.equal(JSON.parse(cold.body).ok, true)

    const throttled = mockRes()
    await handler(mockReq({ url: '/status?fresh=1' }), throttled)
    assert.equal(calls, 4)
    const body = JSON.parse(throttled.body)
    assert.equal(body.throttled, true)
    assert.equal(body.credits.remaining, 75)

    _internal.invalidateStatusCache()
    const again = mockRes()
    await handler(mockReq({ url: '/status?fresh=1' }), again)
    assert.equal(calls, 8)
    assert.equal(JSON.parse(again.body).throttled, undefined)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('cookie route answers 413 when the request body exceeds the limit', async () => {
  const fixture = makeFixture()
  const res = mockRes()
  const oversized = JSON.stringify({ cookie: 'x='.padEnd(200 * 1024, 'x') })
  await fixture.handler('/plugins/dsh-antdigital-credits/cookie')(
    mockReq({ method: 'POST', headers: { 'content-type': 'application/json' }, body: oversized }),
    res,
  )
  assert.equal(res.status, 413)
  assert.equal(JSON.parse(res.body).code, 'payload-too-large')
})

test('concurrent fresh status reads share one console fetch', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async (url) => {
    calls += 1
    await new Promise((resolve) => setTimeout(resolve, 20))
    const pathname = new URL(url).pathname
    if (pathname.endsWith('/onexapi/common/spi/userInfo')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: { tenantId: 't1' } }) }
    }
    if (pathname.endsWith('/credit/plan/overview')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { totalCredit: 100, totalRemainingCredit: 75, totalConsumedCredit: 25 } }) }
    }
    if (pathname.endsWith('/credit/plan/packages')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [] }) }
    }
    if (pathname.endsWith('/balance')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { balance: 5, currencyValue: '156' } }) }
    }
    throw new Error(`unexpected URL ${url}`)
  }
  try {
    const ctx = { credentials: fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'a=b' } } }), logger: { warn() {} } }
    const [left, right] = await Promise.all([_internal.readStatus(ctx, true), _internal.readStatus(ctx, true)])
    assert.equal(calls, 4)
    assert.equal(left.ok, true)
    assert.equal(right.ok, true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('collectStatus backs off after repeated console failures', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    throw new TypeError('fetch failed')
  }
  try {
    const ctx = { credentials: fakeCredentials({ record: { kind: 'grant', payload: { cookie: 'a=b' } } }), logger: { warn() {} } }
    for (let attempt = 1; attempt <= 3; attempt++) {
      const result = await _internal.readStatus(ctx, true)
      assert.equal(result.code, 'network')
    }
    assert.equal(calls, 3)
    const replay = await _internal.readStatus(ctx, true)
    assert.equal(calls, 3)
    assert.equal(replay.code, 'network')
    assert.ok(typeof replay.backoffUntil === 'number' && replay.backoffUntil > Date.now())
    _internal.resetConsoleHealth()
    const recovered = await _internal.readStatus(ctx, true)
    assert.equal(calls, 4)
    assert.equal(recovered.code, 'network')
  } finally {
    globalThis.fetch = originalFetch
  }
})
