(() => {
  const featureTabs = [...document.querySelectorAll('[data-feature]')]
  const featurePanels = [...document.querySelectorAll('[data-panel]')]

  function selectFeature(name, moveFocus = false) {
    featureTabs.forEach(tab => {
      const active = tab.dataset.feature === name
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      if (active && moveFocus) tab.focus()
    })
    featurePanels.forEach(panel => { panel.hidden = panel.dataset.panel !== name })
  }

  featureTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectFeature(tab.dataset.feature))
    tab.addEventListener('keydown', event => {
      let next = index
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % featureTabs.length
      else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + featureTabs.length) % featureTabs.length
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = featureTabs.length - 1
      else return
      event.preventDefault()
      selectFeature(featureTabs[next].dataset.feature, true)
    })
  })

  const screenThemeButtons = [...document.querySelectorAll('[data-screen-theme]')]
  const screenVariants = [...document.querySelectorAll('[data-screen]')]
  const screenCaptions = [...document.querySelectorAll('[data-screen-caption]')]

  function selectScreenTheme(name, moveFocus = false) {
    screenThemeButtons.forEach(button => {
      const active = button.dataset.screenTheme === name
      button.setAttribute('aria-pressed', String(active))
      if (active && moveFocus) button.focus()
    })
    screenVariants.forEach(variant => { variant.hidden = variant.dataset.screen !== name })
    screenCaptions.forEach(caption => { caption.textContent = caption.dataset[name] })
  }

  screenThemeButtons.forEach((button, index) => {
    button.addEventListener('click', () => selectScreenTheme(button.dataset.screenTheme))
    button.addEventListener('keydown', event => {
      let next = index
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % screenThemeButtons.length
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + screenThemeButtons.length) % screenThemeButtons.length
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = screenThemeButtons.length - 1
      else return
      event.preventDefault()
      selectScreenTheme(screenThemeButtons[next].dataset.screenTheme, true)
    })
  })

  const osTabs = [...document.querySelectorAll('[data-os]')]
  const installPanels = [...document.querySelectorAll('[data-install-panel]')]

  function selectOs(name, moveFocus = false) {
    osTabs.forEach(tab => {
      const active = tab.dataset.os === name
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      if (active && moveFocus) tab.focus()
    })
    installPanels.forEach(panel => { panel.hidden = panel.dataset.installPanel !== name })
  }

  osTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectOs(tab.dataset.os))
    tab.addEventListener('keydown', event => {
      let next = index
      if (event.key === 'ArrowRight') next = (index + 1) % osTabs.length
      else if (event.key === 'ArrowLeft') next = (index - 1 + osTabs.length) % osTabs.length
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = osTabs.length - 1
      else return
      event.preventDefault()
      selectOs(osTabs[next].dataset.os, true)
    })
  })

  document.querySelectorAll('[data-open-install]').forEach(link => {
    link.addEventListener('click', () => selectOs(link.dataset.openInstall))
  })

  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) selectOs('ios')
})()
