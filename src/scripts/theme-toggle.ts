export function initializeThemeToggle(signal: AbortSignal) {
  const button = document.querySelector<HTMLButtonElement>('#theme-toggle')
  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)')

  const applyTheme = (isDark: boolean) => {
    document.documentElement.classList.toggle('dark', isDark)
  }

  button?.addEventListener('click', () => {
    const isDark = !document.documentElement.classList.contains('dark')
    applyTheme(isDark)
    try {
      localStorage.setItem('theme', isDark ? 'dark' : 'light')
    }
    catch {}
  }, { signal })

  colorScheme.addEventListener('change', (event) => {
    try {
      if (localStorage.getItem('theme') !== null)
        return
    }
    catch {}
    applyTheme(event.matches)
  }, { signal })
}
