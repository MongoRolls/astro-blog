/**
 * 按博客封面图规范将本地图片标准化处理为 1200x630 WebP（≤ 150 KB）：
 *   pnpm cover:prepare <input-image> <content-id> [--name cover.webp] [--quality 84] [--site-og]
 *
 * 默认输出到 public/blog/{content-id}/cover.webp（供 pnpm oss:sync 上传到 blog/{content-id}/cover.webp）。
 * 使用 --site-og 时输出到 public/cover-images/og-default.webp。
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { COVER_HEIGHT, COVER_WIDTH, MAX_COVER_BYTES } from '../src/config/image-assets.mjs'
import { writeFileAtomic } from '../src/utils/write-file-atomic.mjs'

const QUALITY_FALLBACKS = [84, 78, 72, 66, 60, 54, 48, 40]
const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function printUsage() {
  console.log(`用法：
  pnpm cover:prepare <本地图片路径> <content-id> [--name cover.webp] [--quality 84]
  pnpm cover:prepare <本地图片路径> --site-og [--quality 84]

示例：
  pnpm cover:prepare ~/Downloads/raw.png 26-08-21-ai-text-watermarking
  pnpm cover:prepare ~/Downloads/og.png --site-og`)
}

function isCoverPathSegment(value) {
  return value && value === value.trim() && value !== '.' && value !== '..' && !/[\\/%?#]/.test(value)
}

async function encodeWebpUnderBudget(inputPath, startQuality) {
  const candidates = [startQuality, ...QUALITY_FALLBACKS.filter(q => q < startQuality)]
  // 裁切与色彩转换只做一次，之后仅重试 WebP 编码质量。
  const { data, info } = await sharp(inputPath)
    .rotate()
    .resize(COVER_WIDTH, COVER_HEIGHT, { fit: 'cover', position: 'centre' })
    .toColorspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })

  const { width, height, channels } = info
  for (const quality of candidates) {
    const buffer = await sharp(data, { raw: { width, height, channels } }).webp({ quality, effort: 6 }).toBuffer()
    if (buffer.length <= MAX_COVER_BYTES)
      return { buffer, quality }
  }
  throw new Error(`封面压缩后仍超过 ${MAX_COVER_BYTES / 1024} KB，请调整原图细节后重试`)
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'site-og': { type: 'boolean' },
      'name': { type: 'string', default: 'cover.webp' },
      'quality': { type: 'string', default: '84' },
      'help': { type: 'boolean', short: 'h' },
    },
  })
  if (values.help)
    return printUsage()
  const [input, contentId] = positionals
  const { 'site-og': siteOg, name } = values
  if (!input || (!siteOg && !contentId) || positionals.length > 2) {
    printUsage()
    process.exitCode = 1
    return
  }
  if (!siteOg && !isCoverPathSegment(contentId))
    throw new Error('content-id 需要是单个目录名，且不含 URL 保留字符 %、?、#')
  if (!siteOg && (!isCoverPathSegment(name) || /\s/.test(name) || name.startsWith('.') || !name.toLowerCase().endsWith('.webp')))
    throw new Error('--name 需要不含空白、目录和 %、?、# 的 WebP 文件名，例如 cover-v2.webp')
  const requestedQuality = Number(values.quality)
  if (!values.quality.trim() || !Number.isInteger(requestedQuality))
    throw new Error('--quality 需要整数')
  const quality = Math.min(95, Math.max(40, requestedQuality))

  const resolvedInput = path.resolve(input)
  const outputPath = siteOg
    ? path.join(rootDirectory, 'public/cover-images/og-default.webp')
    : path.join(rootDirectory, 'public/blog', contentId, name)

  const result = await encodeWebpUnderBudget(resolvedInput, quality)

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFileAtomic(outputPath, result.buffer)

  const kb = (result.buffer.length / 1024).toFixed(1)
  const relOut = path.relative(rootDirectory, outputPath)
  console.log(`[OK] ${relOut} (${COVER_WIDTH}x${COVER_HEIGHT}, q=${result.quality}, ${kb} KB)`)

  if (!siteOg) {
    console.log(`  OSS key : blog/${contentId}/${name}`)
    console.log(`  frontmatter seo.image.src: ${JSON.stringify(`${contentId}/${name}`)}`)
  }
  else {
    console.log('  OSS key : blog/cover-images/og-default.webp')
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
