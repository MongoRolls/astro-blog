# 博客开发与验证

## 快速开始

本地与 CI 共用 `.nvmrc` 指定的 Node.js 版本。使用 nvm 时，先执行 `nvm install` 和 `nvm use`，再用 `package.json` 指定的 pnpm 版本安装依赖。

```bash
# 按仓库锁文件安装依赖
pnpm install --frozen-lockfile

# 开发模式
pnpm dev

# 构建
pnpm build

# 预览
pnpm preview
```

## 项目结构

```text
.
├── public/             # 按原路径发布的静态资源
├── src/
│   ├── content/        # 双语文章与独立页面
│   ├── content.config.ts
│   ├── publishing/     # 内容查询、静态路径、RSS 和索引
│   ├── pages/          # 中英文路由入口，指定语言并调用共享实现
│   ├── views/          # 中英文共用的页面视图
│   ├── layouts/        # 页面骨架
│   ├── components/     # Astro 组件
│   ├── scripts/        # 在浏览器运行的交互逻辑
│   ├── styles/         # 全局样式和主题
│   ├── config/         # 环境与图片配置
│   ├── data/           # 站点配置和栏目数据
│   ├── i18n/           # 语言路径与界面文案
│   └── utils/          # Markdown 处理、链接预览等工具
├── scripts/            # Node 命令、构建检查和开发插件
├── tests/
│   ├── node/           # Node 测试及其模拟数据
│   └── browser/        # Playwright 测试及临时开发站点
└── astro.config.mjs    # Astro 集成与重定向
```

### 修改发布逻辑

- 改内容字段时先看 [集合定义](src/content.config.ts)。草稿、定时发布和排序统一由 [queries.ts](src/publishing/queries.ts) 处理。列表、RSS 和搜索按语言查询，详情路由查询全部语言，以便关联译文。
- 改公开地址时，[metadata.ts](src/publishing/metadata.ts) 负责路径校验、译文匹配和摘要，[urls.ts](src/publishing/urls.ts) 拼接带语言前缀的地址。[static-paths.ts](src/publishing/static-paths.ts) 生成详情页参数和相邻文章，[tags.ts](src/publishing/tags.ts) 处理标签和相关推荐。
- 改机器可读输出时，直接修改 [RSS](src/publishing/rss.ts)、[搜索索引](src/publishing/search-index.ts) 或 [llms.txt](src/publishing/llms-index.ts) 的共享实现。双语输出的一致性由 [发布回归测试](tests/browser/content-publication.spec.ts) 检查。

## 双语内容

中文保留现有根路径，英文页面使用 `/en/` 前缀。英文文章和独立页面分别放在：

```text
src/content/blog/en/
src/content/pages/en/
```

英文内容需在 frontmatter 中设置 `lang: en`。使用相同的 `translationKey` 关联中英文版本；当英文文件名需要与中文文件名区分时，用 `route` 保持对外 URL 一致，例如：

```yaml
lang: en
route: example-post
translationKey: example-post
```

文章的公开地址优先使用 `route`，再使用已有的 `slug` 或文件名。同一语言和内容集合中的译文关联键必须唯一。中英文地址可以不同，关联正确后，页面语言切换和 sitemap 都会使用对方的实际地址。

`pnpm dev` 可预览草稿与未来日期的文章。生产构建排除 `draft: true` 的内容及尚未到 `publishDate` 的文章。检查正式列表、RSS 或搜索收录时使用 `pnpm build` 的产物。

## 本机编辑

在本机开发预览的文章或独立页打开「编辑原文件」即可修改 Markdown / MDX。磁盘文件发生变化时，编辑器会显示新版本供合并。开发服务热重载时，已修改的内容暂存在当前浏览器标签页，回到同一页面可点「恢复草稿」。媒体页的本地短评和评分保存在 `src/data/media-notes.json`。

## 图片资源配置

项目支持通过环境变量控制图片资源加载策略：

### ASTRO_IMAGE_SOURCE

控制图片资源来源，可选值：

- `local` 使用本地首页主图。文章封面优先使用本地暂存副本，缺少副本时仍从 OSS 读取。
- `oss` 从 OSS 加载首页主图及使用相对 OSS key 的文章封面。

**默认行为：**

- 开发环境 (`pnpm dev`): 自动使用 `local`
- 生产环境 (`pnpm build`): 自动使用 `oss`

**手动设置：**

```bash
# 强制使用本地图片
ASTRO_IMAGE_SOURCE=local pnpm dev

# 强制使用 OSS 图片
ASTRO_IMAGE_SOURCE=oss pnpm dev
```

单篇文章的封面通过 `seo.image` 配置。以 `example-post` 为文章 ID，以下命令生成本地封面并预览该文件的上传计划：

```bash
pnpm cover:prepare ./cover-source.png example-post
pnpm cover:audit
pnpm oss:sync:dry --only public/blog/example-post/cover.webp
```

`public/blog/` 是不入库的暂存目录。确认图片已上传并完成引用后可移除本地副本。Astro 构建时会把暂存文件也复制到 `dist/`。公共默认封面、友链头像和技术栈图标分别位于 `public/cover-images/`、`public/friends/` 和 `public/tech/`。OSS 凭据与正式同步步骤见 [项目协作指引](.codex/AGENTS.md#图片与环境)。

## 回归验证

首次运行浏览器回归前执行 `pnpm exec playwright install --only-shell chromium`。Linux CI 使用 `--with-deps` 安装系统依赖。已有系统 Chromium 时，也可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`。

| 命令 | 验证范围 |
| --- | --- |
| `pnpm verify` | 依次执行 ESLint、Astro 类型检查、生产构建、产物校验、Node 测试及浏览器回归 |
| `pnpm test:node` | 独立运行内容规则、搜索和维护工具测试，无需先构建站点 |
| `pnpm build && pnpm test:smoke` | 构建双语站点与 Pagefind 索引，再检查链接、资源、RSS 等产物和维护工具 |
| `pnpm test:browser` | 从已有 `dist/` 启动独立预览，验证页面交互。开发编辑器用例使用临时目录 |

浏览器回归默认使用 `127.0.0.1:4399`，可与日常 `pnpm dev` 同时运行。并行验证另一份工作树时，可为它指定空闲端口，例如 `PLAYWRIGHT_TEST_PORT=4499 pnpm test:browser`。本地失败追踪位于 Playwright 输出标明的 `test-results/` 子目录。CI 配置会将失败用例的追踪作为 `playwright-traces-*` 工件保留 7 天，下载解压后执行 `pnpm exec playwright show-trace <trace.zip>` 查看。

## License

GPL-3.0 License © 2025 MongoRolls
