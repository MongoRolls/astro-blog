# MongoRolls 的个人博客

[访问博客](https://www.mongorolls.cn/) · [Fork](https://github.com/MongoRolls/astro-blog/fork) · [GPL-3.0](LICENSE)

## 本地开发

按 [`.nvmrc`](.nvmrc) 选择 Node.js。

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

发布前可运行 `pnpm exec playwright install --only-shell chromium`，再执行 `pnpm verify`。

写文章从 [内容集合](src/content.config.ts) 和 [现有文章](src/content/blog/) 入手。需要同步图片时，参考 [环境变量模板](.env.example)，先运行 `pnpm oss:sync:dry` 查看将上传的文件。

[开发与验证指南](DEVELOPMENT.md) · [界面与主题](UI-THEME.md)
