// Keep the placement hidden until EthicalAds supplies a visible creative.
async function initEthicalAds () {
  const wrapper = document.querySelector('.ethical-ad-wrapper')
  const unit = wrapper?.querySelector('.ethical-ad-unit')
  if (!unit) return

  const country = await fetch(wrapper.dataset.countryUrl || 'https://electerm.org/api/country')
    .then(response => response.json())
    .then(data => data.country.toUpperCase())
    .catch(() => null)
  if (country === 'CN') return

  const close = wrapper.querySelector('.ad-close-btn')
  const footer = document.querySelector('footer.site-footer')
  let mode
  let timer

  function updateMode () {
    const width = window.innerWidth
    const next = width < 480 ? 'text' : width < 1420 ? 'horizontal' : 'vertical'
    if (next === mode) return
    unit.dataset.eaType = next === 'text' ? 'text' : 'image'
    unit.classList.toggle('horizontal', next === 'horizontal')
    if (mode) window.ethicalads?.reload?.()
    mode = next
  }

  function updateSpacing () {
    const height = wrapper.offsetHeight
    const wide = mode === 'vertical'
    const padding = height ? height + (wide ? 32 : 0) : 0
    document.body.style.paddingBottom = padding && !(wide && footer) ? padding + 'px' : ''
    if (!footer) return
    const space = wide ? padding : 0
    footer.style.paddingBottom = space ? space + 'px' : ''
    if (footer.querySelector('.watermark')) {
      footer.style.setProperty('--watermark-height', Math.round(space * 0.6) + 'px')
      footer.style.setProperty('--watermark-bottom', Math.round(space * 0.2) + 'px')
      footer.style.setProperty('--watermark-bg-size', Math.round(space * 1.2) + 'px')
    }
  }

  function onResize () {
    clearTimeout(timer)
    timer = setTimeout(() => {
      updateMode()
      updateSpacing()
    }, 150)
  }

  function updateLabel () {
    close.setAttribute('aria-label', document.documentElement.lang.startsWith('zh') ? '关闭广告' : 'Close ad')
  }

  // The unit may contain only a tracking pixel or an empty placeholder.
  const contentObserver = new MutationObserver(() => {
    const links = unit.querySelectorAll('.ea-content a[href]')
    // Reveal for measurement before the browser paints the update.
    wrapper.hidden = false
    wrapper.hidden = !Array.from(links).some(link => {
      const rect = link.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 && getComputedStyle(link).visibility === 'visible'
    })
    updateSpacing()
  })
  contentObserver.observe(unit, {
    childList: true,
    subtree: true,
    attributeFilter: ['hidden', 'style', 'class', 'href']
  })
  const sizeObserver = window.ResizeObserver && new window.ResizeObserver(updateSpacing)
  sizeObserver?.observe(wrapper)
  const languageObserver = new MutationObserver(updateLabel)
  languageObserver.observe(document.documentElement, { attributeFilter: ['lang'] })
  window.addEventListener('resize', onResize)
  close.addEventListener('click', () => {
    clearTimeout(timer)
    window.removeEventListener('resize', onResize)
    contentObserver.disconnect()
    sizeObserver?.disconnect()
    languageObserver.disconnect()
    wrapper.hidden = true
    window.ethicalads?.unload_placements?.()
    updateSpacing()
  })

  updateLabel()
  updateMode()
  const script = document.createElement('script')
  script.async = true
  script.src = 'https://media.ethicalads.io/media/client/ethicalads.min.js'
  document.body.appendChild(script)
}

initEthicalAds()
