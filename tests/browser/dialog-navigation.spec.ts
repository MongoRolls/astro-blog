import { expect, test } from '@playwright/test'

test.use({ hasTouch: true })

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue()
    : route.abort())
})

test('书影音详情内可以键盘搜索，并逐层返回触发位置', async ({ page, browserName }) => {
  await page.goto('/en/media/')
  const trigger = page.locator('[data-media-trigger="yes-minister"]')
  const media = page.locator('#media-detail-dialog')
  const search = page.locator('#search-box')
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(media).toBeVisible()
  const origin = await page.evaluateHandle(() => document.activeElement)
  await page.keyboard.press('Control+k')
  await expect(search).toBeVisible()
  await expect(page.locator('#search-input')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(search).toBeHidden()
  await expect(media).toBeVisible()
  expect(await origin.evaluate(el => el === document.activeElement)).toBe(true)
  await origin.dispose()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(media).toBeHidden()

  await page.locator('#search-icon').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.locator('a[hreflang]')).toBeFocused()
})

test('移动菜单可回首页，搜索、即时 Tab 及放大字号后仍能定位导航', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 390, height: 740 })
  await page.goto('/en/media/')
  const toggle = page.locator('.menu-toggle')
  const home = page.locator('.home-link')
  await toggle.tap()
  await home.focus()
  await page.keyboard.press('Control+k')
  await expect(page.locator('#search-input')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(toggle).toBeFocused()
  await toggle.tap()
  await home.focus()
  await page.keyboard.press('Escape')
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.locator('#search-icon')).toBeFocused()

  await page.setViewportSize({ width: 800, height: 740 })
  await expect(toggle).toBeHidden()
  await page.addStyleTag({ content: 'html { font-size: 200%; }' })
  await expect(toggle).toBeVisible()
  await toggle.tap()
  await expect(home).toHaveAccessibleName('Back to home')
  await home.tap()
  await expect(page).toHaveURL(/\/en\/$/)
})

test.describe('无脚本导航', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 320, height: 700 } })

  test('手机可以直接访问首页、栏目及另一种语言', async ({ page }) => {
    await page.goto('/en/post/')
    await expect(page.locator('#search-icon')).toBeHidden()
    await expect(page.locator('#theme-toggle')).toBeHidden()
    await expect(page.locator('.menu-toggle')).toBeHidden()
    await page.locator('.home-link').tap()
    await expect(page).toHaveURL(/\/en\/$/)
    await page.locator('nav .nav-link[href="/en/media/"]').tap()
    await page.locator('nav a[hreflang]').tap()
    await expect(page).toHaveURL(/\/media\/$/)
    expect(await page.locator('html').getAttribute('lang')).toBe('zh-CN')
  })
})

test('输入法确认后才检索，从结果打开当前页面的锚点会关闭搜索', async ({ page }) => {
  await page.route('**/pagefind/pagefind.js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `export function createInstance() {
      return { init: async () => {}, destroy: async () => {}, search: async (query) => {
        window.queries = [...(window.queries || []), query]
        return { results: [{ data: async () => ({ meta: { title: '游' }, url: '/media/#media-games', excerpt: '游戏' }) }] }
      } }
    }`,
  }))
  await page.goto('/media/')
  await page.locator('[data-media-trigger]').first().focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#media-detail-dialog')).toBeVisible()
  await page.keyboard.press('Control+k')
  const input = page.locator('#search-input')
  await input.dispatchEvent('compositionstart')
  await input.fill('you')
  // 等过防抖间隔，确认提交前不会加载引擎或发出查询。
  await page.waitForTimeout(350)
  const queries = () => page.evaluate(() => (window as Window & { queries?: string[] }).queries)
  expect(await queries()).toBeUndefined()
  await input.fill('游')
  await input.dispatchEvent('compositionend')
  await page.locator('.search-result a').focus()
  await page.keyboard.press('Enter')
  expect(await queries()).toEqual(['游'])
  await expect(page).toHaveURL(/#media-games$/)
  await expect(page.locator('#search-box')).toBeHidden()
  await expect(page.locator('#media-detail-dialog')).toBeHidden()
})
