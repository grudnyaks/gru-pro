(() => {
  const dialog = document.querySelector('#install-dialog')
  const osTabs = [...document.querySelectorAll('[data-os]')]
  const installPanels = [...document.querySelectorAll('[data-install-panel]')]
  let installTrigger = null

  function selectOs(name, moveFocus = false) {
    osTabs.forEach(tab => {
      const active = tab.dataset.os === name
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      if (active && moveFocus) tab.focus()
    })
    installPanels.forEach(panel => {
      panel.hidden = panel.dataset.installPanel !== name
    })
  }

  function openInstall(name, trigger) {
    const preferredOs = name || (/iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : 'android')
    installTrigger = trigger || document.activeElement
    selectOs(preferredOs)
    if (!dialog.open) dialog.showModal()
    document.body.classList.add('dialog-open')
  }

  osTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectOs(tab.dataset.os))
    tab.addEventListener('keydown', event => {
      let next = index
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % osTabs.length
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + osTabs.length) % osTabs.length
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = osTabs.length - 1
      else return
      event.preventDefault()
      selectOs(osTabs[next].dataset.os, true)
    })
  })

  document.querySelectorAll('[data-open-install]').forEach(button => {
    button.addEventListener('click', () => openInstall(button.dataset.openInstall, button))
  })

  document.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close())

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return
    const bounds = dialog.getBoundingClientRect()
    const outside = event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom
    if (outside) dialog.close()
  })

  dialog.addEventListener('close', () => {
    document.body.classList.remove('dialog-open')
    if (installTrigger instanceof HTMLElement && installTrigger.isConnected) installTrigger.focus()
  })

  if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) selectOs('ios')
})()
