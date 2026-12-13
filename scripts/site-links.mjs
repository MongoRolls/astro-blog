import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'parse5'

function decoded(value) {
  try {
    return decodeURIComponent(value)
  }
  catch {
    // 静态文件或锚点名可以包含字面的百分号。
    return value
  }
}

export function findDistTarget(directory, files, pathname) {
  const relative = pathname.slice(1)
  for (const candidate of new Set([relative, decoded(relative)])) {
    const file = path.join(directory, candidate)
    if (files.has(file))
      return file
    const index = path.join(file, 'index.html')
    if (files.has(index))
      return index
  }
}

function* elements(node) {
  if (node.tagName)
    yield node
  for (const child of node.content?.childNodes ?? node.childNodes ?? [])
    yield* elements(child)
}

const referenceAttributes = new Set(['href', 'src', 'data-src'])

function inspectHtml(html) {
  const ids = new Set()
  const references = []
  let canonical
  let redirect = false
  for (const node of elements(parse(html, { scriptingEnabled: false }))) {
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
    if (node.tagName === 'link' && attrs.rel?.split(/\s+/).includes('canonical'))
      canonical = attrs.href
    if (node.tagName === 'meta' && attrs['http-equiv']?.toLowerCase() === 'refresh')
      redirect = true
    if (attrs.id)
      ids.add(attrs.id)
    if (node.tagName === 'a' && attrs.name)
      ids.add(attrs.name)
    for (const { name, value } of node.attrs) {
      if (referenceAttributes.has(name) && value.trim())
        references.push({ value, anchor: node.tagName === 'a' && name === 'href' })
    }
  }
  return { ids, references, canonical, redirect }
}

/** 用本次构建的 canonical 确定站点来源，离线验证页面、资源及静态 HTML 锚点。 */
export async function checkSiteLinks(directory, files) {
  const pages = new Map()
  for (const file of files) {
    if (file.endsWith('.html'))
      pages.set(file, inspectHtml(await readFile(file, 'utf8')))
  }
  const canonical = pages.get(path.join(directory, 'index.html'))?.canonical
  const home = canonical && URL.parse(canonical)
  if (!home || !['http:', 'https:'].includes(home.protocol))
    throw new Error('首页缺少有效的绝对 canonical，无法确定站点来源')
  const { origin } = home
  const missing = new Set()

  for (const [file, page] of pages) {
    const relative = path.relative(directory, file)
    const route = relative.split(path.sep).map(encodeURIComponent).join('/').replace(/(^|\/)index\.html$/, '$1')
    const base = new URL(`/${route}`, origin)
    for (const { value, anchor } of page.references) {
      const url = URL.parse(value, base)
      if (!url || url.origin !== origin)
        continue
      const target = findDistTarget(directory, files, url.pathname)
      if (!target) {
        missing.add(`${relative} -> ${value}`)
        continue
      }
      const targetPage = pages.get(target)
      const id = decoded(url.hash.slice(1).split(':~:')[0])
      if (anchor && id && id.toLowerCase() !== 'top' && targetPage && !targetPage.redirect && !targetPage.ids.has(id))
        missing.add(`${relative} -> ${value}（目标页缺少锚点）`)
    }
  }

  if (missing.size)
    throw new Error(`发现失效的站内链接或资源：\n${[...missing].join('\n')}`)
}
