interface Draft {
  body: string
  nick: string
  website: string
  token: string
  receipt: string
  needsEmail: boolean
}

// Keep the existing per-tab keys. When storage is unavailable, switching
// between reply targets should still preserve drafts on the current page.
export function commentDrafts(thread: string, storage = () => sessionStorage) {
  const fallback = new Map<string, string | null>()
  const keyFor = (parent: string | null) => `mc/${thread}/${parent || 'main'}`

  function read(parent: string | null): Draft {
    const key = keyFor(parent)
    let data: Partial<Draft> | null = null
    try {
      const value = fallback.has(key) ? fallback.get(key) : storage().getItem(key)
      data = value ? JSON.parse(value) : null
    }
    catch {}
    return {
      body: typeof data?.body === 'string' ? data.body : '',
      nick: typeof data?.nick === 'string' ? data.nick : '',
      website: typeof data?.website === 'string' ? data.website : '',
      token: typeof data?.token === 'string' ? data.token : '',
      receipt: typeof data?.receipt === 'string' ? data.receipt : '',
      needsEmail: data?.needsEmail === true,
    }
  }

  function write(parent: string | null, draft: Draft) {
    const key = keyFor(parent)
    // Only persist the reminder, never the private email itself.
    const { body, nick, website, token, receipt, needsEmail } = draft
    const value = body || nick || website
      ? JSON.stringify({ body, nick, website, token, receipt, needsEmail })
      : null
    try {
      if (value === null)
        storage().removeItem(key)
      else
        storage().setItem(key, value)
      fallback.delete(key)
    }
    catch {
      fallback.set(key, value)
    }
  }

  return { read, write }
}
