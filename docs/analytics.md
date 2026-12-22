# Google Tag Manager

- 容器：`GTM-T368R3CR`。
- 在 `src/layouts/BaseLayout.astro` 的 head 开头按 [Google 官方安装说明](https://developers.google.com/tag-platform/gtagjs) 接入异步脚本；只在生产构建中启用。共享布局覆盖全站，无需为每个页面重复配置。
- 保留 Google 的 arguments 对象命令队列。Astro ClientRouter 软导航不重复初始化标签；不要添加 `data-astro-rerun`，也不要另加 GA/GTM 加载脚本。
- 统计目的地、事件、隐私同意及页面访问触发条件在 Google Tag Manager 后台管理。使用 ClientRouter 时，应检查 GA4 是否已根据浏览器历史变更记录虚拟页面浏览量；不要在未确认后台行为时手动重复发送 `page_view`。
- 构建检查覆盖 48 个实际 HTML 页面；本地 Chromium 测试使用模拟 GTM 响应，验证了归档、文章、语言切换、前进和返回时脚本只请求并初始化一次，不向统计系统发送测试事件。
- 本地首载 JS gzip 预算增加约 0.18 KiB，仍符合上限。2026-12-22 容器脚本响应约 545 KiB 原始大小、估算 gzip 179 KiB（第三方资源，不计入本地资源预算；发布的容器配置会影响体积）。
