import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { nowUpdates, recentBooks, recentGames } from '../../src/data/about'
import { friendLinks, readingBlogs } from '../../src/data/friends'

async function search(page: Page, query: string) {
  await page.locator('#search-icon').click()
  await page.locator('#search-input').fill(query)
}

async function switchLanguage(page: Page, locale: string) {
  await page.keyboard.press('Escape')
  await page.locator('a[hreflang]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
}

test.beforeEach(async ({ page }) => {
  // Keep the regression suite independent of analytics, images and comment services.
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue()
    : route.abort())
})

for (const fallback of [false, true]) {
  test(`search follows client-side language switches (fallback: ${fallback})`, async ({ page }) => {
    if (fallback)
      await page.route('**/pagefind/**', route => route.abort())
    let fallbackRequests = 0
    page.on('request', (request) => {
      if (request.url().includes('/search-index.json'))
        fallbackRequests++
    })
    await page.goto('/')
    await page.evaluate(() => Object.assign(window, { navigationMarker: true }))
    await search(page, 'TypeScript')
    await expect(page.locator('.search-result a').first()).toBeVisible()
    await expect(page.locator('.search-result a').first()).toHaveAttribute('href', /^\/blog\//)
    await switchLanguage(page, 'en')
    await search(page, 'TypeScript')
    await expect(page.locator('.search-result a').first()).toBeVisible()
    for (const link of await page.locator('.search-result a').all())
      await expect(link).toHaveAttribute('href', /^\/en\//)
    await switchLanguage(page, 'zh-CN')
    await search(page, 'TypeScript')
    await expect(page.locator('.search-result a').first()).toHaveAttribute('href', /^\/blog\//)
    expect(await page.evaluate(() => (window as Window & { navigationMarker?: boolean }).navigationMarker)).toBe(true)
    expect(fallbackRequests).toBe(fallback ? 2 : 0)
  })
}

test('failed fallback loads can be retried without reloading the page', async ({ page }) => {
  await page.route('**/pagefind/**', route => route.abort())
  let attempts = 0
  await page.route('**/search-index.json', async (route) => {
    attempts++
    if (attempts === 1)
      await route.fulfill({ status: 503, body: 'Unavailable' })
    else
      await route.continue()
  })
  await page.goto('/')
  await search(page, 'TypeScript')
  await expect(page.locator('#results')).toContainText('搜索暂时不可用')
  await page.locator('#search-input').fill('')
  await page.locator('#search-input').fill('TypeScript')
  await expect(page.locator('.search-result a').first()).toBeVisible()
  expect(attempts).toBe(2)
})

test('search only loads one batch of details and ignores stale queries', async ({ page }) => {
  await page.route('**/pagefind/pagefind.js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `export function createInstance() {
      return { init: async () => {}, destroy: async () => {}, search: async (query) => {
        if (query === 'old') {
          window.oldQueryStarted = true;
          await new Promise(resolve => document.addEventListener('finish-old-query', resolve, { once: true }));
          window.oldQueryReturned = true;
        }
        return { results: Array.from({length: 45}, (_, i) => ({ data: async () => {
          window.detailCalls = (window.detailCalls || []).concat(query);
          return {excerpt:'example', meta:{title:query + ' ' + i}, url:'/blog/test-' + i + '/'};
        }})) };
      }};
    }`,
  }))
  await page.goto('/')
  await search(page, 'batch')
  await expect(page.locator('.search-result')).toHaveCount(20)
  await expect(page.locator('#results')).toContainText('找到 45 条结果')
  const detailCalls = () => page.evaluate(() => (window as Window & { detailCalls?: string[] }).detailCalls)
  expect(await detailCalls()).toHaveLength(20)
  const more = page.getByRole('button', { name: '加载更多', exact: true })
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.search-result')).toHaveCount(40)
  await expect(page.locator('.search-result a').nth(20)).toBeFocused()
  expect(await detailCalls()).toHaveLength(40)
  await page.getByRole('button', { name: '加载更多', exact: true }).click()
  await expect(page.locator('.search-result')).toHaveCount(45)
  await expect(page.getByRole('button', { name: '加载更多', exact: true })).toHaveCount(0)
  await page.locator('#search-input').fill('old')
  await page.waitForFunction(() => 'oldQueryStarted' in window)
  await page.locator('#search-input').fill('new')
  await expect(page.locator('.search-result a').first()).toHaveText('new 0')
  await page.evaluate(() => document.dispatchEvent(new Event('finish-old-query')))
  await page.waitForFunction(() => 'oldQueryReturned' in window)
  expect(await detailCalls()).not.toContain('old')
  await expect(page.locator('.search-result')).toHaveCount(20)
  await page.locator('#search-input').fill('')
  await expect(page.locator('.search-result')).toHaveCount(0)
  await expect(page.locator('#results')).not.toHaveAttribute('aria-busy', 'true')
})

test('typing demo rebinds after navigation and supports keyboard and reduced motion', async ({ page }) => {
  await page.goto('/blog/25-06-27-demo/')
  const typing = page.locator('.typing')
  await typing.focus()
  await page.keyboard.press('Enter')
  await expect(typing).toHaveAttribute('aria-pressed', 'true')
  await page.locator('a[hreflang]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await typing.click()
  await expect(typing).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await typing.focus()
  await page.keyboard.press('Space')
  await expect(typing).toHaveAttribute('aria-pressed', 'true')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await typing.evaluate(element => getComputedStyle(element).animationName)).toBe('none')
})

test('blog and post index pages render all posts without pagination and avoid overflow', async ({ page }) => {
  for (const { blogPath, postPath, paginationLabel, blogHeading, postHeading } of [
    { blogPath: '/blog/', postPath: '/post/', paginationLabel: '分页导航', blogHeading: '图文阅读', postHeading: '全部归档' },
    { blogPath: '/en/blog/', postPath: '/en/post/', paginationLabel: 'Pagination', blogHeading: 'Reading Feed', postHeading: 'Archive' },
  ]) {
    await page.goto(blogPath)
    await expect(page.locator('nav .nav-link[href*="/projects/"], nav .nav-link[href*="/tags/"]')).toHaveCount(0)
    await expect(page.locator(`nav[aria-label="${paginationLabel}"]`)).toHaveCount(0)
    await expect(page.locator('main h1.sr-only')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 2, name: blogHeading })).toBeVisible()
    const blogPostsCount = await page.locator('main article.post-feed-item').count()
    expect(blogPostsCount).toBeGreaterThan(6)
    await expect(page.locator('.section-head .section-count')).toHaveText(String(blogPostsCount))

    await page.goto(postPath)
    await expect(page.locator(`nav[aria-label="${paginationLabel}"]`)).toHaveCount(0)
    await expect(page.locator('main h1.sr-only')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 2, name: postHeading })).toBeVisible()
    await expect(page.locator('.section-head .section-count')).toHaveText(String(blogPostsCount))
    const items = page.locator('.archive-item')
    await expect(items).toHaveCount(blogPostsCount)
    await expect(page.locator('span.archive-tag').first()).toBeVisible()
    await expect(page.locator('a.archive-tag')).toHaveCount(0)
    await expect(page.locator('.archive-date time').first()).toHaveText(/^\d{4}-\d{2}-\d{2}$/)

    for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
      await page.setViewportSize(viewport)
      const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(hasHorizontalOverflow).toBe(false)
    }
  }

  for (const removedPath of ['/blog/2/', '/projects/', '/en/projects/', '/tags/', '/en/tags/']) {
    const response = await page.goto(removedPath)
    expect(response?.status()).toBe(404)
  }
})

test('compact tool roundups keep old fragment targets clear of the fixed navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })

  for (const [prefix, fragment] of [['', '可画'], ['/en', 'canva']]) {
    await page.goto(`${prefix}/blog/26-01-30-share/#${encodeURIComponent(fragment)}`)
    await expect(page.locator(`main [id="${fragment}"]`)).toHaveCount(1)
    await expect.poll(() => page.evaluate((id) => {
      const anchor = document.getElementById(id)
      const nav = document.querySelector('nav.nav')
      if (!anchor || !nav || window.scrollY <= 0)
        return false

      const top = anchor.getBoundingClientRect().top
      return top >= nav.getBoundingClientRect().bottom && top < window.innerHeight
    }, fragment)).toBe(true)
  }
})

test('friends and reading page displays both message card sections without overflow', async ({ page }) => {
  for (const { path, friendsHeading, readingHeading } of [
    { path: '/friends/', friendsHeading: '认识的朋友', readingHeading: '在看的博客' },
    { path: '/en/friends/', friendsHeading: 'People I Know', readingHeading: 'Blogs I Read' },
  ]) {
    await page.goto(path)
    await expect(page.locator('nav.toc')).toHaveCount(0)
    await expect(page.locator('main h1.sr-only')).toHaveCount(1)
    await expect(page.locator('.friends-header, .friends-anchors')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 2, name: friendsHeading })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: readingHeading })).toBeVisible()
    await expect(page.locator('section[aria-labelledby="friends"] .info-card')).toHaveCount(friendLinks.length)
    await expect(page.locator('section[aria-labelledby="reading"] .info-card')).toHaveCount(readingBlogs.length)
    await expect(page.locator('.info-card-rss').first()).toHaveAttribute('href', /^https:\/\//)
    await expect(page.locator('.site-info-card .site-copy-button')).toBeVisible()

    for (const viewport of [{ width: 1280, height: 800 }, { width: 320, height: 740 }]) {
      await page.setViewportSize(viewport)
      const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(hasHorizontalOverflow).toBe(false)
      await page.evaluate(() => document.fonts.ready)
      const clippedText = await page.locator('.info-card h3, .info-card p').evaluateAll(elements => elements
        .filter(el => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
        .map(el => el.textContent))
      expect(clippedText).toEqual([])

      const card = page.locator('section[aria-labelledby="reading"] .info-card').first()
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await card.locator('.info-card-link').click({ trial: true })
      await card.locator('.info-card-rss').click({ trial: true })
      const bodyHit = await card.locator('.info-card-message').evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('a')?.className
      })
      expect(bodyHit).toContain('info-card-link')
    }
  }

  for (const nonArticlePath of ['/', '/about/', '/en/about/', '/post/', '/blog/']) {
    await page.goto(nonArticlePath)
    await expect(page.locator('nav.toc')).toHaveCount(0)
  }

  await page.setViewportSize({ width: 1280, height: 800 })
  const firstHeadingTops: number[] = []
  for (const [routePath, selector] of [
    ['/', 'main h1'],
    ['/post/', 'main h2.section-title'],
    ['/blog/', 'main h2.section-title'],
    ['/media/', 'main h2.section-title'],
    ['/friends/', 'main h2.section-title'],
    ['/about/', 'main h2#about-me'],
  ] as const) {
    await page.goto(routePath)
    const top = await page.locator(selector).first().evaluate(el => Math.round(el.getBoundingClientRect().top))
    firstHeadingTops.push(top)
  }
  expect(new Set(firstHeadingTops).size).toBe(1)

  await page.goto('/blog/26-08-21-ai-text-watermarking/')
  await expect(page.locator('nav.toc')).toHaveCount(1)
  await expect(page.locator('.related-section .related-item')).toHaveCount(5)
  await expect(page.locator('.related-section a.card')).toHaveCount(0)
  await expect(page.locator('.post-pager-prev')).toBeVisible()
  await expect(page.locator('[data-random-post]')).toHaveAttribute('href', /^\/blog\/.+\/$/)
  await expect(page.locator('footer a[href*="qq.com"], footer a:has-text("QQ")')).toHaveCount(0)

  await page.goto('/blog/26-08-13-ai-tools/')
  const copyButton = page.locator('.code-copy-button').first()
  await expect(copyButton).toBeVisible()
  await expect(copyButton).toHaveText('')
  await expect(copyButton.locator('svg')).toHaveCount(1)
  await expect(copyButton).toHaveAttribute('aria-label', '复制代码')
})

test('the exchange invitation leads keyboard users to the copy action at large text sizes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/en/friends/')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  const button = page.getByRole('button', { name: 'Copy site information' })
  await expect(button).toBeVisible()
  const invitation = page.getByRole('link', { name: 'Exchange links View site info', exact: true })
  await invitation.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#site-info')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  // 锚点跳转可能仍在滚动，两处边界需要使用同一帧的视口坐标。
  const separated = await button.evaluate((element) => {
    const format = element.closest('.site-info-header')!.querySelector('.site-info-lang')!.getBoundingClientRect()
    const action = element.getBoundingClientRect()
    return format.right <= action.left || format.bottom <= action.top
  })
  expect(separated).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(button).toBeHidden()
})

test.describe('static site information', () => {
  test.use({ javaScriptEnabled: false })

  test('the YAML remains readable on screen and paper without inactive controls', async ({ page }) => {
    await page.goto('/friends/')
    const yaml = page.locator('.site-info-card code')
    await expect(yaml).toBeVisible()
    await expect(page.locator('.site-copy-button')).toBeHidden()
    await page.emulateMedia({ media: 'print' })
    await expect(yaml).toBeVisible()
    await expect(page.locator('nav[aria-label]').first()).toBeHidden()
    await expect(page.locator('.back-to-top')).toBeHidden()
    await expect(page.locator('.info-card').first()).toHaveCSS('break-inside', 'avoid')
  })
})

test('site information copies the displayed YAML in the current language', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/friends/')
  for (const [locale, home, feedback] of [
    ['zh-CN', 'https://mongorolls.cn/', '已复制'],
    ['en', 'https://mongorolls.cn/en/', 'Copied'],
  ]) {
    if (locale === 'en')
      await switchLanguage(page, locale)
    const card = page.locator('.site-info-card')
    const button = card.getByRole('button')
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(card.getByRole('status')).toHaveText(feedback)
    const yaml = await page.evaluate(() => navigator.clipboard.readText())
    expect(yaml).toBe(await card.locator('code').textContent())
    expect(yaml.split('\n')).toHaveLength(5)
    expect(yaml).toContain(`website: "${home}"`)
    expect(yaml).toContain(`rss: "${home}rss.xml"`)
    expect(yaml).toMatch(locale === 'en' ? /frontend engineering blog/ : /前端技术博客/)
    await expect(button).toBeFocused()
  }
})

test('about page displays now updates, book and game media cards, and heading anchors without overflow', async ({ page }) => {
  for (const [path, locale] of [['/about/', 'zh-CN'], ['/en/about/', 'en']] as const) {
    await page.goto(path)
    await expect(page.locator('nav.toc')).toHaveCount(0)
    await expect(page.locator('.about-now-item')).toHaveCount(nowUpdates.length)

    const nowHeading = page.locator('h2#about-me-now')
    const nowAnchor = nowHeading.locator('.heading-anchor')
    await expect(nowAnchor).toHaveAttribute('href', '#about-me-now')
    await nowHeading.hover()
    await expect(nowAnchor).toHaveCSS('opacity', '1')

    const bookCards = page.locator('section[aria-labelledby="about-me-books"] .media-card')
    await expect(bookCards.locator('.media-card-note')).toHaveText(recentBooks.map(book => book.note[locale]))
    await expect(bookCards.locator('.media-card-title')).toHaveText(recentBooks.map(book => book.title[locale]))

    const gameCards = page.locator('section[aria-labelledby="about-me-games"] .media-card')
    await expect(gameCards.locator('.media-card-note')).toHaveText(recentGames.map(game => game.note[locale]))
    await expect(gameCards.locator('.media-card-title')).toHaveText(recentGames.map(game => game.title[locale]))
    const links = await gameCards.locator('.media-card-link').evaluateAll(items => items.map(link => link.getAttribute('href')))
    expect(links).toEqual(recentGames.flatMap(game => game.href ? [game.href] : []))

    for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
      await page.setViewportSize(viewport)
      const fits = await page.locator('.media-card-note').evaluateAll(notes =>
        notes.every(note => note.scrollHeight <= note.clientHeight && note.scrollWidth <= note.clientWidth),
      )
      expect(fits).toBe(true)
      const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(hasHorizontalOverflow).toBe(false)
    }
  }
})

test('media page is accessible from nav, opens detail modal, and avoids overflow', async ({ page }) => {
  for (const { path, booksHeading, showsHeading, gamesHeading } of [
    { path: '/media/', booksHeading: '书', showsHeading: '影', gamesHeading: '游' },
    { path: '/en/media/', booksHeading: 'Books', showsHeading: 'Shows & Movies', gamesHeading: 'Games' },
  ]) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(path)
    await expect(page.locator('nav.toc')).toHaveCount(0)
    await expect(page.locator('main h1.sr-only')).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 2, name: booksHeading })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: showsHeading })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: gamesHeading })).toBeVisible()
    await expect(page.locator('nav .nav-link[href$="/media/"]')).toBeVisible()

    const ticket = page.locator('[data-media-card="yes-minister"]')
    const trigger = ticket.locator('[data-media-trigger]')
    await expect(ticket.locator('.media-card-kind')).toHaveText('TV · 1980')
    await ticket.click({ position: { x: 50, y: 60 } })
    const dialog = page.locator('#media-detail-dialog')
    await expect(dialog).toBeVisible()
    await expect(page.locator('#media-modal-date-value')).toHaveText('1980-02-25')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(trigger).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
      await page.setViewportSize(viewport)
      const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
      expect(hasHorizontalOverflow).toBe(false)
    }
  }
})

test('dark mode persists across ClientRouter navigations, language switches, and reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.evaluate(() => Object.assign(window, { themeNavMarker: true }))

  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  expect(await page.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--color-brand').trim())).toBe('185 65 14')

  await page.locator('#theme-toggle').click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(22, 22, 29)')
  expect(await page.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--color-brand').trim())).toBe('180 190 254')

  // Soft navigate to blog feed, then article detail, then switch locale
  await page.locator('nav .nav-link[href="/blog/"]').click()
  await expect(page).toHaveURL(/\/blog\/$/)
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(22, 22, 29)')

  await page.locator('.feed-title-link').first().click()
  await expect(page).toHaveURL(/\/blog\/.+\/$/)
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  await page.locator('a[hreflang]').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  expect(await page.evaluate(() => (window as Window & { themeNavMarker?: boolean }).themeNavMarker)).toBe(true)

  // Hard reload still preserves dark theme
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  // Toggle back to light and verify soft nav keeps light theme
  await page.locator('#theme-toggle').click()
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await page.locator('nav .nav-link[href="/en/post/"]').click()
  await expect(page).toHaveURL(/\/en\/post\/$/)
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
})

test('fonts, hero dimensions, and reading-time consistency match expectations', async ({ page }) => {
  await page.goto('/')

  const heroImg = page.locator('img.hero-image')
  await expect(heroImg).toHaveAttribute('width', '1600')
  await expect(heroImg).toHaveAttribute('height', '901')

  const bodyFont = await page.locator('body').evaluate(el => getComputedStyle(el).fontFamily)
  const headingFont = await page.locator('h1').first().evaluate(el => getComputedStyle(el).fontFamily)
  expect(bodyFont).toContain('Inter Variable')
  expect(headingFont).toContain('Inter Variable')

  // Verify reading time matches between /blog/ preview card and article detail page
  await page.goto('/blog/')
  const targetCard = page.locator('article.post-feed-item', { has: page.locator('a[href="/blog/26-02-25-typescript/"]') })
  const feedStatsText = await targetCard.locator('.feed-stats').textContent()
  const feedMinutes = feedStatsText?.match(/(\d+)\s*分钟/)?.[1]
  expect(feedMinutes).toBeTruthy()

  await page.goto('/blog/26-02-25-typescript/')
  const detailText = await page.locator('article header').textContent()
  const detailMinutes = detailText?.match(/(\d+)\s*分钟阅读/)?.[1]
  expect(detailMinutes).toBe(feedMinutes)

  // Verify Tailwind v4 prose typography rules (headings, blockquote sans, Shiki code monospace)
  await page.goto('/style/')
  const proseHeadingFont = await page.locator('.prose h2').first().evaluate(el => getComputedStyle(el).fontFamily)
  const proseParagraphFont = await page.locator('.prose > p').first().evaluate(el => getComputedStyle(el).fontFamily)
  const proseBlockquoteFont = await page.locator('.prose blockquote p').first().evaluate(el => getComputedStyle(el).fontFamily)
  const proseCodeTokenFont = await page.locator('.prose pre code span').first().evaluate(el => getComputedStyle(el).fontFamily)
  expect(proseHeadingFont).toContain('Inter Variable')
  expect(proseParagraphFont).toContain('Inter Variable')
  expect(proseBlockquoteFont).toContain('Inter Variable')
  expect(proseCodeTokenFont).toContain('Fira Code')
  await expect(page.locator('.prose h2').first()).toHaveCSS('font-size', '24px')
  await expect(page.locator('.prose h2').first()).toHaveCSS('font-weight', '600')
  await expect(page.locator('.prose > p').first()).toHaveCSS('font-size', '16px')
})

test('code copy rebinds to the current language after client navigation', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/style/')

  for (const [label, copied] of [['复制代码', '已复制'], ['Copy code', 'Copied']]) {
    const block = page.locator('.code-block-wrapper').first()
    const button = block.getByRole('button', { name: label })
    const code = await block.locator('pre code').textContent()
    await button.click()
    await expect(block.getByRole('button')).toHaveAccessibleName(copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code)
    if (label === '复制代码') {
      await page.locator('a[hreflang]').click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    }
  }
})

test('theme toggle returns to system colors on mobile with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  const button = page.locator('#theme-toggle')
  await expect(button).toHaveAccessibleName('切换到浅色')
  await button.press('Enter')
  await expect(button).toHaveAccessibleName('切换到深色')
  await expect(page.locator('html')).not.toHaveClass(/theme-reveal/)
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('light')
  await page.reload()
  await expect(button).toHaveAccessibleName('切换到深色')
  await button.press('Space')
  await expect(button).toHaveAccessibleName('切换到浅色')
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull()
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(button).toHaveAccessibleName('切换到深色')
})
