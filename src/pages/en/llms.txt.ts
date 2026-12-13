import type { APIContext } from 'astro'
import { createLlmsResponse } from '../../publishing/llms-index'

export const prerender = true

export async function GET({ site }: APIContext) {
  return createLlmsResponse('en', site)
}
