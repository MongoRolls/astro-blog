interface TocEntry {
  link: HTMLAnchorElement
  heading: HTMLElement
  sectionIndex: number
  top: number
}

interface TocSectionRef {
  element: HTMLElement
  chapter: TocEntry
  branch: HTMLElement | null
  toggle: HTMLButtonElement | null
}

interface ScrollMetrics {
  offset: number
  startY: number
  endY: number
}

function collectTocRefs(nav: HTMLElement) {
  const sectionElements = Array.from(nav.querySelectorAll<HTMLElement>('.toc-section'))
  const sections: TocSectionRef[] = []
  const entries: TocEntry[] = []

  for (const element of sectionElements) {
    const chapterLink = element.querySelector<HTMLAnchorElement>('.toc-chapter[data-heading-id]')
    const chapterHeading = chapterLink?.dataset.headingId
      ? document.getElementById(chapterLink.dataset.headingId)
      : null

    if (!chapterLink || !chapterHeading)
      continue

    const sectionIndex = sections.length
    const chapter: TocEntry = {
      link: chapterLink,
      heading: chapterHeading,
      sectionIndex,
      top: 0,
    }
    entries.push(chapter)

    const branch = element.querySelector<HTMLElement>('.toc-branch')
    const toggle = element.querySelector<HTMLButtonElement>('.toc-toggle')
    const childLinks = branch
      ? Array.from(branch.querySelectorAll<HTMLAnchorElement>('[data-heading-id]'))
      : []

    for (const childLink of childLinks) {
      const childHeading = childLink.dataset.headingId
        ? document.getElementById(childLink.dataset.headingId)
        : null
      if (childHeading) {
        entries.push({
          link: childLink,
          heading: childHeading,
          sectionIndex,
          top: 0,
        })
      }
    }

    sections.push({ element, chapter, branch, toggle })
  }

  return { sections, entries }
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
  if (scrollY >= maxScroll - 4)
    return entries.at(-1)!

  const probe = scrollY + offset + 8
  let active = entries[0]
  for (const entry of entries) {
    if (entry.top > probe)
      break
    active = entry
  }
  return active
}

function syncBranches(
  sections: TocSectionRef[],
  activeChapterIndex: number,
  overrides: Map<number, boolean>,
) {
  sections.forEach(({ element, branch, toggle }, index) => {
    element.toggleAttribute('data-current', index === activeChapterIndex)
    if (!branch || !toggle)
      return

    // 保留键盘焦点所在子目录的展开状态，避免焦点丢失
    const expanded = branch.contains(document.activeElement)
      || (overrides.get(index) ?? index === activeChapterIndex)
    branch.toggleAttribute('data-collapsed', !expanded)
    branch.inert = !expanded
    branch.setAttribute('aria-hidden', String(!expanded))
    toggle.setAttribute('aria-expanded', String(expanded))
  })
}

function syncIndicator(indicator: HTMLElement, outline: HTMLElement, targetLink: HTMLAnchorElement) {
  const outlineRect = outline.getBoundingClientRect()
  const linkRect = targetLink.getBoundingClientRect()
  const top = Math.max(0, linkRect.top - outlineRect.top + 4)
  const height = Math.max(16, linkRect.height - 8)
  indicator.style.transform = `translateY(${top}px)`
  indicator.style.height = `${height}px`
}

function keepLinkVisible(scroller: HTMLElement, nav: HTMLElement, targetLink: HTMLAnchorElement) {
  if (nav.contains(document.activeElement))
    return
  const rect = targetLink.getBoundingClientRect()
  const viewport = scroller.getBoundingClientRect()
  if (rect.top < viewport.top || rect.bottom > viewport.bottom)
    scroller.scrollTop += rect.top - viewport.top - scroller.clientHeight / 2
}

export function mountTableOfContents(nav: HTMLElement, signal: AbortSignal, overrides: Map<number, boolean>) {
  const scroller = nav.querySelector<HTMLElement>('.toc-scroll')
  const outline = nav.querySelector<HTMLElement>('.toc-outline')
  const indicator = nav.querySelector<HTMLElement>('.toc-indicator')
  const progress = nav.querySelector<HTMLElement>('.toc-progress')
  const percentLabel = nav.querySelector<HTMLElement>('.toc-percent')
  const topButton = nav.querySelector<HTMLButtonElement>('.toc-top')
  if (!scroller || !outline || !indicator || !progress || !percentLabel || !topButton)
    return

  const { sections, entries } = collectTocRefs(nav)
  if (!entries.length || !sections.length)
    return

  const content = entries[0].heading.closest<HTMLElement>('.prose')
    ?? entries[0].heading.closest<HTMLElement>('article')
  if (!content)
    return

  let frame = 0
  let dirty = true
  let outlineChanged = true
  let branchesDirty = true
  let previousPercent = -1
  let metrics: ScrollMetrics = { offset: 96, startY: 0, endY: 1 }
  let activeChapterIndex = -1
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

    const currentEntry = resolveActiveEntry(entries, scrollY, metrics.offset, maxScroll)
    const chapterIndex = currentEntry.sectionIndex
    if (chapterIndex !== activeChapterIndex) {
      if (activeChapterIndex !== -1)
        overrides.delete(chapterIndex)
      activeChapterIndex = chapterIndex
      branchesDirty = true
    }

    if (branchesDirty) {
      branchesDirty = false
      syncBranches(sections, chapterIndex, overrides)
      outlineChanged = true
    }

    const activeSection = sections[chapterIndex]
    const visibleLink = currentEntry.link.closest<HTMLElement>('.toc-branch')?.inert
      ? activeSection.chapter.link
      : currentEntry.link

    const activeChanged = activeLink !== visibleLink
    if (activeChanged) {
      activeLink?.removeAttribute('aria-current')
      activeLink = visibleLink
      activeLink.setAttribute('aria-current', 'location')
    }

    if (activeChanged || outlineChanged) {
      keepLinkVisible(scroller, nav, visibleLink)
      syncIndicator(indicator, outline, visibleLink)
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

  const refreshBranches = () => {
    branchesDirty = true
    schedule()
  }

  sections.forEach(({ toggle }, index) => {
    toggle?.addEventListener('click', () => {
      overrides.set(index, toggle.getAttribute('aria-expanded') !== 'true')
      outlineChanged = true
      refreshBranches()
    }, { signal })
  })

  nav.addEventListener('focusin', refreshBranches, { signal })
  nav.addEventListener('focusout', refreshBranches, { signal })
  topButton.addEventListener('click', () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' })
  }, { signal })

  window.addEventListener('scroll', schedule, { passive: true, signal })
  window.addEventListener('resize', remeasure, { signal })

  const contentObserver = new ResizeObserver(remeasure)
  contentObserver.observe(content)

  const outlineObserver = new ResizeObserver(refreshOutline)
  // 两组分支等高地一开一合时，大纲总高度可能不变，结束后仍须对齐指示线。
  outline.addEventListener('transitionend', (event) => {
    if (event.propertyName === 'grid-template-rows')
      refreshOutline()
  }, { signal })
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
    for (const { element, branch, toggle } of sections) {
      element.removeAttribute('data-current')
      if (branch && toggle) {
        branch.inert = false
        branch.removeAttribute('data-collapsed')
        branch.removeAttribute('aria-hidden')
        toggle.setAttribute('aria-expanded', 'true')
      }
    }
  }, { once: true })
}
