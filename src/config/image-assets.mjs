export const COVER_WIDTH = 1200
export const COVER_HEIGHT = 630
export const MAX_COVER_BYTES = 150 * 1024
export const DEFAULT_OG_IMAGE = 'cover-images/og-default-v2.webp'

// 巡检和页面使用同一对象地址比较站点内的图片。
const OSS_HOST = 'https://mongorolls-images.oss-cn-shenzhen.aliyuncs.com'
export const OSS_PREFIX = 'blog'

/** @param {...string} segments */
export function ossAsset(...segments) {
  const objectPath = [OSS_PREFIX, ...segments]
    .flatMap(segment => segment.split('/'))
    .map(segment => segment.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/')
  return `${OSS_HOST}/${objectPath}`
}
