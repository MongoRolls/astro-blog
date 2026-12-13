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

export async function copyText(text: string, signal: AbortSignal) {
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

/** 复制按钮共享反馈时序。带图标的按钮以 data-copy-label 标出可替换的文字。 */
export function bindCopyButton(button: HTMLButtonElement, text: string, signal: AbortSignal, status: HTMLElement) {
  const label = button.querySelector('[data-copy-label]') ?? button
  const { labelDefault, labelSuccess, labelFailed } = button.dataset
  let copying = false
  let timer: number | undefined

  function reset() {
    delete button.dataset.state
    label.textContent = labelDefault ?? ''
    status.textContent = ''
  }

  reset()
  button.addEventListener('click', async () => {
    if (copying)
      return
    copying = true
    window.clearTimeout(timer)
    let success = true
    try {
      await copyText(text, signal)
    }
    catch {
      success = false
    }
    copying = false
    if (signal.aborted)
      return
    button.dataset.state = success ? 'success' : 'error'
    label.textContent = status.textContent = (success ? labelSuccess : labelFailed) ?? ''
    timer = window.setTimeout(reset, 2000)
  }, { signal })
  signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
}
