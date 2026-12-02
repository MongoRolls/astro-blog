export function initBackToTop(signal: AbortSignal) {
  const backToTop = document.querySelector<HTMLButtonElement>('[data-back-to-top]')
  if (!backToTop)
    return

  const backToTopButton = backToTop
  const listenerOptions = { signal, passive: true }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let frame: number | undefined
  let wasVisible: boolean | undefined

  function update() {
    const visible = window.scrollY > 480
    if (visible === wasVisible)
      return
    wasVisible = visible
    backToTopButton.classList.toggle('is-visible', visible)
    backToTopButton.setAttribute('aria-hidden', String(!visible))
    backToTopButton.tabIndex = visible ? 0 : -1
  }

  function onScroll() {
    if (frame !== undefined)
      return
    frame = requestAnimationFrame(() => {
      frame = undefined
      update()
    })
  }

  update()
  window.addEventListener('scroll', onScroll, listenerOptions)
  window.addEventListener('resize', onScroll, listenerOptions)
  backToTopButton.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
  }, { signal })

  signal.addEventListener('abort', () => {
    if (frame !== undefined)
      cancelAnimationFrame(frame)
  }, { once: true })
}
