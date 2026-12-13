export function initNavigation(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('.menu')
  const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')
  if (!menu || !toggle)
    return

  let compact = toggle.getClientRects().length > 0

  const setOpen = (isOpen: boolean) => {
    menu.inert = compact && !isOpen
    const openLabel = toggle.dataset.labelOpen ?? 'Open menu'
    const closeLabel = toggle.dataset.labelClose ?? 'Close menu'
    toggle.classList.toggle('is-active', isOpen)
    toggle.setAttribute('aria-expanded', String(isOpen))
    toggle.setAttribute('aria-label', isOpen ? closeLabel : openLabel)
    menu.classList.toggle('is-visible', isOpen)
  }

  setOpen(false)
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
    if (!event.isComposing && event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false)
      toggle.focus()
    }
  }, { signal })

  const layout = new ResizeObserver(() => {
    const next = toggle.getClientRects().length > 0
    if (next === compact)
      return
    const focusWasInside = menu.contains(document.activeElement)
    compact = next
    setOpen(false)
    if (compact && focusWasInside)
      toggle.focus({ preventScroll: true })
  })
  layout.observe(toggle)
  signal.addEventListener('abort', () => layout.disconnect(), { once: true })
}
