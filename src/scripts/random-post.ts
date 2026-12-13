// 候选路径由当前语言的已发布文章生成，一行一个，正文页已排除自身。
let events: AbortController | undefined
document.addEventListener('astro:page-load', () => {
  events?.abort()
  const link = document.querySelector<HTMLAnchorElement>('a[data-random-post]')
  const paths = link?.dataset.randomUrls
  if (!link || !paths)
    return
  const urls = paths.split('\n')

  function pick(candidates: string[]) {
    return candidates[Math.floor(Math.random() * candidates.length)]
  }

  link.href = pick(urls)
  events = new AbortController()
  link.addEventListener('click', () => {
    const candidates = urls.length > 1 ? urls.filter(url => url !== link.getAttribute('href')) : urls
    link.href = pick(candidates)
  }, { signal: events.signal })
})
document.addEventListener('astro:before-swap', () => events?.abort())
