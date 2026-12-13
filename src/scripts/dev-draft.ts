/** 草稿仅随当前开发标签页存活。浏览器限制本地存储时，原文件仍可正常保存。 */
export function createDevDraft(name: string) {
  const key = `astro-blog:${name}`
  return {
    read(): unknown {
      try {
        const raw = sessionStorage.getItem(key)
        return raw ? JSON.parse(raw) : undefined
      }
      catch {
        return undefined
      }
    },
    write(value: unknown) {
      try {
        sessionStorage.setItem(key, JSON.stringify(value))
        return true
      }
      catch {
        return false
      }
    },
    clear() {
      try {
        sessionStorage.removeItem(key)
      }
      catch {}
    },
  }
}
