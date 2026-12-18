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
          { id: 'a', root: 'a', parent: null, nick: '小满', body: '纯文本 <b>例子</b>', created: 1796864400000, owner: 0 },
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
  await expect(form.locator('article textarea')).toHaveValue('')
  await form.locator('article textarea').fill('回复草稿')
  await form.getByRole('button', { name: '取消' }).click()
  await expect(form.locator('textarea')).toHaveValue('主评论')
  await form.locator('[type=submit]').click()
  await expect(form.locator('[data-feedback]')).toContainText('尚未确认')
  await page.reload()
  await expect(form.locator('textarea')).toHaveValue('主评论')
  await form.locator('[type=submit]').click()
  await expect(form.locator('[data-feedback]')).toContainText('已收到')
  expect(tokens).toHaveLength(2)
  expect(tokens[0]).toBe(tokens[1])
  await expect(form.locator('textarea')).toHaveValue('主评论')
  await expect(form.locator('[type=submit]')).toHaveText('刷新列表')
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
  await page.locator('.mc article textarea').fill('draft')
  await page.goto('/en/blog/26-01-30-share/#comment-one')
  await page.reload()
  await expect(page.locator('.mc article')).toBeInViewport()
  await page.locator('.mc article button').click()
  await expect(page.locator('.mc article textarea')).toHaveValue('draft')
})

test('keeps one inline composer at the selected comment on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  const submissions: { parent: string, body: string }[] = []
  await page.route('**/v1/threads/**', (r) => {
    if (r.request().method() === 'POST') {
      const data = r.request().postDataJSON()
      submissions.push(data)
      return r.fulfill({
        status: 202,
        json: {
          status: 'received',
          id: 'just-posted',
          comment: { id: 'just-posted', body: data.body, parent: data.parent, root: 'root', nick: '', created: 1796864410000, owner: 0 },
        },
      })
    }
    const common = { root: 'root', created: 1796864400000, owner: 0 }
    return r.fulfill({
      json: {
        thread: 'zh-CN:tools',
        comments: [
          { ...common, id: 'root', parent: null, nick: 'River', body: '第一条' },
          { ...common, id: 'child', parent: 'root', nick: 'Fern', body: '第二条' },
        ],
      },
    })
  })
  await page.goto(path)
  const discussion = page.locator('.mc')
  await discussion.scrollIntoViewIfNeeded()

  const composer = discussion.locator('article [data-composer]')
  const root = page.locator('#comment-root')
  const child = page.locator('#comment-child')
  const rootButton = root.getByRole('button', { name: '回复', exact: true })
  const childButton = child.getByRole('button', { name: '回复', exact: true })
  await discussion.locator('textarea').fill('主评论草稿')
  await rootButton.click()
  await expect(root.locator('textarea')).toBeFocused()
  await expect(root.getByRole('heading', { name: '回复 River' })).toBeVisible()
  await expect(rootButton).toHaveAttribute('aria-expanded', 'true')
  await root.locator('textarea').fill('第一条回复草稿')

  await childButton.click()
  await expect(rootButton).toHaveAttribute('aria-expanded', 'false')
  await expect(child.locator('textarea')).toHaveValue('')
  await expect(composer).toHaveCount(1)
  expect(await discussion.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)

  await rootButton.click()
  await expect(root.locator('textarea')).toHaveValue('第一条回复草稿')
  await root.locator('[type=submit]').click()
  await expect(root.locator('form')).toHaveCount(0)
  await expect(rootButton).toHaveAttribute('aria-expanded', 'false')
  await expect(discussion.locator('#comment-just-posted')).toContainText('第一条回复草稿')
  await expect(discussion.getByRole('heading', { name: '3 条评论' })).toBeVisible()
  expect(submissions).toMatchObject([{ parent: 'root', body: '第一条回复草稿' }])
  await expect(rootButton).toBeFocused()
  await rootButton.click()
  await expect(root.locator('textarea')).toHaveValue('')
  await root.getByRole('button', { name: '取消' }).click()
  await expect(discussion.locator('[data-top-composer] textarea')).toHaveValue('主评论草稿')
})

test('places the text-first composer above the sorted discussion list', async ({ page }) => {
  await page.route('**/v1/threads/**', r => r.fulfill({
    json: {
      thread: 'zh-CN:tools',
      comments: [
        { id: 'early', root: 'early', parent: null, nick: 'River', body: '早一条', created: 1796864400000, owner: 0 },
        { id: 'late', root: 'late', parent: null, nick: 'Fern', body: '晚一条', created: 1796868000000, owner: 0 },
      ],
    },
  }))
  await page.goto(path)
  const discussion = page.locator('.mc')
  await discussion.scrollIntoViewIfNeeded()
  await expect(discussion.getByRole('heading', { name: '2 条评论' })).toBeVisible()
  await expect(discussion.locator('[data-target]')).toBeHidden()
  await expect(discussion.locator('textarea')).toHaveCSS('border-width', '1px')
  await expect(discussion.locator('form')).toHaveCSS('border-top-width', '0px')
  await expect(discussion.locator('[type=submit]')).toHaveCSS('min-height', '36px')
  const buttonOrder = await discussion.locator('footer').evaluate((footer) => {
    const x = (selector: string) => footer.querySelector(selector)!.getBoundingClientRect().left
    return x('[type=submit]') < x('[data-sticker-toggle]')
  })
  expect(buttonOrder).toBe(true)
  const topToBottom = await discussion.evaluate((el) => {
    const top = (selector: string) => el.querySelector(selector)!.getBoundingClientRect().top
    return [top('#discussion'), top('#comment-identity-fields'), top('textarea'), top('footer'), top('[data-count]')]
  })
  expect(topToBottom).toEqual([...topToBottom].sort((a, b) => a - b))
  await expect(discussion.locator('article').first()).toHaveAttribute('id', 'comment-late')
  await discussion.getByRole('combobox', { name: '评论排序' }).selectOption('oldest')
  await expect(discussion.locator('article').first()).toHaveAttribute('id', 'comment-early')
})

test('inserts Smoji stickers at the caret and renders only known markers', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  let sentBody: string | undefined
  await page.route('**/v1/threads/**', (route) => {
    if (route.request().method() === 'POST') {
      sentBody = route.request().postDataJSON().body
      return route.fulfill({ status: 202, json: { status: 'received' } })
    }
    return route.fulfill({
      json: {
        thread: 'zh-CN:tools',
        comments: [
          { id: 'a', root: 'a', parent: null, nick: '小满', body: '你好[smoji:hello]，[smoji:ext-obdjienegjdi]，[smoji:unknown] 保留。', created: 1796864400000, owner: 0 },
        ],
      },
    })
  })
  await page.goto(path)
  const discussion = page.locator('.mc')
  await discussion.scrollIntoViewIfNeeded()
  const published = discussion.locator('article')
  const image = published.getByRole('img', { name: '打招呼' })
  await expect(image).toHaveAttribute('src', '/stickers/mango/hello.svg')
  await image.scrollIntoViewIfNeeded()
  await expect.poll(() => image.evaluate(e => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(published.getByRole('img', { name: '微笑' })).toHaveAttribute('src', /\/douyin-classic\/obdjienegjdi\.webp$/)
  await expect(published.locator('img')).toHaveCount(2)
  await expect(published).toContainText('[smoji:unknown] 保留。')
  const field = discussion.locator('textarea')
  const toggle = discussion.getByRole('button', { name: '贴纸' })
  await field.fill('前后')
  await field.press('Home')
  await field.press('ArrowRight')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  const picker = discussion.getByRole('group', { name: '贴纸' })
  await expect(picker.getByRole('tab')).toHaveText(['嗷大喵', '贴吧', '月薪喵'])
  await expect(picker.getByRole('tabpanel').getByRole('button')).toHaveCount(40)
  await expect(picker.locator('img[src*="/mango/"]')).toHaveCount(0)
  expect(await picker.evaluate((e) => {
    const r = e.getBoundingClientRect()
    return r.left >= 0 && r.right <= document.documentElement.clientWidth
  })).toBe(true)
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await expect(picker).toBeHidden()
  await toggle.click()
  await picker.getByRole('button', { name: '挠脸' }).click()
  await expect(field).toHaveValue('前[smoji:ext-iclpknnbbcne]后')
  await page.reload()
  await expect(field).toHaveValue('前[smoji:ext-iclpknnbbcne]后')
  await discussion.locator('[type=submit]').click()
  await expect(discussion.locator('[data-feedback]')).toContainText('已收到')
  expect(sentBody).toBe('前[smoji:ext-iclpknnbbcne]后')
})

test('keeps optional names and near-limit counts local to the active draft', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await page.route('**/v1/threads/**', r => r.fulfill({
    json: {
      thread: 'zh-CN:tools',
      comments: [{ id: 'one', root: 'one', parent: null, nick: 'River', body: '你好', created: 1796864400000, owner: 0 }],
    },
  }))
  await page.goto(`${path}#discussion`)
  const form = page.locator('.mc form')
  const field = form.locator('textarea')
  const nick = form.locator('[name=nick]')
  await expect(nick).toHaveValue('')
  await expect(form.locator('[data-length]')).toHaveText('0/500')
  await nick.fill('小满')
  await field.fill('文'.repeat(498))
  await expect(form.locator('[data-length]')).toBeVisible()
  expect(await form.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.locator('.mc article .byline button').click()
  const reply = page.locator('.mc article form')
  await expect(reply.locator('[name=nick]')).toHaveValue('')
  await expect(reply.locator('[data-length]')).toHaveText('0/500')
  await reply.getByText('取消').click()
  await expect(nick).toBeVisible()
  await expect(nick).toHaveValue('小满')
  await expect(form.locator('[data-length]')).toHaveText('498/500')
})

test('shows a confirmed public comment even if the initial list returns a stale snapshot', async ({ page }) => {
  let releaseSnapshot!: () => void
  const gate = new Promise<void>((resolve) => {
    releaseSnapshot = resolve
  })
  await page.route('**/v1/threads/**', async (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 202,
        json: {
          status: 'received',
          id: 'new',
          comment: { id: 'new', root: 'new', parent: null, nick: 'Mango', body: '公开评论', created: 1796864410000, owner: 0 },
        },
      })
    }
    await gate
    return route.fulfill({ json: { thread: 'zh-CN:tools', comments: [] } })
  })
  await page.goto(`${path}#discussion`)
  const discussion = page.locator('.mc')
  await expect(discussion.locator('[data-loading]')).toContainText('加载评论中')
  await discussion.locator('textarea').fill('公开评论')
  await discussion.getByRole('button', { name: '发布' }).click()
  await expect(discussion.locator('[data-feedback]')).toHaveText('已发布。')
  await expect(discussion.locator('#comment-new')).toContainText('公开评论')
  const response = page.waitForResponse('**/v1/threads/**/comments.json')
  releaseSnapshot()
  await response
  await expect(discussion.getByRole('heading', { name: '1 条评论' })).toBeVisible()
  await expect(discussion.locator('#comment-new')).toHaveCount(1)
})

test('keeps optional email private and renders only valid public author websites', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await page.emulateMedia({ colorScheme: 'dark' })
  const sends: Record<string, unknown>[] = []
  await page.route('**/v1/threads/**', (route) => {
    const root = { body: '你好', parent: null, created: 1796864400000, owner: 0 }
    if (route.request().method() !== 'POST') {
      return route.fulfill({
        json: {
          thread: 'zh-CN:tools',
          comments: [{ ...root, id: 'legacy', root: 'legacy', nick: '旧访客', website: 'file:///etc/example' }],
        },
      })
    }
    const payload = route.request().postDataJSON()
    sends.push(payload)
    return route.fulfill({
      status: 202,
      json: {
        status: 'received',
        id: 'new',
        comment: { ...root, id: 'new', root: 'new', body: payload.body, nick: payload.nick, website: payload.website },
      },
    })
  })
  await page.goto(`${path}#discussion`)
  const discussion = page.locator('.mc')
  const panel = discussion.locator('form')
  const website = panel.locator('[name=website]')
  const email = panel.locator('[name=email]')
  const send = panel.getByRole('button', { name: '发布' })
  await expect(discussion.locator('#comment-legacy strong')).toHaveText('旧访客')
  await expect(discussion.locator('#comment-legacy .comment-author-link')).toHaveCount(0)
  await expect(email).toBeVisible()
  const fieldPositions = await panel.locator('fieldset input').evaluateAll(inputs => inputs.map(el => el.getBoundingClientRect().top))
  expect(new Set(fieldPositions).size).toBe(1)
  await panel.locator('textarea').fill('带署名的评论')
  await panel.locator('[name=nick]').fill('访客')
  await website.fill('https://example.test/notes')
  await email.fill('person@example.test')
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const draft = await page.evaluate(() => sessionStorage.getItem('mc/zh-CN:tools/main'))
  expect(draft).toContain('访客')
  expect(draft).not.toContain('person@example.test')
  expect(draft).not.toContain('example.test/notes')
  await page.reload()
  await expect(email).toHaveValue('')
  await expect(website).toHaveValue('')
  await website.fill('https://user:secret@example.test/')
  await send.click()
  await expect(panel.locator('[data-feedback]')).toContainText('不含账号密码')
  expect(sends).toHaveLength(0)
  await website.fill('https://example.test/notes')
  await email.fill('bad-address')
  await send.click()
  await expect(email).toBeFocused()
  expect(sends).toHaveLength(0)
  await email.fill('person@example.test')
  await send.click()
  await expect(panel.locator('[data-feedback]')).toHaveText('已发布。')
  const link = discussion.locator('#comment-new').getByRole('link', { name: '访客' })
  await expect(link).toHaveAttribute('href', 'https://example.test/notes')
  await expect(link).toHaveAttribute('rel', 'ugc nofollow noopener noreferrer')
  expect(sends).toMatchObject([{ website: 'https://example.test/notes', email: 'person@example.test' }])
  await expect(discussion.locator('#comment-new')).not.toContainText('person@example.test')
  await expect(email).toHaveValue('')
  await expect(website).toHaveValue('')
})

test('loads slowly returned comments without newer AbortSignal helpers', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'any', { value: undefined })
    Object.defineProperty(AbortSignal, 'timeout', { value: undefined })
  })
  const thread = 'zh-CN:25-02-22-ad'
  let requests = 0
  await page.route('**/v1/threads/**', async (route) => {
    requests++
    await new Promise(resolve => setTimeout(resolve, 3500))
    return route.fulfill({
      json: {
        thread,
        comments: [{ id: 'late', root: 'late', parent: null, body: '加载完成', nick: '', created: 1796864400000, owner: 0 }],
      },
    })
  })
  await page.goto('/blog/25-02-22-ad/#discussion')
  const discussion = page.locator('.mc')
  await expect(discussion.locator('[data-loading]')).toContainText('加载评论中')
  await expect(discussion.getByText('加载完成')).toBeVisible({ timeout: 8000 })
  await expect(discussion.getByRole('button', { name: '重新加载' })).toBeHidden()
  expect(requests).toBe(1)
})

test('refreshes an ID-only receipt and keeps newer list data when the initial read arrives late', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let reads = 0
  const row = { id: 'posted', root: 'posted', parent: null, body: '公开内容', nick: '', owner: 0, created: 100 }
  await page.route('**/v1/threads/**', async (r) => {
    if (r.request().method() === 'POST')
      return r.fulfill({ status: 202, json: { status: 'received', id: row.id } })
    if (++reads === 1) {
      await gate
      return r.fulfill({ json: { thread: 'zh-CN:tools', version: 1, comments: [] } })
    }
    return r.fulfill({ json: { thread: 'zh-CN:tools', version: 2, comments: [row, { ...row, id: 'other', root: 'other', created: 90 }] } })
  })
  await page.goto(`${path}#discussion`)
  await expect.poll(() => reads).toBe(1)
  await page.locator('.mc textarea').fill('公开内容')
  await page.locator('.mc [type=submit]').click()
  await expect(page.locator('#comment-posted')).toHaveCount(1)
  const response = page.waitForResponse('**/comments.json')
  release()
  await (await response).finished()
  await expect(page.locator('.mc article')).toHaveCount(2)
  await expect(page.locator('#comment-posted')).toHaveCount(1)
})

test('retries only the read after a received reply and a failed refresh', async ({ page }) => {
  let posts = 0
  let refreshes = 0
  const root = { id: 'a', root: 'a', parent: null, body: '原文', nick: '河', owner: 0, created: 100 }
  const reply = { ...root, id: 'b', parent: 'a', body: '回复内容', created: 110 }
  await page.route('**/v1/threads/**', (r) => {
    if (r.request().method() === 'POST') {
      posts++
      return r.fulfill({ status: 202, json: { status: 'received', id: 'b' } })
    }
    if (posts && ++refreshes === 1)
      return r.abort()
    return r.fulfill({ json: { thread: 'zh-CN:tools', comments: posts ? [root, reply] : [root] } })
  })
  await page.goto(`${path}#discussion`)
  const article = page.locator('#comment-a')
  await article.getByText('回复', { exact: true }).click()
  await article.locator('textarea').fill(reply.body)
  await article.locator('[type=submit]').click()
  await expect(article.locator('[data-feedback]')).toContainText('勿重复发送')
  await expect(article.locator('textarea')).toHaveValue(reply.body)
  await expect(page.locator('#comment-b')).toHaveCount(0)
  await article.getByRole('button', { name: '刷新列表' }).click()
  await expect(page.locator('#comment-a + #comment-b')).toContainText('@河回复内容')
  await expect(article.locator('form')).toHaveCount(0)
  expect(posts).toBe(1)
})

for (const width of [320, 1280]) {
  test(`posts a root while replying and keeps the reply under its target at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 })
    const root = { id: 'first', root: 'first', parent: null, body: '第一楼', nick: 'River', owner: 0, created: 100 }
    const targets: (string | null)[] = []
    await page.route('**/v1/threads/**', (route) => {
      if (route.request().method() !== 'POST')
        return route.fulfill({ json: { thread: 'zh-CN:tools', comments: [root, { ...root, id: 'second', root: 'second', created: 110 }] } })
      const { body, parent } = route.request().postDataJSON()
      targets.push(parent)
      const id = parent ? 'answer' : 'new'
      const comment = { ...root, id, root: parent || id, parent, body, created: 120 }
      return route.fulfill({ status: 202, json: { status: 'received', id, comment } })
    })
    await page.goto(`${path}#discussion`)
    const top = page.locator('[data-top-composer]')
    const reply = page.locator('#comment-first form')
    await page.locator('.mc [data-order]').selectOption('oldest')
    await top.locator('textarea').fill('一级草稿')
    await page.locator('#comment-first .byline button').click()
    await reply.locator('textarea').fill('给 River 的回复')
    await expect(top.locator('textarea')).toHaveValue('一级草稿')
    await top.getByRole('button', { name: '发布' }).click()
    await expect(page.locator('.comment-thread').last()).toContainText('一级草稿')
    await expect(reply.locator('textarea')).toHaveValue('给 River 的回复')
    await reply.getByRole('button', { name: '发布回复' }).click()
    await expect(page.locator('#comment-first + #comment-answer')).toContainText('@River给 River 的回复')
    await expect(reply).toHaveCount(0)
    await expect(top.locator('textarea')).toBeEditable()
    await expect(page.locator('.mc article')).toHaveCount(4)
    expect(targets).toEqual([null, 'first'])
    expect(await page.locator('.mc').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  })
}

for (const width of [320, 1280]) {
  test(`loads only the selected sticker pack and inserts into the reply at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 })
    await page.emulateMedia({ colorScheme: width === 320 ? 'dark' : 'light' })
    const packs = new Set<string>()
    await page.route('https://s3-cdn.zsh.moe/smoji/**', (r) => {
      packs.add(new URL(r.request().url()).pathname.split('/')[2])
      return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"/>' })
    })
    await page.route('**/v1/threads/**', r => r.fulfill({
      json: {
        thread: 'zh-CN:tools',
        comments: [{ id: 'a', root: 'a', parent: null, body: '原文', nick: '河', owner: 0, created: 100 }],
      },
    }))
    await page.goto(`${path}#discussion`)
    const top = page.locator('[data-top-composer] textarea')
    await top.fill('一级')
    const article = page.locator('#comment-a')
    await article.locator('.byline button').click()
    const field = article.locator('textarea')
    await field.fill('左右')
    await field.press('ArrowLeft')
    expect(packs.size).toBe(0)
    await expect(page.locator('.mc [data-sticker-picker] img')).toHaveCount(0)
    const trigger = article.getByRole('button', { name: '贴纸' })
    await trigger.click()
    const picker = article.locator('[data-sticker-picker]')
    await expect.poll(() => [...packs]).toEqual(['aodamiao'])
    if (width === 1280) {
      await expect(picker).toHaveCSS('width', '288px')
      await expect(picker).toHaveCSS('height', '240px')
    }
    const grid = picker.getByRole('tabpanel')
    await expect(grid).toHaveCSS('overflow-y', 'auto')
    await expect(grid.locator('img').first()).toHaveCSS('width', '28px')
    const cells = await grid.getByRole('button').evaluateAll(items => items.map(item => item.getBoundingClientRect().top))
    expect(new Set(cells.slice(0, 5)).size).toBe(1)
    expect(cells[5]).toBeGreaterThan(cells[0])
    await expect(picker.getByRole('tab', { name: '嗷大喵' })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    const tab = picker.getByRole('tab', { name: '贴吧' })
    await expect(tab).toBeFocused()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(grid.getByRole('button')).toHaveCount(58)
    await expect(tab).toHaveCSS('outline-style', 'solid')
    await expect.poll(() => [...packs]).toEqual(['aodamiao', 'tieba'])
    await page.keyboard.press('End')
    await expect(picker.getByRole('tab', { name: '月薪喵' })).toBeFocused()
    await expect(grid.getByRole('button')).toHaveCount(227)
    await expect(grid.getByRole('button', { name: '新年篇08' })).toHaveCount(1)
    expect(await picker.evaluate((e) => {
      const r = e.getBoundingClientRect()
      return r.left >= 0 && r.right <= document.documentElement.clientWidth && e.scrollWidth <= e.clientWidth
    })).toBe(true)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await expect(picker).toBeHidden()
    await trigger.click()
    await tab.click()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(field).toHaveValue('左[smoji:ext-oyjoxgmenkmc]右')
    await expect(field).toBeFocused()
    await expect(top).toHaveValue('一级')
    await expect(picker).toBeHidden()
  })
}

test('counts code points and known stickers, preserving oversized pastes in both editors', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const posts: string[] = []
  const root = { id: 'a', root: 'a', parent: null, nick: '河', body: '原文', created: 100, owner: 0 }
  await page.route('**/v1/threads/**', (route) => {
    if (route.request().method() !== 'POST')
      return route.fulfill({ json: { thread: 'zh-CN:tools', comments: [root] } })
    const { parent, body } = route.request().postDataJSON()
    posts.push(body)
    const id = parent ? 'answer' : 'new'
    const comment = { ...root, id, parent, root: parent || id, body, created: 110 }
    return route.fulfill({ status: 202, json: { status: 'received', id, comment } })
  })
  await page.goto(`${path}#discussion`)
  await page.locator('#comment-a .byline button').click()
  const marker = '[smoji:ext-iclpknnbbcne]'
  const unknown = '[smoji:unknown][smoji:other]'
  const limit = `${'中'.repeat(497)}😀${marker}[smoji:hello]`
  for (const [i, editor] of [page.locator('[data-top-composer]'), page.locator('#comment-a form')].entries()) {
    const field = editor.locator('textarea')
    const count = editor.locator('[data-length]')
    const send = editor.locator('[type=submit]')
    await expect(count).toHaveText('0/500')
    await field.fill('测试😀')
    await expect(count).toHaveText('3/500')
    await field.fill(marker + marker + unknown)
    await expect(count).toHaveText(`${2 + unknown.length}/500`)
    await field.fill('')
    const paste = `${limit}字`
    await page.evaluate(text => navigator.clipboard.writeText(text), paste)
    await field.press('Control+v')
    await expect(field).toHaveValue(paste)
    await expect(count).toHaveText('501/500')
    await expect(editor.locator('[data-feedback]')).toContainText('已超出 1 字')
    await send.click()
    await expect(field).toBeFocused()
    await field.fill(marker.repeat(100))
    await expect(count).toHaveText('100/500')
    await expect(editor.locator('[data-feedback]')).toContainText('2000')
    await field.press('Control+Enter')
    await expect(field).toHaveValue(marker.repeat(100))
    expect(posts).toHaveLength(i)
    await field.fill(limit)
    await expect(count).toHaveText('500/500')
    await expect(editor.locator('[data-feedback]')).toBeEmpty()
    await send.click()
    await expect.poll(() => posts.length).toBe(i + 1)
  }
  await expect(page.locator('#comment-answer')).toBeVisible()
  await expect(page.locator('#comment-a form')).toHaveCount(0)
  expect(posts).toEqual([limit, limit])
})

test('keeps both drafts when the reply POST fails', async ({ page }) => {
  await page.route('**/v1/threads/**', (route) => {
    if (route.request().method() === 'POST')
      return route.abort()
    return route.fulfill({
      json: {
        thread: 'zh-CN:tools',
        comments: [{ id: 'a', root: 'a', parent: null, body: '原文', nick: '河', owner: 0, created: 100 }],
      },
    })
  })
  await page.goto(`${path}#discussion`)
  const top = page.locator('[data-top-composer] textarea')
  const article = page.locator('#comment-a')
  await top.fill('未发的一级')
  await article.locator('.byline button').click()
  await article.locator('textarea').fill('未发的回复')
  await article.locator('[type=submit]').click()
  await expect(article.locator('[data-feedback]')).toContainText('尚未确认送达')
  await expect(article.locator('textarea')).toHaveValue('未发的回复')
  await expect(article.locator('textarea')).toBeEditable()
  await expect(top).toHaveValue('未发的一级')
})
