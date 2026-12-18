import { appendCommentBody } from './comment-stickers'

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
  const t = (zh: string, en: string) => (el.lang === 'en' ? en : zh)
  const get = <E extends HTMLElement>(q: string) => el.querySelector<E>(q)!
  const top = get('[data-top-composer]')
  const composer = get('[data-composer]')
  const form = get<HTMLFormElement>('form')
  const field = get<HTMLTextAreaElement>('textarea')
  const nick = get<HTMLInputElement>('[name=nick]')
  const website = get<HTMLInputElement>('[name=website]')
  const email = get<HTMLInputElement>('[name=email]')
  const identity = get<HTMLFieldSetElement>('#comment-identity-fields')
  const identityToggle = get<HTMLButtonElement>('[data-identity-toggle]')
  const length = get('[data-length]')
  const send = get<HTMLButtonElement>('[type=submit]')
  const banner = get('[data-target]')
  const newTitle = form.querySelectorAll<HTMLElement>('[data-new-title]')
  const stickerToggle = get<HTMLButtonElement>('[data-sticker-toggle]')
  const stickerPicker = get('[data-sticker-picker]')
  const feedback = get('[data-feedback]')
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
  let parent: string | null = null
  let replyButton: HTMLButtonElement | undefined
  let token = ''
  let pending = false
  let snapshot: Message[] = []
  const confirmed = new Map<string, Message>()
  const draftKey = () => ['mc', thread, parent || 'main'].join('/')
  function save(change = true) {
    if (change)
      token = ''
    length.hidden = field.value.length < field.maxLength - 200
    length.textContent = `${field.value.length} / ${field.maxLength}`
    try {
      if (field.value || nick.value)
        sessionStorage.setItem(draftKey(), JSON.stringify({ body: field.value, nick: nick.value, token }))
      else sessionStorage.removeItem(draftKey())
    }
    catch {}
  }
  function showIdentity(open: boolean) {
    identity.hidden = !open
    identityToggle.setAttribute('aria-expanded', String(open))
  }
  identityToggle.addEventListener('click', () => {
    showIdentity(identity.hidden)
    if (!identity.hidden)
      nick.focus()
  }, { signal })
  identity.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault()
      showIdentity(false)
      identityToggle.focus()
    }
  }, { signal })
  function restore() {
    nick.value = website.value = email.value = field.value = token = ''
    try {
      const data = JSON.parse(sessionStorage.getItem(draftKey()) || '{}')
      field.value = data.body || ''
      nick.value = data.nick || ''
      token = data.token || ''
    }
    catch {}
    showIdentity(Boolean(nick.value))
    save(false)
  }
  function setStickers(open: boolean) {
    stickerPicker.hidden = !open
    stickerToggle.setAttribute('aria-expanded', String(open))
    if (open)
      stickerPicker.querySelector('button')?.focus()
  }
  function select(target?: { message: Message, slot: HTMLElement, button: HTMLButtonElement }) {
    if (pending)
      return
    setStickers(false)
    const previous = replyButton
    previous?.setAttribute('aria-expanded', 'false')
    replyButton = target?.button
    replyButton?.setAttribute('aria-expanded', 'true')
    parent = target?.message.id ?? null
    const destination = target?.slot ?? top
    destination.append(composer)
    banner.hidden = !target
    newTitle.forEach(node => node.hidden = Boolean(target))
    get('[data-target] h3').textContent = target
      ? t('回复 ', 'Reply to ') + (target.message.nick || t('匿名', 'Anonymous'))
      : ''
    feedback.textContent = ''
    feedback.classList.remove('active')
    restore()
    if (target)
      field.focus()
    else previous?.focus()
  }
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
    const { selectionStart, selectionEnd, maxLength } = field
    if (field.value.length - (selectionEnd - selectionStart) + marker.length > maxLength) {
      feedback.textContent = t('字数已满，无法插入贴纸。', 'Character limit reached; sticker not inserted.')
      return
    }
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
        reply.setAttribute('aria-controls', composer.id)
        reply.setAttribute('aria-expanded', 'false')
        const slot = element('div')
        slot.className = 'inline-composer'
        if (m.id === parent)
          active = { slot, button: reply }
        reply.addEventListener('click', () => select(parent === m.id ? undefined : { message: m, slot, button: reply }), { signal })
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
      active.slot.append(composer)
      list.replaceChildren(fragment)
      if (focus instanceof HTMLElement && composer.contains(focus))
        focus.focus({ preventScroll: true })
    }
    else if (!parent) {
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
      if (!next.has(m.id))
        next.set(m.id, m)
    }
    return [...next.values()].sort((a, b) => a.created - b.created)
  }
  async function load() {
    retry.hidden = true
    loading.textContent = t('加载评论中…', 'Loading comments…')
    try {
      const response = await fetch(`${endpoint}.json`, {
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      })
      if (!response.ok)
        throw new Error('Comment request failed')
      const data = await response.json()
      if (data.thread !== thread || !Array.isArray(data.comments) || !data.comments.every(isMessage))
        throw new Error('Comment request failed')
      if (!signal.aborted) {
        render(withConfirmed(data.comments))
        if (location.hash.startsWith('#comment-'))
          document.getElementById(location.hash.slice(1))?.scrollIntoView()
      }
    }
    catch {
      if (signal.aborted)
        return
      loading.textContent = t('暂时无法读取评论。', 'Comments unavailable.')
      retry.hidden = false
    }
  }
  retry.addEventListener('click', load, { signal })
  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault()
      if (preview || pending)
        return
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
        showIdentity(true)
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
      const done = send.textContent
      send.textContent = t('提交中…', 'Sending…')
      feedback.classList.add('active')
      feedback.textContent = ''
      try {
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
          signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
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
        let published = false
        // The server provides this public row only after committing it. Missing rows
        // are legacy acknowledgments, not permission to render the submitted draft.
        const row = result.comment
        if (isMessage(row) && row.id === result.id && row.parent === payload.parent) {
          confirmed.set(row.id, row)
          render(withConfirmed(snapshot))
          published = true
        }
        field.value = nick.value = website.value = email.value = ''
        showIdentity(false)
        save()
        feedback.textContent = published ? t('已发布。', 'Comment published.') : t('已收到。', 'Comment received.')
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
        website.readOnly = email.readOnly = false
        pending = send.disabled = stickerToggle.disabled = field.readOnly = nick.readOnly = false
        send.textContent = done
      }
    },
    { signal },
  )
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
