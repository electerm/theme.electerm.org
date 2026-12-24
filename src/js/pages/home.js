/**
 * Home page — theme editor with live preview.
 */
import { defaultTheme, convertThemeToText, convertTheme, getUIColorKeys, getTerminalColorKeys } from '../lib/theme.js'
import { applyThemePreview } from '../lib/theme-preview.js'
import { loginWithPopup, isLoggedIn } from '../lib/auth.js'
import { apiPost, apiPut } from '../lib/api.js'
import { toast, copyToClipboard } from '../lib/ui.js'
import { initHeader } from '../parts/header.js'
import { t } from '../parts/i18n-inline.js'

let currentTheme = defaultTheme()
let editingThemeId = null
let activeTab = 'picker'

// ── Text editor syntax highlight (overlay) ──────────────────
let highlightEl = null

function escapeHtml (s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Render `name=value` lines into colored spans:
 * name → blue, "=" → violet, value → green.
 * Lines without "=" are shown as dim plain text.
 */
function highlightThemeText (text) {
  const lines = text.split('\n')
  const html = lines.map((line) => {
    const idx = line.indexOf('=')
    if (idx === -1) {
      // keep empty lines as-is so wrapping matches the textarea
      return line ? `<span class='tok-plain'>${escapeHtml(line)}</span>` : ''
    }
    const name = line.slice(0, idx)
    const value = line.slice(idx + 1)
    return `<span class='tok-name'>${escapeHtml(name)}</span><span class='tok-eq'>=</span><span class='tok-value'>${escapeHtml(value)}</span>`
  }).join('\n')
  // trailing newline keeps the last line height in sync with the textarea
  return html + '\n'
}

function updateHighlight () {
  const textArea = document.getElementById('theme-text')
  if (!textArea || !highlightEl) return
  highlightEl.innerHTML = highlightThemeText(textArea.value)
  highlightEl.scrollTop = textArea.scrollTop
  highlightEl.scrollLeft = textArea.scrollLeft
}

function init () {
  // Initialize header (i18n, mobile menu, user menu)
  initHeader()
  initPreview()

  // Check if editing an existing theme (via URL params)
  const params = new URLSearchParams(window.location.search)
  const editId = params.get('edit')
  const importData = params.get('import')

  if (importData) {
    try {
      const data = JSON.parse(importData.startsWith('%') ? decodeURIComponent(importData) : importData)
      currentTheme = {
        name: data.name || 'My Theme',
        themeConfig: data.themeConfig || {},
        uiThemeConfig: data.uiThemeConfig || {}
      }
    } catch {}
  }

  if (editId) {
    // Fetch theme data for editing
    fetch(`/api/themes/${editId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.theme) {
          editingThemeId = data.theme.id
          currentTheme = {
            name: data.theme.name,
            themeConfig: data.theme.themeConfig,
            uiThemeConfig: data.theme.uiThemeConfig
          }
          renderEditor()
        }
      })
      .catch(() => {})
  }

  // Set theme name input
  const nameInput = document.getElementById('theme-name-input')
  nameInput.addEventListener('input', () => {
    currentTheme.name = nameInput.value
  })

  // Tab switching (Color Picker / Text Editor / AI)
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  })

  // Text editor
  const textArea = document.getElementById('theme-text')
  highlightEl = document.getElementById('theme-highlight')
  textArea.addEventListener('input', () => {
    const converted = convertTheme(textArea.value)
    currentTheme.themeConfig = converted.themeConfig
    currentTheme.uiThemeConfig = converted.uiThemeConfig
    if (converted.name) {
      currentTheme.name = converted.name
      nameInput.value = converted.name
    }
    applyThemePreview(currentTheme)
    updateHighlight()
  })
  textArea.addEventListener('scroll', () => {
    highlightEl.scrollTop = textArea.scrollTop
    highlightEl.scrollLeft = textArea.scrollLeft
  })

  // Save button
  document.getElementById('btn-save').addEventListener('click', handleSave)

  // Publish button
  document.getElementById('btn-publish').addEventListener('click', handlePublish)

  // Copy config button
  document.getElementById('btn-copy-config').addEventListener('click', () => {
    const text = convertThemeToText(currentTheme, true)
    copyToClipboard(text).then((ok) => {
      toast(ok ? t('toast.configCopied') : t('toast.copyFailed'), ok ? 'success' : 'error')
    })
  })

  // Import button
  document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-import').click()
  })

  document.getElementById('file-import').addEventListener('change', (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const text = reader.result
      const converted = convertTheme(text)
      currentTheme = {
        name: converted.name || file.name.replace('.txt', ''),
        themeConfig: converted.themeConfig,
        uiThemeConfig: converted.uiThemeConfig
      }
      renderEditor()
      toast(t('toast.themeImported'), 'success')
    }
    reader.readAsText(file)
    e.target.value = ''
  })

  // AI theme generator (lives in the "AI" tab)
  initAiGenerator()

  renderEditor()
}

function renderEditor () {
  document.getElementById('theme-name-input').value = currentTheme.name
  renderColorPickers()
  document.getElementById('theme-text').value = convertThemeToText(currentTheme)
  applyThemePreview(currentTheme)
  updateHighlight()

  // Show publish button if editing and theme is already saved
  document.getElementById('btn-publish').style.display = editingThemeId ? '' : 'none'
}

function initPreview () {
  const card = document.querySelector('.preview-card')
  const dialog = document.getElementById('preview-dialog')
  const panel = card.parentNode
  let opener
  const modes = card.querySelectorAll('[data-mode]')
  modes.forEach((btn) => {
    btn.addEventListener('click', () => {
      card.classList.toggle('mobile-preview', btn.dataset.mode === 'mobile')
      modes.forEach((item) => item.setAttribute('aria-pressed', String(item === btn)))
    })
  })
  document.querySelectorAll('[data-expand-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      opener = btn
      dialog.appendChild(card)
      dialog.showModal()
    })
  })
  document.getElementById('close-preview').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    panel.prepend(card)
    opener.focus({ preventScroll: true })
  })
}

function renderColorPickers () {
  renderColors('ui-colors', getUIColorKeys(), 'uiThemeConfig')
  renderColors('terminal-colors', getTerminalColorKeys(), 'themeConfig')
}

function renderColors (id, keys, section) {
  const colors = currentTheme[section]
  const list = document.getElementById(id)
  list.parentNode.querySelector('.group-count').textContent = keys.length
  list.replaceChildren()
  for (const key of keys) {
    const row = document.getElementById('color-field').content.cloneNode(true)
    const picker = row.querySelector('.color-picker-input')
    const field = row.querySelector('.color-value')
    const label = key.replace(/-/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b\w/g, c => c.toUpperCase())
    row.querySelector('.color-item-label').textContent = label
    picker.dataset.key = key
    picker.dataset.section = section === 'themeConfig' ? 'term' : 'ui'
    picker.setAttribute('aria-label', label)
    field.setAttribute('aria-label', key)

    function syncInputs () {
      const value = typeof colors[key] === 'string' ? colors[key] : '#000000'
      picker.value = normalizeColor(value)
      field.value = value.startsWith('#') ? value.toUpperCase() : value
      field.title = field.value
      field.removeAttribute('aria-invalid')
    }
    function updateColor (value) {
      colors[key] = value
      document.getElementById('theme-text').value = convertThemeToText(currentTheme)
      updateHighlight()
      applyThemePreview(currentTheme)
    }
    syncInputs()
    picker.addEventListener('input', () => {
      updateColor(picker.value)
      syncInputs()
    })
    field.addEventListener('focus', () => field.select())
    field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') field.blur()
      if (e.key === 'Escape') {
        syncInputs()
        field.blur()
      }
    })
    field.addEventListener('input', () => {
      const value = field.value.trim()
      const valid = /^(#|rgba?\()/i.test(value) && CSS.supports('color', value)
      field.setAttribute('aria-invalid', String(!valid))
      if (valid) {
        picker.value = normalizeColor(value)
        applyThemePreview({ ...currentTheme, [section]: { ...colors, [key]: value } })
      } else {
        applyThemePreview(currentTheme)
      }
    })
    field.addEventListener('blur', () => {
      if (field.getAttribute('aria-invalid') === 'false') {
        updateColor(field.value.trim())
      } else {
        applyThemePreview(currentTheme)
      }
      syncInputs()
    })
    list.appendChild(row)
  }
}

// Resolve hex shorthand and RGB(A) syntax for native opaque color inputs.
// Preserve the original value, including alpha, in the text field.
const colorContext = document.createElement('canvas').getContext('2d')
function normalizeColor (value) {
  colorContext.fillStyle = '#000000'
  colorContext.fillStyle = value
  const color = colorContext.fillStyle
  if (color.startsWith('#')) return color
  const rgb = /^rgba?\((\d+), (\d+), (\d+)/.exec(color)
  if (!rgb) return '#000000'
  return '#' + rgb.slice(1).map(c => Number(c).toString(16).padStart(2, '0')).join('')
}

// ── AI theme generator ────────────────────────────────────────
function initAiGenerator () {
  const btnGenerate = document.getElementById('btn-ai-generate')
  const textarea = document.getElementById('ai-description')
  if (!btnGenerate || !textarea) return

  btnGenerate.addEventListener('click', handleAiGenerate)

  // submit on Ctrl/Cmd+Enter inside the textarea
  textarea.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleAiGenerate()
    }
  })
}

async function handleAiGenerate () {
  const textarea = document.getElementById('ai-description')
  const btnGenerate = document.getElementById('btn-ai-generate')
  const description = (textarea.value || '').trim()

  if (!description) {
    toast(t('page.editor.aiEmptyDesc'), 'error')
    return
  }

  // AI generation is server-side and gated by auth — sign in first if needed.
  // Opens the /login page in a popup so the editor state is preserved.
  if (!isLoggedIn()) {
    try {
      await loginWithPopup(window.location.pathname + window.location.search)
    } catch (err) {
      toast(err.message || t('page.editor.aiLoginRequired'), 'error')
      return
    }
    if (!isLoggedIn()) {
      toast(t('page.editor.aiLoginRequired'), 'error')
      return
    }
  }

  btnGenerate.disabled = true
  btnGenerate.textContent = t('page.editor.aiGenerating')

  try {
    const data = await apiPost('/themes/ai-create', { description })
    const theme = data && data.theme
    if (!theme || !theme.themeConfig) {
      throw new Error('Invalid AI response')
    }
    loadThemeIntoEditor(theme)
    toast(t('page.editor.aiGenerated'), 'success')
  } catch (err) {
    toast(err.message || 'AI generation failed', 'error')
  } finally {
    btnGenerate.disabled = false
    btnGenerate.textContent = t('page.editor.aiGenerate')
  }
}

/**
 * Switch the active editor tab (picker / text / ai).
 */
function switchTab (name) {
  const editor = document.querySelector('.editor-panel')
  if (editor.getBoundingClientRect().top < 0) editor.scrollIntoView()
  activeTab = name
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === name)
    b.setAttribute('aria-pressed', String(b.dataset.tab === name))
  })
  document.querySelectorAll('.tab-content').forEach((panel) => {
    panel.style.display = panel.id === 'tab-' + name ? '' : 'none'
  })
  if (activeTab === 'picker') renderColorPickers()
  if (activeTab === 'text') {
    document.getElementById('theme-text').value = convertThemeToText(currentTheme)
    updateHighlight()
  }
}

/**
 * Load a full theme object ({ name, themeConfig, uiThemeConfig }) into the
 * editor, refreshing name input, text editor, color pickers and preview.
 */
function loadThemeIntoEditor (theme) {
  currentTheme = {
    name: theme.name || 'My Theme',
    themeConfig: theme.themeConfig || {},
    uiThemeConfig: theme.uiThemeConfig || {}
  }
  // An AI-generated theme is a fresh starting point — clear any prior
  // edit binding so saving creates a new theme rather than overwriting.
  editingThemeId = null
  const url = new URL(window.location)
  url.searchParams.delete('edit')
  window.history.replaceState({}, '', url)

  renderEditor()
  // Show the generated colors in the picker tab
  switchTab('picker')
}

async function handleSave () {
  // Not logged in — open the /login page in a popup (so the user sees the
  // terms + login button) instead of redirecting away from the editor. The
  // editor state stays in memory and we continue saving after sign-in.
  if (!isLoggedIn()) {
    try {
      await loginWithPopup(window.location.pathname + window.location.search)
    } catch (err) {
      toast(err.message || t('toast.loginFailed'), 'error')
      return
    }
    if (!isLoggedIn()) return
  }

  try {
    if (editingThemeId) {
      // Update existing theme
      await apiPut(`/themes/${editingThemeId}`, {
        name: currentTheme.name,
        themeConfig: currentTheme.themeConfig,
        uiThemeConfig: currentTheme.uiThemeConfig
      })
      toast(t('toast.themeSaved'), 'success')
      document.getElementById('btn-publish').style.display = ''
    } else {
      // Create new theme
      const data = await apiPost('/themes/', {
        name: currentTheme.name,
        themeConfig: currentTheme.themeConfig,
        uiThemeConfig: currentTheme.uiThemeConfig
      })
      editingThemeId = data.theme.id
      toast(t('toast.themeCreated'), 'success')
      document.getElementById('btn-publish').style.display = ''

      // Update URL without reload
      const url = new URL(window.location)
      url.searchParams.set('edit', editingThemeId)
      window.history.replaceState({}, '', url)
    }
  } catch (err) {
    toast(err.message || 'Save failed', 'error')
  }
}

async function handlePublish () {
  if (!editingThemeId) {
    toast(t('toast.saveFirst'), 'error')
    return
  }

  if (!isLoggedIn()) {
    try {
      await loginWithPopup('/')
    } catch (err) {
      toast(err.message || t('toast.loginFailed'), 'error')
      return
    }
  }

  try {
    const data = await apiPost(`/themes/${editingThemeId}/publish`)
    if (data.theme.isPublic) {
      toast(t('toast.themePublished'), 'success')
      // Show share buttons
      const btn = document.getElementById('btn-publish')
      btn.textContent = t('page.editor.share')
    } else {
      toast(t('toast.themeUnpublished'), '')
      const btn = document.getElementById('btn-publish')
      btn.textContent = t('page.editor.share')
    }
  } catch (err) {
    toast(err.message || 'Publish failed', 'error')
  }
}

document.addEventListener('DOMContentLoaded', init)
