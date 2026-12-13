import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { startDevSite } from './helpers/dev-site'

function mediaSite() {
  return startDevSite([
    'src/components/MediaModal.astro',
    'src/components/MediaCard.astro',
    'src/components/MediaStars.astro',
    'src/i18n/config.ts',
    'src/utils/media-rating.ts',
    'src/scripts/dev-draft.ts',
    'src/scripts/media-note-editor.ts',
  ], {
    'src/pages/index.astro': `---
import MediaModal from '../components/MediaModal.astro'
import MediaCard from '../components/MediaCard.astro'
import notes from '../data/media-notes.json'
const localized = (value) => ({ en: value, 'zh-CN': value })
const items = ['first', 'second'].map(id => ({
  id, kind: 'book', title: localized(id), cover: '/cover.svg', coverAlt: localized(id),
  rating: notes[id]?.rating ?? 3.5, note: localized(notes[id]?.note?.en ?? ''), aiNote: localized('Fallback note'),
  status: localized(notes[id]?.status?.en ?? 'Reading'), editorDefaults: { rating: 3.5, status: localized('Reading') },
}))
---
<html lang="en"><body>
  {items.map(item => <MediaCard title={item.id} cover={item.cover} modalId={item.id}
    note={item.note.en} status={item.status.en} rating={item.rating} locale="en" />)}
  <MediaModal items={items} locale="en" />
  <style is:global>[hidden] { display: none !important; }</style>
</body></html>`,
    'src/data/media-notes.json': JSON.stringify(Object.fromEntries(['first', 'second'].map(id => [id, {
      rating: 4,
      note: { en: `Original ${id}` },
      status: { en: 'Pinned' },
    }]))),
    'public/cover.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 3"/>',
  })
}

test('延迟的媒体保存只更新原作品，清空覆盖恢复默认值且失败可重试', async ({ page }) => {
  const site = await mediaSite()
  const submitted: unknown[] = []
  let release!: () => void
  const delayed = new Promise<void>((resolve) => {
    release = resolve
  })
  try {
    await page.route('**/__dev/media-note', async (route) => {
      const body = route.request().postDataJSON()
      submitted.push(body)
      if (body.id === 'first') {
        await delayed
        // 同一作品的评分已被另一编辑器改动。响应沿用现有服务的 entry 契约。
        await route.fulfill({ json: { ok: true, entry: { rating: 4.5 } } })
      }
      else if (submitted.length === 2) {
        await route.fulfill({ status: 503, json: { ok: false, error: 'Try again' } })
      }
      else {
        await route.fulfill({ json: { ok: true, entry: { note: { en: body.note }, status: { en: 'Pinned' } } } })
      }
    })
    await page.goto(site.url)
    const edit = page.locator('#media-modal-edit-btn')
    const note = page.locator('#media-modal-note-input')
    const save = page.locator('#media-modal-save-btn')
    const feedback = page.locator('#media-modal-save-feedback')

    await page.locator('[data-media-trigger="first"]').click()
    await edit.click()
    await save.click()
    await expect(edit).toBeFocused()
    expect(submitted).toHaveLength(0)
    await edit.click()
    await note.fill('')
    await page.locator('#media-modal-status-input').fill('')
    await note.press('Control+Enter')
    await note.press('Control+Enter')
    await expect.poll(() => submitted).toEqual([{ id: 'first', locale: 'en', note: '', status: '' }])

    await page.keyboard.press('Escape')
    await page.locator('[data-media-trigger="second"]').click()
    await edit.click()
    await note.fill('Second draft')
    release()

    const first = page.locator('[data-media-card="first"]')
    await expect(first.locator('[data-media-card-note]')).toHaveText('Fallback note')
    await expect(first.locator('.media-card-note-badge')).toBeVisible()
    await expect(first.locator('.media-card-status')).toHaveText('Reading')
    await expect(first.getByRole('img', { name: 'Personal rating: 4.5 out of 5' })).toBeVisible()
    await expect(first.locator('.media-stars')).toHaveCSS('--rating', '4.5')
    await expect(note).toBeFocused()
    await expect(note).toHaveValue('Second draft')

    await save.click()
    await expect(feedback).toHaveText('Try again')
    await expect(note).toHaveValue('Second draft')
    await save.click()
    await expect(feedback).toHaveText(/Saved/)
    await expect(feedback).toBeVisible()
    await expect(edit).toBeFocused()
    await expect(page.locator('#media-modal-note')).toHaveText('Second draft')
    expect(submitted.slice(1)).toEqual(Array.from({ length: 2 }, () => ({ id: 'second', locale: 'en', note: 'Second draft' })))
  }
  finally {
    release()
    await site.close()
  }
})

test('真实开发重载恢复正在编辑的作品，取消及保存后的草稿不再出现', async ({ page }) => {
  const site = await mediaSite()
  try {
    await page.goto(site.url)
    const file = path.join(site.root, 'src/data/media-notes.json')
    const trigger = page.locator('[data-media-trigger="second"]')
    const edit = page.locator('#media-modal-edit-btn')
    const note = page.locator('#media-modal-note-input')
    const status = page.locator('#media-modal-status-input')
    await trigger.click()
    await edit.click()
    await note.fill('Unsaved note')

    const disk = JSON.parse(await readFile(file, 'utf8'))
    disk.second.status.en = 'Changed on disk'
    const reloaded = page.waitForEvent('framenavigated', frame => frame === page.mainFrame())
    await writeFile(file, JSON.stringify(disk))
    await reloaded
    await expect(note).toBeFocused()
    await expect(note).toHaveValue('Unsaved note')
    await expect(status).toHaveValue('Changed on disk')
    await expect(page.getByRole('status')).toHaveText('Restored unsaved changes.')

    await page.locator('#media-modal-cancel-btn').click()
    await page.reload()
    await expect(page.locator('#media-detail-dialog')).toBeHidden()
    await trigger.click()
    await edit.click()
    await expect(note).toHaveValue('Original second')
    await note.fill('Saved after reloading')
    const saved = page.waitForEvent('framenavigated', frame => frame === page.mainFrame())
    await page.locator('#media-modal-save-btn').click()
    await saved
    await expect(trigger).toBeVisible()
    await expect(page.locator('#media-modal-editor')).toBeHidden()
    await trigger.click()
    await edit.click()
    await expect(note).toHaveValue('Saved after reloading')
    await expect(status).toHaveValue('Changed on disk')
    await expect(page.getByRole('status')).toBeEmpty()
    expect(JSON.parse(await readFile(file, 'utf8')).second.note.en).toBe('Saved after reloading')
  }
  finally {
    await site.close()
  }
})
