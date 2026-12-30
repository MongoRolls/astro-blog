<h2 align="center">
MongoRolls 的个人博客
</h2>

<p align="center">
<a href="https://mongorolls.cn">🖥 Online Preview</a>
<br /><br />
<a href="https://vercel.com/new/clone?repository-url=https://github.com/MongoRolls/astro-blog/tree/main&project-name=astro-blog&repo-name=astro-blog" rel="nofollow"><img src="https://vercel.com/button" alt="Deploy with Vercel" /></a>
<a href="https://app.netlify.com/start/deploy?repository=https://github.com/MongoRolls/astro-blog" rel="nofollow"><img src="https://www.netlify.com/img/deploy/button.svg" alt="Deploy to Netlify" /></a>
<a href="https://stackblitz.com/github/mongoRolls/astro-blog" rel="nofollow"><img src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
</p>

## 👋 Introduction

这是我的个人博客，记录前端开发、AI 工具、工程实践和生活中的一些思考。

比起 Docusaurus，我更喜欢 Astro 的轻量，不用纠结选择哪个博客主题，可以按自己的想法随便改。如果你想搭建一个类似的站点，也可以直接 [Fork](https://github.com/MongoRolls/astro-blog/fork) 本仓库，或通过上方的 Vercel 按钮部署。

## ✨ 特性

- 🎨 极简设计、响应式布局与深浅色主题
- 🚀 静态页面构建、资源预算检查与按需加载
- 📝 Markdown / MDX 写作，本地文章编辑与草稿预览
- 🌐 中英文双语路由、语言切换、RSS 与搜索
- 🔍 Pagefind 静态全文搜索、SEO、Sitemap 和 llms.txt
- 🎯 代码高亮、自动折行与一键复制
- 📚 文章目录自动展开当前章节、阅读进度与相关文章
- 🔗 链接悬停预览卡、文章封面与自定义分享图
- 💬 独立评论服务，支持匿名留言、楼中楼回复和贴纸
- 🎮 书影音游戏记录、友链、常读博客与个人近况

## 🛠️ 技术栈

- [Astro](https://astro.build) 7：静态站点生成
- [Tailwind CSS](https://tailwindcss.com) 4：样式与响应式布局
- [TypeScript](https://www.typescriptlang.org/)：类型安全
- [MDX](https://mdxjs.com/)：Markdown 增强
- [Pagefind](https://pagefind.app/)：静态站点全文搜索
- [Vercel](https://vercel.com/)：生产部署
- 阿里云 OSS：图片资源存储
- [mongorolls-comments](https://github.com/MongoRolls/mongorolls-comments)：独立评论服务，使用 Go + Neon PostgreSQL

## 🚀 快速开始

本地开发与 CI 共用 [`.nvmrc`](.nvmrc) 中的 Node.js 版本，使用 [`package.json`](package.json) 指定的 pnpm 版本。

```bash
# 启用包管理器并按照锁文件安装依赖
corepack enable
pnpm install --frozen-lockfile

# 开发模式
pnpm dev

# 构建与本地预览
pnpm build
pnpm preview
```

使用 nvm 时，可先执行 `nvm install` 和 `nvm use`。

生产部署采用静态构建，构建命令为 `pnpm build`，输出目录为 `dist/`。本站目前使用 Vercel；Netlify 和 StackBlitz 按钮保留原有入口，未对当前版本逐一验证。

如果基于本站创建自己的博客，建议修改 [站点配置](src/data/site-config.ts)、导航与内容数据、图片资源地址、`public/robots.txt` 中的 Sitemap 地址，并配置自己的评论服务。不要将普通 Fork 的评论提交到本站接口。

## 📁 项目结构

```text
.
├── public/             # 静态资源
├── src/
│   ├── components/     # Astro 组件
│   ├── content/        # 双语文章及独立页面
│   ├── content.config.ts
│   ├── config/         # 环境与图片配置
│   ├── data/           # 网站配置与栏目数据
│   ├── i18n/           # 语言路径与文案
│   ├── layouts/        # 页面布局
│   ├── pages/          # 中英文路由入口
│   ├── publishing/     # 内容查询、RSS、索引与静态路由
│   ├── views/          # 共享页面视图
│   ├── scripts/        # 浏览器端交互
│   ├── styles/         # 全局样式与主题
│   └── utils/          # Markdown 处理与链接预览
├── scripts/            # 构建检查、图片处理、开发插件
├── tests/              # 评论模型测试
├── astro.config.mjs    # Astro 配置
└── package.json
```

## 📝 内容与双语

中文保留现有根路径，英文页面使用 `/en/` 前缀：

```text
src/content/blog/       # 中文文章
src/content/blog/en/    # 英文文章
src/content/pages/      # 中文独立页面
src/content/pages/en/   # 英文独立页面
```

英文内容在 frontmatter 中设置 `lang: en`。使用相同的 `translationKey` 关联中英文版本，文件名与公开 URL 不同时可使用 `route`。

```yaml
title: Example Post
publishDate: '2026-12-30'
lang: en
route: example-post
translationKey: example-post
draft: true
```

`pnpm dev` 可以预览草稿与未来日期文章。正式构建自动排除 `draft: true` 或尚未到发布日期的文章，列表、搜索和 RSS 也不会收录。

## 🖼️ 图片资源配置

图片支持本地资源和阿里云 OSS。通过 `ASTRO_IMAGE_SOURCE` 控制来源：

- `local`：开发模式默认值，优先读取本地首页主图和暂存的文章封面；缺少封面副本时仍回退 OSS。
- `oss`：生产构建默认值，首页主图与相对路径的文章封面从 OSS 加载。

```bash
ASTRO_IMAGE_SOURCE=local pnpm dev
ASTRO_IMAGE_SOURCE=oss pnpm dev
```

文章自定义封面通过 frontmatter 的 `seo.image` 指定。默认社交分享封面为 `public/cover-images/og-default-v2.webp`，没设置封面的文章不会在博客列表中显示占位图。

```bash
# 生成文章封面、检查封面与预览 OSS 同步
pnpm cover:prepare ./cover-source.png example-post
pnpm cover:audit
pnpm oss:sync:dry
```

OSS 环境变量见 [`.env.example`](.env.example)。仅需要同步图片时才配置相应凭据，不要将真实密钥提交到仓库。详情见 [开发与验证指南](DEVELOPMENT.md)。

## 💬 评论服务

评论由独立的 [mongorolls-comments](https://github.com/MongoRolls/mongorolls-comments) 项目提供，博客本身不依赖数据库渲染页面。

- 本地默认只读预览公开评论。
- 生产构建可通过 `PUBLIC_COMMENTS_URL` 配置自有评论接口，显式设置为空字符串可禁用评论。
- 只读模式：`PUBLIC_COMMENTS_READONLY=1 pnpm build`。

## ✅ 构建与验证

```bash
pnpm lint           # ESLint
pnpm check          # Astro 类型检查
pnpm test:comments  # 评论模型测试
pnpm build          # 静态构建、Pagefind 索引与资源预算检查
pnpm verify         # 执行以上全部检查
```

GitHub Actions 默认运行评论模型测试及生产构建。更多开发细节与手工验证步骤见：

- [开发与验证指南](DEVELOPMENT.md)
- [界面与主题规范](UI-THEME.md)

## License

[GPL-3.0 License](LICENSE) © 2025 MongoRolls
