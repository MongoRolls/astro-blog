/** 使用第一条有内容且与标题不同的描述。 */
export function citationSummary(title, ...candidates) {
  const comparable = text => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '')
  const heading = comparable(title || '')
  for (const candidate of candidates) {
    const text = candidate?.replace(/\s+/gu, ' ').trim()
    const key = text && comparable(text)
    if (key && key !== heading)
      return text.slice(0, 400)
  }
}

/** 已生成的宽幅分享图完整展示；方图、竖图和尺寸未知的封面使用紧凑图位。 */
export function citationImageLayout(width = 0, height = 0) {
  return height > 0 && width / height >= 1.5 ? 'banner' : 'thumbnail'
}

/**
 * rect 和 viewport 均使用布局视口坐标，浮层的透明内边距连接正文链接。
 * @param {{ top: number, right: number, bottom: number, left: number }} rect
 * @param {{ width: number, height: number }} size
 * @param {{ left: number, top: number, width: number, height: number }} viewport
 */
export function placeCitation(rect, size, viewport) {
  const margin = 8
  const left = viewport.left + margin
  const right = viewport.left + viewport.width - margin
  const top = viewport.top + margin
  const bottom = viewport.top + viewport.height - margin
  if (rect.bottom <= viewport.top || rect.top >= viewport.top + viewport.height
    || rect.right <= viewport.left || rect.left >= viewport.left + viewport.width) {
    return
  }
  const above = rect.top - top
  const below = bottom - rect.bottom
  const useAbove = above >= size.height || (below < size.height && above > below)
  const available = Math.max(0, useAbove ? above : below)
  const height = Math.min(size.height, available)
  if (!height)
    return
  return {
    left: Math.max(left, Math.min(rect.left, right - size.width)),
    top: useAbove ? rect.top - height : rect.bottom,
    maxHeight: available,
  }
}
