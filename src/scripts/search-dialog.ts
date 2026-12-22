import type { SearchMatch, SearchResult } from './search-engine'
import { searchFirstPage } from './search-engine'

const pageSize = 20

export function initSearchDialog(signal: AbortSignal) {
  const searchIcon = document.querySelector<HTMLButtonElement>('#search-icon')
  const searchBox = document.querySelector<HTMLDialogElement>('#search-box')
  const searchContainer = document.querySelector<HTMLElement>('#search-container')
  const searchInput = document.querySelector<HTMLInputElement>('#search-input')
  const searchClose = document.querySelector<HTMLButtonElement>('#search-close')
  const resultsElement = document.querySelector<HTMLElement>('#results')

  if (!searchIcon || !searchBox || !searchContainer || !searchInput || !resultsElement)
    return

  const dialog = searchBox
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
  let searchTimer: number | undefined
  let composing = false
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
      link.className = 'text-post-title hover:underline font-medium text-lg'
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
    moreButton.setAttribute('aria-disabled', 'true')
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
        moreButton.removeAttribute('aria-disabled')
        if (moreButton.textContent === loadingMessage)
          moreButton.textContent = loadMoreMessage
        searchResults.removeAttribute('aria-busy')
      }
    }
  }

  moreButton.addEventListener('click', () => void loadMore(), listenerOptions)

  function openSearch(trigger?: HTMLElement) {
    if (dialog.open) {
      input.focus()
      return
    }
    // 引用卡先归还正文焦点。收起移动菜单后，键盘返回位置应为菜单按钮。
    document.dispatchEvent(new Event('blog:search-opening'))
    const origin = trigger ?? document.activeElement
    const menuToggle = document.querySelector<HTMLButtonElement>('.menu-toggle[aria-expanded="true"]')
    previouslyFocused = origin instanceof HTMLElement ? origin : null
    if (menuToggle) {
      if (origin?.closest('#menu-items'))
        previouslyFocused = menuToggle
      menuToggle.click()
    }
    dialog.showModal()
  }

  function closeSearch() {
    if (!dialog.open)
      return
    dialog.close()
    // 保存完成等异步操作可能已收起原控件，此时把焦点交回仍打开的详情层。
    const destination = previouslyFocused?.getClientRects().length
      ? previouslyFocused
      : previouslyFocused?.closest<HTMLDialogElement>('dialog[open]') ?? searchIcon
    destination?.focus({ preventScroll: true })
    previouslyFocused = null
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
      moreButton.removeAttribute('aria-disabled')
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

  searchIcon.disabled = false
  searchIcon.addEventListener('click', () => openSearch(searchIcon), listenerOptions)
  searchClose?.addEventListener('click', closeSearch, listenerOptions)
  searchBox.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeSearch()
  }, listenerOptions)
  let pressedBackdrop = false
  searchBox.addEventListener('pointerdown', (event) => {
    pressedBackdrop = event.target === searchBox
  }, listenerOptions)
  searchBox.addEventListener('click', (event) => {
    if (pressedBackdrop && event.target === searchBox)
      closeSearch()
  }, listenerOptions)
  document.addEventListener('blog:open-search', () => openSearch(), listenerOptions)
  document.addEventListener('click', (event) => {
    const trigger = event.target instanceof Element && event.target.closest<HTMLElement>('[data-open-search]')
    if (trigger)
      openSearch(trigger)
  }, listenerOptions)
  searchResults.addEventListener('click', (event) => {
    // 同页片段跳转没有页面替换事件，也应在浏览器处理锚点之前收起搜索。
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href]')
    if (!link)
      return
    const owner = previouslyFocused?.closest<HTMLDialogElement>('dialog[open]')
    closeSearch()
    if (owner?.open && link.origin === location.origin && link.pathname === location.pathname && link.search === location.search) {
      // 目标在背景页面里。尊重源文件编辑器对未保存内容的取消处理。
      if (owner.dispatchEvent(new Event('cancel', { cancelable: true })))
        owner.close()
      if (owner.open)
        event.preventDefault()
    }
  }, listenerOptions)

  function scheduleSearch() {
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
  }
  input.addEventListener('compositionstart', () => {
    composing = true
    requestId++
    clearTimeout(searchTimer)
  }, listenerOptions)
  input.addEventListener('compositionend', () => {
    composing = false
    scheduleSearch()
  }, listenerOptions)
  input.addEventListener('input', () => {
    if (!composing)
      scheduleSearch()
  }, listenerOptions)
  document.addEventListener('keydown', (event) => {
    if (event.isComposing)
      return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      openSearch()
    }
    else if (event.key === 'Tab' && searchBox.open) {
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
    if (searchTimer)
      window.clearTimeout(searchTimer)
    if (searchBox.open)
      searchBox.close()
  }, { once: true })
}
