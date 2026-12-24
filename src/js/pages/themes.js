/**
 * Themes page — list all public themes with preview cards.
 */
import { apiGet } from '../lib/api.js'
import { addCardPreview, toast } from '../lib/ui.js'
import { initHeader } from '../parts/header.js'
import { t, onLangChange } from '../parts/i18n-inline.js'

let currentSource = 'community' // community | builtin
let currentSort = 'newest'
let offset = 0
let total = 0
let requestId = 0
let builtinThemesCache = null
const LIMIT = 24

function init () {
  initHeader()
  loadThemes(true, true)
  loadMeta()

  // Sort / source buttons
  document.querySelectorAll('.sort-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('gallery-notice').hidden = true
      currentSource = btn.dataset.source || 'community'
      currentSort = btn.dataset.sort || 'newest'
      document.querySelectorAll('.sort-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
      if (currentSource === 'builtin') {
        loadBuiltinThemes()
      } else {
        offset = 0
        loadThemes(true)
      }
    })
  })

  // Load more (community only)
  document.getElementById('btn-load-more').addEventListener('click', () => {
    if (currentSource === 'builtin') return
    loadThemes(false)
  })
}

async function loadMeta () {
  try {
    const data = await apiGet('/meta/')
    const meta = data.meta || {}
    onLangChange(() => renderMeta(meta))
    renderMeta(meta)
  } catch {}
}

function renderMeta (meta) {
  const parts = []
  if (meta.total_themes) parts.push(`${meta.total_themes} ${t('page.themesCount')}`)
  if (meta.total_users) parts.push(`${meta.total_users} ${t('page.usersCount')}`)
  if (meta.total_likes) parts.push(`${meta.total_likes} ${t('page.likesCount')}`)
  document.getElementById('theme-stats').textContent = parts.join(' · ')
}

async function loadThemes (reset, initial = false) {
  const request = ++requestId
  const grid = document.getElementById('themes-grid')
  const loadMoreWrap = document.getElementById('load-more-wrap')

  loadMoreWrap.style.display = 'none'
  if (reset) {
    offset = 0
    grid.innerHTML = `<div class="loading">${t('page.loading')}</div>`
  }

  try {
    const data = await apiGet(`/themes/?limit=${LIMIT}&offset=${offset}&sort=${currentSort}`)
    if (request !== requestId) return
    total = data.total

    if (reset) {
      grid.innerHTML = ''
    }

    if (data.themes.length === 0 && offset === 0) {
      grid.innerHTML = `<div class="empty-state" data-i18n="page.noThemes">${t('page.noThemes')}</div>`
      loadMoreWrap.style.display = 'none'
      return
    }

    for (const theme of data.themes) {
      grid.appendChild(buildThemeCard(theme))
    }

    offset += data.themes.length

    // Show/hide load more
    if (offset < total) {
      loadMoreWrap.style.display = ''
    } else {
      loadMoreWrap.style.display = 'none'
    }
  } catch {
    if (request !== requestId) return
    if (initial) {
      document.querySelector('[data-source=builtin]').click()
      document.getElementById('gallery-notice').hidden = false
      return
    }
    if (!reset) {
      loadMoreWrap.style.display = ''
      toast(t('page.failed'), 'error')
      return
    }
    grid.innerHTML = `<div class="empty-state" data-i18n="page.failed">${t('page.failed')}</div>`
  }
}

/**
 * Load and render electerm's built-in themes from the static JSON file.
 * These are not stored in the DB — clicking a card opens it in the editor
 * (via the ?import= flow) so the user can tweak and save a copy.
 */
async function loadBuiltinThemes () {
  const request = ++requestId
  const grid = document.getElementById('themes-grid')
  const loadMoreWrap = document.getElementById('load-more-wrap')
  grid.innerHTML = `<div class="loading">${t('page.loading')}</div>`
  loadMoreWrap.style.display = 'none'

  try {
    if (!builtinThemesCache) {
      // Static file served at the site root (not under /api).
      const res = await fetch('/electerm-themes.json')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      builtinThemesCache = await res.json()
    }
    if (request !== requestId) return
    const themes = [...builtinThemesCache].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '')
    )

    if (!themes.length) {
      grid.innerHTML = `<div class="empty-state" data-i18n="page.noThemes">${t('page.noThemes')}</div>`
      return
    }

    grid.innerHTML = ''
    for (const theme of themes) {
      grid.appendChild(buildBuiltinCard(theme))
    }
  } catch {
    if (request !== requestId) return
    document.getElementById('gallery-notice').hidden = true
    grid.innerHTML = `<div class="empty-state" data-i18n="page.failed">${t('page.failed')}</div>`
  }
}

function buildBuiltinCard (theme) {
  const card = document.createElement('a')
  card.className = 'theme-card theme-card-builtin'
  card.href = `/?import=${encodeURIComponent(JSON.stringify(theme))}`

  card.innerHTML = `
    <div class="theme-card-info">
      <div class="theme-card-name">${escapeHtml(theme.name)}</div>
      <div class="theme-card-meta">
        <span class="theme-card-builtin-badge" data-i18n="page.builtin">${t('page.builtin')}</span>
      </div>
    </div>
  `

  addCardPreview(card, theme)
  return card
}

function buildThemeCard (theme) {
  const card = document.createElement('a')
  card.className = 'theme-card'
  card.href = `/theme/${encodeURIComponent(theme.id)}`

  const owner = theme.owner
  const authorHtml = owner
    ? `<div class="theme-card-author">
        <img class="theme-card-author-avatar" src="${escapeAttr(owner.avatarUrl)}" alt="" width="18" height="18" loading="lazy" referrerpolicy="no-referrer">
        <span class="theme-card-author-name">${escapeHtml(owner.name || owner.githubHandle || '')}</span>
      </div>`
    : ''

  card.innerHTML = `
    <div class="theme-card-info">
      <div class="theme-card-name">${escapeHtml(theme.name)}</div>
      <div class="theme-card-meta">
        ${authorHtml}
        <span class="theme-card-likes">❤ ${theme.likeCount || 0}</span>
      </div>
    </div>
  `

  addCardPreview(card, theme)
  return card
}

function escapeHtml (str) {
  const div = document.createElement('div')
  div.textContent = str || ''
  return div.innerHTML
}

function escapeAttr (str) {
  return escapeHtml(str).replace(/"/g, '&quot;')
}

document.addEventListener('DOMContentLoaded', init)
