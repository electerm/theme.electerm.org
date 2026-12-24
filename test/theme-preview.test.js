import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { readFileSync } from 'node:fs'
import pug from 'pug'
import { buildContext, getPageRoutes, VIEWS_DIR } from '../src/scripts/lib/pages.js'
import { applyThemePreview } from '../src/js/lib/theme-preview.js'
import { defaultTheme, getTerminalColorKeys, getUIColorKeys } from '../src/js/lib/theme.js'

test('editor and detail pages render the full palette locally', () => {
  const styles = readFileSync(new URL('../src/styles/parts/theme-preview.styl', import.meta.url), 'utf8')
  for (const pageKey of ['home', 'theme-detail']) {
    const route = getPageRoutes().find(r => r.pageKey === pageKey)
    const context = buildContext(route, { isProd: true })
    const html = pug.renderFile(path.join(VIEWS_DIR, route.template + '.pug'), context)
    assert.doesNotMatch(html, /<iframe|data-demo-url|showThemeColor/i)
    assert.match(html, /id="theme-preview"/)
    assert.ok(html.includes('--term-background:' + defaultTheme().uiThemeConfig.main))
    assert.match(html, /class="preview-rail">\s*<svg/)
    assert.match(html, /class="preview-tools"/)
    for (const key of getUIColorKeys()) {
      assert.ok((html + styles).includes(`var(--ui-${key})`), key)
    }
    for (const key of getTerminalColorKeys()) {
      assert.ok((html + styles).includes(`var(--term-${key})`), key)
    }
  }
})

test('preview applies known colors and resets stale or invalid edits', t => {
  const original = globalThis.CSS
  globalThis.CSS = { supports: (property, value) => property === 'color' && value !== 'invalid' }
  t.after(() => {
    if (original === undefined) delete globalThis.CSS
    else globalThis.CSS = original
  })
  const colors = new Map()
  const preview = { style: { setProperty: (key, value) => colors.set(key, value) } }
  applyThemePreview({
    uiThemeConfig: { main: '#abc', unknown: '#123' },
    themeConfig: { background: '#789', selectionBackground: 'rgba(0, 0, 0, .2)', brightBlue: '#123456' }
  }, preview)
  assert.equal(colors.get('--ui-main'), '#abc')
  assert.equal(colors.get('--term-background'), '#abc')
  assert.equal(colors.has('--ui-unknown'), false)
  assert.equal(colors.get('--term-selectionBackground'), 'rgba(0, 0, 0, .2)')
  assert.equal(colors.get('--term-brightBlue'), '#123456')

  applyThemePreview({ themeConfig: { background: '#456' } }, preview)
  assert.equal(colors.get('--ui-main'), '#456')
  assert.equal(colors.get('--term-background'), '#456')

  applyThemePreview({ themeConfig: { brightBlue: 'invalid' } }, preview)
  const defaults = defaultTheme()
  assert.equal(colors.get('--ui-main'), defaults.uiThemeConfig.main)
  assert.equal(colors.get('--term-background'), defaults.uiThemeConfig.main)
  assert.equal(colors.get('--term-selectionBackground'), defaults.themeConfig.selectionBackground)
  assert.equal(colors.get('--term-brightBlue'), defaults.themeConfig.brightBlue)
})
