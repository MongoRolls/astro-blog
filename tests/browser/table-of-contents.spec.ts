import { expect, test } from '@playwright/test'

test('文章目录按侧栏可见性启用，切换宽度和文章后跟随当前标题', async ({ page }) => {
  await page.route('https://**/*', route => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/blog/regexp/')
  const toc = page.locator('nav.toc')
  await expect(toc).toBeHidden()
  await expect(toc).not.toHaveAttribute('data-ready')

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(toc).toHaveAttribute('data-ready')
  await expect(toc.locator('[aria-current="location"]')).toHaveCount(1)
  const toggle = toc.locator('.toc-toggle').first()
  const branch = toc.locator('.toc-branch').first()
  // 折叠项也需从键盘焦点序列中移除。
  if (await toggle.getAttribute('aria-expanded') !== 'true')
    await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(branch).toHaveAttribute('inert')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(toc).not.toHaveAttribute('data-ready')
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect(page.locator('[data-back-to-top]')).toBeVisible()

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(toc).toHaveAttribute('data-ready')
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  await expect(toc.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  await expect(page.locator('[data-back-to-top]')).toBeHidden()
  await toc.locator('.toc-top').click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  await page.locator('a[hreflang="en"]').click()
  await expect(toc).toHaveAttribute('data-ready')
  await expect(toc.getByRole('progressbar')).toHaveAccessibleName('Reading progress')
  await expect(toc.locator('[aria-current="location"]')).toHaveCount(1)
})
