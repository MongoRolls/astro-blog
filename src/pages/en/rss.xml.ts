import type { APIContext } from 'astro'
import { createRss } from '../../publishing/rss'

export function GET(context: APIContext) {
  return createRss('en', context)
}
