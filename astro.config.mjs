import process from 'node:process'
import { unified } from '@astrojs/markdown-remark'
import mdx from '@astrojs/mdx'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
// 实现https://github.com/orgs/community/discussions/16925
import { remarkAlert } from 'remark-github-blockquote-alert'
import { visualizer } from 'rollup-plugin-visualizer'
import { contentSitemap } from './scripts/content-sitemap.mjs'
import { devEditorPlugin } from './scripts/dev-editor-plugin.mjs'
import { pagefindDevPlugin } from './scripts/pagefind-dev-plugin.mjs'
import siteConfig from './src/data/site-config'
import { remarkReadingTime } from './src/utils/remark-reading-time'
import { remarkReplaceLinks } from './src/utils/remark-replace-links.js'

const shouldAnalyzeBundle = process.env.ANALYZE === 'true'
const redirects = {
  '/blog/24-11-17-cursor': '/blog/24-01-17-cursor',
  '/blog/prompt': '/blog/25-12-22-prompt',
  '/blog/share': '/blog/26-01-30-share',
  '/blog/正则笔记': '/blog/regexp',
  '/blog/认知觉醒': '/blog/cognition',
  '/blog/25-03-27-cicd': '/blog/25-03-14-docker',
  '/en/blog/25-03-27-cicd': '/en/blog/25-03-14-docker',
  '/blog/26-08-17-cliproxyapi': '/blog/26-08-17-hermes',
  '/en/blog/26-08-17-cliproxyapi': '/en/blog/26-08-17-hermes',
  '/blog/25-04-07-ssr': '/blog/rendering-modes',
  '/en/blog/25-04-07-ssr': '/en/blog/rendering-modes',
}

export default defineConfig({
  site: siteConfig.website,
  prerenderConflictBehavior: 'error',
  i18n: {
    locales: ['zh-CN', 'en'],
    defaultLocale: 'zh-CN',
    routing: {
      prefixDefaultLocale: false,
    },
  },
  redirects,
  // 冷缓存时让第二页利用空闲的引用抓取名额；请求仍共用六个并发槽。
  build: { concurrency: 2 },
  markdown: {
    shikiConfig: { themes: { light: 'github-light', dark: 'catppuccin-mocha' } },
    processor: unified({
      remarkPlugins: [remarkReadingTime, remarkAlert, remarkReplaceLinks],
    }),
  },
  integrations: [
    mdx(),
    contentSitemap(),
  ],
  vite: {
    build: {
      // 多页复用的脚本和样式交给浏览器缓存，仅将很小的资源内联。
      assetsInlineLimit: 512,
    },
    esbuild: {
      target: 'esnext',
    },
    plugins: [
      devEditorPlugin(),
      pagefindDevPlugin(),
      tailwindcss(),
      ...(shouldAnalyzeBundle
        ? [visualizer({
            emitFile: true,
            filename: 'stats.html',
          })]
        : []),
    ],
  },
})
