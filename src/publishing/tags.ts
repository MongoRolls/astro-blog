import type { CollectionEntry } from 'astro:content'

function slugify(input?: string) {
  if (!input)
    return ''

  return input
    .trim()
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const TAG_TONE_COUNT = 5

export interface PostTagBadge {
  name: string
  id: string
  tone: number
}

function getTagTone(tagId: string) {
  let hash = 0
  for (const char of tagId) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 2147483647
  }
  return hash % TAG_TONE_COUNT
}

export function getPostTagBadges(rawTags?: string[]): PostTagBadge[] {
  const seen = new Set<string>()
  const tags: PostTagBadge[] = []

  for (const rawTag of rawTags ?? []) {
    if (!rawTag)
      continue
    const id = slugify(rawTag)
    if (!id || seen.has(id))
      continue
    seen.add(id)
    tags.push({ name: rawTag, id, tone: getTagTone(id) })
  }

  return tags
}

// posts 已按发布时间倒序；稳定排序让相同重合度（含零重合）沿用归档顺序。
export function getRelatedPostLists(posts: CollectionEntry<'blog'>[], limit = 5) {
  const entries = posts.map(post => ({
    post,
    tagIds: new Set(post.data.tags.map(slugify).filter(Boolean)),
  }))
  return entries.map(current =>
    entries
      .filter(candidate => candidate.post.id !== current.post.id)
      .map(({ post, tagIds }) => ({ post, overlap: current.tagIds.intersection(tagIds).size }))
      .sort((a, b) => b.overlap - a.overlap)
      .slice(0, limit)
      .map(({ post }) => post),
  )
}
