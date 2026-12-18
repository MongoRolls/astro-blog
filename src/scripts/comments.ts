import { appendCommentBody, commentLength, commentStickerGroups, commentStickerPath } from './comment-stickers'

interface Message {
  id: string
  body: string
  parent: string | null
  root: string
  nick: string
  website?: string
  created: number
  owner: number
}
function publicWebsite(value: unknown) {
  if (typeof value !== 'string')
    return
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(value)?.[1]
  if (!authority || authority.includes('@') || /[\s\\]/.test(value))
    return
  try {
    const url = new URL(value)
    if (url.hostname && (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password)
      return url.href
  }
  catch {}
}
function isMessage(value: unknown): value is Message {
  const m = value as Partial<Message> | null | undefined
  return Boolean(m
    && typeof m.id === 'string' && /^[a-z0-9-]+$/i.test(m.id)
    && typeof m.root === 'string' && (m.parent === null || typeof m.parent === 'string')
    && typeof m.body === 'string' && typeof m.nick === 'string'
    && typeof m.created === 'number' && Number.isFinite(new Date(m.created).getTime())
    && typeof m.owner === 'number')
}
function mount(el: HTMLElement) {
  const thread = el.dataset.thread!
  const endpoint = `${el.dataset.api}/v1/threads/${thread}/comments`
  const lifecycle = new AbortController()
  const { signal } = lifecycle
  function deadline(ms: number) {
    const controller = new AbortController()
    const abort = () => controller.abort()
    const timer = window.setTimeout(abort, ms)
    if (signal.aborted)
      abort()
    else signal.addEventListener('abort', abort, { once: true })
    return {
      signal: controller.signal,
      dispose() {
        window.clearTimeout(timer)
        signal.removeEventListener('abort', abort)
      },
    }
  }
  const t = (zh: string, en: string) => (el.lang === 'en' ? en : zh)
  const get = <E extends HTMLElement>(q: string) => el.querySelector<E>(q)!
  const list = get('[data-list]')
  const retry = get<HTMLButtonElement>('[data-loading] button')
  const loading = get('[data-loading] span')
  const count = get('[data-count]')
  const listHead = get('.discussion-list-head')
  const order = get<HTMLSelectElement>('[data-order]')
  const dateFormat = new Intl.DateTimeFormat(el.lang, {
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23',
  })
  const preview = el.dataset.readonly === 'true'
  let snapshot: Message[] = []
  const confirmed = new Map<string, Message>()
  let replyParent: string | null = null
  let replyButton: HTMLButtonElement | undefined
  const top = get('[data-composer]')
  const replyComposer = top.cloneNode(true) as HTMLElement
  replyComposer.id = 'reply-composer'
  for (const node of replyComposer.querySelectorAll<HTMLElement>('[id], [aria-controls], [aria-describedby]')) {
    for (const attr of ['id', 'aria-controls', 'aria-describedby']) {
      const value = node.getAttribute(attr)
      if (value)
        node.setAttribute(attr, value.split(' ').map(id => `reply-${id}`).join(' '))
    }
  }
  replyComposer.querySelector('[type=submit]')!.textContent = t('发布回复', 'Post reply')
  bindComposer(top, false)
  let selectReply: ReturnType<typeof bindComposer> | undefined

  function bindComposer(composer: HTMLElement, inline: boolean) {
    const get = <E extends HTMLElement>(q: string) => composer.querySelector<E>(q)!
    let parent: string | null = null
    const form = get<HTMLFormElement>('form')
    const field = get<HTMLTextAreaElement>('textarea')
    const nick = get<HTMLInputElement>('[name=nick]')
    const website = get<HTMLInputElement>('[name=website]')
    const email = get<HTMLInputElement>('[name=email]')
    const length = get('[data-length]')
    const send = get<HTMLButtonElement>('[type=submit]')
    const banner = get('[data-target]')
    const stickerToggle = get<HTMLButtonElement>('[data-sticker-toggle]')
    const stickerPicker = get('[data-sticker-picker]')
    const feedback = get('[data-feedback]')
    let token = ''
    let receipt = ''
    const submitLabel = send.textContent
    let pending = false
    const awaitingList = t('已收到，列表暂未确认。草稿已保留，请刷新列表，勿重复发送。', 'Received, but not yet visible. Draft kept. Refresh the list without resending.')
    const draftKey = () => ['mc', thread, parent || 'main'].join('/')
    function checkLength() {
      const count = commentLength(field.value)
      length.textContent = `${count}/500`
      // The API also limits the serialized body, including full sticker markers, in UTF-16 units.
      let error = ''
      if (count > 500)
        error = t(`已超出 ${count - 500} 字，请缩短至 500 字以内。`, `Over the 500-character limit by ${count - 500}.`)
      else if (field.value.length > 2000)
        error = t('每张贴纸还需保存完整标记，原文已超过 2000 的长度上限，请减少贴纸。', 'Raw text exceeds 2,000 UTF-16 units. Remove some stickers.')
      field.setAttribute('aria-invalid', String(Boolean(error)))
      if (error)
        feedback.textContent = error
      return !error
    }
    function save(change = true) {
      if (change) {
        token = receipt = ''
        feedback.textContent = ''
      }
      if (!pending)
        send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
      checkLength()
      try {
        if (field.value || nick.value)
          sessionStorage.setItem(draftKey(), JSON.stringify({ body: field.value, nick: nick.value, token, receipt }))
        else sessionStorage.removeItem(draftKey())
      }
      catch {}
    }
    function restore() {
      nick.value = website.value = email.value = field.value = token = receipt = ''
      try {
        const data = JSON.parse(sessionStorage.getItem(draftKey()) || '{}')
        field.value = data.body || ''
        nick.value = data.nick || ''
        token = data.token || ''
        receipt = data.receipt || ''
      }
      catch {}
      save(false)
      if (receipt)
        feedback.textContent = awaitingList
    }
    const tabs = get('[role=tablist]')
    const grid = get('[role=tabpanel]')
    grid.id = `${stickerPicker.id}-grid`
    let pack = 0
    function showPack(index: number) {
      pack = index
      grid.scrollTop = 0
      const group = commentStickerGroups[index]
      grid.replaceChildren(...group.items.map((item) => {
        const label = t(item.zh, item.en)
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.sticker = item.id
        button.title = label
        const image = new Image(28, 28)
        image.loading = 'lazy'
        image.decoding = 'async'
        image.referrerPolicy = 'no-referrer'
        image.alt = label
        image.src = commentStickerPath(item.id)
        button.append(image)
        return button
      }))
      for (const [i, tab] of Array.from(tabs.children).entries()) {
        tab.setAttribute('aria-selected', String(i === index))
        ;(tab as HTMLElement).tabIndex = i === index ? 0 : -1
      }
      const active = tabs.children[index] as HTMLElement
      grid.setAttribute('aria-labelledby', active.id)
      active.focus()
    }
    function setStickers(open: boolean) {
      stickerPicker.hidden = !open
      stickerToggle.setAttribute('aria-expanded', String(open))
      if (!open)
        return
      if (!tabs.childElementCount) {
        for (const [index, group] of commentStickerGroups.entries()) {
          const tab = document.createElement('button')
          tab.type = 'button'
          tab.id = `${stickerPicker.id}-tab-${index}`
          tab.textContent = t(group.zh, group.en)
          tab.setAttribute('role', 'tab')
          tab.setAttribute('aria-controls', grid.id)
          tab.addEventListener('click', () => showPack(index), { signal })
          tabs.append(tab)
        }
        showPack(pack)
      }
      else {
        get('[aria-selected=true]').focus()
      }
    }
    tabs.addEventListener('keydown', (event) => {
      const size = commentStickerGroups.length
      const keys: Record<string, number> = {
        ArrowLeft: (pack + size - 1) % size,
        ArrowRight: (pack + 1) % size,
        Home: 0,
        End: size - 1,
      }
      if (Object.hasOwn(keys, event.key)) {
        event.preventDefault()
        showPack(keys[event.key])
      }
    }, { signal })
    stickerPicker.addEventListener('focusout', (event) => {
      if (event.relatedTarget instanceof Node && !stickerPicker.contains(event.relatedTarget) && event.relatedTarget !== stickerToggle)
        setStickers(false)
    }, { signal })
    function select(target?: { message: Message, slot: HTMLElement, button: HTMLButtonElement }) {
      if (pending)
        return
      setStickers(false)
      const previous = replyButton
      previous?.setAttribute('aria-expanded', 'false')
      replyButton = target?.button
      replyButton?.setAttribute('aria-expanded', 'true')
      parent = replyParent = target?.message.id ?? null
      if (target)
        target.slot.append(composer)
      else
        composer.remove()
      banner.hidden = !target
      get('[data-target] h3').textContent = target
        ? t('回复 ', 'Reply to ') + (target.message.nick || t('匿名', 'Anonymous'))
        : ''
      feedback.textContent = ''
      feedback.classList.remove('active')
      if (target) {
        restore()
        field.setAttribute('aria-label', get('[data-target] h3').textContent!)
        field.focus()
      }
      else if (!top.contains(document.activeElement)) {
        previous?.focus()
      }
    }
    if (!inline)
      restore()
    if (preview) {
      form.hidden = true
      get('[data-readonly-hint]').hidden = false
    }
    send.disabled = stickerToggle.disabled = preview
    stickerToggle.addEventListener('click', () => setStickers(stickerPicker.hidden), { signal })
    document.addEventListener('pointerdown', (event) => {
      if (!stickerPicker.hidden && event.target instanceof Node
        && !stickerPicker.contains(event.target) && !stickerToggle.contains(event.target)) {
        setStickers(false)
      }
    }, { signal })
    form.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !stickerPicker.hidden) {
        event.preventDefault()
        setStickers(false)
        stickerToggle.focus()
      }
    }, { signal })
    stickerPicker.addEventListener('click', (event) => {
      if (!(event.target instanceof Element))
        return
      const id = event.target.closest<HTMLButtonElement>('[data-sticker]')?.dataset.sticker
      if (!id || pending)
        return
      const marker = `[smoji:${id}]`
      const { selectionStart, selectionEnd } = field
      field.setRangeText(marker, selectionStart, selectionEnd, 'end')
      feedback.textContent = ''
      save()
      setStickers(false)
      field.focus()
    }, { signal })
    field.addEventListener(
      'keydown',
      (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.isComposing) {
          event.preventDefault()
          form.requestSubmit()
        }
      },
      { signal },
    )
    form.addEventListener('input', () => save(), { signal })
    get('[data-cancel]').addEventListener('click', () => select(), { signal })
    function published() {
      field.value = nick.value = website.value = email.value = ''
      save()
      if (inline) {
        pending = false
        select()
      }
      else {
        feedback.textContent = t('已发布。', 'Comment published.')
      }
    }
    async function reconcile() {
      await load(crypto.randomUUID())
      if (signal.aborted)
        return
      const row = snapshot.find(m => m.id === receipt && m.parent === parent)
      if (row) {
        confirmed.set(row.id, row)
        published()
      }
      else {
        feedback.textContent = awaitingList
      }
    }
    form.addEventListener(
      'submit',
      async (event) => {
        event.preventDefault()
        if (preview || pending)
          return
        if (!receipt && !checkLength()) {
          field.focus()
          return
        }
        if (!field.value.trim()) {
          feedback.textContent = t('请先写点内容。', 'Please enter a comment.')
          field.focus()
          return
        }
        const websiteValue = website.value.trim()
        const emailValue = email.value.trim()
        const invalidWebsite = t('请输入不含账号密码的 HTTP 或 HTTPS 网址。', 'Enter an HTTP or HTTPS website without credentials.')
        const invalidEmail = t('请输入有效的邮箱地址。', 'Enter a valid email address.')
        function invalid(input: HTMLInputElement, message: string) {
          feedback.textContent = message
          input.focus()
        }
        if (websiteValue && !publicWebsite(websiteValue)) {
          invalid(website, invalidWebsite)
          return
        }
        if (emailValue && email.validity.typeMismatch) {
          invalid(email, invalidEmail)
          return
        }
        setStickers(false)
        website.readOnly = email.readOnly = true
        pending = send.disabled = stickerToggle.disabled = field.readOnly = nick.readOnly = true
        send.textContent = receipt ? t('刷新中…', 'Refreshing…') : t('提交中…', 'Sending…')
        feedback.classList.add('active')
        feedback.textContent = ''
        const request = deadline(8000)
        try {
          if (receipt) {
            await reconcile()
            return
          }
          token ||= crypto.randomUUID()
          save(false)
          const payload = {
            parent,
            token,
            body: field.value,
            nick: nick.value,
            ...(websiteValue && { website: websiteValue }),
            ...(emailValue && { email: emailValue }),
            company: get<HTMLInputElement>('[name=company]').value,
          }
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            signal: request.signal,
          })
          if (signal.aborted)
            return
          if (res.status === 403) {
            feedback.textContent = t('暂未开放留言，草稿已保留。', 'Comments are closed. Your draft is saved.')
            return
          }
          if (res.status === 429) {
            feedback.textContent = t('留言太频繁，请稍后重试。', 'Please wait before posting again.')
            return
          }
          if (res.status === 409) {
            feedback.textContent = t('可能已提交，请勿重复发送。', 'This may already be submitted.')
            return
          }
          if (res.status === 400) {
            const detail = await res.json().catch(() => null)
            if (signal.aborted)
              return
            if (detail?.error === 'invalid_website') {
              invalid(website, invalidWebsite)
              return
            }
            if (detail?.error === 'invalid_email') {
              invalid(email, invalidEmail)
              return
            }
            feedback.textContent = t(
              '请检查昵称、链接数量和回复对象。',
              'Check the nickname, links and reply target.',
            )
            return
          }
          if (res.status !== 202)
            throw new Error('Comment request failed')
          const result = await res.json()
          if (result.status !== 'received')
            throw new Error('Comment request failed')
          if (signal.aborted)
            return
          const row = result.comment
          if (isMessage(row) && row.id === result.id && row.parent === payload.parent
            && row.root === (parent ? snapshot.find(m => m.id === parent)?.root : row.id)) {
            confirmed.set(row.id, row)
            render(withConfirmed(snapshot))
            published()
          }
          else {
            // A receipt is not public content. Read the public snapshot using a
            // fresh cache key, and only retry the GET for an acknowledged draft.
            receipt = typeof result.id === 'string' && result.id ? result.id : '?'
            save(false)
            await reconcile()
          }
        }
        catch {
          if (!signal.aborted) {
            feedback.textContent = t(
              '尚未确认送达，草稿已保留。请原样重试。',
              'Delivery unconfirmed. Draft kept. Retry without editing.',
            )
          }
        }
        finally {
          request.dispose()
          website.readOnly = email.readOnly = false
          pending = send.disabled = stickerToggle.disabled = field.readOnly = nick.readOnly = false
          send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
        }
      },
      { signal },
    )
    return select
  }

  // A sort only rearranges whole discussions; it never rebuilds a focused reply form.
  order.addEventListener('change', () => list.append(...[...list.children].reverse()), { signal })
  function render(messages: Message[]) {
    const byId = new Map(messages.map(m => [m.id, m]))
    if (
      messages.some(
        m =>
          !m
          || typeof m.body !== 'string'
          || typeof m.nick !== 'string'
          || !/^[a-z0-9-]+$/i.test(m.id)
          || !byId.has(m.root)
          || (m.parent && !byId.has(m.parent)),
      )
    ) {
      throw new Error('invalid snapshot')
    }
    const fragment = document.createDocumentFragment()
    let active: { slot: HTMLElement, button: HTMLButtonElement } | undefined
    function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
      const node = document.createElement(tag)
      node.textContent = text
      return node
    }
    const groups = new Map<string, Message[]>()
    for (const m of messages) {
      if (!groups.has(m.root))
        groups.set(m.root, [])
      if (m.parent)
        groups.get(m.root)!.push(m)
    }
    const roots = messages.filter(m => !m.parent)
    if (order.value === 'newest')
      roots.reverse()
    for (const root of roots) {
      const discussion = element('div')
      discussion.className = 'comment-thread'
      for (const m of [root, ...groups.get(root.id)!]) {
        const article = element('article')
        article.className = m.parent ? 'comment reply' : 'comment'
        article.id = `comment-${m.id}`
        const author = element('div')
        author.className = 'byline'
        const name = element('strong', m.nick || t('匿名', 'Anonymous'))
        const profile = publicWebsite(m.website)
        if (profile) {
          const site = element('a')
          site.href = profile
          site.target = '_blank'
          site.rel = 'ugc nofollow noopener noreferrer'
          site.className = 'comment-author-link'
          site.append(name)
          author.append(site)
        }
        else {
          author.append(name)
        }
        if (m.owner === 1)
          author.append(element('em', t('博主', 'Author')))
        const date = new Date(m.created)
        const time = element('time', dateFormat.format(date))
        time.dateTime = date.toISOString()
        const link = element('a')
        link.href = `#${article.id}`
        link.append(time)
        link.title = t('评论链接', 'Permalink')
        const reply = element('button', t('回复', 'Reply'))
        reply.type = 'button'
        reply.setAttribute('aria-controls', replyComposer.id)
        reply.setAttribute('aria-expanded', 'false')
        const slot = element('div')
        slot.className = 'inline-composer'
        if (m.id === replyParent)
          active = { slot, button: reply }
        reply.addEventListener('click', () => {
          selectReply ??= bindComposer(replyComposer, true)
          selectReply(replyParent === m.id ? undefined : { message: m, slot, button: reply })
        }, { signal })
        author.append(link)
        if (!preview)
          author.append(reply)
        const body = element('p')
        if (m.parent) {
          const ref = element('a', `@${byId.get(m.parent)?.nick || t('匿名', 'Anonymous')}`)
          ref.href = `#comment-${m.parent}`
          body.append(ref)
        }
        appendCommentBody(body, m.body, el.lang === 'en')
        article.append(author, body)
        if (!preview)
          article.append(slot)
        discussion.append(article)
      }
      fragment.append(discussion)
    }
    if (active) {
      const focus = document.activeElement
      active.button.setAttribute('aria-expanded', 'true')
      replyButton = active.button
      active.slot.append(replyComposer)
      list.replaceChildren(fragment)
      if (focus instanceof HTMLElement && replyComposer.contains(focus))
        focus.focus({ preventScroll: true })
    }
    else if (!replyParent) {
      list.replaceChildren(fragment)
    }
    else {
      // A stale list must not detach an active reply editor.
      return
    }
    snapshot = messages
    listHead.hidden = false
    order.hidden = roots.length < 2
    count.textContent = t(`${messages.length} 条评论`, `${messages.length} ${messages.length === 1 ? 'comment' : 'comments'}`)
    loading.textContent = messages.length ? '' : t('还没有评论，来写第一条吧。', 'Be the first to comment.')
  }
  function withConfirmed(messages: Message[]) {
    const next = new Map(messages.map(m => [m.id, m]))
    for (const m of confirmed.values()) {
      next.set(m.id, m)
    }
    return [...next.values()].sort((a, b) => a.created - b.created)
  }
  let lastRead = 0
  let lastVersion = -1
  let appliedRead = 0
  async function load(after?: string) {
    const read = ++lastRead
    retry.hidden = true
    loading.textContent = t('加载评论中…', 'Loading comments…')
    const request = deadline(12_000)
    try {
      const response = await fetch(`${endpoint}.json${after ? `?after=${encodeURIComponent(after)}` : ''}`, {
        cache: 'no-store',
        signal: request.signal,
      })
      if (!response.ok)
        throw new Error('Comment request failed')
      const data = await response.json()
      if (data.thread !== thread || !Array.isArray(data.comments) || !data.comments.every(isMessage))
        throw new Error('Comment request failed')
      if (signal.aborted || read < appliedRead)
        return
      if (Number.isInteger(data.version) && data.version < lastVersion)
        throw new Error('Stale comments')
      render(withConfirmed(data.comments))
      appliedRead = read
      if (Number.isInteger(data.version))
        lastVersion = data.version
      if (!after && location.hash.startsWith('#comment-'))
        document.getElementById(location.hash.slice(1))?.scrollIntoView()
    }
    catch {
      if (signal.aborted || read < lastRead)
        return
      loading.textContent = after && snapshot.length ? '' : t('暂时无法读取评论。', 'Comments unavailable.')
      retry.hidden = Boolean(after && snapshot.length)
    }
    finally {
      request.dispose()
    }
  }
  retry.addEventListener('click', () => load(), { signal })
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some(e => e.isIntersecting) || signal.aborted)
        return
      observer.disconnect()
      void load()
    },
    { rootMargin: '400px 0px' },
  )
  if (location.hash.startsWith('#comment-'))
    void load()
  else observer.observe(el)
  return () => {
    observer.disconnect()
    lifecycle.abort()
  }
}
let mounted: HTMLElement | null = null
let dispose: (() => void) | undefined
function init() {
  const el = document.querySelector<HTMLElement>('.mc[data-thread]')
  if (el === mounted)
    return
  dispose?.()
  mounted = el
  dispose = el ? mount(el) : undefined
}
document.addEventListener('astro:page-load', init)
document.addEventListener('astro:before-swap', () => {
  dispose?.()
  dispose = undefined
  mounted = null
})
init()
export {}
