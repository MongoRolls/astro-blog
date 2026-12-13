import { expect, test } from '@playwright/test'

const path = '/blog/26-01-30-share/'
test.beforeEach(async ({ page }) => {
  await page.route('**/*', r => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()))
})
test('offline, retry, delivery, draft and reply', async ({ page }) => {
  let attempt = 0
  const tokens: string[] = []
  await page.route('**/v1/threads/**', async (r) => {
    if (r.request().method() === 'POST') {
      tokens.push(r.request().postDataJSON().token)
      if (tokens.length === 1)
        return r.abort()
      return r.fulfill({ status: 202, json: { status: 'received' } })
    }
    if (!attempt++)
      return r.abort()
    return r.fulfill({
      json: {
        thread: 'zh-CN:tools',
        comments: [
          { id: 'a', root: 'a', nick: '小满', body: '纯文本 <b>例子</b>', created: 1796864400000, owner: 0 },
        ],
      },
    })
  })
  await page.goto(path)
  const form = page.locator('.mc')
  await form.scrollIntoViewIfNeeded()
  await form.getByText('重新加载').click()
  await expect(form.locator('article p')).toHaveText('纯文本 <b>例子</b>')
  await form.locator('textarea').fill('主评论')
  await form.getByText('回复', { exact: true }).click()
  await expect(form.locator('textarea')).toHaveValue('')
  await form.locator('textarea').fill('回复草稿')
  await form.getByText('取消回复').click()
  await expect(form.locator('textarea')).toHaveValue('主评论')
  await form.locator('[type=submit]').click()
  await expect(form.locator('[data-feedback]')).toContainText('尚未确认')
  await page.reload()
  await expect(form.locator('textarea')).toHaveValue('主评论')
  await form.locator('[type=submit]').click()
  await expect(form.locator('[data-feedback]')).toContainText('已收到')
  expect(tokens).toHaveLength(2)
  expect(tokens[0]).toBe(tokens[1])
  await expect(form.locator('textarea')).toHaveValue('')
})
test('slow response, mobile layout, navigation and language isolation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.route('**/v1/threads/**', async (r) => {
    if (r.request().url().includes('zh-CN')) {
      await new Promise(resolve => setTimeout(resolve, 4000))
      return r.abort()
    }
    return r.fulfill({ json: { thread: 'en:tools', comments: [] } })
  })
  await page.goto(path)
  await page.locator('.mc').scrollIntoViewIfNeeded()
  await expect(page.locator('.mc [data-loading] button')).toBeVisible({ timeout: 5000 })
  await page.locator('.mc textarea').fill('中文草稿')
  await page.locator('a[hreflang]').click()
  await expect(page.locator('.mc')).toHaveAttribute('data-thread', 'en:tools')
  await page.locator('.mc').scrollIntoViewIfNeeded()
  await expect(page.locator('.mc [data-loading]')).toContainText('Be the first')
  await expect(page.locator('.mc textarea')).toHaveValue('')
  expect(await page.locator('.mc').evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.goBack()
  await expect(page.locator('.mc textarea')).toHaveValue('中文草稿')
})

test('ignores late responses on an Astro swap and restores a reply with its permalink', async ({ page }) => {
  let complete!: () => void
  const wait = new Promise<void>((resolve) => {
    complete = resolve
  })
  await page.route('**/v1/threads/**', async (r) => {
    const zh = r.request().url().includes('zh-CN')
    if (zh)
      await wait
    const item = {
      id: 'one',
      root: 'one',
      parent: null,
      nick: 'River',
      created: 1796864400000,
      owner: 1,
      body: zh ? '旧文章' : 'New post',
    }
    return r.fulfill({ json: { thread: zh ? 'zh-CN:tools' : 'en:tools', comments: [item] } })
  })
  await page.goto(path)
  const reading = page.waitForRequest('**/v1/threads/zh-CN:tools/comments.json')
  await page.locator('.mc').scrollIntoViewIfNeeded()
  await reading
  await page.locator('a[hreflang]').click()
  await expect(page.locator('.mc')).toHaveAttribute('data-thread', 'en:tools')
  complete()
  await page.locator('.mc').scrollIntoViewIfNeeded()
  await expect(page.locator('.mc article')).toHaveText(/New post/)
  await expect(page.locator('.mc')).not.toContainText('旧文章')
  await page.locator('.mc article button').click()
  await page.locator('.mc textarea').fill('draft')
  await page.goto('/en/blog/26-01-30-share/#comment-one')
  await page.reload()
  await expect(page.locator('.mc article')).toBeInViewport()
  await page.locator('.mc article button').click()
  await expect(page.locator('.mc textarea')).toHaveValue('draft')
})
