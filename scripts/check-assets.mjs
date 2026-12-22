/**
 * 按页面检查构建后首载资源的 gzip 预算。只统计本地静态资源，
 * 不将动态 import、字体、图片或结构化数据算作首载 JS/CSS。
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { gzipSync } from 'node:zlib'
import { parse } from 'parse5'

const root = path.resolve(process.argv[2] ?? 'dist')
const origin = 'https://site.invalid'
const KiB = 1024
const budget = { css: 24 * KiB, page: 14 * KiB, article: 22 * KiB }
const assetCache = new Map()

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  return (await Promise.all(entries.map((entry) => {
    const file = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(file) : [file]
  }))).flat()
}

const gzip = value => gzipSync(value).length
const kib = bytes => (bytes / KiB).toFixed(2)
function localUrl(value, base) {
  if (!value)
    return
  const url = new URL(value, base)
  return url.origin === origin ? url : undefined
}

// Vite 输出为标准 ESM；只跟踪静态 from / bare import，不跟踪 import()。
function staticImports(source) {
  return [...source.matchAll(/(?:\bfrom\s*|\bimport\s*)["']((?:\.\.?\/|\/)[^"'\n]+)["']/g)]
    .map(match => match[1])
}

async function asset(url) {
  const filename = path.resolve(root, `.${decodeURIComponent(url.pathname)}`)
  if (!filename.startsWith(root + path.sep))
    throw new Error(`资源路径超出构建目录：${url.pathname}`)
  if (!assetCache.has(filename)) {
    assetCache.set(filename, readFile(filename).then(bytes => ({ bytes, gzip: gzip(bytes) })))
  }
  return assetCache.get(filename)
}

async function collect(url, seen, kind) {
  if (!url || seen.has(url.pathname))
    return 0
  seen.add(url.pathname)
  const file = await asset(url)
  let total = file.gzip
  if (kind === 'js') {
    for (const specifier of staticImports(file.bytes.toString('utf8')))
      total += await collect(localUrl(specifier, url), seen, kind)
  }
  return total
}

function* elements(node) {
  if (node.tagName)
    yield node
  for (const child of node.childNodes ?? [])
    yield* elements(child)
}
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value
const text = node => (node.childNodes ?? []).map(n => n.value ?? '').join('')

async function page(file) {
  const rel = path.relative(root, file).split(path.sep).join('/')
  const base = new URL(rel, origin)
  const doc = parse(await readFile(file, 'utf8'))
  const nodes = [...elements(doc)]
  if (!nodes.some(n => n.tagName === 'main')
    || nodes.some(n => n.tagName === 'meta' && attr(n, 'http-equiv')?.toLowerCase() === 'refresh')) {
    return
  }

  let css = 0
  let js = 0
  const seenCss = new Set()
  const seenJs = new Set()
  for (const n of nodes) {
    if (n.tagName === 'link') {
      const rel = attr(n, 'rel')?.split(/\s+/) ?? []
      const url = localUrl(attr(n, 'href'), base)
      if (rel.includes('stylesheet'))
        css += await collect(url, seenCss, 'css')
      else if (rel.includes('modulepreload') || (rel.includes('preload') && attr(n, 'as') === 'script'))
        js += await collect(url, seenJs, 'js')
    }
    else if (n.tagName === 'style') {
      css += gzip(text(n))
    }
    else if (n.tagName === 'script') {
      const type = attr(n, 'type')?.toLowerCase() ?? ''
      if (!['', 'module', 'text/javascript', 'application/javascript'].includes(type))
        continue
      const src = attr(n, 'src')
      if (src) {
        js += await collect(localUrl(src, base), seenJs, 'js')
      }
      else {
        const contents = text(n)
        js += gzip(contents)
        if (type === 'module') {
          for (const specifier of staticImports(contents))
            js += await collect(localUrl(specifier, base), seenJs, 'js')
        }
      }
    }
  }
  const article = /^(?:en\/)?blog\/[^/]+\/index\.html$/.test(rel)
  return { rel, css, js, article }
}

const pages = (await Promise.all((await walk(root)).filter(file => file.endsWith('.html')).map(page))).filter(Boolean)
if (!pages.length)
  throw new Error('没有找到可检查的页面；请先构建站点。')
const violations = []
for (const p of pages) {
  const jsBudget = p.article ? budget.article : budget.page
  if (p.css > budget.css)
    violations.push(`${p.rel}: CSS ${kib(p.css)} > ${kib(budget.css)} KiB`)
  if (p.js > jsBudget)
    violations.push(`${p.rel}: JS ${kib(p.js)} > ${kib(jsBudget)} KiB`)
}
const largest = (items, key) => items.toSorted((a, b) => b[key] - a[key])[0]
for (const [label, items, cap] of [['普通页面', pages.filter(p => !p.article), budget.page], ['文章页面', pages.filter(p => p.article), budget.article]]) {
  if (items.length) {
    const js = largest(items, 'js')
    const css = largest(items, 'css')
    console.log(`${label} (${items.length}): JS ${kib(js.js)}/${kib(cap)} KiB (${js.rel}); CSS ${kib(css.css)}/${kib(budget.css)} KiB (${css.rel})`)
  }
}
if (violations.length) {
  console.error(`首载资源超出预算（gzip）：\n${violations.join('\n')}`)
  process.exitCode = 1
}
else {
  console.log(`全部 ${pages.length} 个页面符合首载资源预算（gzip）。`)
}
