const COPY_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>'
const SUCCESS_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>'
const ERROR_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>'

function fallbackCopy(text: string) {
  const previouslyFocused = document.activeElement as HTMLElement | null
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  try {
    textarea.select()
    if (!document.execCommand('copy'))
      throw new Error('浏览器不支持复制操作')
  }
  finally {
    textarea.remove()
    previouslyFocused?.focus({ preventScroll: true })
  }
}

async function copyText(text: string, signal: AbortSignal) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return
    }
    catch {
      // 权限受限时继续尝试兼容方案。
    }
  }

  signal.throwIfAborted()
  fallbackCopy(text)
}

function setButtonState(
  button: HTMLButtonElement,
  state: 'idle' | 'success' | 'error',
  label: string,
) {
  button.innerHTML = state === 'success'
    ? SUCCESS_ICON
    : state === 'error'
      ? ERROR_ICON
      : COPY_ICON
  button.setAttribute('aria-label', label)
  button.setAttribute('title', label)
  if (state === 'idle')
    button.removeAttribute('data-state')
  else
    button.dataset.state = state
}

function createCopyButton(copyLabel: string) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'code-copy-button'
  button.dataset.pagefindIgnore = 'all'
  setButtonState(button, 'idle', copyLabel)
  return button
}

export function initCodeBlockCopy(signal: AbortSignal) {
  const blocks = document.querySelectorAll<HTMLElement>('.prose pre')
  if (blocks.length === 0)
    return

  const resetTimers = new Set<number>()
  const labels = document.querySelector<HTMLElement>('[data-code-copy-label]')?.dataset
  const copyLabel = labels?.codeCopyLabel ?? 'Copy code'
  const copiedLabel = labels?.codeCopiedLabel ?? 'Copied'
  const failedLabel = labels?.codeCopyFailedLabel ?? 'Copy failed'

  blocks.forEach((pre) => {
    if (pre.parentElement?.classList.contains('code-block-wrapper'))
      return

    const wrapper = document.createElement('div')
    wrapper.className = 'code-block-wrapper'
    pre.before(wrapper)
    wrapper.append(pre, createCopyButton(copyLabel))
  })

  document.addEventListener('click', async (event) => {
    const target = event.target
    if (!(target instanceof Element))
      return

    const button = target.closest<HTMLButtonElement>('.code-copy-button')
    if (!button)
      return

    const code = button.parentElement?.querySelector('pre code')
    if (!code)
      return

    button.disabled = true
    try {
      await copyText(code.textContent ?? '', signal)
      if (signal.aborted)
        return
      setButtonState(button, 'success', copiedLabel)
    }
    catch (error) {
      if (signal.aborted)
        return
      console.warn('代码复制失败:', error)
      setButtonState(button, 'error', failedLabel)
    }

    const timer = window.setTimeout(() => {
      setButtonState(button, 'idle', copyLabel)
      button.disabled = false
      resetTimers.delete(timer)
    }, 2000)
    resetTimers.add(timer)
  }, { signal })

  signal.addEventListener('abort', () => {
    resetTimers.forEach(timer => window.clearTimeout(timer))
    resetTimers.clear()
  }, { once: true })
}
