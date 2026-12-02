import { citationSummary, placeCitation } from '../utils/citation-card.mjs'

class ArticleLinkPreviews extends HTMLElement {
  private events?: AbortController

  connectedCallback() {
    const card = this.querySelector<HTMLElement>('[popover]')!
    if (typeof card.showPopover !== 'function')
      return

    const body = this.querySelector('.article-prose')!
    const surface = card.querySelector<HTMLElement>('.citation-surface')!
    const media = card.querySelector<HTMLElement>('.citation-media')!
    const title = card.querySelector<HTMLElement>('.citation-title')!
    const summary = card.querySelector<HTMLElement>('#citation-summary')!
    const host = card.querySelector<HTMLElement>('.citation-host')!
    const mark = card.querySelector<HTMLCanvasElement>('canvas')!
    const globe = card.querySelector<SVGElement>('.citation-mark svg')!
    const open = card.querySelector<HTMLAnchorElement>('.citation-open')!
    const covers = new Map(Array.from(media.querySelectorAll<HTMLImageElement>('[data-cover]'), img => [img.dataset.cover, img]))
    const previews: Record<string, { title?: string, summary?: string, sourceSummary?: string }> = JSON.parse(card.dataset.previews!)
    const site = new URL(this.dataset.site!)
    const { signal } = this.events = new AbortController()
    const canHover = matchMedia('(any-hover: hover)')
    let active: HTMLAnchorElement | undefined
    let selectedLine = 0
    let timer: number | undefined
    let cover: HTMLImageElement | undefined
    let wait: AbortController | undefined
    let restoringFocus = false

    function close(restore = false) {
      clearTimeout(timer)
      wait?.abort()
      if (cover)
        cover.hidden = true
      cover = undefined
      const link = active
      active = undefined
      if (!link)
        return
      const ids = (link.getAttribute('aria-details') || '').split(/\s+/).filter(id => id && id !== card.id)
      if (ids.length)
        link.setAttribute('aria-details', ids.join(' '))
      else
        link.removeAttribute('aria-details')
      if (restore) {
        restoringFocus = true
        link.focus({ preventScroll: true })
        restoringFocus = false
      }
      if (card.matches(':popover-open'))
        card.hidePopover()
    }

    function position() {
      if (!active)
        return
      const viewport = window.visualViewport
      const bounds = {
        left: viewport?.offsetLeft ?? 0,
        top: viewport?.offsetTop ?? 0,
        width: viewport?.width ?? document.documentElement.clientWidth,
        height: viewport?.height ?? document.documentElement.clientHeight,
      }
      card.style.setProperty('--citation-viewport', `${bounds.width}px`)
      const lines = active.getClientRects()
      const anchor = lines[Math.min(selectedLine, lines.length - 1)]
      const placement = anchor && placeCitation(anchor, { width: card.offsetWidth, height: surface.offsetHeight + 8 }, bounds)
      if (!placement) {
        close(card.contains(document.activeElement))
        return
      }
      card.style.left = `${placement.left}px`
      card.style.top = `${placement.top}px`
      card.style.maxHeight = `${placement.maxHeight}px`
    }

    function articleContext(link: HTMLAnchorElement) {
      const parent = link.parentElement
      if (!parent?.matches('p, li') || parent.querySelectorAll('a').length !== 1)
        return
      const label = link.textContent?.trim()
      const text = parent.textContent?.trim()
      if (!label || !text)
        return
      if (text.startsWith(label) && text !== label)
        return text.slice(label.length).replace(/^[\s:：—–-]+/u, '')
      // 工具清单会按「同名小标题 / 简介 / 单独的链接」排版。
      const previous = parent.previousElementSibling
      const heading = previous?.previousElementSibling
      if (text === label && previous?.matches('p') && !previous.querySelector('a')
        && heading?.matches('h2, h3, h4') && heading.textContent?.replace(/#$/, '').trim() === label) {
        return previous.textContent
      }
    }

    function showImage(image?: HTMLImageElement) {
      card.dataset.layout = 'text'
      if (!image)
        return
      if (!image.hasAttribute('src') && image.dataset.src)
        image.src = image.dataset.src
      if (image.complete && !image.naturalWidth)
        return
      cover = image
      card.dataset.layout = image.dataset.layout
      media.style.setProperty('--citation-ratio', image.dataset.ratio || '2')
      image.hidden = !image.complete
      media.dataset.state = image.complete ? 'ready' : 'loading'
      if (image.complete)
        return
      const loading = new AbortController()
      wait = loading
      const finish = () => {
        loading.abort()
        image.hidden = !image.naturalWidth
        media.dataset.state = image.naturalWidth ? 'ready' : 'failed'
        if (image.hidden) {
          card.dataset.layout = 'text'
          position()
        }
      }
      // 超时后保留文字。之后已缓存的图片可在下次悬停时显示。
      const timeout = window.setTimeout(finish, 5000)
      loading.signal.addEventListener('abort', () => clearTimeout(timeout), { once: true })
      image.addEventListener('load', finish, { signal: loading.signal })
      image.addEventListener('error', finish, { signal: loading.signal })
    }

    function show(link: HTMLAnchorElement, line = 0) {
      clearTimeout(timer)
      if (active === link)
        return
      close()
      const url = new URL(link.href)
      const internal = url.origin === location.origin || url.origin === site.origin
      const key = internal ? url.pathname.replace(/\/?$/, '/') : url.href
      const preview = previews[key]
      host.textContent = internal ? site.host : url.host
      title.textContent = preview?.title || link.textContent?.trim() || url.hostname
      summary.textContent = citationSummary(title.textContent, preview?.summary, link.dataset.previewDescription, preview?.sourceSummary)
        || citationSummary(title.textContent, articleContext(link)) || ''
      summary.hidden = !summary.textContent
      open.href = link.href
      for (const name of ['target', 'rel', 'referrerpolicy']) {
        const value = link.getAttribute(name)
        if (value === null)
          open.removeAttribute(name)
        else
          open.setAttribute(name, value)
      }

      // 复用正文已经解码的站标，复制像素不会重新访问图标服务。
      const icon = link.querySelector<HTMLImageElement>('img.link__icon')
      const ctx = icon?.complete && icon.naturalWidth ? mark.getContext('2d') : null
      mark.hidden = !ctx
      globe.toggleAttribute('hidden', Boolean(ctx))
      if (ctx && icon) {
        ctx.clearRect(0, 0, mark.width, mark.height)
        ctx.drawImage(icon, 0, 0, mark.width, mark.height)
      }
      active = link
      selectedLine = line
      showImage(covers.get(key))
      link.setAttribute('aria-details', [link.getAttribute('aria-details'), card.id].filter(Boolean).join(' '))
      card.showPopover()
      card.scrollTop = 0
      position()
    }

    function leave() {
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!active?.matches(':hover, :focus-visible') && !card.matches(':hover, :focus-within'))
          close()
      }, 180)
    }

    for (const link of body.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const href = link.getAttribute('href')?.trim()
      if (!href || href.startsWith('#') || !/^https?:$/.test(link.protocol)
        || link.closest('nav, header, footer, button, pre, code, h1, h2, h3, h4, h5, h6, .not-prose')
        || link.matches('[download], [role="button"], .inline-flex, .heading-anchor, .footnote-backref, [data-footnote-ref], [data-footnote-backref]')
        || link.querySelector('img:not(.link__icon), button, svg')) {
        continue
      }
      link.dataset.previewLink = ''
      if (link.title) {
        link.dataset.previewDescription ||= link.title
        link.removeAttribute('title')
      }
      link.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch' || !canHover.matches)
          return
        clearTimeout(timer)
        const line = Array.from(link.getClientRects()).findIndex(r => event.clientY >= r.top && event.clientY <= r.bottom)
        timer = window.setTimeout(() => {
          // 悬停不能改写有焦点的引用链接或卡片。
          if (!active?.matches(':focus-visible') && !card.contains(document.activeElement))
            show(link, Math.max(0, line))
        }, 150)
      }, { signal })
      link.addEventListener('pointerleave', leave, { signal })
      link.addEventListener('focus', () => {
        if (!restoringFocus && link.matches(':focus-visible'))
          show(link)
      }, { signal })
      link.addEventListener('blur', leave, { signal })
    }

    document.addEventListener('blog:search-opening', () => close(card.contains(document.activeElement)), { signal })
    card.addEventListener('pointerenter', () => clearTimeout(timer), { signal })
    card.addEventListener('pointerleave', leave, { signal })
    card.addEventListener('focusout', leave, { signal })
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        close(card.contains(document.activeElement))
        return
      }
      if (event.key !== 'Tab' || !active || event.altKey || event.ctrlKey || event.metaKey)
        return
      if (event.target === active && !event.shiftKey) {
        event.preventDefault()
        open.focus({ preventScroll: true })
      }
      else if (event.target === open) {
        // 先回到正文锚点，使向前的默认 Tab 继续到正文中的下一个控件。
        if (event.shiftKey)
          event.preventDefault()
        close(true)
      }
    }, { signal })
    window.addEventListener('resize', position, { signal })
    window.addEventListener('scroll', (event) => {
      if (event.target !== card)
        position()
    }, { capture: true, passive: true, signal })
    window.visualViewport?.addEventListener('resize', position, { signal })
    window.visualViewport?.addEventListener('scroll', position, { passive: true, signal })
    signal.addEventListener('abort', () => close(), { once: true })
  }

  disconnectedCallback() {
    this.events?.abort()
  }
}

customElements.define('article-link-previews', ArticleLinkPreviews)
