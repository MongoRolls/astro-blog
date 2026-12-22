import { navigate } from 'astro:transitions/client'

const indexes = new Map<string, Promise<string[]>>()

function loadPaths(locale: string) {
  let pending = indexes.get(locale)
  if (!pending) {
    pending = fetch(`/random-posts/${locale}.json`, { signal: AbortSignal.timeout(4000) })
      .then((response) => {
        if (!response.ok)
          throw new Error('Random post index unavailable')
        return response.json() as Promise<string[]>
      })
      .catch((error) => {
        indexes.delete(locale)
        throw error
      })
    indexes.set(locale, pending)
  }
  return pending
}

document.addEventListener('click', async (event) => {
  const link = event.target instanceof Element
    ? event.target.closest<HTMLAnchorElement>('a[data-random-post]')
    : null
  const locale = link?.dataset.randomPost
  if (!link || !locale || event.defaultPrevented || event.button !== 0
    || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return
  }

  event.preventDefault()
  if (link.dataset.pending === 'true')
    return
  link.dataset.pending = 'true'
  let destination = link.href
  try {
    const paths = await loadPaths(locale)
    const current = location.pathname.replace(/\/$/, '')
    const candidates = paths.filter(path => new URL(path, location.origin).pathname.replace(/\/$/, '') !== current)
    if (candidates.length > 0)
      destination = candidates[Math.floor(Math.random() * candidates.length)]!
  }
  catch {
    // 离线或索引未就绪时继续使用普通链接。
  }
  finally {
    delete link.dataset.pending
  }
  if (link.isConnected)
    void navigate(destination)
}, { capture: true })
