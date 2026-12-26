import type { Message } from './comment-model'
import { commentDrafts } from './comment-drafts'
import { bindCommentEditor } from './comment-editor'
import { hasTooManyLinks, isCommentId, isMessage, publicWebsite, readSnapshot, reservedNickname, sameComments, withPublishedComment } from './comment-model'
import { appendCommentBody, commentLength } from './comment-stickers'

export function mountComments(el: HTMLElement) {
  const thread = el.dataset.thread!
  const drafts = commentDrafts(thread)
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
  let threadAvailable = false
  const list = get('[data-list]')
  const missing = get('[data-missing-comment]')
  function followPermalink() {
    const target = location.hash.startsWith('#comment-') ? location.hash.slice(1) : ''
    missing.hidden = true
    if (!target)
      return
    const article = document.getElementById(target)
    if (article && list.contains(article)) {
      // Browsers may resolve the fragment before the async list exists.
      article.scrollIntoView({ behavior: 'instant' })
    }
    else if (!article) {
      missing.hidden = !threadAvailable
      el.scrollIntoView({ behavior: 'instant' })
    }
  }
  window.addEventListener('hashchange', () => {
    list.querySelector('[data-permalink]')?.removeAttribute('data-permalink')
    missing.hidden = true
    if (threadAvailable && !document.getElementById(location.hash.slice(1)))
      followPermalink()
  }, { signal })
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
  let snapshot = { version: -1, comments: [] as Message[] }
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
    const editor = bindCommentEditor(form, t, signal)
    const feedback = get('[data-feedback]')
    let token = ''
    let receipt = ''
    let needsEmail = false
    const cancel = get<HTMLButtonElement>('[data-cancel]')
    const clearReceipt = get<HTMLButtonElement>('[data-clear-receipt]')
    const submitLabel = send.textContent
    let pending = false
    const awaitingList = t('已收到，列表暂未确认。草稿已保留，请刷新列表，勿重复发送。', 'Received, but not yet visible. Draft kept. Refresh the list without resending.')
    function clearInvalid() {
      for (const input of [nick, website, email, field])
        input.removeAttribute('aria-invalid')
    }
    function invalid(input: HTMLInputElement | HTMLTextAreaElement, message: string) {
      if (input === field)
        editor.reset()
      input.setAttribute('aria-invalid', 'true')
      feedback.textContent = message
      input.focus()
    }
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
      editor.sync()
      send.disabled = pending || preview || !threadAvailable
      cancel.disabled = pending
      clearReceipt.hidden = !receipt || pending
    }
    function save(change = true) {
      if (change) {
        clearInvalid()
        token = receipt = ''
        needsEmail = Boolean(email.value.trim())
        feedback.textContent = ''
      }
      if (!pending)
        send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
      checkLength()
      drafts.write(parent, { body: field.value, nick: nick.value, website: website.value, token, receipt, needsEmail })
      syncFields()
    }
    function finishRequest() {
      pending = false
      syncFields()
      send.textContent = receipt ? t('刷新列表', 'Refresh comments') : submitLabel
      if (inline && parent && !snapshot.comments.some(m => m.id === parent))
        select()
    }
    function confirmed() {
      return receipt && snapshot.comments.some(m => m.id === receipt && m.parent === parent)
    }
    function restore() {
      clearInvalid()
      const draft = drafts.read(parent)
      field.value = draft.body
      nick.value = draft.nick
      website.value = draft.website
      email.value = ''
      token = draft.token
      receipt = draft.receipt
      needsEmail = draft.needsEmail
      if (confirmed()) {
        clearDraft()
        return
      }
      save(false)
      if (receipt) {
        feedback.textContent = awaitingList
      }
      else if (needsEmail) {
        feedback.textContent = token
          ? t('如需原样重试，请重新填写上次的邮箱。', 'Re-enter your previous email to retry.')
          : t('邮箱未保存在草稿中，可重新填写。', 'Email is not saved in drafts. You can enter it again.')
      }
    }
    function select(target?: { message: Message, slot: HTMLElement, button: HTMLButtonElement }) {
      if (pending)
        return
      editor.reset()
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
      if (target) {
        restore()
        field.setAttribute('aria-label', get('[data-target] h3').textContent!)
        field.focus()
      }
      else if (previous?.isConnected && (document.activeElement === document.body || document.activeElement === previous)) {
        previous.focus({ preventScroll: true })
      }
    }
    if (!inline && !preview)
      restore()
    syncFields()
    form.addEventListener('keydown', (event) => {
      if (inline && event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) {
        event.preventDefault()
        select()
      }
    }, { signal })
    form.addEventListener('input', (event) => {
      if (pending || receipt)
        return
      if (event.target === email && needsEmail && token) {
        clearInvalid()
        // Re-enter private email for an unchanged, previously sent request.
        feedback.textContent = ''
        save(false)
      }
      else {
        save()
      }
    }, { signal })
    clearReceipt.addEventListener('click', () => {
      if (pending || !receipt)
        return
      clearDraft()
      if (inline)
        select()
      else
        field.focus()
    }, { signal })
    cancel.addEventListener('click', () => select(), { signal })
    function clearDraft() {
      editor.reset()
      field.value = nick.value = website.value = email.value = ''
      save()
    }
    function published() {
      const id = receipt
      const focusResult = pending && (composer.contains(document.activeElement) || document.activeElement === document.body)
      clearDraft()
      if (inline) {
        pending = false
        select()
        if (focusResult) {
          const article = document.getElementById(`comment-${id}`)
          article?.focus({ preventScroll: true })
          article?.scrollIntoView({ block: 'nearest' })
        }
      }
      else {
        const view = document.createElement('a')
        view.href = `#comment-${id}`
        view.textContent = t('查看评论', 'View comment')
        feedback.append(t('已发布。', 'Published. '), view)
        if (focusResult)
          view.focus({ preventScroll: true })
      }
    }
    async function reconcile() {
      await load(true)
      if (signal.aborted)
        return
      if (confirmed()) {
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
            finishRequest()
          }
          return
        }
        if (!checkLength()) {
          editor.reset()
          field.focus()
          return
        }
        if (!field.value.trim()) {
          invalid(field, t('请先写点内容。', 'Please enter a comment.'))
          return
        }
        if (hasTooManyLinks(field.value)) {
          invalid(field, t('每条评论最多可包含 3 个链接。', 'Use at most 3 links per comment.'))
          return
        }
        if (reservedNickname(nick.value)) {
          invalid(nick, t('这个昵称由站点保留，请换个昵称或留空。', 'This name is reserved. Choose another or leave it blank.'))
          return
        }
        const websiteValue = website.value.trim()
        const emailValue = email.value.trim()
        if (token && needsEmail && !emailValue) {
          invalid(email, t('请重新填写此前使用的邮箱。', 'Re-enter the email used before.'))
          return
        }
        const invalidWebsite = t('请输入不含账号密码的 HTTP 或 HTTPS 网址。', 'Enter an HTTP or HTTPS website without credentials.')
        const invalidEmail = t('请输入有效的邮箱地址。', 'Enter a valid email address.')
        if (websiteValue && !publicWebsite(websiteValue)) {
          invalid(website, invalidWebsite)
          return
        }
        if (emailValue && email.validity.typeMismatch) {
          invalid(email, invalidEmail)
          return
        }
        editor.closePicker()
        pending = true
        syncFields()
        send.textContent = t('提交中…', 'Sending…')
        feedback.textContent = ''
        const request = deadline(8000)
        try {
          token ||= crypto.randomUUID()
          needsEmail = Boolean(emailValue)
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
          if (res.status === 413) {
            feedback.textContent = t('提交内容过长，请缩短正文或网址。', 'Shorten the comment or website address.')
            return
          }
          if (res.status === 400 || res.status === 409) {
            const detail = await res.json().catch(() => null)
            if (signal.aborted)
              return
            if (res.status === 409) {
              feedback.textContent = detail?.error === 'duplicate'
                ? t('刚刚已收到相同的留言，无需重复发送。', 'We just received the same comment. No need to resend.')
                : t('上次提交的内容与这次不同，请先检查评论列表。', 'This differs from the previous submission. Check the comments before retrying.')
              return
            }
            if (detail?.error === 'invalid_parent') {
              feedback.textContent = t('原评论已不可回复。请先复制草稿，再选择其他评论。', 'This comment no longer accepts replies. Copy your draft before choosing another comment.')
              return
            }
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
          email.value = ''
          needsEmail = false
          save(false)
          if (isMessage(row) && row.id === result.id && row.parent === payload.parent
            && row.root === (parent ? snapshot.comments.find(m => m.id === parent)?.root : row.id)) {
            render(withPublishedComment(snapshot, row))
            published()
            void load(true)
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
          finishRequest()
        }
      },
      { signal },
    )
    function confirmDraft() {
      const view = feedback.querySelector('a')
      if (view && !document.getElementById(view.hash.slice(1)))
        feedback.textContent = ''
      if (!pending && (!inline || parent) && confirmed())
        published()
    }
    return { select, syncFields, confirmDraft }
  }

  // A sort only rearranges whole discussions; it never rebuilds a focused reply form.
  order.addEventListener('change', () => list.append(...[...list.children].reverse()), { signal })
  list.addEventListener('click', (event) => {
    if (!(event.target instanceof Element))
      return
    const button = event.target.closest<HTMLButtonElement>('[data-reply-id]')
    if (!button || !list.contains(button) || !threadAvailable)
      return
    const message = snapshot.comments.find(m => m.id === button.dataset.replyId)
    const slot = button.closest('article')?.querySelector<HTMLElement>('.inline-composer')
    if (!message || !slot)
      return
    selectReply ??= bindComposer(replyComposer, true)
    selectReply.select(replyParent === message.id ? undefined : { message, slot, button })
  }, { signal })
  function render(data: typeof snapshot) {
    const messages = data.comments
    loading.textContent = messages.length || preview ? '' : t('还没有评论，来写第一条吧。', 'Be the first to comment.')
    // A background confirmation normally has exactly the rows we just rendered.
    // Keep the existing controls, focus and loaded sticker images in that case.
    if (!listHead.hidden && sameComments(snapshot.comments, messages)) {
      snapshot = data
      return
    }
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
        article.tabIndex = -1
        if (location.hash === `#${article.id}`)
          article.dataset.permalink = ''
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
        reply.setAttribute('aria-expanded', 'false')
        reply.setAttribute('aria-label', t('回复 ', 'Reply to ') + name.textContent)
        const slot = element('div')
        slot.id = `reply-slot-${m.id}`
        reply.setAttribute('aria-controls', slot.id)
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
    snapshot = data
    listHead.hidden = false
    order.hidden = roots.length < 2
    count.textContent = t(`${messages.length} 条评论`, `${messages.length} ${messages.length === 1 ? 'comment' : 'comments'}`)
  }
  let currentRead: AbortController | undefined
  let readId = 0
  function availability(available: boolean) {
    threadAvailable = available
    topContainer.hidden = !available
    mainComposer.syncFields()
    selectReply?.syncFields()
  }
  async function load(refresh = false) {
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
      // The read-only dev proxy accepts only the exact snapshot path.
      const query = refresh && !preview ? `?after=${Date.now()}` : ''
      const response = await fetch(`${endpoint}.json${query}`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (id !== readId || signal.aborted)
        return
      if (response.status === 404) {
        availability(false)
        selectReply?.select()
        snapshot.comments = []
        list.replaceChildren()
        listHead.hidden = true
        loading.textContent = t('此文章尚未开放评论。', 'Comments are not yet enabled.')
        followPermalink()
        retry.hidden = false
        return
      }
      if (!response.ok)
        throw new Error('Comment request failed')
      const data = readSnapshot(await response.json(), thread, snapshot.version)
      if (signal.aborted || id !== readId)
        return
      const firstRead = !threadAvailable
      availability(true)
      render(data)
      mainComposer.confirmDraft()
      selectReply?.confirmDraft()
      if (firstRead)
        followPermalink()
    }
    catch {
      if (signal.aborted || id !== readId)
        return
      const hasDraft = !preview && Boolean(top.querySelector('textarea')?.value)
      if (!threadAvailable && hasDraft)
        topContainer.hidden = false
      loading.textContent = threadAvailable
        ? t('暂时无法刷新，已保留当前评论。', 'Could not refresh. Showing the previous comments.')
        : hasDraft
          ? t('暂时无法读取评论。可以继续编辑草稿，重新加载后再发布。', 'Comments unavailable. Keep editing and retry before posting.')
          : t('暂时无法读取评论。', 'Comments unavailable.')
      retry.hidden = false
      if (!threadAvailable)
        followPermalink()
    }
    finally {
      request.dispose()
      request.signal.removeEventListener('abort', abort)
    }
  }
  retry.addEventListener('click', () => load(true), { signal })
  void load()
  return () => lifecycle.abort()
}
