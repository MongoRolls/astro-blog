import { createDevDraft } from './dev-draft'

interface SavedDraft {
  content: string
  revision: string
  needsReview: boolean
}

function isSavedDraft(value: unknown): value is SavedDraft {
  return typeof value === 'object' && value !== null
    && 'content' in value && typeof value.content === 'string'
    && 'revision' in value && typeof value.revision === 'string'
    && 'needsReview' in value && typeof value.needsReview === 'boolean'
}

class DevSourceEditor extends HTMLElement {
  private events?: AbortController

  connectedCallback() {
    this.events = new AbortController()
    const { signal } = this.events
    const dialog = this.querySelector('dialog')!
    const open = this.querySelector<HTMLButtonElement>('[data-dev-source-open]')!
    const triggerLabel = open.querySelector('[data-trigger-label]')!
    const defaultTrigger = triggerLabel.textContent!
    const defaultAriaLabel = open.getAttribute('aria-label')!
    const path = open.dataset.devSourceOpen!
    const storage = createDevDraft(`source-draft:${path}`)
    const area = dialog.querySelector('textarea')!
    const save = dialog.querySelector<HTMLButtonElement>('#dev-source-save')!
    const dirty = dialog.querySelector<HTMLElement>('#dev-source-dirty')!
    const stats = dialog.querySelector<HTMLElement>('#dev-source-stats')!
    const feedback = dialog.querySelector<HTMLElement>('#dev-source-feedback')!
    const conflict = dialog.querySelector('details')!
    const disk = conflict.querySelector('code')!
    const labels = dialog.dataset
    let session: AbortController | undefined
    let baseText = ''
    let revision = ''
    let lineEnding = '\n'
    let saving = false

    function hasChanges() {
      return Boolean(revision) && area.value !== baseText
    }

    function update() {
      dirty.hidden = !hasChanges()
      save.disabled = saving || !hasChanges()
      const text = area.value
      const lines = text ? text.split('\n').length : 0
      stats.textContent = labels.locale === 'en'
        ? `${lines} lines · ${text.length} chars`
        : `${lines} 行 · ${text.length} 字符`
    }

    function message(text = '', state = '') {
      feedback.textContent = text
      feedback.dataset.state = state
    }

    function clearDraft() {
      storage.clear()
      triggerLabel.textContent = defaultTrigger
      open.setAttribute('aria-label', defaultAriaLabel)
    }

    // Astro 开发服务在内容文件改变时可能整页重载。只在离页时保留本标签页的草稿。
    function preserveDraft() {
      if (!dialog.open || (!saving && !hasChanges()))
        return true
      const draft: SavedDraft = { content: area.value, revision, needsReview: !conflict.hidden }
      return storage.write(draft)
    }

    function setBase(content: string, nextRevision: string) {
      baseText = content.replace(/\r\n?/g, '\n')
      lineEnding = content.includes('\r\n') && !content.replaceAll('\r\n', '').includes('\n') ? '\r\n' : '\n'
      revision = nextRevision
    }

    function showConflict() {
      disk.textContent = baseText
      conflict.hidden = false
      message(labels.conflictLabel, 'error')
    }

    async function openEditor() {
      if (dialog.open)
        return
      session = new AbortController()
      const request = session.signal
      revision = ''
      area.value = ''
      area.disabled = true
      area.readOnly = false
      saving = false
      conflict.hidden = true
      conflict.open = false
      update()
      message(labels.loadingLabel)
      dialog.showModal()
      const saved = storage.read()
      const draft = isSavedDraft(saved) ? saved : undefined
      try {
        const response = await fetch(`/__dev/content-source?file=${encodeURIComponent(path)}`, { signal: request })
        const data = await response.json()
        if (request.aborted)
          return
        if (!response.ok || typeof data.content !== 'string' || typeof data.revision !== 'string')
          throw new Error(data.error || `HTTP ${response.status}`)

        setBase(data.content, data.revision)
        area.value = draft?.content ?? baseText
        area.disabled = false
        if (draft && hasChanges()) {
          if (draft.needsReview || draft.revision !== revision)
            showConflict()
          else
            message(labels.restoredLabel)
        }
        else {
          clearDraft()
          message()
        }
        update()
        area.focus()
        area.setSelectionRange(0, 0)
        area.scrollTop = 0
      }
      catch (error) {
        if (request.aborted)
          return
        if (draft) {
          // 读取磁盘失败时，保留并展示上次草稿供复制。重新打开后再取最新版本。
          area.value = draft.content
          area.disabled = false
          area.readOnly = true
          update()
        }
        message(error instanceof Error ? error.message : String(error), 'error')
      }
    }

    async function saveSource() {
      if (!session || saving || !hasChanges())
        return
      // eslint-disable-next-line no-alert
      if (!conflict.hidden && !window.confirm(labels.confirmMerge))
        return
      const request = session.signal
      const submitted = area.value.replaceAll('\n', lineEnding)
      saving = true
      save.textContent = labels.savingLabel!
      message()
      update()
      try {
        const response = await fetch('/__dev/content-source', {
          method: 'POST',
          signal: request,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file: path, content: submitted, revision }),
        })
        const data = await response.json()
        if (request.aborted)
          return
        if (response.status === 409 && typeof data.content === 'string' && typeof data.revision === 'string') {
          setBase(data.content, data.revision)
          showConflict()
          return
        }
        if (!response.ok || typeof data.revision !== 'string')
          throw new Error(data.error || `HTTP ${response.status}`)

        setBase(submitted, data.revision)
        conflict.hidden = true
        clearDraft()
        if (!hasChanges())
          message(labels.savedLabel, 'ok')
      }
      catch (error) {
        if (!request.aborted)
          message(String(error instanceof Error ? error.message : error), 'error')
      }
      finally {
        if (!request.aborted) {
          saving = false
          save.textContent = labels.saveLabel!
          update()
        }
      }
    }

    function close() {
      // eslint-disable-next-line no-alert
      if ((saving || hasChanges()) && !window.confirm(saving ? labels.confirmPending : labels.confirmDiscard))
        return
      session?.abort()
      // 未读到磁盘版本时，关闭弹窗不能清除上次会话保存的草稿。
      if (revision)
        clearDraft()
      dialog.close()
      save.textContent = labels.saveLabel!
      open.focus()
    }

    open.addEventListener('click', openEditor, { signal })
    save.addEventListener('click', saveSource, { signal })
    dialog.querySelector('#dev-source-close')!.addEventListener('click', close, { signal })
    conflict.querySelector('button')!.addEventListener('click', () => {
      // eslint-disable-next-line no-alert
      if (hasChanges() && !window.confirm(labels.confirmDiscard))
        return
      area.value = baseText
      clearDraft()
      conflict.hidden = true
      message()
      update()
      area.focus()
    }, { signal })
    area.addEventListener('input', () => {
      if (!hasChanges()) {
        clearDraft()
        conflict.hidden = true
      }
      if (!hasChanges() || feedback.dataset.state === 'ok')
        message()
      update()
    }, { signal })
    area.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveSource()
      }
      else if (!area.readOnly && event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end')
        update()
      }
    }, { signal })
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault()
      close()
    }, { signal })
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog)
        close()
    }, { signal })
    window.addEventListener('pagehide', preserveDraft, { signal })
    document.addEventListener('astro:before-swap', preserveDraft, { signal })
    window.addEventListener('beforeunload', (event) => {
      if (!preserveDraft())
        event.preventDefault()
    }, { signal })
    signal.addEventListener('abort', () => {
      preserveDraft()
      session?.abort()
    }, { once: true })
    if (isSavedDraft(storage.read())) {
      triggerLabel.textContent = labels.restoreLabel!
      open.setAttribute('aria-label', `${labels.restoreLabel} · ${path}`)
    }
  }

  disconnectedCallback() {
    this.events?.abort()
  }
}

if (import.meta.env.DEV && !customElements.get('dev-source-editor'))
  customElements.define('dev-source-editor', DevSourceEditor)
