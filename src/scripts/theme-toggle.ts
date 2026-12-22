export function initializeThemeToggle(signal: AbortSignal) {
  const button = document.querySelector<HTMLButtonElement>('#theme-toggle')
  if (!button)
    return

  const root = document.documentElement
  const tint = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const system = matchMedia('(prefers-color-scheme: dark)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let transition: ViewTransition | undefined
  let timer: number

  const isDark = () => root.dataset.themeOverride ? root.dataset.themeOverride === 'dark' : system.matches
  const render = () => {
    const dark = isDark()
    root.classList.toggle('dark', dark)
    if (tint)
      tint.content = dark ? '#16161d' : '#ffffff'
    const label = dark ? button.dataset.light : button.dataset.dark
    if (label) {
      button.title = label
      button.setAttribute('aria-label', label)
    }
  }

  function sync() {
    try {
      const stored = localStorage.getItem('theme')
      if (stored === 'light' || stored === 'dark')
        root.dataset.themeOverride = stored
      else
        delete root.dataset.themeOverride
    }
    catch {}
    render()
  }

  function clearEffect() {
    window.clearTimeout(timer)
    transition?.skipTransition()
    transition = undefined
    root.classList.remove('theme-reveal', 'theme-fade')
    root.style.removeProperty('--theme-origin')
    root.style.removeProperty('--theme-radius')
  }

  button.addEventListener('click', () => {
    clearEffect()
    const dark = !isDark()
    if (dark === system.matches)
      delete root.dataset.themeOverride
    else
      root.dataset.themeOverride = dark ? 'dark' : 'light'
    try {
      if (root.dataset.themeOverride)
        localStorage.setItem('theme', root.dataset.themeOverride)
      else
        localStorage.removeItem('theme')
    }
    catch {}

    if (!document.startViewTransition || reduced.matches) {
      root.classList.add('theme-fade')
      render()
      timer = window.setTimeout(clearEffect, reduced.matches ? 300 : 500)
      return
    }

    const box = button.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    root.style.setProperty('--theme-origin', `${x}px ${y}px`)
    root.style.setProperty('--theme-radius', `${radius}px`)
    root.classList.add('theme-reveal')
    const current = document.startViewTransition(() => {
      if (!signal.aborted)
        render()
    })
    transition = current
    current.ready.catch(() => {}) // Rapid clicks or navigation may skip the snapshot.
    current.finished.then(() => {
      if (transition === current)
        clearEffect()
    })
  }, { signal })

  system.addEventListener('change', render, { signal })
  window.addEventListener('storage', (event) => {
    if (event.key === 'theme' || event.key === null)
      sync()
  }, { signal })
  window.addEventListener('pageshow', sync, { signal })
  signal.addEventListener('abort', clearEffect, { once: true })
  sync()
  button.disabled = false
}
