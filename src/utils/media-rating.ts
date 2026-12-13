import type { Locale } from '../i18n/config'

export function normalizeRating(value: number) {
  return Math.max(0, Math.min(5, Math.round(value * 2) / 2))
}

export function ratingLabel(rating: number, locale: Locale) {
  return locale === 'zh-CN'
    ? `个人评分 ${rating} 分（满分 5 分）`
    : `Personal rating: ${rating} out of 5`
}
