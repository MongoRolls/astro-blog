import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { access, chmod, rename, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** 同目录写完再替换，读者始终看到完整文件。父目录由调用方准备。 */
export async function writeFileAtomic(file, data) {
  const destination = file instanceof URL ? fileURLToPath(file) : file
  const temporary = `${destination}.${randomUUID()}.tmp`
  let mode
  try {
    mode = (await stat(destination)).mode & 0o777
    await access(destination, constants.W_OK)
  }
  catch (error) {
    if (error.code !== 'ENOENT')
      throw error
  }
  try {
    await writeFile(temporary, data, { mode })
    // open 的 mode 会受 umask 限制；替换已有文件时还原原有的访问权限。
    if (mode !== undefined)
      await chmod(temporary, mode)
    await rename(temporary, destination)
  }
  finally {
    await rm(temporary, { force: true })
  }
}
