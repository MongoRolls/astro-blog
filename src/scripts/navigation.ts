export function initNavigation(signal: AbortSignal) {
  const menu = document.querySelector<HTMLElement>('.menu[popover]')
  const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')
  if (!menu || !toggle || typeof menu.hidePopover !== 'function')
    return

  // 浏览器负责开关、light dismiss、Escape 与键盘语义；只补充跨断点和软导航。
  let compact = toggle.getClientRects().length > 0
  const layout = new ResizeObserver(() => {
    const next = toggle.getClientRects().length > 0
    if (next === compact)
      return
    const focusWasInside = menu.contains(document.activeElement)
    compact = next
    if (menu.matches(':popover-open'))
      menu.hidePopover()
    if (compact && focusWasInside)
      toggle.focus({ preventScroll: true })
  })
  layout.observe(toggle)
  menu.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a') && menu.matches(':popover-open'))
      menu.hidePopover()
  }, { signal })
  signal.addEventListener('abort', () => layout.disconnect(), { once: true })
}
