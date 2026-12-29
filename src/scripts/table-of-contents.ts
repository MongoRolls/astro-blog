interface TocEntry {
  link: HTMLAnchorElement
  heading: HTMLElement
  top: number
}

interface ScrollMetrics {
  offset: number
  startY: number
  endY: number
}

function collectEntries(nav: HTMLElement) {
  const entries: TocEntry[] = []
  for (const link of nav.querySelectorAll<HTMLAnchorElement>('a[data-heading-id]')) {
    const heading = document.getElementById(link.dataset.headingId ?? '')
    if (heading)
      entries.push({ link, heading, top: 0 })
  }
  return entries
}

function measureLayout(entries: TocEntry[], content: HTMLElement): ScrollMetrics {
  const offset = Number.parseFloat(getComputedStyle(entries[0].heading).scrollMarginTop) || 96
  for (const entry of entries)
    entry.top = entry.heading.getBoundingClientRect().top + window.scrollY

  const contentRect = content.getBoundingClientRect()
  const contentTop = contentRect.top + window.scrollY
  const contentBottom = contentRect.bottom + window.scrollY
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)

  const startY = Math.max(0, Math.min(contentTop, entries[0].top) - offset)
  const contentEndY = contentBottom - window.innerHeight * 0.75
  const rawEndY = Math.min(contentEndY, maxScroll)
  const endY = rawEndY > startY ? rawEndY : Math.max(startY + 1, maxScroll)

  return { offset, startY, endY }
}

function computeReadingProgress(scrollY: number, metrics: ScrollMetrics, maxScroll: number) {
  if (maxScroll <= 0 || scrollY >= maxScroll - 2)
    return 100
  if (scrollY <= metrics.startY)
    return 0
  const ratio = (scrollY - metrics.startY) / Math.max(metrics.endY - metrics.startY, 1)
  return Math.min(100, Math.max(0, Math.round(ratio * 100)))
}

function resolveActiveEntry(entries: TocEntry[], scrollY: number, offset: number, maxScroll: number) {
  if (maxScroll > 0 && scrollY >= maxScroll - 4)
    return entries.at(-1)!

  const probe = scrollY + offset + 8
  let active: TocEntry | undefined
  for (const entry of entries) {
    if (entry.top > probe)
      break
    active = entry
  }
  return active
}

function keepLinkVisible(scroller: HTMLElement, nav: HTMLElement, targetLink: HTMLAnchorElement) {
  if (nav.contains(document.activeElement))
    return
  const rect = targetLink.getBoundingClientRect()
  const viewport = scroller.getBoundingClientRect()
  if (rect.top < viewport.top || rect.bottom > viewport.bottom)
    scroller.scrollTop += rect.top - viewport.top - scroller.clientHeight / 2
}

export function mountTableOfContents(nav: HTMLElement, signal: AbortSignal) {
  const scroller = nav.querySelector<HTMLElement>('.toc-scroll')
  const outline = nav.querySelector<HTMLElement>('.toc-list')
  const progress = nav.querySelector<HTMLElement>('.toc-progress')
  const percentLabel = nav.querySelector<HTMLElement>('.toc-percent')
  const topButton = nav.querySelector<HTMLButtonElement>('.toc-top')
  if (!scroller || !outline || !progress || !percentLabel || !topButton)
    return

  const entries = collectEntries(nav)
  if (!entries.length)
    return

  const content = entries[0].heading.closest<HTMLElement>('.prose')
    ?? entries[0].heading.closest<HTMLElement>('article')
  if (!content)
    return

  let frame = 0
  let dirty = true
  let outlineChanged = true
  let previousPercent = -1
  let metrics: ScrollMetrics = { offset: 96, startY: 0, endY: 1 }
  let activeLink: HTMLAnchorElement | undefined

  const update = () => {
    frame = 0
    if (dirty) {
      metrics = measureLayout(entries, content)
      dirty = false
    }

    const scrollY = window.scrollY
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const percent = computeReadingProgress(scrollY, metrics, maxScroll)
    if (percent !== previousPercent) {
      previousPercent = percent
      percentLabel.textContent = `${percent}%`
      progress.setAttribute('aria-valuenow', String(percent))
      progress.style.setProperty('--remaining', String(100 - percent))
    }

    const currentLink = resolveActiveEntry(entries, scrollY, metrics.offset, maxScroll)?.link
    if (activeLink !== currentLink) {
      activeLink?.removeAttribute('aria-current')
      activeLink = currentLink
      activeLink?.setAttribute('aria-current', 'location')
      outlineChanged = true
    }

    if (outlineChanged) {
      if (activeLink)
        keepLinkVisible(scroller, nav, activeLink)
      else
        scroller.scrollTop = 0
      outlineChanged = false
    }
  }

  const schedule = () => {
    if (!frame)
      frame = requestAnimationFrame(update)
  }

  const refreshOutline = () => {
    outlineChanged = true
    schedule()
  }

  const remeasure = () => {
    dirty = true
    refreshOutline()
  }

  topButton.addEventListener('click', () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
  }, { signal })

  window.addEventListener('scroll', schedule, { passive: true, signal })
  window.addEventListener('resize', remeasure, { signal })

  const contentObserver = new ResizeObserver(remeasure)
  contentObserver.observe(content)

  const outlineObserver = new ResizeObserver(refreshOutline)
  outlineObserver.observe(outline)

  document.fonts?.ready.then(() => {
    if (!signal.aborted)
      remeasure()
  })

  nav.dataset.ready = ''
  update()

  signal.addEventListener('abort', () => {
    contentObserver.disconnect()
    outlineObserver.disconnect()
    cancelAnimationFrame(frame)
    delete nav.dataset.ready
    activeLink?.removeAttribute('aria-current')
  }, { once: true })
}
