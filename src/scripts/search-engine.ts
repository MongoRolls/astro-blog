export interface SearchResult {
  excerpt: string
  meta: { title: string }
  searchText?: string
  url: string
}

export interface SearchMatch {
  data: () => Promise<SearchResult>
}

interface SearchEngine {
  search: (query: string) => Promise<{ results: SearchMatch[] }>
}

interface PagefindInstance extends SearchEngine {
  init: () => Promise<void>
  destroy: () => Promise<void>
}

interface CachedEngines {
  pagefind?: Promise<SearchEngine>
  fallback?: Promise<SearchEngine>
  retryAt: number
}

const pagefindRetryDelay = 30_000
const engines = new Map<string, CachedEngines>()
let importAttempt = 0

async function loadFallbackSearch(indexUrl: string): Promise<SearchEngine> {
  const response = await fetch(indexUrl)
  if (!response.ok)
    throw new Error(`搜索索引加载失败: ${response.status}`)
  const items = await response.json() as SearchResult[]
  const indexed = items.map(item => ({
    match: { data: async () => item },
    title: item.meta.title.toLocaleLowerCase(),
    text: `${item.meta.title} ${item.excerpt} ${item.searchText ?? ''}`.toLocaleLowerCase(),
  }))

  return {
    search: async (query) => {
      const normalizedQuery = query.toLocaleLowerCase()
      const titleMatches: SearchMatch[] = []
      const otherMatches: SearchMatch[] = []
      for (const { match, title, text } of indexed) {
        if (title.includes(normalizedQuery))
          titleMatches.push(match)
        else if (text.includes(normalizedQuery))
          otherMatches.push(match)
      }
      return { results: titleMatches.concat(otherMatches) }
    },
  }
}

async function loadPagefindEngine(locale: string): Promise<SearchEngine | undefined> {
  // Failed dynamic imports are cached by the browser; a new attempt must use a new URL.
  const url = new URL('/pagefind/pagefind.js', window.location.origin)
  url.searchParams.set('attempt', String(importAttempt++))
  const module = await import(/* @vite-ignore */ url.href) as {
    createInstance: () => PagefindInstance
  }
  // Pagefind detects the DOM language when creating an instance.
  // A navigation during import should not count as a Pagefind failure.
  if (document.documentElement.lang !== locale)
    return undefined
  const instance = module.createInstance()
  try {
    await instance.init()
    return instance
  }
  catch (error) {
    await instance.destroy()
    throw error
  }
}

function getFallbackSearch(cached: CachedEngines, indexUrl: string) {
  cached.fallback ??= loadFallbackSearch(indexUrl).catch((error) => {
    cached.fallback = undefined
    throw error
  })
  return cached.fallback
}

export function loadSearchEngine(indexUrl: string, locale: string) {
  const key = `${locale}:${indexUrl}`
  let cached = engines.get(key)
  if (!cached) {
    cached = { retryAt: 0 }
    engines.set(key, cached)
  }

  if (cached.pagefind)
    return cached.pagefind
  if (Date.now() < cached.retryAt)
    return getFallbackSearch(cached, indexUrl)

  cached.pagefind = loadPagefindEngine(locale)
    .catch(() => {
      cached.retryAt = Date.now() + pagefindRetryDelay
    })
    .then((pagefind) => {
      if (pagefind) {
        cached.fallback = undefined
        return pagefind
      }
      cached.pagefind = undefined
      return getFallbackSearch(cached, indexUrl)
    })

  return cached.pagefind
}
