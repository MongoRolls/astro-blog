import type { ImageMetadata } from 'astro'
import type { CollectionEntry } from 'astro:content'
import { cacheDir, outDir } from 'astro:config/server'
import { COVER_HEIGHT, COVER_WIDTH, getPostCoverSrc, ossAsset } from '../config/image'
import { getPostMetaDescription } from '../publishing/metadata'
import { automaticLinkPreview } from './automatic-link-image.mjs'
import { citationImageLayout } from './citation-card.mjs'
import { linkImageFilename } from './link-image-filename.mjs'
import { normalizeUrl } from './link-metadata'

export interface ArticlePreviewSources {
  hrefs: string[]
  configured?: CollectionEntry<'blog'>['data']['linkPreviews']
  postsByPath: ReadonlyMap<string, CollectionEntry<'blog'>>
}

interface Preview {
  title?: string
  summary?: string
  sourceSummary?: string
  cover?: { src: string, width?: number, height?: number }
}

const images = import.meta.glob<ImageMetadata>('../assets/link-previews/*.webp', { eager: true, import: 'default' })

// 封面仅允许本站资源路径和自有 OSS 文件地址。
function coverSrc(cover: string | undefined, base: URL) {
  const url = cover && URL.parse(cover, base)
  if (!url)
    return
  if (url.origin === base.origin && !url.pathname.startsWith('//'))
    return url.pathname + url.search
  if (url.href.startsWith(`${ossAsset()}/`))
    return url.href
}

async function getExternalPreviews(base: URL, hrefs: Set<string>, configured: ArticlePreviewSources['configured']) {
  const suppliedByHref = new Map(Object.entries(configured ?? {})
    .filter(([href]) => URL.canParse(href))
    .map(([href, value]) => [new URL(href).href, value] as const))
  return Promise.all([...hrefs].map(async (href) => {
    const supplied = suppliedByHref.get(href)
    const pinned = images[`../assets/link-previews/${linkImageFilename(href)}`]
    const configuredSrc = coverSrc(supplied?.image, base)
    const fixed = configuredSrc ? { src: configuredSrc } : pinned
    const remote = fixed && supplied?.title && supplied.description
      ? undefined
      : await automaticLinkPreview(href, { cacheDir, outDir, dev: import.meta.env.DEV, includeImage: !fixed })
    if (fixed || supplied || remote) {
      return [href, {
        title: supplied?.title || remote?.title,
        summary: supplied?.description,
        sourceSummary: remote?.summary,
        cover: fixed ?? remote?.cover,
      }] as const
    }
  }))
}

export async function getArticlePreviews(base: URL, { hrefs, configured, postsByPath }: ArticlePreviewSources) {
  const previews = new Map<string, Preview>()
  const external = new Set<string>()
  for (const value of hrefs) {
    const href = normalizeUrl(value.trim())
    if (!href || href.startsWith('#'))
      continue
    const url = URL.parse(href, base)
    if (!url || !/^https?:$/.test(url.protocol))
      continue
    if (url.origin !== base.origin) {
      external.add(url.href)
      continue
    }

    const path = url.pathname.replace(/\/?$/, '/')
    const post = postsByPath.get(path)
    if (!post || previews.has(path))
      continue
    const src = coverSrc(getPostCoverSrc(post.data), base)
    previews.set(path, {
      title: post.data.title,
      summary: getPostMetaDescription(post.data),
      cover: src ? { src, width: COVER_WIDTH, height: COVER_HEIGHT } : undefined,
    })
  }

  // Promise.all 保留正文顺序，构建产物不受远端响应先后影响。
  for (const entry of await getExternalPreviews(base, external, configured)) {
    if (entry)
      previews.set(...entry)
  }

  const metadata: Record<string, Omit<Preview, 'cover'>> = {}
  const covers = []
  for (const [key, { cover, ...text }] of previews) {
    metadata[key] = text
    if (cover) {
      const { src, width, height } = cover
      covers.push({
        key,
        src,
        layout: citationImageLayout(width, height),
        ratio: width && height ? width / height : undefined,
      })
    }
  }
  return { metadata, covers }
}
