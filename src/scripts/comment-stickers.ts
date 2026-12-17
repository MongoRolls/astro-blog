// Inspired by Smoji markers: comments stay text, and only bundled IDs can become images.
export const commentStickers = [
  { id: 'hello', zh: '打招呼', en: 'Hello' },
  { id: 'yay', zh: '好耶', en: 'Yay' },
  { id: 'thanks', zh: '谢谢', en: 'Thanks' },
  { id: 'laugh', zh: '哈哈', en: 'Laugh' },
  { id: 'think', zh: '想一想', en: 'Thinking' },
  { id: 'peek', zh: '悄悄看', en: 'Peek' },
] as const

type StickerID = typeof commentStickers[number]['id']
const stickersByID = new Map<string, typeof commentStickers[number]>(commentStickers.map(s => [s.id, s]))

export function commentStickerPath(id: StickerID) {
  return `/stickers/mango/${id}.svg`
}

export function appendCommentBody(target: HTMLElement, value: string, english: boolean) {
  let start = 0
  for (const match of value.matchAll(/\[smoji:([a-z-]{1,24})\]/g)) {
    const sticker = stickersByID.get(match[1]!)
    if (!sticker || match.index === undefined)
      continue
    target.append(value.slice(start, match.index))
    const image = document.createElement('img')
    image.className = 'comment-sticker'
    image.src = commentStickerPath(sticker.id)
    image.alt = english ? sticker.en : sticker.zh
    image.width = image.height = 48
    image.loading = 'lazy'
    image.decoding = 'async'
    target.append(image)
    start = match.index + match[0].length
  }
  target.append(value.slice(start))
}
