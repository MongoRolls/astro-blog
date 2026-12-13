import { expect, test } from '@playwright/test'

test('failed citation icons advance through their sources across language switches', async ({ page }) => {
  const icon = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="8"/></svg>'
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.hostname === '127.0.0.1')
      return route.continue()
    if (url.href === 'https://icons.duckduckgo.com/ip3/antigravity.google.ico') {
      return route.fulfill({ contentType: 'image/svg+xml', body: icon })
    }
    return route.abort()
  })

  await page.goto('/blog/26-08-13-ai-tools/')
  for (const locale of ['zh-CN', 'en']) {
    if (locale === 'en') {
      await page.locator('a[hreflang="en"]').focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
    }
    const body = page.locator('article-link-previews .article-prose')
    const link = body.locator('a[href="https://antigravity.google"]').first()
    await link.scrollIntoViewIfNeeded()
    const image = link.locator('img.link__icon')
    await expect(image).toHaveAttribute('src', 'https://icons.duckduckgo.com/ip3/antigravity.google.ico')
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(16)

    const textLink = body.locator('a[href="https://codexradar.com/"]').first()
    await textLink.scrollIntoViewIfNeeded()
    await expect(textLink.locator('img.link__icon')).toHaveCount(0)
    await expect(textLink).toHaveText(/Codex/i)
    await textLink.focus()
    const card = page.locator('#article-link-preview')
    await expect(card).toBeVisible()
    await expect(card.locator('.citation-open')).toHaveAttribute('href', 'https://codexradar.com/')
    await page.keyboard.press('Tab')
    await expect(card.locator('.citation-open')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(card).toBeHidden()
    await expect(textLink).toBeFocused()
  }
})

test('internal citations use the target language and load their cover when opened', async ({ page }) => {
  await page.route('https://**/*', route => route.abort())

  for (const prefix of ['', '/en']) {
    const target = `${prefix}/blog/26-08-17-hermes/`
    await page.goto(target)
    const title = await page.locator('article h1').textContent()
    const description = await page.locator('meta[name="description"]').getAttribute('content')

    await page.goto(`${prefix}/blog/26-08-13-ai-tools/`)
    const card = page.locator('#article-link-preview')
    const cover = card.locator(`img[data-cover="${target}"]`)
    const source = await cover.getAttribute('data-src')
    expect(source).toBeTruthy()
    await expect(cover).not.toHaveAttribute('src')

    const fragment = `${target}#hermes-agent`
    const link = page.locator(`.article-prose a[data-preview-link][href="${fragment}"]`)
    await link.scrollIntoViewIfNeeded()
    await link.focus()
    await expect(card).toBeVisible()
    await expect(card.locator('.citation-title')).toHaveText(title!)
    await expect(card.locator('#citation-summary')).toHaveText(description!)
    await expect(card.locator('.citation-open')).toHaveAttribute('href', new URL(fragment, page.url()).href)
    await expect(cover).toHaveAttribute('src', source!)
  }
})
