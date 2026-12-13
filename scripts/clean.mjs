import { lstatSync } from 'node:fs'
import { rm } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const directories = ['.astro', 'dist']
// 独立工作树有时链接到共享依赖目录；它的缓存由依赖所有者清理。
const dependencies = lstatSync(new URL('node_modules', root), { throwIfNoEntry: false })
if (dependencies?.isDirectory())
  directories.push('node_modules/.astro')
else if (dependencies?.isSymbolicLink())
  console.log('node_modules 是共享链接，其缓存由依赖所有者管理')

const removed = []
for (const directory of directories) {
  const target = new URL(directory, root)
  const info = lstatSync(target, { throwIfNoEntry: false })
  if (info?.isDirectory()) {
    await rm(target, { force: true, recursive: true })
    removed.push(directory)
  }
  else if (info?.isSymbolicLink()) {
    console.log(`${directory} 是符号链接，由目标目录所有者管理`)
  }
}
console.log(removed.length ? `已清理：${removed.join('、')}` : '没有需要清理的生成目录')
