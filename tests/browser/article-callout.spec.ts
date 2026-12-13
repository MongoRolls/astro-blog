import { expect, test } from '@playwright/test'

const cases = [
  { path: '/blog/25-02-22-ad/', width: 390, dark: true },
  { path: '/en/blog/25-02-22-ad/', width: 1280, dark: false },
] as const

for (const { path, width, dark } of cases) {
  test(`article callouts align and keep their spacing at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' })
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
      ? route.continue()
      : route.abort())
    await page.goto(path)
    const cards = page.locator('.article-prose aside.article-callout')
    await expect(cards).toHaveCount(4)
    await expect(cards.first().locator('.callout-icon')).toHaveAttribute('aria-hidden', 'true')
    await expect(cards.first().locator('.callout-body > p')).toHaveCount(2)

    const layout = await cards.evaluateAll((elements) => {
      const [, first, second, third] = elements
      const prose = first.parentElement!.getBoundingClientRect()
      const icon = third.querySelector('.callout-icon')!.getBoundingClientRect()
      const body = third.querySelector('.callout-body')!
      const bounds = third.getBoundingClientRect()
      return {
        gap: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
        fits: bounds.left >= prose.left && bounds.right <= prose.right && body.scrollWidth === body.clientWidth,
        iconBeforeText: icon.right < body.getBoundingClientRect().left,
        paddingStart: Number.parseFloat(getComputedStyle(third).paddingInlineStart),
        firstParagraphMargin: getComputedStyle(body.firstElementChild!).marginBlockStart,
        lastParagraphMargin: getComputedStyle(body.lastElementChild!).marginBlockEnd,
      }
    })
    expect(layout.gap).toBeGreaterThanOrEqual(8)
    expect(layout.gap).toBeLessThanOrEqual(16)
    expect(layout.fits).toBe(true)
    expect(layout.iconBeforeText).toBe(true)
    expect(layout.paddingStart).toBeGreaterThanOrEqual(14)
    expect(layout.firstParagraphMargin).toBe('0px')
    expect(layout.lastParagraphMargin).toBe('0px')
  })
}
