export interface Message {
  id: string
  body: string
  parent: string | null
  root: string
  nick: string
  website?: string
  created: number
  owner: number
}
export function isCommentId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9-]+$/i.test(value)
}
export function isMessage(value: unknown): value is Message {
  const m = value as Partial<Message> | null | undefined
  return Boolean(m
    && isCommentId(m.id) && isCommentId(m.root)
    && (m.parent === null || isCommentId(m.parent))
    && typeof m.body === 'string' && typeof m.nick === 'string'
    && typeof m.created === 'number' && Number.isFinite(new Date(m.created).getTime())
    && (m.owner === 0 || m.owner === 1))
}
export function validateMessages(value: unknown): Message[] {
  if (!Array.isArray(value) || !value.every(isMessage))
    throw new Error('Invalid comment list')
  const byId = new Map(value.map(m => [m.id, m]))
  if (byId.size !== value.length)
    throw new Error('Duplicate comment')
  const positions = new Map<string, { time: number, depth: number }>()
  for (const row of value) {
    const path = new Set<string>()
    let current = row
    while (!positions.has(current.id)) {
      if (path.has(current.id) || current.root !== row.root)
        throw new Error('Invalid comment ancestry')
      path.add(current.id)
      if (current.parent === null) {
        if (current.root !== current.id)
          throw new Error('Invalid comment root')
        break
      }
      const parent = byId.get(current.parent)
      if (!parent || parent.root !== current.root)
        throw new Error('Missing comment parent')
      current = parent
    }
    // A reply can share its parent's millisecond or predate it after import.
    // Resolve ancestors first without recursing on deeply nested discussions.
    for (const id of [...path].reverse()) {
      const message = byId.get(id)!
      const parent = message.parent ? positions.get(message.parent) : undefined
      positions.set(id, {
        time: parent ? Math.max(parent.time, message.created) : message.created,
        depth: parent ? parent.depth + 1 : 0,
      })
    }
  }
  return [...value].sort((a, b) => {
    const left = positions.get(a.id)!
    const right = positions.get(b.id)!
    return left.time - right.time || left.depth - right.depth || a.id.localeCompare(b.id)
  })
}
export function readSnapshot(value: unknown, thread: string, minimumVersion: number) {
  const data = value as { thread?: unknown, version?: unknown, comments?: unknown } | null
  if (!data || data.thread !== thread || typeof data.version !== 'number'
    || !Number.isSafeInteger(data.version) || data.version < 0 || data.version < minimumVersion) {
    throw new Error('Invalid or stale comment snapshot')
  }
  return { version: data.version, comments: validateMessages(data.comments) }
}

export function withPublishedComment(snapshot: { version: number, comments: Message[] }, row: Message) {
  const others = snapshot.comments.filter(m => m.id !== row.id)
  // Publishing a new row advances the thread revision at least once. A replay
  // may return an already visible row, which does not advance it again.
  const added = others.length === snapshot.comments.length
  return {
    version: snapshot.version + (added ? 1 : 0),
    comments: validateMessages([...others, row]),
  }
}

export function publicWebsite(value: unknown) {
  if (typeof value !== 'string')
    return
  const authority = /^https?:\/\/([^/?#\\]+)/i.exec(value)?.[1]
  if (!authority || authority.endsWith(':') || authority.includes('@') || /[\s\\]/.test(value))
    return
  try {
    const url = new URL(value)
    if (url.hostname && url.port !== '0' && (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password)
      return url.href
  }
  catch {}
}

// Match the public Go endpoint before making a request.
export function reservedNickname(value: string) {
  return /^(?:mongorolls|博主|admin)$/i.test(value.normalize('NFKC').trim())
}

export function hasTooManyLinks(value: string) {
  return (value.match(/https?:\/\//gi)?.length ?? 0) > 3
}

export function sameComments(a: Message[], b: Message[]) {
  return a.length === b.length && a.every((row, i) => {
    const other = b[i]
    return row.id === other.id && row.parent === other.parent && row.root === other.root
      && row.body === other.body && row.nick === other.nick && row.website === other.website
      && row.owner === other.owner && row.created === other.created
  })
}
