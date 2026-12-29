/**
 * 巡检已发布博客文章的封面图与本地暂存图片是否符合规范：
 *   pnpm cover:audit [--strict]
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { parseFrontmatter } from 'astro/markdown'
import sharp from 'sharp'
import { COVER_HEIGHT, COVER_WIDTH, DEFAULT_OG_IMAGE, MAX_COVER_BYTES, ossAsset } from '../src/config/image-assets.mjs'
import { getContentSlug } from '../src/publishing/metadata.ts'

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const blogDirectory = path.join(rootDirectory, 'src/content/blog')
const stagedBlogDirectory = path.join(rootDirectory, 'public/blog')
const { values: { strict, help } } = parseArgs({
  options: {
    strict: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
})
if (help) {
  console.log('用法：pnpm cover:audit [--strict]；严格模式将警告视为失败。')
  process.exit(0)
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const fullPath = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(fullPath) : [fullPath]
  }))
  return files.flat().sort()
}

const ossRoot = `${ossAsset()}/`

function normalizeCoverForCompare(src) {
  return src.startsWith(ossRoot) ? src.slice(ossRoot.length) : src
}

async function auditPosts() {
  const files = (await walk(blogDirectory)).filter(file => /\.(?:md|mdx)$/.test(file))
  const posts = []

  for (const file of files) {
    const content = await readFile(file, 'utf8')
    const rel = path.relative(blogDirectory, file).split(path.sep).join('/')
    let meta
    try {
      meta = parseFrontmatter(content).frontmatter
    }
    catch (error) {
      throw new Error(`无法解析 ${rel} 的 frontmatter：${error.message}`)
    }
    if (meta.draft || new Date(meta.publishDate).getTime() > Date.now())
      continue
    const translationKey = meta.translationKey ?? getContentSlug({ id: rel, data: meta })
    const image = meta.seo?.image
    posts.push({
      file: rel,
      translationKey,
      coverSrc: image?.src?.trim() || meta.image?.trim() || '',
      coverAlt: image?.alt?.trim(),
      usesLegacyTopImage: !image?.src && Boolean(meta.image),
    })
  }

  const errors = []
  const warnings = []
  const byCover = new Map()
  const byTranslation = new Map()

  for (const post of posts) {
    const group = byTranslation.get(post.translationKey) ?? []
    group.push(post)
    byTranslation.set(post.translationKey, group)

    if (!post.coverSrc) {
      warnings.push(`缺少封面: ${post.file}`)
      continue
    }

    if (post.coverSrc.includes('imageplaceholder'))
      errors.push(`禁止写入占位图: ${post.file} -> ${post.coverSrc}`)

    if (post.coverSrc.includes('public/blog'))
      errors.push(`禁止引用本地 public/blog 路径: ${post.file} -> ${post.coverSrc}`)

    if (post.coverSrc.includes('/img/'))
      warnings.push(`仍使用旧 /img/ 路径: ${post.file} -> ${post.coverSrc}`)

    if (!post.coverAlt)
      errors.push(`缺少 seo.image.alt: ${post.file}`)

    if (post.usesLegacyTopImage)
      warnings.push(`建议改用 seo.image 字段: ${post.file}`)

    const normalized = normalizeCoverForCompare(post.coverSrc)
    const owners = byCover.get(normalized) ?? new Set()
    owners.add(post.translationKey)
    byCover.set(normalized, owners)
  }

  for (const [cover, keys] of byCover.entries()) {
    if (keys.size > 1)
      errors.push(`多篇独立文章重复共用同一封面 (${cover}): ${[...keys].join(', ')}`)
  }

  for (const [key, pair] of byTranslation.entries()) {
    if (pair.length < 2)
      continue
    const covers = new Set(pair.map(item => normalizeCoverForCompare(item.coverSrc)))
    if (covers.size > 1)
      errors.push(`双语文章封面不一致 (${key}): ${pair.map(item => `${item.file}=${item.coverSrc || '无'}`).join(' | ')}`)
  }

  return { posts, errors, warnings }
}

async function auditStagedCovers(posts) {
  let stagedFiles
  try {
    stagedFiles = await walk(stagedBlogDirectory)
  }
  catch (error) {
    if (error.code !== 'ENOENT' || error.path !== stagedBlogDirectory)
      throw error
    stagedFiles = []
  }
  const configured = new Set(posts.filter(post => post.coverSrc).map(post => normalizeCoverForCompare(post.coverSrc)))
  const targets = stagedFiles.filter((file) => {
    const key = path.relative(stagedBlogDirectory, file).split(path.sep).join('/')
    return /^cover.*\.webp$/i.test(path.basename(file)) || configured.has(key)
  })
  targets.push(path.join(rootDirectory, 'public', DEFAULT_OG_IMAGE))
  const errors = []
  let checked = 0

  for (const file of targets) {
    const rel = path.relative(rootDirectory, file)
    try {
      const source = await readFile(file)
      const image = sharp(source)
      const metadata = await image.metadata()
      if (metadata.format !== 'webp')
        errors.push(`格式不合规 (${metadata.format} ≠ webp): ${rel}`)
      if (metadata.width !== COVER_WIDTH || metadata.height !== COVER_HEIGHT)
        errors.push(`尺寸不合规 (${metadata.width}x${metadata.height} ≠ ${COVER_WIDTH}x${COVER_HEIGHT}): ${rel}`)
      if (source.length > MAX_COVER_BYTES)
        errors.push(`体积超限 (${(source.length / 1024).toFixed(1)} KB > ${MAX_COVER_BYTES / 1024} KB): ${rel}`)
      if (metadata.space !== 'srgb' || metadata.exif)
        errors.push(`封面应使用 sRGB 并移除 EXIF: ${rel}`)
      // 头部完整的截断文件也可能返回尺寸；合规大小的图再验证像素解码。
      if (metadata.width === COVER_WIDTH && metadata.height === COVER_HEIGHT && source.length <= MAX_COVER_BYTES)
        await image.raw().toBuffer()
      checked++
    }
    catch (error) {
      errors.push(`无法读取封面 ${rel}: ${error.message}`)
    }
  }

  return { checked, errors }
}

async function main() {
  const postAudit = await auditPosts()
  const stagedAudit = await auditStagedCovers(postAudit.posts)

  const errors = [...postAudit.errors, ...stagedAudit.errors]
  const warnings = [...postAudit.warnings]

  const coveredCount = postAudit.posts.filter(post => Boolean(post.coverSrc)).length
  console.log(`已发布文章封面巡检：${coveredCount}/${postAudit.posts.length} 篇已配置封面（含中英文）`)
  console.log(`本地已校验 WebP 封面：${stagedAudit.checked} 张`)

  if (warnings.length > 0) {
    console.log('\n提示 / 待优化项：')
    for (const warning of warnings)
      console.log(`  [WARN] ${warning}`)
  }

  if (errors.length > 0) {
    console.log('\n不合规项：')
    for (const error of errors)
      console.log(`  [ERR]  ${error}`)
  }

  if (errors.length > 0 || (strict && warnings.length > 0))
    process.exitCode = 1
  else
    console.log('\n封面规范巡检通过。')
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
