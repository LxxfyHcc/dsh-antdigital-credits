window.__ModuleLoader__.load({
  id: 'dsh-antdigital-credits',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useRef, useState } = React

    const ROUTE_BASE = '/plugins/dsh-antdigital-credits'
    const POLL_CHOICES = [0, 60000, 300000, 900000]
    const LOGIN_WAIT_TOTAL_MS = 10 * 60 * 1000

    function readStoredPollMs() {
      try {
        const raw = Number(globalThis.localStorage?.getItem('antdigital-credits.pollInterval'))
        return POLL_CHOICES.includes(raw) ? raw : 300000
      } catch {
        return 300000
      }
    }
    let pollMs = readStoredPollMs()
    const pollListeners = new Set()
    function setPollMs(next) {
      if (!POLL_CHOICES.includes(next) || next === pollMs) return
      pollMs = next
      try { globalThis.localStorage?.setItem('antdigital-credits.pollInterval', String(next)) } catch { /* session-only */ }
      for (const listener of [...pollListeners]) listener()
    }
    const pollStore = {
      subscribe(listener) { pollListeners.add(listener); return () => { pollListeners.delete(listener) } },
      get() { return pollMs },
    }

    // --- locale dictionaries ------------------------------------------------

    const zh = {
      'nav.label': '蚂蚁数科 MaaS',
      'title': '蚂蚁数科 MaaS 积分',
      'subtitle': '显示 Token Plan 剩余 Credits 与按量付费余额。',
      'providerHint': '积分胶囊只在模型提供商为 antdigital 时显示；本插件不配置模型 API。',
      'notConfigured': '尚未配置控制台 Cookie。',
      'loading': '正在读取…',
      'cookieLabel': '控制台 Cookie',
      'cookieStorageNote': 'Cookie 保存在本机凭据库的插件记录中；保存后不会再返回给页面，只由 Host 发送给 maas.antdigital.com。',
      'cookieHowTo': '如何获取 Cookie',
      'cookieStep1': '在浏览器登录 maas.antdigital.com 并打开控制台。',
      'cookieStep2': '按 F12 → Network，刷新页面或点开一次控制台请求，选中一条 Host 为 maas.antdigital.com 的 XHR/Fetch 请求。',
      'cookieStep3': '右键 → 复制 →「复制请求标头」或「复制为 cURL」，把整段内容粘贴到上面。',
      'cookieWarning': '不要从 Cookie 详情表格逐项复制，值可能被截断。',
      'cookiePlaceholder': '粘贴 Cookie 值，或整段「复制请求标头」/ cURL 内容',
      'cookiePlaceholderReplace': '已保存 Cookie。粘贴新的 Cookie 可替换它。',
      'save': '保存 Cookie',
      'saving': '保存中…',
      'showCookie': '显示',
      'hideCookie': '隐藏',
      'clear': '清除 Cookie',
      'clearing': '清除中…',
      'confirmClear': '确认清除',
      'cancel': '取消',
      'clearConfirmHint': '将删除已保存的 Cookie 和插件专用登录浏览器数据。',
      'resetLoginOnSave': '同时重置一键登录窗口（推荐）',
      'resetLoginHint': '避免旧账号在下次一键登录时被自动复用。',
      'refresh': '刷新',
      'refreshing': '刷新中…',
      'remaining': '剩余',
      'used': '已用',
      'expires': '最早到期',
      'balance': '按量余额',
      'updated': '更新于',
      'stale': '旧',
      'staleHint': '上次刷新失败，以下为上次数据。',
      'saved': '已保存并验证通过。',
      'savedAt': 'Cookie 已保存于',
      'pollLabel': '自动刷新',
      'pollOff': '关闭',
      'poll1': '1 分钟',
      'poll5': '5 分钟',
      'poll15': '15 分钟',
      'cleared': '已清除保存的 Cookie。',
      'profileCleanupFailed': '登录窗口数据未能清理。请关闭可能残留的插件登录浏览器窗口后重试。',
      'loadFailed': '读取积分失败，请稍后重试。',
      'saveFailed': '保存 Cookie 失败，请检查后重试。',
      'clearFailed': '清除 Cookie 失败，请稍后重试。',
      'loginTitle': '一键登录',
      'loginDesc': '无需手动查找 Cookie。点击后会在本机 Edge/Chrome 的独立窗口中打开蚂蚁数科控制台，登录成功后自动读取并保存 Cookie。该窗口的浏览器数据保存在本机，并会随「清除 Cookie」一起清除。第一次使用需要在专用窗口里单独登录一次，不会复用你日常浏览器的登录态；最多等待 10 分钟。',
      'loginPaused': '登录进行中，保存、清除和刷新暂时不可用。',
      'remoteLoginNote': '当前为远程访问。一键登录会在运行 DSH 的电脑上打开浏览器，远程看不到该窗口；请手动粘贴 Cookie。',
      'relogin': '一键重新登录',
      'login': '一键登录',
      'loginStarting': '正在打开登录窗口…',
      'loginStartingState': '正在打开浏览器…',
      'loginRemaining': '请在弹出的浏览器窗口中完成登录，剩余约 {min} 分钟。',
      'autoCleanupProfile': '登录成功后立即清理登录窗口数据',
      'autoCleanupHint': '更私密：保存 Cookie 后专用窗口不留任何登录痕迹，下次一键登录需要重新登录控制台。',
      'loginWaiting': '请在弹出的浏览器窗口中登录蚂蚁数科控制台。登录成功后会自动保存 Cookie 并关闭窗口。',
      'loginCancel': '取消登录',
      'loginCancelling': '正在取消…',
      'loginSaved': '登录成功，Cookie 已自动保存。',
      'loginCancelled': '已取消登录。',
      'loginClosed': '登录窗口已关闭，登录未完成。',
      'loginFailed': '一键登录失败。',
      'useManualCookie': '改用手动粘贴 Cookie',
      'composer': '积分',
      'composerUnconfigured': '积分 未配置',
      'composerError': '积分 读取失败',
      'detailsTitle': '积分详情',
      'planLabel': '套餐',
      'openSettingsHint': '前往 设置 → 蚂蚁数科 MaaS 可以配置 Cookie 或重新登录。',
      'expiresShort': '到期',
      'today': '今天',
      'expired': '已过期',
      'daysLeft': ' 天后到期',
      'oneDayLeft': ' 天后到期',
      'errCookieInvalid': '控制台登录态已失效，请点击一键登录，或重新粘贴 Cookie。',
      'errNetwork': '无法连接蚂蚁数科控制台，请检查网络后重试。',
      'errConsole': '蚂蚁数科控制台返回错误，请稍后重试。',
      'errNoTenant': '控制台账号信息中没有 tenantId，请确认登录了正确的账号。',
      'errUnexpected': '控制台额度接口返回格式异常。',
      'errStorage': '无法保存到本机凭据库。',
      'errHost': '仅允许来自 DSH 页面的请求。',
      'errInternal': '读取积分失败，请稍后重试。',
      'errBadRequest': '请求格式无效。',
      'errInvalidCookie': '请粘贴完整的 Cookie 请求头。',
      'errPayloadTooLarge': '请求内容过大，请只粘贴包含 Cookie 的那一行。',
      'errBrowserNotFound': '未找到 Microsoft Edge 或 Google Chrome。请安装其中一个后重试，或手动粘贴 Cookie。',
      'errBrowserStart': '无法启动登录浏览器，请稍后重试，或手动粘贴 Cookie。',
      'errLoginTimeout': '等待登录超时，请重试或手动粘贴 Cookie。',
      'errLoginActive': '一键登录尚未结束，请先完成或取消登录。',
      'errHostAuth': 'DSH 宿主鉴权失败：请重启 DSH 或刷新页面后重试；若仍失败，请确认插件已更新到 1.3.4 或更高版本。',
      'errPipeUnavailable': '登录浏览器的调试管道不可用，无法一键登录；请改用手动粘贴 Cookie。',
      'errAuthRequired': 'DSH 登录态已失效，请重新打开 DSH 页面。',
      'errForbidden': '仅允许来自 DSH 页面的请求。',
      'errOwnerRequired': '仅允许 DSH 所有者访问。',
      'errLoginLocalOnly': '一键登录只允许在运行 DSH 的本机页面使用；请手动粘贴 Cookie。',
      'errUnsupportedMediaType': '请求格式不受支持，请刷新 DSH 页面后重试。',
      'errProfileUnsafe': '登录浏览器配置目录不安全，已拒绝操作。',
    }

    const en = {
      'nav.label': 'AntDigital MaaS',
      'title': 'AntDigital MaaS credits',
      'subtitle': 'Shows the Token Plan credits left and the pay-as-you-go balance.',
      'providerHint': 'The credit pill appears only when the model provider is antdigital; this plugin does not configure model APIs.',
      'notConfigured': 'No console Cookie is configured yet.',
      'loading': 'Loading…',
      'cookieLabel': 'Console Cookie',
      'cookieStorageNote': 'The Cookie is stored in a plugin record in the local credential store; it is never returned to the page and is sent to maas.antdigital.com only by the Host.',
      'cookieHowTo': 'How to get the Cookie',
      'cookieStep1': 'Sign in to maas.antdigital.com in a browser and open the console.',
      'cookieStep2': 'Open F12 → Network, reload the page or trigger a console request, then select an XHR/Fetch request whose host is maas.antdigital.com.',
      'cookieStep3': 'Right-click → Copy → Copy request headers (or Copy as cURL), and paste the whole text above.',
      'cookieWarning': 'Do not copy from the Cookie details table; values may be truncated.',
      'cookiePlaceholder': 'Paste the Cookie value, or the whole copied request headers / cURL',
      'cookiePlaceholderReplace': 'A Cookie is saved. Paste a new one to replace it.',
      'save': 'Save Cookie',
      'saving': 'Saving…',
      'showCookie': 'Show',
      'hideCookie': 'Hide',
      'clear': 'Clear Cookie',
      'clearing': 'Clearing…',
      'confirmClear': 'Confirm clear',
      'cancel': 'Cancel',
      'clearConfirmHint': 'This removes the saved Cookie and the plugin\'s dedicated login browser data.',
      'resetLoginOnSave': 'Also reset the one-click login window (recommended)',
      'resetLoginHint': 'Prevents an old account from being reused by a later one-click login.',
      'refresh': 'Refresh',
      'refreshing': 'Refreshing…',
      'remaining': 'Remaining',
      'used': 'Used',
      'expires': 'Earliest expiry',
      'balance': 'Pay-as-you-go balance',
      'updated': 'Updated',
      'stale': 'stale',
      'staleHint': 'The last refresh failed; showing the previous data.',
      'saved': 'Saved and verified.',
      'savedAt': 'Cookie saved at',
      'pollLabel': 'Auto refresh',
      'pollOff': 'Off',
      'poll1': '1 min',
      'poll5': '5 min',
      'poll15': '15 min',
      'cleared': 'The saved Cookie was cleared.',
      'profileCleanupFailed': 'The login window data could not be removed. Close any leftover plugin login browser window and try again.',
      'loadFailed': 'Could not read the credits. Try again shortly.',
      'saveFailed': 'Could not save the Cookie. Check it and try again.',
      'clearFailed': 'Could not clear the Cookie. Try again shortly.',
      'loginTitle': 'One-click login',
      'loginDesc': 'No need to hunt for the Cookie. This opens the AntDigital console in a dedicated Edge/Chrome window on this machine, then captures and saves the Cookie after you sign in. The window\'s browser data is stored locally and is removed by Clear Cookie. The first use needs a separate sign-in in this dedicated window because your normal browser session is not reused; it waits up to 10 minutes.',
      'loginPaused': 'Saving, clearing, and refreshing are paused while login is in progress.',
      'remoteLoginNote': 'This is a remote session. One-click login opens a browser on the machine running DSH, which you cannot see remotely; paste the Cookie manually.',
      'relogin': 'Sign in again',
      'login': 'One-click login',
      'loginStarting': 'Opening the login window…',
      'loginStartingState': 'Opening the browser…',
      'loginRemaining': 'Finish signing in in the opened browser window; about {min} min left.',
      'autoCleanupProfile': 'Clear the login window data right after sign-in succeeds',
      'autoCleanupHint': 'More private: the dedicated window keeps no sign-in traces, and the next one-click login starts fresh at the console sign-in page.',
      'loginWaiting': 'Sign in to the AntDigital console in the browser window that opened. After a successful sign-in the Cookie is saved and the window closes automatically.',
      'loginCancel': 'Cancel login',
      'loginCancelling': 'Cancelling…',
      'loginSaved': 'Signed in. The Cookie was saved automatically.',
      'loginCancelled': 'Login cancelled.',
      'loginClosed': 'The login window was closed before sign-in finished.',
      'loginFailed': 'One-click login failed.',
      'useManualCookie': 'Paste a Cookie manually instead',
      'composer': 'Credits',
      'composerUnconfigured': 'Credits not configured',
      'composerError': 'Credits unavailable',
      'detailsTitle': 'Credits details',
      'planLabel': 'Plan',
      'openSettingsHint': 'Open Settings → AntDigital MaaS to configure the Cookie or sign in again.',
      'expiresShort': 'expires',
      'today': 'today',
      'expired': 'expired',
      'daysLeft': ' days left',
      'oneDayLeft': ' day left',
      'errCookieInvalid': 'The console session expired. Use one-click login, or paste a fresh Cookie.',
      'errNetwork': 'Could not reach the AntDigital console. Check the network and try again.',
      'errConsole': 'The AntDigital console returned an error. Try again shortly.',
      'errNoTenant': 'The console account information has no tenantId. Make sure you signed in to the right account.',
      'errUnexpected': 'The console returned an unexpected credit response.',
      'errStorage': 'Could not save to the local credential store.',
      'errHost': 'This plugin route only accepts requests from the DSH page.',
      'errInternal': 'Could not read the credits. Try again shortly.',
      'errBadRequest': 'The request was malformed.',
      'errInvalidCookie': 'Paste the complete Cookie request header.',
      'errPayloadTooLarge': 'The request is too large; paste only the line that contains the Cookie.',
      'errBrowserNotFound': 'Microsoft Edge or Google Chrome was not found. Install one and try again, or paste a Cookie manually.',
      'errBrowserStart': 'Could not start the login browser. Try again shortly, or paste a Cookie manually.',
      'errLoginTimeout': 'Timed out waiting for sign-in. Try again or paste a Cookie manually.',
      'errLoginActive': 'A one-click login is still in progress. Finish or cancel it first.',
      'errHostAuth': 'DSH host authentication failed: restart DSH or reload this page and try again; if it persists, make sure the plugin is version 1.3.4 or newer.',
      'errPipeUnavailable': 'The login browser debugging pipe is unavailable, so one-click login cannot start; paste the Cookie manually instead.',
      'errAuthRequired': 'Your DSH session expired. Reopen the DSH page.',
      'errForbidden': 'This plugin route only accepts requests from the DSH page.',
      'errOwnerRequired': 'Only the DSH owner may access this plugin.',
      'errLoginLocalOnly': 'One-click login is only available from the machine running DSH; paste the Cookie manually.',
      'errUnsupportedMediaType': 'The request format is not supported. Refresh the DSH page and try again.',
      'errProfileUnsafe': 'The login browser profile path is unsafe; the operation was refused.',
    }

    // --- shared status reloaders -------------------------------------------

    const statusReloaders = new Set()

    function refreshAllStatus() {
      return Promise.allSettled([...statusReloaders].map((reload) => reload(true)))
    }

    // --- request helpers ---------------------------------------------------

    function resolveUrl(path) {
      const base = globalThis.document?.baseURI
      if (base === undefined) return path
      try {
        const url = new URL(path.replace(/^\/+/u, ''), base)
        return url.pathname + url.search
      } catch {
        return path
      }
    }

    async function requestJson(path, options = {}) {
      const init = {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      }
      if (options.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(options.body)
      }
      if (options.signal !== undefined) init.signal = options.signal
      const response = await fetch(resolveUrl(ROUTE_BASE + path), init)
      let body = null
      try {
        body = await response.json()
      } catch {
        body = null
      }
      if (!response.ok) {
        const error = new Error((body && typeof body.message === 'string' && body.message) || `HTTP ${response.status}`)
        // DSH 0.3.0+ answers admission refusals itself (generic 401/403 with
        // no plugin JSON); map those to a dedicated, actionable hint.
        error.code = body && typeof body.code === 'string'
          ? body.code
          : (response.status === 401 || response.status === 403 ? 'host-auth' : undefined)
        throw error
      }
      return body
    }

    function formatNumber(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return Number.isInteger(value) ? String(value) : value.toFixed(2)
    }

    function formatDate(iso) {
      try {
        return new Date(iso).toLocaleString()
      } catch {
        return String(iso)
      }
    }

    function formatDay(iso) {
      const date = new Date(iso)
      if (!Number.isFinite(date.getTime())) return String(iso)
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return date.getFullYear() + '-' + month + '-' + day
    }

    function relativeExpiry(iso, t) {
      const time = Date.parse(iso)
      if (!Number.isFinite(time)) return undefined
      if (time <= Date.now()) return t('expired')
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const target = new Date(time)
      target.setHours(0, 0, 0, 0)
      const days = Math.round((target.getTime() - today.getTime()) / 86400000)
      if (days <= 0) return t('today')
      return days === 1 ? '1' + t('oneDayLeft') : days + t('daysLeft')
    }

    function codeText(t, code, fallback) {
      switch (code) {
        case 'cookie-invalid': return t('errCookieInvalid')
        case 'network': return t('errNetwork')
        case 'console-error': return t('errConsole')
        case 'no-tenant': return t('errNoTenant')
        case 'unexpected': return t('errUnexpected')
        case 'storage': return t('errStorage')
        case 'host-not-trusted': return t('errHost')
        case 'forbidden': return t('errForbidden')
        case 'owner-required': return t('errOwnerRequired')
        case 'auth-required': return t('errAuthRequired')
        case 'internal': return t('errInternal')
        case 'bad-request': return t('errBadRequest')
        case 'invalid-cookie': return t('errInvalidCookie')
        case 'payload-too-large': return t('errPayloadTooLarge')
        case 'unsupported-media-type': return t('errUnsupportedMediaType')
        case 'browser-not-found': return t('errBrowserNotFound')
        case 'browser-start': return t('errBrowserStart')
        case 'profile-path-unsafe': return t('errProfileUnsafe')
        case 'login-timeout': return t('errLoginTimeout')
        case 'login-closed': return t('loginClosed')
        case 'login-active': return t('errLoginActive')
        case 'login-local-only': return t('errLoginLocalOnly')
        case 'host-auth': return t('errHostAuth')
        case 'pipe-unavailable': return t('errPipeUnavailable')
        default: return fallback || t('loadFailed')
      }
    }

    function useStatus(enabled) {
      const pollMs = React.useSyncExternalStore(pollStore.subscribe, pollStore.get)
      const [status, setStatus] = useState(undefined)
      const [error, setError] = useState(undefined)
      const mounted = useRef(true)
      const load = useCallback(async (fresh = false) => {
        if (enabled === false) return
        try {
          const value = await requestJson(fresh ? '/status?fresh=1' : '/status')
          if (!mounted.current) return
          setStatus(value)
          setError(value && value.ok === false ? { code: value.code, message: value.message } : undefined)
        } catch (caught) {
          if (!mounted.current) return
          setError({
            code: caught && caught.code ? caught.code : 'network',
            message: caught instanceof Error ? caught.message : String(caught),
          })
        }
      }, [enabled])
      useEffect(() => {
        mounted.current = true
        if (enabled === false) return undefined
        void load()
        statusReloaders.add(load)
        const timer = pollMs > 0 ? setInterval(() => { void load() }, pollMs) : undefined
        return () => {
          mounted.current = false
          statusReloaders.delete(load)
          if (timer !== undefined) clearInterval(timer)
        }
      }, [enabled, load, pollMs])
      return { status, error, reload: load }
    }

    // --- styles ------------------------------------------------------------

    const CSS = [
      '.dsh-antdigital-credits-btn { font-family: inherit; cursor: pointer; transition: opacity .12s ease, filter .12s ease; }',
      '.dsh-antdigital-credits-btn:disabled { opacity: .55; cursor: default; }',
      '.dsh-antdigital-credits-btn:not(:disabled):hover { filter: brightness(.96); }',
      '.dsh-antdigital-credits-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.dsh-antdigital-credits-textarea:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.dsh-antdigital-credits-secret { -webkit-text-security: disc; }',
    ].join('\n')

    const S = {
      page: {
        display: 'flex', flexDirection: 'column', gap: '16px', padding: '4px 0 24px',
        maxWidth: '760px', fontSize: '13px', lineHeight: '20px', color: 'var(--dsw-alias-label-primary)',
      },
      title: { margin: 0, fontSize: '18px', lineHeight: '26px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      subtitle: { margin: 0, color: 'var(--dsw-alias-label-tertiary)' },
      card: {
        display: 'flex', flexDirection: 'column', gap: '10px', padding: '16px',
        border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 'var(--dsw-radius-lg)',
        background: 'var(--dsw-alias-bg-layer-1)',
      },
      big: { fontSize: '22px', lineHeight: '30px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      row: { color: 'var(--dsw-alias-label-secondary)' },
      muted: { color: 'var(--dsw-alias-label-tertiary)' },
      label: { fontWeight: 500, color: 'var(--dsw-alias-label-primary)' },
      hint: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px', lineHeight: '18px' },
      srOnly: {
        position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px',
        overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0,
      },
      check: { display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' },
      details: { color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px', lineHeight: '18px' },
      steps: { margin: '6px 0 0 18px', padding: 0 },
      textarea: {
        width: '100%', boxSizing: 'border-box', minHeight: '72px', padding: '8px 10px',
        fontFamily: 'inherit', fontSize: '12px', lineHeight: '18px',
        color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-base)',
        border: '1px solid var(--dsw-alias-border-l2)', borderRadius: '8px', resize: 'vertical',
      },
      actions: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
      primary: {
        height: '32px', padding: '0 14px', borderRadius: '8px', border: '1px solid transparent',
        background: 'var(--dsw-alias-brand-primary)', color: 'var(--dsw-alias-label-on-color)',
        fontSize: '13px',
      },
      secondary: {
        height: '32px', padding: '0 14px', borderRadius: '8px',
        border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)', fontSize: '13px',
      },
      error: { color: 'var(--dsw-alias-label-error)' },
      ok: { color: 'var(--dsw-alias-label-success)' },
      pill: {
        display: 'inline-flex', alignItems: 'center', height: '24px', padding: '0 8px',
        borderRadius: '999px', border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-secondary)',
        fontSize: '12px', whiteSpace: 'nowrap', cursor: 'default',
      },
      pillExpired: { opacity: 0.75 },
      dot: {
        width: '6px', height: '6px', borderRadius: '999px', flexShrink: 0,
        background: 'var(--dsw-alias-label-error)', marginLeft: '6px',
      },
      select: {
        height: '28px', padding: '0 8px', borderRadius: '8px',
        border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)', fontSize: '12px', fontFamily: 'inherit',
      },
      pillWrap: { position: 'relative', display: 'inline-flex' },
      popover: {
        position: 'fixed', zIndex: 30, right: '8px', minWidth: '240px', maxWidth: '340px',
        padding: '10px 12px', borderRadius: '10px',
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-2)', color: 'var(--dsw-alias-label-primary)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
        display: 'flex', flexDirection: 'column', gap: '6px',
        fontSize: '12px', lineHeight: '18px', whiteSpace: 'normal', cursor: 'default', outline: 'none',
      },
      popoverTitle: { fontWeight: 600 },
      popRow: { display: 'flex', gap: '8px', justifyContent: 'space-between' },
      popLabel: { color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0 },
      popValue: { color: 'var(--dsw-alias-label-primary)', textAlign: 'right' },
    }

    // --- Settings section --------------------------------------------------

    function CreditsSection(props) {
      const t = props.t
      const [autoCleanupProfile, setAutoCleanupProfile] = useState(() => {
        try { return globalThis.localStorage?.getItem('antdigital-credits.autoCleanupProfile') === '1' } catch { return false }
      })
      const [hostLocal, setHostLocal] = useState(undefined)
      const { status, error } = useStatus(true)
      const [draft, setDraft] = useState('')
      const [showCookie, setShowCookie] = useState(false)
      const [resetLoginOnSave, setResetLoginOnSave] = useState(true)
      const [confirmClear, setConfirmClear] = useState(false)
      const [busy, setBusy] = useState(undefined)
      const [notice, setNotice] = useState(undefined)
      const [actionError, setActionError] = useState(undefined)
      const [login, setLogin] = useState(undefined)
      const inFlight = useRef(false)
      const mounted = useRef(true)
      const hadActiveLogin = useRef(false)
      const tRef = useRef(t)
      tRef.current = t

      const readLogin = useCallback(async () => {
        try {
          const value = await requestJson('/login/status')
          if (!mounted.current) return
          setHostLocal(value.local === true)
          const next = value && value.login ? value.login : undefined
          if (next === undefined) return
          if (next.active === true) {
            hadActiveLogin.current = true
            setLogin(next)
            return
          }
          if (hadActiveLogin.current) {
            hadActiveLogin.current = false
            setLogin(next)
            if (next.state === 'success') {
              setNotice(tRef.current('loginSaved'))
              setActionError(undefined)
              await refreshAllStatus()
            } else if (next.state === 'failed') {
              setActionError(codeText(tRef.current, next.code, next.message || tRef.current('loginFailed')))
            } else if (next.state === 'cancelled') {
              if (next.code === 'login-closed') setActionError(tRef.current('loginClosed'))
              else setNotice(tRef.current('loginCancelled'))
            }
            return
          }
          setLogin(undefined)
        } catch {
          // A transient local poll failure leaves the login flow running.
        }
      }, [])

      useEffect(() => {
        mounted.current = true
        void readLogin()
        return () => { mounted.current = false }
      }, [readLogin])

      const loginActive = login !== undefined && login.active === true

      useEffect(() => {
        if (!loginActive) return undefined
        const timer = setInterval(() => { void readLogin() }, 1500)
        return () => clearInterval(timer)
      }, [loginActive, readLogin])

      const pollMs = React.useSyncExternalStore(pollStore.subscribe, pollStore.get)
      const configured = status !== undefined && status.configured === true
      const ok = configured && status.ok === true
      const statusErrorCode = error !== undefined
        ? error.code
        : status !== undefined && status.ok === false
          ? status.code
          : undefined
      const statusError = error !== undefined
        ? codeText(t, error.code, error.message)
        : status !== undefined && status.ok === false
          ? codeText(t, status.code, status.message)
          : undefined
      const stale = ok && statusError !== undefined
      const anyBusy = busy !== undefined
      const locked = anyBusy || loginActive
      const needRelogin = hostLocal === true && !loginActive && statusErrorCode === 'cookie-invalid'

      const run = async (kind, action) => {
        if (inFlight.current) return
        inFlight.current = true
        setBusy(kind)
        setActionError(undefined)
        try {
          await action()
        } catch (caught) {
          setActionError(caught instanceof Error ? codeText(t, caught.code, caught.message) : t('loadFailed'))
        } finally {
          inFlight.current = false
          setBusy(undefined)
        }
      }

      const refresh = () => run('refreshing', async () => { await refreshAllStatus() })

      const setAutoCleanup = (next) => {
        setAutoCleanupProfile(next)
        try { globalThis.localStorage?.setItem('antdigital-credits.autoCleanupProfile', next ? '1' : '0') } catch { /* private mode: session-only */ }
      }

      const startLogin = () => run('login', async () => {
        setNotice(undefined)
        setActionError(undefined)
        const value = await requestJson('/login', {
          method: 'POST',
          body: { autoCleanupProfile: autoCleanupProfile === true },
        })
        const next = value && value.login ? value.login : undefined
        if (next !== undefined) {
          hadActiveLogin.current = next.active === true || next.state === 'starting' || next.state === 'waiting'
          setLogin(next)
        }
      })

      const cancelLogin = () => run('cancel-login', async () => {
        setActionError(undefined)
        const value = await requestJson('/login/cancel', { method: 'POST' })
        const next = value && value.login ? value.login : undefined
        hadActiveLogin.current = false
        if (next !== undefined) setLogin(next)
        if (next !== undefined && next.state === 'success') {
          setNotice(t('loginSaved'))
          await refreshAllStatus()
        } else {
          setNotice(t('loginCancelled'))
        }
      })

      const save = () => {
        if (draft.trim() === '') return
        return run('saving', async () => {
          setNotice(undefined)
          const value = await requestJson('/cookie', {
            method: 'POST',
            body: { cookie: draft, resetLoginProfile: resetLoginOnSave },
          })
          setDraft('')
          setConfirmClear(false)
          setNotice(t('saved'))
          if (value && value.browserDataCleared === false) setActionError(t('profileCleanupFailed'))
          await refreshAllStatus()
        })
      }

      const clear = () => run('clearing', async () => {
        setNotice(undefined)
        const value = await requestJson('/cookie', { method: 'POST', body: { cookie: '' } })
        setDraft('')
        setConfirmClear(false)
        setNotice(t('cleared'))
        if (value && value.browserDataCleared === false) setActionError(t('profileCleanupFailed'))
        await refreshAllStatus()
      })

      const summary = ok
        ? h('div', null,
            h('div', { style: S.big },
              t('remaining') + ' ' + formatNumber(status.credits.remaining) + ' / ' + formatNumber(status.credits.total) + ' Credits'),
            h('div', { style: S.row },
              t('used') + ' ' + formatNumber(status.credits.consumed)
                + (typeof status.credits.usedPercent === 'number' ? ' (' + status.credits.usedPercent + '%)' : '')),
            status.credits.expiresAt !== undefined
              ? h('div', { style: S.row }, t('expires') + ' ' + formatDate(status.credits.expiresAt))
              : null,
            status.balance !== undefined
              ? h('div', { style: S.row }, t('balance') + ' ' + status.balance.text)
              : null,
            status.plan !== undefined ? h('div', { style: S.muted }, status.plan) : null,
            h('div', { style: S.muted }, t('updated') + ' ' + formatDate(status.checkedAt)),
          )
        : configured
          ? h('div', { style: S.error, role: 'status' }, statusError || t('loadFailed'))
          : status === undefined
            ? (statusError !== undefined
                ? h('div', { style: S.error, role: 'status' }, statusError)
                : h('div', { style: S.muted, role: 'status' }, t('loading')))
            : h('div', { style: S.muted, role: 'status' }, t('notConfigured'))

      const focusCookieInput = () => {
        const el = document.getElementById('antdigital-credits-cookie')
        if (el) {
          el.focus()
          el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }
      }

      const loginRemaining = loginActive && login.state === 'waiting' && typeof login.startedAt === 'number'
        ? Math.max(1, Math.ceil((login.startedAt + LOGIN_WAIT_TOTAL_MS - Date.now()) / 60000))
        : undefined

      return h('div', { style: S.page },
        h('style', null, CSS),
        h('h2', { style: S.title }, t('title')),
        h('p', { style: S.subtitle }, t('subtitle')),
        h('div', { style: S.hint }, t('providerHint')),
        h('div', { style: S.card },
          stale
            ? h('div', { style: S.error, role: 'status' }, t('staleHint') + (statusError !== undefined ? ' ' + statusError : ''))
            : null,
          summary,
          h('div', { style: S.actions },
            h('button', {
              type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
              disabled: locked,
              onClick: () => { void refresh() },
            }, busy === 'refreshing' ? t('refreshing') : t('refresh')),
            needRelogin
              ? h('button', {
                  type: 'button', className: 'dsh-antdigital-credits-btn', style: S.primary,
                  disabled: locked,
                  onClick: () => { void startLogin() },
                }, busy === 'login' ? t('loginStarting') : t('relogin'))
              : null,
            h('label', { style: S.hint, htmlFor: 'antdigital-credits-poll' }, t('pollLabel')),
            h('select', {
              id: 'antdigital-credits-poll',
              className: 'dsh-antdigital-credits-select',
              style: S.select,
              value: String(pollMs),
              onChange: (event) => { setPollMs(Number(event.target.value)) },
            },
              h('option', { value: '0' }, t('pollOff')),
              h('option', { value: '60000' }, t('poll1')),
              h('option', { value: '300000' }, t('poll5')),
              h('option', { value: '900000' }, t('poll15')),
            ),
          ),
        ),
        notice !== undefined ? h('div', { style: S.ok, role: 'status' }, notice) : null,
        actionError !== undefined ? h('div', { style: S.error, role: 'status' }, actionError) : null,
        hostLocal === true
          ? h('div', { style: S.card },
              h('div', { style: S.label }, t('loginTitle')),
              h('div', { id: 'antdigital-credits-login-desc', style: S.hint }, t('loginDesc')),
              h('label', { style: S.check, title: t('autoCleanupHint') },
                h('input', {
                  type: 'checkbox',
                  checked: autoCleanupProfile,
                  disabled: anyBusy,
                  onChange: (event) => { setAutoCleanup(event.target.checked) },
                }),
                t('autoCleanupProfile'),
              ),
              loginActive
                ? h('div', { style: S.row, role: 'status' },
                    login.state === 'starting' ? t('loginStartingState') : t('loginWaiting'))
                : null,
              loginRemaining !== undefined
                ? h('div', { style: S.hint }, t('loginRemaining').replace('{min}', String(loginRemaining)))
                : null,
              loginActive ? h('div', { style: S.hint }, t('loginPaused')) : null,
              !loginActive && login !== undefined && login.state === 'failed'
                ? h('div', { style: S.actions },
                    h('button', {
                      type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
                      onClick: focusCookieInput,
                    }, t('useManualCookie')),
                  )
                : null,
              h('div', { style: S.actions },
                loginActive
                  ? h('button', {
                      type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
                      disabled: anyBusy,
                      onClick: () => { void cancelLogin() },
                    }, busy === 'cancel-login' ? t('loginCancelling') : t('loginCancel'))
                  : h('button', {
                      type: 'button', className: 'dsh-antdigital-credits-btn', style: S.primary,
                      'aria-describedby': 'antdigital-credits-login-desc',
                      disabled: anyBusy,
                      onClick: () => { void startLogin() },
                    }, busy === 'login' ? t('loginStarting') : t('login')),
              ),
            )
          : null,
        h('div', { style: S.card },
          hostLocal === false ? h('div', { style: S.hint }, t('remoteLoginNote')) : null,
          h('label', { style: S.label, htmlFor: 'antdigital-credits-cookie' }, t('cookieLabel')),
          h('textarea', {
            id: 'antdigital-credits-cookie',
            className: 'dsh-antdigital-credits-textarea' + (showCookie ? '' : ' dsh-antdigital-credits-secret'),
            style: S.textarea,
            rows: 3,
            value: draft,
            placeholder: configured ? t('cookiePlaceholderReplace') : t('cookiePlaceholder'),
            'aria-describedby': 'antdigital-credits-cookie-note',
            spellCheck: false,
            autoComplete: 'off',
            onChange: (event) => { setDraft(event.target.value) },
          }),
          h('div', { id: 'antdigital-credits-cookie-note', style: S.hint }, t('cookieStorageNote')),
          configured && typeof status?.savedAt === 'number'
            ? h('div', { style: S.hint }, t('savedAt') + ' ' + formatDate(status.savedAt))
            : null,
          h('details', { style: S.details },
            h('summary', null, t('cookieHowTo')),
            h('ol', { style: S.steps },
              h('li', null, t('cookieStep1')),
              h('li', null, t('cookieStep2')),
              h('li', null, t('cookieStep3')),
            ),
            h('div', { style: S.hint }, t('cookieWarning')),
          ),
          h('label', { style: S.check, title: t('resetLoginHint') },
            h('input', {
              type: 'checkbox',
              checked: resetLoginOnSave,
              disabled: locked,
              onChange: (event) => { setResetLoginOnSave(event.target.checked) },
            }),
            t('resetLoginOnSave'),
          ),
          h('div', { style: S.actions },
            h('button', {
              type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
              disabled: locked,
              'aria-pressed': showCookie,
              onClick: () => { setShowCookie(!showCookie) },
            }, showCookie ? t('hideCookie') : t('showCookie')),
            h('button', {
              type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
              disabled: locked || draft.trim() === '',
              onClick: () => { void save() },
            }, busy === 'saving' ? t('saving') : t('save')),
            configured
              ? (confirmClear
                  ? [
                      h('button', {
                        key: 'confirm-clear',
                        type: 'button', className: 'dsh-antdigital-credits-btn',
                        style: { ...S.secondary, color: 'var(--dsw-alias-label-error)' },
                        disabled: locked,
                        onClick: () => { void clear() },
                      }, busy === 'clearing' ? t('clearing') : t('confirmClear')),
                      h('button', {
                        key: 'cancel-clear',
                        type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
                        disabled: locked,
                        onClick: () => { setConfirmClear(false) },
                      }, t('cancel')),
                    ]
                  : h('button', {
                      type: 'button', className: 'dsh-antdigital-credits-btn', style: S.secondary,
                      disabled: locked,
                      onClick: () => { setConfirmClear(true) },
                    }, t('clear')))
              : null,
          ),
          confirmClear ? h('div', { style: S.error }, t('clearConfirmHint')) : null,
        ),
      )
    }

    function SettingsIcon(props) {
      const size = typeof props?.size === 'number' ? props.size : 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true,
        style: { display: 'block', opacity: props?.active === false ? 0.75 : 1 },
      },
        h('circle', { cx: 18, cy: 18, r: 12, fill: '#2E8B7A' }),
        h('circle', { cx: 18, cy: 18, r: 8, fill: '#3FA790' }),
        h('path', { d: 'M19.6 11.4 14 19.1h3.3l-.9 5.5 5.6-7.7h-3.3z', fill: '#F6E7A8' }),
      )
    }

    // --- Composer readout --------------------------------------------------

    function selectedProviderOf(projection) {
      const provider = (projection?.next ?? projection?.lastUsed)?.provider
      return typeof provider === 'string' && provider !== '' ? provider : undefined
    }

    function ComposerCreditsView(props) {
      const t = props.t
      const owned = props.owned === true
      const detailsId = useId()
      const popoverId = useId()
      const wrapRef = useRef(null)
      const popoverRef = useRef(null)
      const [detailsOpen, setDetailsOpen] = useState(false)
      const { status, error } = useStatus(owned)
      useEffect(() => {
        if (!detailsOpen) return undefined
        const onPointerDown = (event) => {
          if (wrapRef.current && event.target instanceof Node && !wrapRef.current.contains(event.target)) {
            setDetailsOpen(false)
          }
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setDetailsOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [detailsOpen])
      useEffect(() => {
        if (detailsOpen && popoverRef.current) popoverRef.current.focus()
      }, [detailsOpen])
      if (!owned) return null
      if (status === undefined) {
        if (error === undefined) return null
        const message = codeText(t, error.code, error.message)
        return h('span', {
          style: S.pill, title: message + ' · ' + t('providerHint'), 'aria-label': message, role: 'status', 'data-antdigital-credits': 'composer',
        }, t('composerError'))
      }
      const configured = status.configured === true
      const ok = configured && status.ok === true
      const statusError = status.ok === false
        ? codeText(t, status.code, status.message)
        : error !== undefined
          ? codeText(t, error.code, error.message)
          : undefined
      const stale = ok && error !== undefined
      const expiry = ok && typeof status.credits.expiresAt === 'string' && status.credits.expiresAt !== ''
        ? formatDay(status.credits.expiresAt)
        : undefined
      const detailRows = []
      if (ok) {
        detailRows.push([t('remaining'), formatNumber(status.credits.remaining) + ' / ' + formatNumber(status.credits.total) + ' Credits'])
        if (status.credits.consumed !== undefined) {
          let used = formatNumber(status.credits.consumed)
          if (typeof status.credits.usedPercent === 'number') used += ' (' + status.credits.usedPercent + '%)'
          detailRows.push([t('used'), used])
        }
        if (status.credits.expiresAt !== undefined) {
          const relative = relativeExpiry(status.credits.expiresAt, t)
          detailRows.push([t('expires'), formatDate(status.credits.expiresAt) + (relative !== undefined ? ' · ' + relative : '')])
        }
        if (status.plan !== undefined) detailRows.push([t('planLabel'), status.plan])
        if (status.balance !== undefined) detailRows.push([t('balance'), status.balance.text])
        if (status.checkedAt !== undefined) detailRows.push([t('updated'), formatDate(status.checkedAt)])
      }
      const expired = configured && statusErrorCode === 'cookie-invalid'
      const label = ok
        ? t('composer') + ' ' + formatNumber(status.credits.remaining)
          + (expiry !== undefined ? ' · ' + t('expiresShort') + ' ' + expiry : '')
          + (stale ? ' · ' + t('stale') : '')
        : expired
          ? t('composer') + ' ' + t('expired')
          : configured
            ? t('composerError')
            : t('composerUnconfigured')
      let title
      if (ok) {
        const parts = detailRows.map(([rowLabel, value]) => rowLabel + ' ' + value)
        if (statusError !== undefined) parts.push(statusError)
        title = parts.join(' · ')
      } else {
        title = (statusError || label) + ' · ' + t('providerHint')
      }
      const popTop = wrapRef.current?.getBoundingClientRect?.()
      return h('span', { ref: wrapRef, style: S.pillWrap, 'data-antdigital-credits': 'composer' },
        h('span', {
          style: expired ? { ...S.pill, opacity: S.pillExpired.opacity } : S.pill,
          title, tabIndex: 0, role: 'button', 'aria-label': label,
          'aria-expanded': detailsOpen, 'aria-haspopup': 'dialog', 'aria-controls': popoverId,
          onClick: () => { setDetailsOpen(!detailsOpen) },
          onKeyDown: (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setDetailsOpen(!detailsOpen)
            }
          },
          'data-antdigital-credits': 'composer',
        }, label,
          expired || (!ok && configured) ? h('span', { style: S.dot, 'aria-hidden': true }) : null,
          h('span', { id: detailsId, style: S.srOnly }, title),
          statusError !== undefined ? h('span', { role: 'status', style: S.srOnly }, statusError) : null),
        detailsOpen
          ? h('span', {
              id: popoverId, ref: popoverRef, role: 'dialog', 'aria-label': t('detailsTitle'),
              tabIndex: -1,
              style: {
                ...S.popover,
                top: (popTop ? popTop.bottom + 6 : 0) + 'px',
                right: (popTop ? Math.max(8, (globalThis.innerWidth || 1200) - popTop.right) : 8) + 'px',
              },
            },
              h('div', { style: S.popoverTitle }, t('detailsTitle')),
              ok
                ? detailRows.map(([rowLabel, value], index) => h('div', { key: index, style: S.popRow },
                    h('span', { style: S.popLabel }, rowLabel), h('span', { style: S.popValue }, value)))
                : h('div', { style: S.popRow }, statusError || label),
              ok ? null : h('div', { style: { ...S.hint, marginTop: '4px' } }, t('openSettingsHint')),
            )
          : null,
      )
    }

    function ComposerCreditsProjection(props) {
      const useProjection = props.useProjection
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      return h(ComposerCreditsView, {
        t: props.t,
        owned: selectedProviderOf(projection) === 'antdigital',
      })
    }

    function ComposerCreditsDirectory(props) {
      const useProjection = props.useProjection
      const projection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const state = React.useSyncExternalStore(
        (onChange) => props.directory.subscribe(onChange),
        () => props.directory.getSnapshot(),
      )
      useEffect(() => {
        if (typeof props.load === 'function') props.load()
      }, [props.directory])
      const provider = state?.current?.provider ?? selectedProviderOf(projection)
      return h(ComposerCreditsView, {
        t: props.t,
        owned: provider === 'antdigital',
      })
    }

    function ComposerCredits(props) {
      return props.directory !== undefined
        ? h(ComposerCreditsDirectory, props)
        : h(ComposerCreditsProjection, props)
    }

    // --- plugin entry ------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const namespace = 'antdigital-credits'
        ctx.effect(() => ctx.locale.register(namespace, { zh, en }))
        const t = ctx.locale.bind(namespace)

        ctx.slots.inject('settings.section', () => {
          const disposers = []
          disposers.push(ctx.slots.register({
            name: 'settings.section',
            id: 'antdigital-credits',
            order: 36,
            label: () => t('nav.label'),
            locale: namespace,
            inject: () => ({ t, surface: 'settings' }),
          }, CreditsSection))
          const iconInject = ctx.slots.inject('settings.section.icon', () => {
            const iconDisposer = ctx.slots.register({
              name: 'settings.section.icon',
              id: 'antdigital-credits',
              locale: namespace,
            }, SettingsIcon)
            disposers.push(iconDisposer)
            return iconDisposer
          })
          if (typeof iconInject === 'function') disposers.push(iconInject)
          return () => {
            for (const dispose of disposers) {
              try { dispose() } catch { /* already disposed */ }
            }
          }
        })

        ctx.inject(['slots', 'modelDirectories'], (scope) => {
          scope.slots.inject('conversation.input.right', () => scope.slots.register({
            name: 'conversation.input.right',
            id: 'antdigital-credits-composer',
            order: 5,
            locale: namespace,
            inject: (sessionId) => {
              if (typeof sessionId !== 'string' || sessionId === '') return { t }
              try {
                const directory = scope.modelDirectories.directoryFor(sessionId)
                return {
                  t,
                  directory: directory.store,
                  load: () => { directory.load().catch(() => {}) },
                }
              } catch {
                return { t }
              }
            },
          }, ComposerCredits))
        })
      },
    }
  },
})
