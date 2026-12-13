import { getPublishedBlogPosts } from '../publishing/queries'
import { getPostUrl } from '../publishing/urls'

export async function GET() {
  const ids = new Set<string>()
  const articles = await getPublishedBlogPosts('all')
  const threads = articles
    .filter(post => !post.data.draft && post.data.publishDate <= new Date())
    .map((post) => {
      if (!post.data.commentKey)
        throw new Error(`Missing commentKey: ${post.id}`)
      const id = `${post.data.lang}:${post.data.commentKey}`
      if (ids.has(id))
        throw new Error(`Duplicate comment thread ${id}`)
      ids.add(id)
      return { id, path: getPostUrl(post) }
    })
  return Response.json(threads)
}
