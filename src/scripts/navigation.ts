export function initNavigation(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('.menu')
  const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')
  if (!menu || !toggle)
    return

  const setOpen = (isOpen: boolean) => {
    const openLabel = toggle.dataset.labelOpen ?? 'Open menu'
    const closeLabel = toggle.dataset.labelClose ?? 'Close menu'
    toggle.classList.toggle('is-active', isOpen)
    toggle.setAttribute('aria-expanded', String(isOpen))
    toggle.setAttribute('aria-label', isOpen ? closeLabel : openLabel)
    menu.classList.toggle('is-visible', isOpen)
  }

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true')
  }, { signal })

  document.addEventListener('click', (event) => {
    const target = event.target
    if (
      toggle.getAttribute('aria-expanded') === 'true'
      && target instanceof Node
      && !menu.contains(target)
      && !toggle.contains(target)
    ) {
      setOpen(false)
    }
  }, { signal })

  menu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setOpen(false), { signal })
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false)
      toggle.focus()
    }
  }, { signal })

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 768) {
      setOpen(false)
    }
  }, { signal })
}
