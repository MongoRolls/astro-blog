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
  destroy?: () => Promise<void>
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

function engineKey(indexUrl: string, locale: string) {
  return `${locale}:${indexUrl}`
}

export function loadSearchEngine(indexUrl: string, locale: string) {
  const key = engineKey(indexUrl, locale)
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
      if (pagefind)
        return pagefind
      cached.pagefind = undefined
      return getFallbackSearch(cached, indexUrl)
    })

  return cached.pagefind
}

export async function searchFirstPage(indexUrl: string, locale: string, query: string, limit: number, isCurrent = () => true) {
  const pending = loadSearchEngine(indexUrl, locale)
  const engine = await pending
  if (!isCurrent())
    return undefined

  async function readPage(engine: SearchEngine) {
    const { results } = await engine.search(query)
    if (!isCurrent())
      return undefined
    const data = await Promise.all(results.slice(0, limit).map(item => item.data()))
    return isCurrent() ? { results, data } : undefined
  }

  const cached = engines.get(engineKey(indexUrl, locale))
  try {
    const page = await readPage(engine)
    if (page && cached?.pagefind === pending)
      cached.fallback = undefined
    return page
  }
  catch (error) {
    if (!isCurrent())
      return undefined
    if (cached?.pagefind !== pending)
      throw error

    // Pagefind 初始化成功后仍会按需加载索引和结果分片。
    // 首批失败时整批换用 JSON，避免混用两个索引的结果顺序。
    cached.pagefind = undefined
    cached.retryAt = Date.now() + pagefindRetryDelay
    void engine.destroy?.().catch(() => {})
    const fallback = await getFallbackSearch(cached, indexUrl)
    return isCurrent() ? readPage(fallback) : undefined
  }
}
