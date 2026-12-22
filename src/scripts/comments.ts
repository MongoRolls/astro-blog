import type { Message } from './comment-model'
import { isCommentId, isMessage, readSnapshot, validateMessages } from './comment-model'
import { appendCommentBody, commentLength, commentStickerGroups, commentStickerPath } from './comment-stickers'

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
export function mountComments(el: HTMLElement) {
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
  let threadAvailable = false
  const topContainer = get('[data-top-composer]')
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
  const mainComposer = bindComposer(top, false)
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
    let needsEmail = false
    const clearReceipt = get<HTMLButtonElement>('[data-clear-receipt]')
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
    function syncFields() {
      const locked = pending || Boolean(receipt)
      field.readOnly = nick.readOnly = website.readOnly = email.readOnly = locked
      stickerToggle.disabled = locked || preview
      send.disabled = pending || preview || !threadAvailable
      clearReceipt.hidden = !receipt || pending
    }
    function save(change = true) {
      if (change) {
        token = receipt = ''
        needsEmail = Boolean(email.value.trim())
        feedback.textContent = ''
      }
      if (!pending)
        send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
      checkLength()
      try {
        if (field.value || nick.value)
          sessionStorage.setItem(draftKey(), JSON.stringify({ body: field.value, nick: nick.value, website: website.value, token, receipt, needsEmail }))
        else sessionStorage.removeItem(draftKey())
      }
      catch {}
      syncFields()
    }
    function restore() {
      nick.value = website.value = email.value = field.value = token = receipt = ''
      needsEmail = false
      try {
        const data = JSON.parse(sessionStorage.getItem(draftKey()) || '{}')
        field.value = typeof data.body === 'string' ? data.body : ''
        nick.value = typeof data.nick === 'string' ? data.nick : ''
        website.value = typeof data.website === 'string' ? data.website : ''
        token = typeof data.token === 'string' ? data.token : ''
        receipt = typeof data.receipt === 'string' ? data.receipt : ''
        needsEmail = data.needsEmail === true
      }
      catch {}
      save(false)
      if (receipt)
        feedback.textContent = awaitingList
      else if (needsEmail)
        feedback.textContent = t('请重新填写邮箱，邮箱不会存入草稿。', 'Re-enter your email; it is not stored in drafts.')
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
    syncFields()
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
      if (!id || pending || receipt)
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
    form.addEventListener('input', (event) => {
      if (pending || receipt)
        return
      if (event.target === email && needsEmail && token && email.value.trim()) {
        // Re-enter private email for an unchanged, previously sent request.
        save(false)
      }
      else {
        save()
      }
    }, { signal })
    clearReceipt.addEventListener('click', () => {
      if (pending || !receipt)
        return
      published(false)
    }, { signal })
    get('[data-cancel]').addEventListener('click', () => select(), { signal })
    function published(visible = true) {
      field.value = nick.value = website.value = email.value = ''
      save()
      if (inline) {
        pending = false
        select()
      }
      else {
        feedback.textContent = visible ? t('已发布。', 'Comment published.') : ''
      }
    }
    async function reconcile() {
      await load(crypto.randomUUID())
      if (signal.aborted)
        return
      const row = snapshot.find(m => m.id === receipt && m.parent === parent)
      if (row) {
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
        if (preview || pending || !threadAvailable)
          return
        if (receipt) {
          pending = true
          syncFields()
          send.textContent = t('刷新中…', 'Refreshing…')
          try {
            await reconcile()
          }
          finally {
            pending = false
            send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
            syncFields()
            if (inline && parent && !snapshot.some(m => m.id === parent))
              select()
          }
          return
        }
        if (!checkLength()) {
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
        if (needsEmail && !emailValue) {
          feedback.textContent = t('请重新填写此前使用的邮箱。', 'Re-enter the email used before.')
          email.focus()
          return
        }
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
        pending = true
        syncFields()
        send.textContent = t('提交中…', 'Sending…')
        feedback.classList.add('active')
        feedback.textContent = ''
        const request = deadline(8000)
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
          receipt = isCommentId(result.id) ? result.id : '?'
          save(false)
          if (isMessage(row) && row.id === result.id && row.parent === payload.parent
            && row.root === (parent ? snapshot.find(m => m.id === parent)?.root : row.id)) {
            const rows = validateMessages([...snapshot.filter(m => m.id !== row.id), row])
            render(rows)
            published()
            void load(crypto.randomUUID())
          }
          else {
            // A receipt is not public content. Read the public snapshot using a
            // fresh cache key, and only retry the GET for an acknowledged draft.
            await reconcile()
          }
        }
        catch {
          if (!signal.aborted) {
            feedback.textContent = receipt
              ? awaitingList
              : t(
                  '尚未确认送达，草稿已保留。请原样重试。',
                  'Delivery unconfirmed. Draft kept. Retry without editing.',
                )
          }
        }
        finally {
          request.dispose()
          pending = false
          syncFields()
          send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
          if (inline && parent && !snapshot.some(m => m.id === parent))
            select()
        }
      },
      { signal },
    )
    return { select, syncFields }
  }

  // A sort only rearranges whole discussions; it never rebuilds a focused reply form.
  order.addEventListener('change', () => list.append(...[...list.children].reverse()), { signal })
  list.addEventListener('click', (event) => {
    if (!(event.target instanceof Element))
      return
    const button = event.target.closest<HTMLButtonElement>('[data-reply-id]')
    if (!button || !list.contains(button) || !threadAvailable)
      return
    const message = snapshot.find(m => m.id === button.dataset.replyId)
    const slot = button.closest('article')?.querySelector<HTMLElement>('.inline-composer')
    if (!message || !slot)
      return
    selectReply ??= bindComposer(replyComposer, true)
    selectReply.select(replyParent === message.id ? undefined : { message, slot, button })
  }, { signal })
  function render(messages: Message[]) {
    const byId = new Map(messages.map(m => [m.id, m]))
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
        reply.dataset.replyId = m.id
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
    else {
      if (replyParent)
        selectReply?.select()
      list.replaceChildren(fragment)
    }
    snapshot = messages
    listHead.hidden = false
    order.hidden = roots.length < 2
    count.textContent = t(`${messages.length} 条评论`, `${messages.length} ${messages.length === 1 ? 'comment' : 'comments'}`)
    loading.textContent = messages.length || preview ? '' : t('还没有评论，来写第一条吧。', 'Be the first to comment.')
  }
  let lastVersion = -1
  let currentRead: AbortController | undefined
  let readId = 0
  function availability(available: boolean) {
    threadAvailable = available
    topContainer.hidden = !available
    mainComposer.syncFields()
    selectReply?.syncFields()
  }
  async function load(after?: string) {
    currentRead?.abort()
    const controller = new AbortController()
    currentRead = controller
    const id = ++readId
    retry.hidden = true
    loading.textContent = t('加载评论中…', 'Loading comments…')
    const request = deadline(12_000)
    const abort = () => controller.abort()
    request.signal.addEventListener('abort', abort, { once: true })
    if (request.signal.aborted)
      abort()
    try {
      const response = await fetch(`${endpoint}.json${after ? `?after=${encodeURIComponent(after)}` : ''}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (id !== readId || signal.aborted)
        return
      if (response.status === 404) {
        availability(false)
        selectReply?.select()
        snapshot = []
        list.replaceChildren()
        listHead.hidden = true
        loading.textContent = t('此文章尚未开放评论。', 'Comments are not yet enabled.')
        retry.hidden = false
        return
      }
      if (!response.ok)
        throw new Error('Comment request failed')
      const data = readSnapshot(await response.json(), thread, lastVersion)
      if (signal.aborted || id !== readId)
        return
      availability(true)
      render(data.comments)
      lastVersion = data.version
      if (!after && location.hash.startsWith('#comment-'))
        document.getElementById(location.hash.slice(1))?.scrollIntoView()
    }
    catch {
      if (signal.aborted || id !== readId)
        return
      loading.textContent = t('暂时无法读取评论。', 'Comments unavailable.')
      retry.hidden = false
    }
    finally {
      request.dispose()
      request.signal.removeEventListener('abort', abort)
    }
  }
  retry.addEventListener('click', () => load(crypto.randomUUID()), { signal })
  void load()
  return () => lifecycle.abort()
}
