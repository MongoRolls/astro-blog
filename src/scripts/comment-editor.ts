import { appendCommentBody, commentStickerGroups, stickerDeletionRange, stickerImage } from './comment-stickers'

export function bindCommentEditor(form: HTMLFormElement, t: (zh: string, en: string) => string, signal: AbortSignal) {
  const get = <E extends HTMLElement>(q: string) => form.querySelector<E>(q)!
  const field = get<HTMLTextAreaElement>('textarea')
  const preview = get('[data-preview]')
  const toggle = get<HTMLButtonElement>('[data-preview-toggle]')
  const stickerToggle = get<HTMLButtonElement>('[data-sticker-toggle]')
  const stickerPicker = get('[data-sticker-picker]')
  const tabs = get('[role=tablist]')
  const grid = get('[role=tabpanel]')
  grid.id = `${stickerPicker.id}-grid`
  let pack = 0
  function showPack(index: number) {
    pack = index
    grid.scrollTop = 0
    const group = commentStickerGroups[index]
    grid.replaceChildren(...group.items.map((item, i) => {
      const label = t(item.zh, item.en)
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.sticker = item.id
      button.title = label
      button.tabIndex = i === 0 ? 0 : -1
      button.append(stickerImage(item.id, label, 28))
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
  stickerToggle.addEventListener('click', () => setStickers(stickerPicker.hidden), { signal })
  document.addEventListener('pointerdown', (event) => {
    if (!stickerPicker.hidden && event.target instanceof Node
      && !stickerPicker.contains(event.target) && !stickerToggle.contains(event.target)) {
      setStickers(false)
    }
  }, { signal })
  stickerPicker.addEventListener('click', (event) => {
    if (!(event.target instanceof Element))
      return
    const id = event.target.closest<HTMLButtonElement>('[data-sticker]')?.dataset.sticker
    if (!id || field.readOnly || field.hidden)
      return
    const marker = `[smoji:${id}]`
    const { selectionStart, selectionEnd } = field
    field.setRangeText(marker, selectionStart, selectionEnd, 'end')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    setStickers(false)
    field.focus()
  }, { signal })

  // One Tab stop for the whole pack. Arrow keys follow the visible grid.
  grid.addEventListener('keydown', (event) => {
    if (!(event.target instanceof HTMLButtonElement))
      return
    const buttons = Array.from(grid.querySelectorAll('button'))
    const index = buttons.indexOf(event.target)
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
    const next: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - columns,
      ArrowDown: index + columns,
      Home: 0,
      End: buttons.length - 1,
    }
    if (!Object.hasOwn(next, event.key))
      return
    event.preventDefault()
    const button = buttons[next[event.key]]
    if (button) {
      event.target.tabIndex = -1
      button.tabIndex = 0
      button.focus()
    }
  }, { signal })

  function sync() {
    toggle.disabled = !field.value.trim()
    stickerToggle.disabled = field.readOnly || field.hidden
  }

  function showPreview(open: boolean) {
    setStickers(false)
    preview.replaceChildren()
    if (open)
      appendCommentBody(preview, field.value.trim(), form.closest<HTMLElement>('[lang]')?.lang === 'en')
    preview.hidden = !open
    field.hidden = open
    toggle.textContent = open ? t('编辑', 'Edit') : t('预览', 'Preview')
    toggle.setAttribute('aria-expanded', String(open))
    sync()
  }

  toggle.addEventListener('click', () => {
    showPreview(preview.hidden)
    if (preview.hidden)
      field.focus()
    else
      preview.focus({ preventScroll: true })
  }, { signal })
  form.addEventListener('keydown', (event) => {
    if (event.isComposing)
      return
    if (event.key === 'Escape' && !stickerPicker.hidden) {
      event.preventDefault()
      setStickers(false)
      stickerToggle.focus()
    }
    else if (event.key === 'Escape' && !preview.hidden) {
      event.preventDefault()
      showPreview(false)
      field.focus()
    }
    else if ((event.target === field || event.target === preview)
      && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      form.requestSubmit()
    }
  }, { signal })

  field.addEventListener('keydown', (event) => {
    if (field.readOnly || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || field.selectionStart !== field.selectionEnd || (event.key !== 'Backspace' && event.key !== 'Delete')) {
      return
    }
    const range = stickerDeletionRange(field.value, field.selectionStart, event.key)
    // Let the browser perform the deletion and maintain its native undo stack.
    if (range)
      field.setSelectionRange(range[0], range[1])
  }, { signal })

  return { sync, reset: () => showPreview(false), closePicker: () => setStickers(false) }
}
