import type { MediaDetail, MediaUserOverride } from '../data/media'
import { normalizeRating, ratingLabel } from '../utils/media-rating'
import { createDevDraft } from './dev-draft'

type Patch = Partial<Pick<MediaDetail, 'note' | 'rating' | 'status'>>

export function bindMediaNoteEditor(dialog: HTMLDialogElement, signal: AbortSignal, render: (item: MediaDetail) => void) {
  const locale = dialog.dataset.locale === 'en' ? 'en' : 'zh-CN'
  const editButton = dialog.querySelector<HTMLButtonElement>('#media-modal-edit-btn')!
  const form = dialog.querySelector<HTMLFormElement>('#media-modal-editor')!
  const note = form.querySelector('textarea')!
  const rating = form.querySelector<HTMLInputElement>('#media-modal-rating-input')!
  const status = form.querySelector<HTMLInputElement>('#media-modal-status-input')!
  const cancel = form.querySelector<HTMLButtonElement>('#media-modal-cancel-btn')!
  const save = form.querySelector<HTMLButtonElement>('#media-modal-save-btn')!
  const feedback = dialog.querySelector<HTMLElement>('#media-modal-save-feedback')!
  const pending = new Set<MediaDetail>()
  const reload = createDevDraft(`media-open:${locale}:${location.pathname}`)
  const draft = (item: MediaDetail) => createDevDraft(`media:${locale}:${item.id}`)
  let active: MediaDetail | undefined

  function changedFields(item: MediaDetail, values: Patch) {
    const changes: Patch = {}
    if (typeof values.note === 'string' && values.note.trim() !== item.note.trim())
      changes.note = values.note
    if (typeof values.rating === 'number' && Number.isFinite(values.rating) && normalizeRating(values.rating) !== item.rating)
      changes.rating = normalizeRating(values.rating)
    if (typeof values.status === 'string' && values.status.trim() !== (item.status ?? '').trim())
      changes.status = values.status
    return changes
  }

  function readEdits(item: MediaDetail): Patch {
    const stored = draft(item).read()
    return stored && typeof stored === 'object' ? changedFields(item, stored as Patch) : {}
  }

  function currentEdits(item: MediaDetail) {
    return changedFields(item, { note: note.value, rating: rating.valueAsNumber, status: status.value })
  }

  function syncSaving() {
    const saving = active !== undefined && pending.has(active)
    editButton.setAttribute('aria-disabled', String(saving))
    save.setAttribute('aria-disabled', String(saving))
    form.setAttribute('aria-busy', String(saving))
    note.readOnly = rating.readOnly = status.readOnly = saving
    save.textContent = saving ? dialog.dataset.savingLabel! : dialog.dataset.saveLabel!
  }

  function edit() {
    if (!active || pending.has(active))
      return
    const edits = readEdits(active)
    note.value = edits.note ?? active.note
    rating.value = String(edits.rating ?? active.rating)
    status.value = edits.status ?? active.status ?? ''
    feedback.textContent = Object.keys(edits).length ? (locale === 'en' ? 'Restored unsaved changes.' : '已恢复未保存的修改。') : ''
    delete feedback.dataset.state
    form.hidden = false
    dialog.querySelector<HTMLElement>('#media-modal-note')!.hidden = true
    dialog.querySelector<HTMLElement>('#media-modal-note-empty')!.hidden = true
    editButton.hidden = true
    note.focus()
  }

  function showNote() {
    form.hidden = true
    editButton.hidden = false
    feedback.textContent = ''
    if (active)
      render(active)
    syncSaving()
  }

  // 保存开发站点可能使 Vite 整页重载。只记住本标签页里真正修改的字段。
  function preserve(forReload = false): boolean {
    if (!active || form.hidden)
      return true
    const changes = currentEdits(active)
    if (!Object.keys(changes).length) {
      draft(active).clear()
      return true
    }
    return draft(active).write(changes) && (!forReload || reload.write(active.id))
  }

  editButton.addEventListener('click', edit, { signal })
  cancel.addEventListener('click', () => {
    if (active)
      draft(active).clear()
    showNote()
    editButton.focus({ preventScroll: true })
  }, { signal })
  form.addEventListener('keydown', (event) => {
    if (!event.isComposing && (event.metaKey || event.ctrlKey) && (event.key === 'Enter' || event.key.toLowerCase() === 's')) {
      event.preventDefault()
      form.requestSubmit()
    }
  }, { signal })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const item = active
    if (!item || pending.has(item))
      return
    const changes = currentEdits(item)
    if (!Object.keys(changes).length) {
      draft(item).clear()
      showNote()
      editButton.focus({ preventScroll: true })
      return
    }

    pending.add(item)
    syncSaving()
    feedback.textContent = ''
    try {
      const response = await fetch('/__dev/media-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, locale, ...changes }),
        signal,
      })
      const result = await response.json() as { ok?: boolean, error?: string, entry?: MediaUserOverride | null }
      if (!response.ok || !result.ok)
        throw new Error(result.error || `HTTP ${response.status}`)
      if (signal.aborted)
        return

      const entry = result.entry
      item.note = entry?.note?.[locale] ?? ''
      item.rating = entry?.rating ?? item.defaults?.rating ?? item.rating
      item.status = entry?.status?.[locale] ?? item.defaults?.status ?? entry?.status?.[locale === 'en' ? 'zh-CN' : 'en']
      draft(item).clear()
      const card = document.querySelector<HTMLElement>(`[data-media-card="${CSS.escape(item.id)}"]`)
      if (card) {
        card.querySelector<HTMLElement>('[data-media-card-note]')!.textContent = item.note || item.aiNote
        card.querySelector<HTMLElement>('.media-card-note-badge')!.hidden = Boolean(item.note)
        card.querySelector<HTMLElement>('.media-stars')!.style.setProperty('--rating', String(item.rating))
        card.querySelector<HTMLElement>('.media-card-rating')!.setAttribute('aria-label', ratingLabel(item.rating, locale))
        card.querySelector<HTMLElement>('.media-card-score')!.textContent = item.rating.toFixed(1)
        const tag = card.querySelector<HTMLElement>('.media-card-status')!
        tag.textContent = item.status ?? ''
        tag.hidden = !item.status
      }

      if (active === item && dialog.open) {
        const wasEditing = !form.hidden
        showNote()
        feedback.textContent = dialog.dataset.savedLabel!
        feedback.dataset.state = 'ok'
        if (wasEditing)
          editButton.focus({ preventScroll: true })
      }
    }
    catch (error) {
      if (!signal.aborted && active === item && dialog.open) {
        feedback.textContent = error instanceof Error ? error.message : (locale === 'en' ? 'Save failed' : '保存失败')
        feedback.dataset.state = 'error'
      }
    }
    finally {
      pending.delete(item)
      if (!signal.aborted && active === item)
        syncSaving()
    }
  }, { signal })

  window.addEventListener('pagehide', () => preserve(true), { signal })
  window.addEventListener('beforeunload', (event) => {
    if (!preserve(true))
      event.preventDefault()
  }, { signal })
  return {
    select(item: MediaDetail) {
      active = item
      showNote()
    },
    dismiss() {
      preserve()
      active = undefined
      showNote()
    },
    hasDraft(item: MediaDetail) {
      const hasEdits = Object.keys(readEdits(item)).length > 0
      if (!hasEdits)
        draft(item).clear()
      return hasEdits
    },
    takeReloadItem() {
      const id = reload.read()
      reload.clear()
      const timing = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      return timing?.type === 'reload' && typeof id === 'string' ? id : undefined
    },
    preserve,
    edit,
  }
}
