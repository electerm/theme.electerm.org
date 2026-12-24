import { defaultTheme, getUIColorKeys, getTerminalColorKeys } from './theme.js'

function previewStyle ({ uiThemeConfig, themeConfig }) {
  const style = {}
  for (const key of getUIColorKeys()) style[`--ui-${key}`] = uiThemeConfig?.[key]
  for (const key of getTerminalColorKeys()) style[`--term-${key}`] = themeConfig?.[key]
  // Match Electerm's resolveTheme for regular themes (no widget overrides).
  const main = uiThemeConfig?.main || themeConfig?.background
  style['--ui-main'] = main
  style['--term-background'] = main
  return style
}

// Pug renders the default palette before the editor script loads.
export const defaultPreviewStyle = previewStyle(defaultTheme())

export function applyThemePreview (theme, preview = document.getElementById('theme-preview')) {
  for (const [property, value] of Object.entries(previewStyle(theme))) {
    // Reset missing and incomplete edits so the previous theme doesn't bleed through.
    const valid = typeof value === 'string' && CSS.supports('color', value)
    preview.style.setProperty(property, valid ? value : defaultPreviewStyle[property])
  }
}
