import assert from 'node:assert/strict'
import console from 'node:console'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL, URL } from 'node:url'
import { env } from 'node:process'

const { chromium } = await import(env.ZEROPOINT_PLAYWRIGHT_MODULE ? pathToFileURL(env.ZEROPOINT_PLAYWRIGHT_MODULE).href : 'playwright')
const origin = env.ZEROPOINT_QA_URL ?? 'http://127.0.0.1:4173'
const screenshots = env.ZEROPOINT_QA_SCREENSHOTS ?? 'qa/screenshots'
await mkdir(screenshots, { recursive: true })
const browser = await chromium.launch({ executablePath: env.ZEROPOINT_QA_BROWSER || undefined, headless: true })
const routes = ['overview', 'global-explorer', 'city', 'organizations', 'organization/uet', 'human', 'team', 'resources', 'city-network', 'x-ray', 'autopilot', 'city-lab', 'time-machine', 'solutions', 'recovery', 'hazards', 'live-incidents', 'assistant', 'reports', 'settings', 'competition', 'presentation', 'simulation', 'dependencies', 'auth', 'sign-in', 'create-workspace', 'verify-email', 'forgot-password', 'reset-password']

async function navigate(page, route = '') {
  await page.goto(origin + '/#/' + route)
  await page.locator('main').waitFor()
  await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))))
}

try {
  const overflow = []
  for (const theme of ['light', 'dark']) {
    for (const width of [1440, 1100, 768, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
      await page.addInitScript(preference => globalThis.localStorage.setItem('zp-theme', preference), theme)
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      for (const route of ['', ...routes]) {
        await navigate(page, route)
        await page.locator('main').locator('h1:visible,h2:visible').first().waitFor()
        const viewport = await page.locator('body').evaluate(body => ({ geometry: body.scrollWidth, width: body.ownerDocument.documentElement.clientWidth }))
        if (viewport.geometry > viewport.width + 2) overflow.push(`${route || 'landing'} at ${width}px in ${theme} (${viewport.geometry}px)`)
      }
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
      assert.deepEqual(errors, [], `Runtime errors at ${width}px in ${theme}`)
      await page.close()
    }
  }
  assert.deepEqual(overflow, [], 'Pages with horizontal overflow')
  for (const [label, width] of [['desktop', 1440], ['mobile', 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    for (const theme of ['light', 'dark']) {
      await navigate(page)
      await page.getByLabel('Color theme').selectOption(theme)
      await page.reload()
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
      await page.screenshot({ path: join(screenshots, `landing-${label}-${theme}.png`), animations: 'disabled' })
      await navigate(page, 'sign-in')
      assert.equal(await page.locator('.auth-card').evaluate(card => globalThis.getComputedStyle(card).borderRadius), '20px')
      await page.screenshot({ path: join(screenshots, `sign-in-${label}-${theme}.png`), animations: 'disabled' })
    }
    await navigate(page, 'settings')
    await page.getByLabel('Color theme').first().selectOption('system')
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.theme === 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.theme === 'light')
    await page.close()
  }
  const page = await browser.newPage({ acceptDownloads: true })
  await navigate(page)
  await page.getByRole('link', { name: 'Open twin', exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Peshawar City Intelligence' }).waitFor()
  await page.getByLabel('Hazard overlay').selectOption('flood')
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await page.getByRole('button', { name: 'Reset the map' }).click()
  await navigate(page, 'global-explorer')
  await page.getByLabel('Geographic search').fill('Seoul')
  await page.getByRole('link', { name: /Seoul/ }).click()
  await page.getByRole('heading', { name: /Seoul, South Korea/ }).waitFor()
  await navigate(page, 'organization/uet')
  const profile = page.getByRole('region', { name: 'Operational model' })
  await profile.locator('summary').first().focus()
  await page.keyboard.press('Enter')
  await profile.locator('details[open] .city-list button').first().click()
  await profile.getByRole('link', { name: 'Inspect dependencies' }).click()
  await page.getByRole('heading', { name: 'Dependency Explorer' }).waitFor()
  await navigate(page, 'organizations')
  await page.getByLabel('Search organizations').fill('Lady Reading')
  assert.equal(await page.getByRole('row').count(), 2)
  await page.getByRole('link', { name: 'Lady Reading Hospital', exact: true }).click()
  await page.getByRole('heading', { name: /Lady Reading Hospital/ }).waitFor()
  await navigate(page, 'city-network')
  await page.getByLabel('Search nodes').fill('electricity')
  await page.getByRole('link', { name: 'Inspect cascading effects in Simulation Lab' }).click()
  await page.getByRole('heading', { name: 'Cascading effects' }).waitFor()
  await page.getByRole('button', { name: 'Run simulation', exact: true }).click()
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await page.getByRole('button', { name: 'Timeline', exact: true }).click()
  const firstWave = page.getByRole('button', { name: /^Wave 1\b/ })
  await firstWave.click()
  assert.equal(await firstWave.getAttribute('aria-current'), 'step')
  await page.getByRole('button', { name: 'Reset playback' }).click()
  await page.getByText('Pulse Zero · Initial disruption', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Apply preventive measures' }).click()
  await page.getByText('Prevention applied', { exact: true }).waitFor()
  await navigate(page, 'live-incidents')
  await page.getByLabel('Incident title').fill('Browser smoke incident')
  await page.getByLabel('Response team').fill('Operations')
  await page.getByRole('button', { name: 'Log incident' }).click()
  await page.getByRole('button', { name: 'Browser smoke incident' }).click()
  await page.getByRole('dialog', { name: 'Browser smoke incident' }).waitFor()
  await page.getByLabel('Recovery state').selectOption('Recovering')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByLabel('Incident status filter').selectOption('Recovering')
  await page.getByRole('button', { name: 'Browser smoke incident' }).waitFor()
  await navigate(page, 'x-ray')
  await page.getByRole('button', { name: 'Run X-RAY', exact: true }).click()
  await page.getByText(/X-RAY complete.*low-backup links/).waitFor()
  await page.getByRole('button', { name: 'Save action' }).waitFor()
  await page.getByLabel('Responsible role').fill('QA Response Team')
  await page.getByRole('button', { name: 'Save action' }).click()
  await page.getByText(/Saved as proposed.*QA Response Team/).waitFor()
  await navigate(page, 'time-machine')
  await page.getByRole('button', { name: /Pulse Zero/ }).waitFor()
  await navigate(page, 'autopilot')
  await page.getByLabel('Workspace scope').selectOption('uet')
  await page.getByRole('button', { name: 'Start assessment' }).click()
  await page.getByRole('heading', { name: 'Prioritized improvement plan' }).waitFor()
  await navigate(page, 'organization/uet')
  await page.getByRole('button', { name: '2. Operating records' }).click()
  await page.getByLabel('Name or responsibility').fill('QA Operations Department')
  await page.getByRole('button', { name: 'Save record', exact: true }).click()
  await page.getByRole('button', { name: /QA Operations Department/ }).waitFor()
  await navigate(page, 'reports')
  for (const [format, type] of [['PDF', '.pdf'], ['CSV', '.csv']]) {
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download ' + format }).click()
    assert.ok((await pending).suggestedFilename().endsWith(type))
  }
  await page.close()
  const auth = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' })
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,content-type,authorization', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS' }
  let submits = 0
  let refreshes = 0
  const workspaces = [{ id: 'mock', name: 'QA Workspace' }]
  await auth.route(url => url.pathname === '/auth/v1/settings', route => route.fulfill({ headers: cors, json: {} }))
  await auth.route(url => url.pathname === '/auth/v1/token', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (new URL(route.request().url()).searchParams.get('grant_type') === 'refresh_token') {
      refreshes++
      assert.equal(route.request().postDataJSON().refresh_token, refreshes === 1 ? 'mock-browser-refresh' : 'mock-renewed-refresh')
      return route.fulfill({ headers: cors, json: { access_token: 'mock-renewed-token', refresh_token: 'mock-renewed-refresh', expires_in: 3600, user: { email: 'tester@example.org' } } })
    }
    submits++
    return submits === 1
      ? route.fulfill({ status: 429, headers: cors, json: { error_code: 'over_request_rate_limit' } })
      : route.fulfill({ headers: cors, json: { access_token: 'mock-browser-token', refresh_token: 'mock-browser-refresh', expires_in: 45, user: { email: 'tester@example.org' } } })
  })
  await auth.route(url => url.pathname === '/rest/v1/workspaces', route => route.fulfill({ headers: cors, json: workspaces }))
  await auth.route(url => url.pathname === '/rest/v1/rpc/create_workspace', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    assert.equal(route.request().postDataJSON().workspace_name, 'QA Environment')
    workspaces.push({ id: 'qa-created', name: 'QA Environment' })
    return route.fulfill({ headers: cors, json: 'qa-created' })
  })
  await auth.route(url => url.pathname === '/rest/v1/rpc/read_workspace_records', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    assert.equal(route.request().headers().authorization, 'Bearer mock-renewed-token')
    return route.fulfill({ headers: cors, json: { role: 'owner', records: [], activity: [] } })
  })
  await auth.routeWebSocket('wss://**/realtime/v1/websocket?**', socket => socket.close())
  let signupProfile
  await auth.route(url => url.pathname === '/auth/v1/signup', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    signupProfile = route.request().postDataJSON().data
    return route.fulfill({ headers: cors, json: {} })
  })
  await auth.route(url => url.pathname === '/auth/v1/resend', route => route.fulfill({ headers: cors, json: {} }))
  await auth.route(url => ['/auth/v1/recover', '/auth/v1/logout'].includes(url.pathname), route => route.fulfill({ headers: cors, json: {} }))
  await auth.route(url => url.pathname === '/auth/v1/user', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const authorization = route.request().headers().authorization
    if (authorization === 'Bearer mock-invalid-confirmation') {
      return route.fulfill({ status: 401, headers: cors, json: { error_code: 'bad_jwt' } })
    }
    if (authorization === 'Bearer mock-email-confirmation') {
      return route.fulfill({ headers: cors, json: { email: 'tester@example.org', email_confirmed_at: '2026-01-01T00:00:00Z' } })
    }
    return route.fulfill({ headers: cors, json: { email: 'tester@example.org', user_metadata: route.request().method() === 'PUT' ? route.request().postDataJSON().data : signupProfile } })
  })
  await navigate(auth, 'auth')
  await auth.screenshot({ path: join(screenshots, 'auth-welcome.png'), animations: 'disabled' })
  await auth.getByRole('link', { name: 'Create Account', exact: true }).click()
  if (await auth.getByRole('button', { name: 'Create Account', exact: true }).count()) {
    await auth.screenshot({ path: join(screenshots, 'auth-sign-up.png'), animations: 'disabled' })
    await auth.getByRole('textbox', { name: 'First name' }).fill('Test')
    await auth.getByRole('textbox', { name: 'Last name' }).fill('User')
    await auth.getByRole('textbox', { name: 'Username' }).fill('test_user')
    await auth.getByLabel('Email address').fill('tester@example.org')
    await auth.getByLabel('Password', { exact: true }).fill('ValidPassword01!')
    await auth.getByLabel('Confirm password').fill('DifferentPassword01!')
    await auth.getByRole('button', { name: 'Create Account', exact: true }).click()
    await auth.getByRole('alert').filter({ hasText: 'Passwords do not match.' }).waitFor()
    await auth.getByLabel('Confirm password').fill('ValidPassword01!')
    await auth.getByRole('button', { name: 'Create Account', exact: true }).click()
    await auth.getByRole('heading', { name: 'Confirm your email' }).waitFor()
    assert.equal(signupProfile.username, 'test_user')
    await auth.screenshot({ path: join(screenshots, 'auth-verification.png'), animations: 'disabled' })
    await auth.getByRole('button', { name: 'Resend verification email' }).click()
    await auth.getByText(/awaiting confirmation/).waitFor()
    await auth.goto(origin + '/#access_token=mock-invalid-confirmation&type=signup')
    await auth.reload()
    await auth.getByRole('alert').waitFor()
    assert.equal(await auth.getByRole('heading', { name: 'Email confirmed' }).count(), 0)
    await auth.goto(origin + '/#access_token=mock-email-confirmation&type=signup')
    await auth.reload()
    await auth.getByRole('heading', { name: 'Email confirmed' }).waitFor()
    assert.ok(!auth.url().includes('mock-email-confirmation'))
    await auth.screenshot({ path: join(screenshots, 'auth-email-confirmed.png'), animations: 'disabled' })
    await auth.getByRole('link', { name: 'Continue', exact: true }).click()
    await auth.getByRole('heading', { name: 'Welcome back' }).waitFor()
    await auth.screenshot({ path: join(screenshots, 'auth-sign-in.png'), animations: 'disabled' })
    for (let attempt = 0; attempt < 2; attempt++) {
      await auth.getByLabel('Email address').fill('tester@example.org')
      await auth.getByLabel('Password', { exact: true }).fill('ValidPassword01!')
      await auth.getByRole('button', { name: 'Show password' }).click()
      assert.equal(await auth.getByLabel('Password', { exact: true }).getAttribute('type'), 'text')
      await auth.getByRole('button', { name: 'Hide password' }).click()
      await auth.getByRole('button', { name: 'Sign In', exact: true }).click()
      if (!attempt) await auth.getByText(/Too many requests/).waitFor()
    }
    await auth.getByRole('heading', { name: 'You’re signed in' }).waitFor()
    await auth.screenshot({ path: join(screenshots, 'auth-success.png'), animations: 'disabled' })
    await auth.getByRole('button', { name: 'Continue', exact: true }).click()
    await auth.getByRole('heading', { name: 'Intelligence Workspaces' }).waitFor()
    await auth.getByRole('button', { name: /QA Workspace/ }).waitFor()
    await auth.getByRole('button', { name: 'Create New Workspace' }).click()
    await auth.getByLabel('Workspace name').fill('QA Environment')
    await auth.getByRole('button', { name: 'Create private workspace' }).click()
    await auth.getByRole('button', { name: /QA Environment/ }).waitFor()
    await auth.getByRole('button', { name: /QA Workspace/ }).click()
    await auth.getByText('tester@example.org', { exact: true }).click()
    await auth.getByRole('button', { name: 'Profile settings' }).click()
    await auth.getByRole('textbox', { name: 'First name' }).fill('Updated')
    await auth.getByRole('button', { name: 'Save profile' }).click()
    await auth.getByText('Profile saved.', { exact: true }).waitFor()
    assert.equal(submits, 2)
    assert.equal(refreshes, 1)
    await auth.reload()
    await auth.getByRole('button', { name: /QA Workspace/ }).waitFor()
    await auth.getByRole('button', { name: 'Open live workspace' }).click()
    await auth.locator('aside').getByText('QA Workspace').waitFor()
    await auth.evaluate(() => {
      const storage = globalThis.sessionStorage
      const key = Object.keys(storage).find(item => item.startsWith('zp-cloud-session:'))
      const saved = JSON.parse(storage.getItem(key))
      storage.setItem(key, JSON.stringify({ ...saved, expiresAt: 0 }))
    })
    await auth.reload()
    await auth.locator('aside').getByText('QA Workspace').waitFor()
    assert.equal(refreshes, 2)
    await navigate(auth, 'sign-in')
    await auth.getByText('tester@example.org', { exact: true }).click()
    await auth.getByRole('button', { name: 'Sign out' }).click()
    await auth.getByRole('button', { name: 'Sign In', exact: true }).waitFor()
    await auth.reload()
    await auth.getByRole('button', { name: 'Sign In', exact: true }).waitFor()
    assert.equal(submits, 2)
    await navigate(auth, 'forgot-password')
    await auth.getByRole('heading', { name: 'Recover your access' }).waitFor()
    await auth.screenshot({ path: join(screenshots, 'auth-forgot-password.png'), animations: 'disabled' })
    await auth.getByLabel('Email address').fill('tester@example.org')
    await auth.getByRole('button', { name: 'Send Reset Link' }).click()
    await auth.getByText(/you’ll receive a password reset link/).waitFor()
    await auth.goto(origin + '/#access_token=mock-recovery-token&type=recovery')
    await auth.reload()
    await auth.getByRole('heading', { name: 'Set a new password' }).waitFor()
    assert.ok(!auth.url().includes('mock-recovery-token'))
    await auth.screenshot({ path: join(screenshots, 'auth-reset-password.png'), animations: 'disabled' })
    await auth.getByLabel('New password', { exact: true }).fill('NewPassword01!')
    await auth.getByLabel('Confirm password').fill('NewPassword01!')
    await auth.getByRole('button', { name: 'Update Password' }).click()
    await auth.getByText('Password updated. Sign in with your new password.').waitFor()
    console.log('Passed registration, verification resend, rate-limit feedback, sign-in, profile updates, session and workspace reload, logout and recovery with intercepted Supabase responses.')
  } else console.log('Skipped configured authentication checks because the hosted connection is unavailable in this build.')
  await auth.close()
  if (env.ZEROPOINT_QA_OFFLINE === '1') {
    const context = await browser.newContext()
    const offline = await context.newPage()
    await navigate(offline)
    await offline.waitForFunction(() => Boolean(globalThis.navigator.serviceWorker?.controller))
    await context.setOffline(true)
    await offline.reload()
    await offline.getByRole('heading', { name: /Understand what everything depends on/ }).waitFor()
    await offline.getByRole('link', { name: 'Enter Command Center', exact: true }).click()
    await offline.getByRole('heading', { name: 'Operational Overview' }).waitFor()
    await context.close()
    console.log('Passed production offline reload and dashboard navigation.')
  }
  console.log('Passed responsive routes, theme persistence, organization search, cascade mitigation, incident workflow, and PDF/CSV downloads.')
} finally {
  await browser.close()
}
