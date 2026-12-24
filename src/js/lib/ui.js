import { applyThemePreview } from './theme-preview.js'

/**
 * Shared UI helpers — toast, clipboard, formatting, etc.
 */

/**
 * Show a toast message.
 */
export function toast (message, type = '') {
  const el = document.getElementById('toast')
  if (!el) {
    alert(message)
    return
  }
  el.textContent = message
  el.className = 'toast show' + (type ? ' ' + type : '')
  setTimeout(() => {
    el.className = 'toast' + (type ? ' ' + type : '')
  }, 3000)
}

/**
 * Copy text to clipboard.
 */
export async function copyToClipboard (text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
      document.body.removeChild(ta)
      return true
    } catch {
      document.body.removeChild(ta)
      return false
    }
  }
}

/**
 * Share to social media.
 */
export function shareTo (platform, url, text) {
  const encodedUrl = encodeURIComponent(url)
  const encodedText = encodeURIComponent(text)
  let shareUrl = ''

  switch (platform) {
    case 'twitter':
      shareUrl = `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`
      break
    case 'facebook':
      shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`
      break
    case 'reddit':
      shareUrl = `https://reddit.com/submit?url=${encodedUrl}&title=${encodedText}`
      break
    case 'linkedin':
      shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`
      break
    default:
      return
  }

  window.open(shareUrl, '_blank', 'width=600,height=400')
}

// Use the editor's palette resolution for the small gallery previews too.
export function addCardPreview (card, theme) {
  const preview = document.createElement('div')
  preview.className = 'mini-terminal'
  preview.setAttribute('aria-hidden', 'true')
  applyThemePreview(theme, preview)
  preview.innerHTML = `
    <div><span style="color:var(--term-green)">electerm</span> <span style="color:var(--term-blue)">~/projects</span> <span style="color:var(--term-magenta)">❯</span> ls</div>
    <div><span style="color:var(--term-cyan)">src/</span> &nbsp;<span style="color:var(--term-yellow)">build.sh</span> &nbsp;README.md</div>
    <div class="mini-palette">
      ${['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'].map(key =>
        `<span style="background-color:var(--term-${key})"></span>`).join('')}
    </div>
  `
  card.prepend(preview)
}

/**
 * Format date.
 */
export function formatDate (dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}
