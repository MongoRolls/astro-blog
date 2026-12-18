// Inspired by Smoji markers: comments stay text, and only listed IDs can become images.
export const commentStickers = [
  { id: 'hello', zh: '打招呼', en: 'Hello' },
  { id: 'yay', zh: '好耶', en: 'Yay' },
  { id: 'thanks', zh: '谢谢', en: 'Thanks' },
  { id: 'laugh', zh: '哈哈', en: 'Laugh' },
  { id: 'think', zh: '想一想', en: 'Thinking' },
  { id: 'peek', zh: '悄悄看', en: 'Peek' },
] as const

interface Sticker { id: string, zh: string, en: string, asset?: string }

// Selected from the official Smoji manifest; art remains with its respective creators.
// https://github.com/DejavuMoe/Smoji#许可证与版权说明
export const commentStickerGroups = [
  { zh: '嗷大喵', en: 'Aoda Cat', items: [
    { id: 'ext-iclpknnbbcne', zh: '挠脸', en: 'Scratch', asset: 'aodamiao/iclpknnbbcne.webp' },
    { id: 'ext-lhbidblgecnj', zh: '坏笑', en: 'Smirk', asset: 'aodamiao/lhbidblgecnj.webp' },
    { id: 'ext-bekbomkipgkg', zh: '接电话', en: 'Phone call', asset: 'aodamiao/bekbomkipgkg.webp' },
    { id: 'ext-eadfnpbeoiak', zh: '沧桑', en: 'Worn out', asset: 'aodamiao/eadfnpbeoiak.webp' },
    { id: 'ext-fepibkhkkomi', zh: '流口水', en: 'Drool', asset: 'aodamiao/fepibkhkkomi.webp' },
    { id: 'ext-ldbfibpecblf', zh: '抓狂', en: 'Freak out', asset: 'aodamiao/ldbfibpecblf.webp' },
  ] },
  { zh: '贴吧', en: 'Tieba', items: [
    { id: 'ext-oyjoxgmenkmc', zh: '呵呵', en: 'Heh', asset: 'tieba/oyjoxgmenkmc.webp' },
    { id: 'ext-iusagpnomsiv', zh: '哈哈', en: 'Haha', asset: 'tieba/iusagpnomsiv.webp' },
    { id: 'ext-pegdnnbzmtfg', zh: '吐舌', en: 'Tongue out', asset: 'tieba/pegdnnbzmtfg.webp' },
    { id: 'ext-aftnesspdkwa', zh: '啊', en: 'Ah', asset: 'tieba/aftnesspdkwa.webp' },
    { id: 'ext-sstpycfkbeut', zh: '酷', en: 'Cool', asset: 'tieba/sstpycfkbeut.webp' },
    { id: 'ext-ycdxnausvmmp', zh: '怒', en: 'Angry', asset: 'tieba/ycdxnausvmmp.webp' },
  ] },
  { zh: '抖音', en: 'Douyin', items: [
    { id: 'ext-obdjienegjdi', zh: '微笑', en: 'Smile', asset: 'douyin-classic/obdjienegjdi.webp' },
    { id: 'ext-jghcangloend', zh: '害羞', en: 'Shy', asset: 'douyin-classic/jghcangloend.webp' },
    { id: 'ext-alhmiljgeceb', zh: '捂脸哭笑', en: 'Crying laugh', asset: 'douyin-classic/alhmiljgeceb.webp' },
    { id: 'ext-mkmnnipbmomi', zh: '飞吻', en: 'Flying kiss', asset: 'douyin-classic/mkmnnipbmomi.webp' },
    { id: 'ext-bjkemombigaa', zh: '笑到打滚', en: 'Rolling with laughter', asset: 'douyin-classic/bjkemombigaa.webp' },
    { id: 'ext-goamjaohcngf', zh: '双手耶', en: 'Double victory', asset: 'douyin-classic/goamjaohcngf.webp' },
  ] },
  { zh: '月薪喵', en: 'Salary Cat', items: [
    { id: 'ext-jgepbpgjjibp', zh: '综合篇01', en: 'Salary Cat 01', asset: 'yuexinmiao/jgepbpgjjibp.webp' },
    { id: 'ext-hmdcpipkmcnd', zh: '综合篇30', en: 'Salary Cat 30', asset: 'yuexinmiao/hmdcpipkmcnd.webp' },
    { id: 'ext-alllgdlmjopa', zh: '综合篇12', en: 'Salary Cat 12', asset: 'yuexinmiao/alllgdlmjopa.webp' },
    { id: 'ext-lmobkdfhlfba', zh: '综合篇32', en: 'Salary Cat 32', asset: 'yuexinmiao/lmobkdfhlfba.webp' },
    { id: 'ext-ebhjbbfhbbee', zh: '综合篇36', en: 'Salary Cat 36', asset: 'yuexinmiao/ebhjbbfhbbee.webp' },
    { id: 'ext-blehfhodmdad', zh: '综合篇17', en: 'Salary Cat 17', asset: 'yuexinmiao/blehfhodmdad.webp' },
  ] },
  { zh: '抖音限时', en: 'Douyin Limited', items: [
    { id: 'ext-aaoiohmlopjh', zh: '点头哈腰', en: 'Bow', asset: 'douyin-limited/aaoiohmlopjh.webp' },
    { id: 'ext-mdijmbepgngg', zh: '递花', en: 'Flowers', asset: 'douyin-limited/mdijmbepgngg.webp' },
    { id: 'ext-gckpdgdijdfm', zh: '别发癫了', en: 'Calm down', asset: 'douyin-limited/gckpdgdijdfm.webp' },
    { id: 'ext-ddfolkhfiifk', zh: '电量耗尽', en: 'Out of battery', asset: 'douyin-limited/ddfolkhfiifk.webp' },
    { id: 'ext-mempejbbnonb', zh: 'nonono', en: 'No no no', asset: 'douyin-limited/mempejbbnonb.webp' },
    { id: 'ext-jcpkgnpdemah', zh: '看赴山海', en: 'Go watch', asset: 'douyin-limited/jcpkgnpdemah.webp' },
  ] },
] satisfies { zh: string, en: string, items: Sticker[] }[]

// Keep rendering stickers already used in older comments, without offering them in the picker.
const stickersByID = new Map<string, Sticker>(commentStickers.map(sticker => [sticker.id, sticker]))
for (const { items } of commentStickerGroups) {
  for (const sticker of items)
    stickersByID.set(sticker.id, sticker)
}

export function commentStickerPath(id: string) {
  const sticker = stickersByID.get(id)
  if (!sticker)
    return ''
  return sticker.asset ? `https://s3-cdn.zsh.moe/smoji/${sticker.asset}` : `/stickers/mango/${id}.svg`
}

const markerPattern = /\[smoji:([a-z-]{1,24})\]/g

export function commentLength(value: string) {
  const text = value.replace(markerPattern, (marker, id: string) => stickersByID.has(id) ? ' ' : marker)
  return Array.from(text).length
}

export function appendCommentBody(target: HTMLElement, value: string, english: boolean) {
  let start = 0
  for (const match of value.matchAll(markerPattern)) {
    const sticker = stickersByID.get(match[1]!)
    if (!sticker || match.index === undefined)
      continue
    target.append(value.slice(start, match.index))
    const image = document.createElement('img')
    image.className = 'comment-sticker'
    image.src = commentStickerPath(sticker.id)
    image.alt = english ? sticker.en : sticker.zh
    image.width = image.height = 48
    image.referrerPolicy = 'no-referrer'
    image.loading = 'lazy'
    image.decoding = 'async'
    target.append(image)
    start = match.index + match[0].length
  }
  target.append(value.slice(start))
}
