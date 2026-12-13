import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { startDevSite } from './helpers/dev-site'

const file = 'src/content/pages/draft.md'
const source = '---\r\ntitle: Draft\r\n---\r\nFirst version.\r\n'

function startEditor() {
  return startDevSite(['src/components/DevSourceEditor.astro', 'src/scripts/dev-source-editor.ts', 'src/scripts/dev-draft.ts', 'src/i18n/config.ts'], {
    [file]: source,
    'src/pages/index.astro': `---
import DevSourceEditor from '../components/DevSourceEditor.astro'
import { Content } from '../content/pages/draft.md'
---
<!doctype html>
<html lang="en"><head><title>Dev editor</title></head><body>
  <DevSourceEditor filePath="${file}" locale="en" /><Content />
</body></html>`,
  })
}

test('开发编辑器在内容重载后恢复草稿，核对冲突后才写入磁盘', async ({ page }) => {
  const site = await startEditor()
  try {
    const response = await page.goto(site.url)
    expect(response?.status()).toBe(200)
    const trigger = page.locator('[data-dev-source-open]')
    const area = page.locator('#dev-source-textarea')
    await trigger.click()
    await expect(area).toHaveValue(source.replaceAll('\r\n', '\n'))
    const draft = `${await area.inputValue()}My draft.\n`
    await area.fill(draft)
    const external = `${source}Saved in the IDE.\r\n`
    await writeFile(path.join(site.root, file), external)
    await expect(trigger).toHaveAccessibleName(/Restore draft/)
    // 服务暂时不可用时仍能查看草稿；关闭后再次打开可以继续合并。
    await page.route('**/__dev/content-source?*', route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }), { times: 1 })
    await trigger.click()
    await expect(area).toHaveValue(draft)
    await expect(area).not.toBeEditable()
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAccessibleName(/Restore draft/)
    await trigger.click()
    await expect(area).toHaveValue(draft)
    await page.locator('summary').click()
    await expect(page.locator('details code')).toContainText('Saved in the IDE.')

    const save = page.locator('#dev-source-save')
    page.once('dialog', dialog => dialog.dismiss())
    await save.click()
    expect(await readFile(path.join(site.root, file), 'utf8')).toBe(external)

    const merged = `${external.replaceAll('\r\n', '\n')}My draft.\n`
    await area.fill(merged)
    page.once('dialog', dialog => dialog.accept())
    await save.click()
    await expect.poll(() => readFile(path.join(site.root, file), 'utf8')).toBe(merged.replaceAll('\n', '\r\n'))
  }
  finally {
    await site.close()
  }
})

test('保存请求返回时，随后输入的文字仍保留为未保存状态', async ({ page }) => {
  const site = await startEditor()
  const pending = Promise.withResolvers<void>()
  try {
    await page.goto(site.url)
    await page.locator('[data-dev-source-open]').click()
    const area = page.locator('#dev-source-textarea')
    const save = page.locator('#dev-source-save')
    await expect(area).toBeEditable()
    await area.fill('Submitted text')
    await page.route('**/__dev/content-source', async (route) => {
      await pending.promise
      await route.fulfill({ json: { ok: true, revision: 'saved-revision' } })
    })
    const sent = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith('/__dev/content-source'))
    await save.click()
    expect((await sent).postDataJSON().content).toBe('Submitted text')
    await area.fill('Newer text')
    pending.resolve()
    await expect(save).toBeEnabled()
    await expect(area).toHaveValue('Newer text')
    await expect(page.locator('#dev-source-dirty')).toBeVisible()
  }
  finally {
    pending.resolve()
    await site.close()
  }
})
