import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { registerHooks } from 'node:module'
import { URL } from 'node:url'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'

test('local routes render the primary workflows and final engineering controls', async () => {
  const routes = [
    ['', 'Explore the World'],
    ['#/overview', 'Open Peshawar Digital Twin'],
    ['#/city-network', 'Dependency Explorer'],
    ['#/organizations', 'Search organizations'],
    ['#/global-explorer/seoul', 'Seoul, South Korea'],
    ['#/x-ray', 'Test virtual prevention'],
    ['#/simulation/university', 'Prevention comparison'],
    ['#/city/lrh', 'Lady Reading Hospital'],
    ['#/city-lab/lrh-d0', 'Illustrative emergency diversion'],
    ['#/city-lab/uet-d2-p0', 'Personnel handover'],
    ['#/city-lab/power%2Btelecom?scope=uet', 'Choose starting entities (2)'],
    ['#/organization/uet', 'Save dependency'],
    ['#/human/uet', 'Human Intelligence'],
    ['#/team', 'Team Management'],
    ['#/resources/uet', 'Resource Management'],
    ['#/solutions', 'Solution and Prevention Engine'],
    ['#/recovery', 'Estimated restoration timeline'],
    ['#/live-incidents', 'Log a demo incident'],
    ['#/autopilot', 'Start assessment'],
    ['#/time-machine', 'After prevention'],
    ['#/hazards', 'Retrieve public feeds'],
    ['#/hazards', 'Reference city'],
    ['#/assistant', 'Workspace Intelligence Assistant'],
    ['#/reports', 'Download PDF'],
    ['#/competition', 'Eight resilience exercises'],
    ['#/presentation', 'Toggle fullscreen'],
    ['#/presentation', 'Reset presentation'],
    ['#/auth', 'Your resilience workspace awaits'],
    ['#/sign-in', 'Welcome back'],
    ['#/create-workspace', 'Create your ZEROPOINT account'],
    ['#/forgot-password', 'Recover your access'],
    ['#/verify-email', 'Confirm your email'],
    ['#/reset-password', 'Set a new password'],
    ['#/settings', 'Appearance'],
  ]
  const cache = new Map()
  const windowMock = { location: { hash: '' }, matchMedia: () => ({ matches: true }) }
  const globals = { window: windowMock, localStorage: { getItem: key => cache.get(key) ?? null, setItem: (key, value) => cache.set(key, value) } }
  const previous = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value })
  const sourceRoot = new URL('../', import.meta.url).href
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier.startsWith('.') && context.parentURL?.startsWith(sourceRoot)) {
        const url = new URL(specifier, context.parentURL)
        if (!/\.tsx?$/.test(url.pathname)) {
          for (const extension of ['.ts', '.tsx']) {
            const candidate = new URL(url.href + extension)
            if (existsSync(candidate)) return next(candidate.href, context)
          }
        }
      }
      return next(specifier, context)
    },
    load(url, context, next) {
      if (!url.startsWith(sourceRoot) || !url.endsWith('.tsx')) return next(url, context)
      const source = readFileSync(new URL(url), 'utf8')
      const result = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } })
      return { format: 'module', source: result.outputText, shortCircuit: true }
    },
  })
  try {
    const { default: App } = await import('../App.tsx')
    const { makePdf } = await import('./Operations.tsx')
    const pdf = makePdf(['ZEROPOINT', 'Campus (test)'])
    assert.ok(pdf.startsWith('%PDF-1.4'))
    const xref = /startxref\n(\d+)/.exec(pdf)
    assert.equal(pdf.slice(Number(xref?.[1]), Number(xref?.[1]) + 4), 'xref')
    for (const [route, expected] of routes) {
      windowMock.location.hash = route
      const html = renderToString(createElement(App))
      assert.ok(html.includes(expected), route + ' should show ' + expected)
    }
  } finally {
    hooks.deregister()
    for (const [key, descriptor] of Object.entries(previous)) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]
  }
})





