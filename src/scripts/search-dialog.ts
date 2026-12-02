import type { SearchMatch, SearchResult } from './search-engine'
import { searchFirstPage } from './search-engine'

const pageSize = 20

export function initSearchDialog(signal: AbortSignal) {
  const searchIcon = document.querySelector<HTMLElement>('#search-icon')
  const searchBox = document.querySelector<HTMLElement>('#search-box')
  const searchBackdrop = document.querySelector<HTMLElement>('#search-backdrop')
  const searchContainer = document.querySelector<HTMLElement>('#search-container')
  const searchInput = document.querySelector<HTMLInputElement>('#search-input')
  const searchClose = document.querySelector<HTMLButtonElement>('#search-close')
  const resultsElement = document.querySelector<HTMLElement>('#results')

  if (!searchIcon || !searchBox || !searchContainer || !searchInput || !resultsElement)
    return

  const searchResults = resultsElement
  const input = searchInput
  const indexUrl = searchBox.dataset.indexUrl ?? '/search-index.json'
  const locale = searchBox.dataset.locale ?? 'zh-CN'
  const loadMoreMessage = searchBox.dataset.loadMoreMessage ?? 'Load more'
  const loadingMessage = searchBox.dataset.loadingMessage ?? 'Searching…'
  const noResultsMessage = searchBox.dataset.noResultsMessage ?? 'No results found'
  const unavailableMessage = searchBox.dataset.unavailableMessage ?? 'Search is temporarily unavailable'
  const resultOne = searchBox.dataset.resultOne ?? '1 result found'
  const resultTemplate = searchBox.dataset.resultTemplate ?? '{count} results found'
  const listenerOptions = { signal }
  let previouslyFocused: HTMLElement | null = null
  let closeTimer: number | undefined
  let searchTimer: number | undefined
  let openFrame: number | undefined
  let isOpen = false
  let requestId = 0
  let matches: SearchMatch[] = []
  let displayed = 0
  let activeQuery = ''
  let loadingMore = false
  const moreButton = document.createElement('button')
  moreButton.type = 'button'
  moreButton.className = 'text-brand underline p-3'
  moreButton.textContent = loadMoreMessage

  function isCurrent(id: number, query: string) {
    return id === requestId && input.value.trim() === query && !signal.aborted
  }

  function createMessage(text: string, className = 'text-muted') {
    const message = document.createElement('div')
    message.className = `w-full min-h-48 flex justify-center items-center ${className}`
    message.textContent = text
    return message
  }

  function renderMessage(text: string, className?: string) {
    searchResults.replaceChildren(createMessage(text, className))
  }

  function createExcerpt(excerpt: string) {
    const paragraph = document.createElement('p')
    paragraph.className = 'text-muted text-sm line-clamp-2 mt-1 ml-2'
    const parsed = new DOMParser().parseFromString(excerpt, 'text/html')

    function appendSafeNodes(source: Node, target: Node) {
      source.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          target.appendChild(document.createTextNode(node.textContent ?? ''))
        }
        else if (node instanceof HTMLElement) {
          const nextTarget = node.tagName === 'MARK' ? document.createElement('mark') : target
          if (nextTarget !== target)
            target.appendChild(nextTarget)
          appendSafeNodes(node, nextTarget)
        }
      })
    }

    appendSafeNodes(parsed.body, paragraph)
    return paragraph
  }

  function renderResults(data: SearchResult[], append = false) {
    const restoreFocus = append && document.activeElement === moreButton
    const fragment = document.createDocumentFragment()
    const count = document.createElement('div')
    count.className = 'text-sm text-muted mb-3 px-1'
    count.textContent = matches.length === 1 ? resultOne : resultTemplate.replace('{count}', String(matches.length))
    if (!append)
      fragment.appendChild(count)

    data.forEach(({ excerpt, meta, url }) => {
      const card = document.createElement('div')
      card.className = 'search-result bg-white dark:bg-zinc-700 p-3 rounded-lg shadow-md border border-gray-100 dark:border-zinc-600'
      const link = document.createElement('a')
      link.href = url
      link.className = 'text-brand hover:underline font-medium text-lg'
      link.textContent = meta.title
      card.append(link, createExcerpt(excerpt))
      fragment.appendChild(card)
    })

    const firstNewLink = fragment.querySelector('a')
    moreButton.remove()
    if (append)
      searchResults.appendChild(fragment)
    else
      searchResults.replaceChildren(fragment)
    if (displayed < matches.length)
      searchResults.appendChild(moreButton)
    if (restoreFocus)
      firstNewLink?.focus()
  }

  async function loadMore() {
    if (loadingMore || displayed >= matches.length)
      return
    const id = requestId
    const query = activeQuery
    loadingMore = true
    moreButton.disabled = true
    moreButton.textContent = loadingMessage
    searchResults.setAttribute('aria-busy', 'true')
    try {
      const data = await Promise.all(matches.slice(displayed, displayed + pageSize).map(item => item.data()))
      if (!isCurrent(id, query))
        return
      displayed += data.length
      renderResults(data, true)
    }
    catch {
      if (isCurrent(id, query))
        moreButton.textContent = `${unavailableMessage} · ${loadMoreMessage}`
    }
    finally {
      if (isCurrent(id, query)) {
        loadingMore = false
        moreButton.disabled = false
        if (moreButton.textContent === loadingMessage)
          moreButton.textContent = loadMoreMessage
        searchResults.removeAttribute('aria-busy')
      }
    }
  }

  moreButton.addEventListener('click', () => void loadMore(), listenerOptions)

  function openSearch() {
    if (isOpen) {
      input.focus()
      return
    }
    isOpen = true
    // 先让引用卡把焦点交还正文，再记录搜索关闭后的返回位置。
    document.dispatchEvent(new Event('blog:search-opening'))
    previouslyFocused = document.activeElement as HTMLElement | null
    document.querySelector<HTMLButtonElement>('.menu-toggle[aria-expanded="true"]')?.click()
    if (closeTimer)
      window.clearTimeout(closeTimer)
    document.body.style.overflow = 'hidden'
    searchBox?.classList.remove('hidden')
    openFrame = requestAnimationFrame(() => {
      searchContainer?.classList.remove('opacity-0', 'scale-95')
      searchContainer?.classList.add('opacity-100', 'scale-100')
      input.focus()
    })
  }

  function closeSearch() {
    if (!isOpen)
      return
    isOpen = false
    if (openFrame !== undefined)
      cancelAnimationFrame(openFrame)
    document.body.style.overflow = ''
    searchContainer?.classList.remove('opacity-100', 'scale-100')
    searchContainer?.classList.add('opacity-0', 'scale-95')
    closeTimer = window.setTimeout(() => searchBox?.classList.add('hidden'), 300)
    previouslyFocused?.focus()
  }

  async function handleSearch(value: string) {
    const currentRequest = ++requestId
    if (!value) {
      searchResults.removeAttribute('aria-busy')
      renderMessage('🔍', 'text-5xl select-none')
      return
    }

    searchResults.setAttribute('aria-busy', 'true')
    renderMessage(loadingMessage)

    try {
      const page = await searchFirstPage(indexUrl, locale, value, pageSize, () => isCurrent(currentRequest, value))
      if (!page || !isCurrent(currentRequest, value))
        return
      const { data, results } = page

      if (data.length === 0) {
        renderMessage(noResultsMessage)
        return
      }

      matches = results
      displayed = data.length
      activeQuery = value
      moreButton.disabled = false
      moreButton.textContent = loadMoreMessage
      renderResults(data)
    }
    catch (error) {
      console.error('搜索出错:', error)
      if (isCurrent(currentRequest, value))
        renderMessage(unavailableMessage, 'text-red-500')
    }
    finally {
      if (isCurrent(currentRequest, value))
        searchResults.removeAttribute('aria-busy')
    }
  }

  searchIcon.addEventListener('click', openSearch, listenerOptions)
  searchClose?.addEventListener('click', closeSearch, listenerOptions)
  searchBackdrop?.addEventListener('click', closeSearch, listenerOptions)
  document.addEventListener('blog:open-search', openSearch, listenerOptions)
  document.addEventListener('click', (event) => {
    const target = event.target
    if (target instanceof Element && target.closest('[data-open-search]'))
      openSearch()
  }, listenerOptions)
  input.addEventListener('input', () => {
    requestId++
    matches = []
    loadingMore = false
    moreButton.remove()
    if (searchTimer)
      window.clearTimeout(searchTimer)
    const value = input.value.trim()
    if (!value) {
      searchResults.removeAttribute('aria-busy')
      renderMessage('🔍', 'text-5xl select-none')
      return
    }
    searchResults.setAttribute('aria-busy', 'true')
    renderMessage(loadingMessage)
    searchTimer = window.setTimeout(() => void handleSearch(value), 250)
  }, listenerOptions)
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      openSearch()
    }
    else if (event.key === 'Escape' && isOpen) {
      closeSearch()
    }
    else if (event.key === 'Tab' && isOpen) {
      const focusable = Array.from(searchContainer.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, [tabindex]:not([tabindex="-1"])'))
      const first = focusable[0]
      const last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
      else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
  }, listenerOptions)

  signal.addEventListener('abort', () => {
    requestId++
    if (openFrame !== undefined)
      cancelAnimationFrame(openFrame)
    if (closeTimer)
      window.clearTimeout(closeTimer)
    if (searchTimer)
      window.clearTimeout(searchTimer)
    document.body.style.overflow = ''
  }, { once: true })
}
