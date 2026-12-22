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
  const valid = new Set<string>()
  for (const row of value) {
    const path = new Set<string>()
    let current = row
    while (!valid.has(current.id)) {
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
    for (const id of path)
      valid.add(id)
  }
  return [...value].sort((a, b) => a.created - b.created || a.id.localeCompare(b.id))
}
export function readSnapshot(value: unknown, thread: string, minimumVersion: number) {
  const data = value as { thread?: unknown, version?: unknown, comments?: unknown } | null
  if (!data || data.thread !== thread || typeof data.version !== 'number'
    || !Number.isSafeInteger(data.version) || data.version < 0 || data.version < minimumVersion) {
    throw new Error('Invalid or stale comment snapshot')
  }
  return { version: data.version, comments: validateMessages(data.comments) }
}
