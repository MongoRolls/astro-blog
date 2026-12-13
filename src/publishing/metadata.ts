import type { Locale } from '../i18n/config'
import { slug as githubSlug } from 'github-slugger'

interface RoutableEntry {
  id: string
  data: { lang: Locale, route?: string, slug?: string, translationKey?: string }
}

export function getContentSlug({ id, data }: RoutableEntry) {
  const explicit = data.route ?? data.slug
  if (explicit !== undefined)
    return explicit.normalize()
  // 沿用 Astro glob 的文件名规则：目录中的 index 指向目录本身。
  const segments = id.replace(/\.mdx?$/, '').split('/').map(segment => githubSlug(segment))
  if (segments.length > 1 && segments.at(-1) === 'index')
    segments.pop()
  return segments.at(-1)!.normalize()
}

export function getRouteParameter(entry: RoutableEntry, collection: 'blog' | 'pages') {
  if (entry.id.startsWith('en/') && entry.data.lang !== 'en')
    throw new Error(`${entry.id} 位于英文内容目录。请在 frontmatter 设置 lang: en；中文稿件放在 en/ 目录之外。`)
  const slug = getContentSlug(entry)
  const segments = slug.split('/')
  if (/[?#%\\\t\r\n]/.test(slug) || segments.some(part => !part.trim() || part === '.' || part === '..')) {
    throw new Error(`${entry.id} 的内容路径 ${JSON.stringify(slug)} 无法稳定生成 URL。请填写相对路径（如 my-guide）；中文和空格直接书写，不要使用 URL 转义、查询参数或片段。`)
  }
  if (collection === 'blog' && segments.length !== 1)
    throw new Error(`${entry.id} 的文章路径 ${JSON.stringify(slug)} 含有斜线。/blog/[id] 只接收一段路径，例如 my-guide。`)
  if (collection === 'pages' && segments[0] === 'en')
    throw new Error(`${entry.id} 的页面路径 ${JSON.stringify(slug)} 使用了保留的英语前缀。请去掉 en/ 前缀；英文页面由 lang: en 自动添加 /en/。`)
  return slug
}

export function indexTranslations<Entry extends RoutableEntry>(entries: Entry[]) {
  const variants = new Map<string, Entry>()
  function key(entry: Entry, locale: Locale) {
    return `${locale}:${entry.data.translationKey?.trim() || getContentSlug(entry)}`
  }
  for (const entry of entries) {
    const id = key(entry, entry.data.lang)
    const existing = variants.get(id)
    if (existing)
      throw new Error(`译文标识 ${id} 重复：${existing.id}、${entry.id}。同一作品在每种语言只能关联一个页面。`)
    variants.set(id, entry)
  }
  return (entry: Entry, locale: Locale) => variants.get(key(entry, locale)) ?? null
}

interface SummaryFields {
  excerpt?: string
  description?: string
  seo?: { description?: string }
}

export function getPostExcerpt(data: SummaryFields) {
  return data.excerpt?.trim() || data.description?.trim() || data.seo?.description?.trim() || undefined
}

export function getPostMetaDescription(data: SummaryFields) {
  return data.seo?.description?.trim() || getPostExcerpt(data)
}
