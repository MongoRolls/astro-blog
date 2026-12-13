// CLI 子进程专用。所有请求都由指定的响应队列回答。
import { createHmac } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import process from 'node:process'

const responses = JSON.parse(process.env.MOCK_OSS_RESPONSES)
globalThis.fetch = async (url, { method, headers }) => {
  const request = { method, url, contentType: headers['Content-Type'], forbidOverwrite: headers['x-oss-forbid-overwrite'] }
  appendFileSync(process.env.MOCK_OSS_LOG, `${JSON.stringify(request)}\n`)
  const canonical = [method, '', headers['Content-Type'] || '', headers.Date]
  for (const key of ['x-oss-forbid-overwrite', 'x-oss-object-acl']) {
    if (headers[key])
      canonical.push(`${key}:${headers[key]}`)
  }
  canonical.push(`/${process.env.OSS_BUCKET}${decodeURIComponent(new URL(url).pathname)}`)
  const signature = createHmac('sha1', process.env.OSS_ACCESS_KEY_SECRET).update(canonical.join('\n')).digest('base64')
  if (headers.Authorization !== `OSS ${process.env.OSS_ACCESS_KEY_ID}:${signature}`)
    throw new Error('模拟 OSS 签名校验失败')
  const result = responses.shift()
  if (typeof result === 'number')
    return new Response(null, { status: result, headers: { 'x-oss-request-id': 'fixture-id' } })
  if (result?.status)
    return new Response(result.code ? `<Error><Code>${result.code}</Code></Error>` : null, { status: result.status, headers: result.headers })
  throw new Error('模拟网络请求失败')
}
