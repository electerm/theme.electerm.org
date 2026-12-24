import { readFileSync } from 'node:fs'

// Inline only the icons used by the preview, without a client-side icon runtime.
// Names come from the Pug template, never from a theme.
export function previewIcon (name) {
  const file = name === 'electerm'
    ? '@electerm/electerm-resource/res/imgs/electerm.svg'
    : `@ant-design/icons-svg/inline-svg/outlined/${name}.svg`
  const svg = readFileSync(new URL(import.meta.resolve(file)), 'utf8')
  // The Electerm logo includes an XML declaration and doctype.
  return svg.slice(svg.indexOf('<svg'))
}
