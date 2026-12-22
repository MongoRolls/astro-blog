import type { Locale } from '../i18n/config'

export type CardTone = 'blue' | 'sage' | 'rose' | 'lavender' | 'slate'

export type FriendLinkKind = 'blog' | 'github'

export interface FriendItem {
  id: string
  avatar: string
  tone: CardTone
  name: Record<Locale, string>
  handle: string
  role: Record<Locale, string>
  bio: Record<Locale, string>
  tags: Record<Locale, readonly string[]>
  href: string
  linkKind: FriendLinkKind
}

export interface ReadingBlogItem {
  id: string
  monogram: string
  avatar: string
  author: string
  tone: CardTone
  name: Record<Locale, string>
  domain: string
  href: string
  rss?: string
  tags: Record<Locale, readonly string[]>
  note: Record<Locale, string>
}

export const friendLinks: readonly FriendItem[] = [
  {
    id: 'hongshen',
    avatar: '/friends/hongshen.webp',
    tone: 'blue',
    name: {
      'zh-CN': '红神',
      'en': 'Hongshen',
    },
    handle: '@interca',
    role: {
      'zh-CN': '莞青 CTO',
      'en': 'Tech Lead · Backend',
    },
    bio: {
      'zh-CN': '深耕后端服务与高并发工程架构，先后历练于快手、小黑盒，工程直觉敏锐的老朋友。',
      'en': 'Backend engineer experienced in high-concurrency architecture across Kuaishou and Heybox.',
    },
    tags: {
      'zh-CN': ['快手', '小黑盒', '后端'],
      'en': ['Kuaishou', 'Heybox', 'Backend'],
    },
    href: 'https://github.com/interca/',
    linkKind: 'github',
  },
  {
    id: 'bantang',
    avatar: '/friends/bantang.webp',
    tone: 'sage',
    name: {
      'zh-CN': '半糖',
      'en': 'BanTanger',
    },
    handle: '@BanTanger',
    role: {
      'zh-CN': '开源大佬',
      'en': 'Open-Source Builder',
    },
    bio: {
      'zh-CN': '活跃于开源社区与底层架构研发，曾就职于小米、百度，擅长把复杂系统问题拆解清楚。',
      'en': 'Active open-source contributor focused on backend infrastructure, with experience at Xiaomi and Baidu.',
    },
    tags: {
      'zh-CN': ['小米', '百度', '后端', '开源'],
      'en': ['Xiaomi', 'Baidu', 'Backend', 'OSS'],
    },
    href: 'https://github.com/BanTanger',
    linkKind: 'github',
  },
  {
    id: 'jinyu',
    avatar: '/friends/jinyu.webp',
    tone: 'lavender',
    name: {
      'zh-CN': '金鱼',
      'en': 'Jinyu',
    },
    handle: '@dbinggo',
    role: {
      'zh-CN': 'AB 实验室 · AK 实验室',
      'en': 'AB Lab & AK Lab',
    },
    bio: {
      'zh-CN': '专注后端服务研发与实验平台探索，先后在字节跳动、小鹅通打磨核心业务与底层能力。',
      'en': 'Backend engineer working on experimentation platforms and core services at ByteDance and Xiaoetong.',
    },
    tags: {
      'zh-CN': ['字节跳动', '小鹅通', '后端'],
      'en': ['ByteDance', 'Xiaoetong', 'Backend'],
    },
    href: 'https://github.com/dbinggo',
    linkKind: 'github',
  },
]

export const readingBlogs: readonly ReadingBlogItem[] = [
  {
    id: 'douchi',
    monogram: '豆',
    avatar: '/friends/douchi.webp',
    author: '椒盐豆豉',
    tone: 'sage',
    name: {
      'zh-CN': '椒盐豆豉',
      'en': 'Douchi’s Blog',
    },
    domain: 'blog.douchi.space',
    href: 'https://blog.douchi.space/',
    rss: 'https://blog.douchi.space/index.xml',
    tags: {
      'zh-CN': ['独立博客', '生活随笔', '技术'],
      'en': ['Indie Blog', 'Life', 'Tech'],
    },
    note: {
      'zh-CN': '长期写独立博客的程序员，记录日常生活、兴趣探索、技术折腾与独立创作。',
      'en': 'Software developer and long-time independent blogger writing about daily life, hobbies, technology, and creative projects.',
    },
  },
  {
    id: 'idealclover',
    monogram: 'IC',
    avatar: '/friends/idealclover.webp',
    author: 'idealclover',
    tone: 'sage',
    name: {
      'zh-CN': 'idealclover',
      'en': 'idealclover',
    },
    domain: 'idealclover.top',
    href: 'https://idealclover.top/articles.html',
    rss: 'https://idealclover.top/feed',
    tags: {
      'zh-CN': ['个人知识库', '独立开发', '生活'],
      'en': ['Knowledge Base', 'Indie Dev', 'Life'],
    },
    note: {
      'zh-CN': '分享个人知识库和数字资产管理、开源项目、产品设计以及生活回顾。',
      'en': 'Personal knowledge systems, digital assets, open-source projects, product design, and reflections on life.',
    },
  },
  {
    id: 'overreacted',
    monogram: 'OR',
    avatar: '/friends/overreacted.webp',
    author: 'Dan Abramov',
    tone: 'blue',
    name: {
      'zh-CN': 'overreacted',
      'en': 'overreacted',
    },
    domain: 'overreacted.io',
    href: 'https://overreacted.io',
    rss: 'https://overreacted.io/atom.xml',
    tags: {
      'zh-CN': ['React', 'Web 协议', '编程'],
      'en': ['React', 'Web Protocols', 'Programming'],
    },
    note: {
      'zh-CN': 'Dan Abramov 的博客，探讨 React、开放社交协议、Web 架构及编程实验。',
      'en': 'Dan Abramov’s blog on React, open social protocols, web architecture, and programming experiments.',
    },
  },
  {
    id: 'alex-macarthur',
    monogram: 'AM',
    avatar: '/friends/alex-macarthur.webp',
    author: 'Alex MacArthur',
    tone: 'slate',
    name: {
      'zh-CN': 'Alex MacArthur',
      'en': 'Alex MacArthur',
    },
    domain: 'macarthur.me',
    href: 'https://macarthur.me/posts',
    rss: 'https://macarthur.me/rss/feed.xml',
    tags: {
      'zh-CN': ['JavaScript', 'Web 性能'],
      'en': ['JavaScript', 'Web Performance'],
    },
    note: {
      'zh-CN': '软件工程师，分享 JavaScript、浏览器 API、网页性能及开发工具的实验与实践。',
      'en': 'Software engineer sharing experiments and practical notes about JavaScript, browser APIs, web performance, and developer tools.',
    },
  },
  {
    id: 'gq',
    monogram: 'GQ',
    avatar: '/friends/gq.webp',
    author: 'gq (@zgq354)',
    tone: 'lavender',
    name: {
      'zh-CN': 'gq\'s blog',
      'en': 'gq\'s blog',
    },
    domain: 'zgq.me',
    href: 'https://zgq.me',
    rss: 'https://zgq.me/feed.xml',
    tags: {
      'zh-CN': ['Web 全栈', '个人数字基建'],
      'en': ['Web Full Stack', 'Personal Digital Infrastructure'],
    },
    note: {
      'zh-CN': '记录 Web 全栈工程、个人数字基础设施、开源项目与日常思考。',
      'en': 'Notes on full-stack web engineering, personal digital infrastructure, open-source projects, and daily reflections.',
    },
  },
  {
    id: 'ahmad-alfy',
    monogram: 'AA',
    avatar: '/friends/ahmad-alfy.webp',
    author: 'Ahmad Alfy',
    tone: 'sage',
    name: {
      'zh-CN': 'Ahmad Alfy',
      'en': 'Ahmad Alfy',
    },
    domain: 'alfy.blog',
    href: 'https://alfy.blog',
    rss: 'https://alfy.blog/feed.xml',
    tags: {
      'zh-CN': ['前端开发', 'Web 性能', '浏览器'],
      'en': ['Frontend', 'Web Performance', 'Browsers'],
    },
    note: {
      'zh-CN': '软件工程师、Web 技术方向的 Google Developer Expert，撰写前端开发、HTML 和性能优化相关文章。',
      'en': 'Software engineer and Google Developer Expert in web technologies, writing about frontend development, HTML, and performance.',
    },
  },
  {
    id: 'yunyoujun',
    monogram: '云',
    avatar: '/friends/yunyoujun.webp',
    author: '云游君',
    tone: 'blue',
    name: {
      'zh-CN': '云游君的小站',
      'en': 'YunYouJun',
    },
    domain: 'yunyoujun.cn',
    href: 'https://www.yunyoujun.cn/',
    rss: 'https://www.yunyoujun.cn/feed.xml',
    tags: {
      'zh-CN': ['Valaxy', '开源', '应用开发'],
      'en': ['Valaxy', 'Open Source', 'App Development'],
    },
    note: {
      'zh-CN': 'Valaxy 主题框架开发者，分享独立建站、开源实践与个人应用创作。',
      'en': 'Creator of Valaxy, sharing personal website development, open-source work, and app projects.',
    },
  },
  {
    id: 'jt26wzz',
    monogram: 'JT',
    avatar: '/friends/jt26wzz.webp',
    author: 'Zhenzhong Wu (swananan)',
    tone: 'slate',
    name: {
      'zh-CN': '从不说安全词',
      'en': 'Zhenzhong\'s Blog',
    },
    domain: 'jt26wzz.com',
    href: 'https://jt26wzz.com',
    rss: 'https://jt26wzz.com/rss.xml',
    tags: {
      'zh-CN': ['系统编程', 'Linux', '工程实践'],
      'en': ['Systems Programming', 'Linux', 'Engineering'],
    },
    note: {
      'zh-CN': '系统工程师 Zhenzhong Wu 的技术博客，关注 QUIC、eBPF、Rust、GDB 与生产故障排查。',
      'en': 'Systems engineer Zhenzhong Wu’s blog on QUIC, eBPF, Rust, GDB, and production debugging.',
    },
  },
  {
    id: 'simon-willison',
    monogram: 'SW',
    avatar: '/friends/simon-willison.webp',
    author: 'Simon Willison',
    tone: 'lavender',
    name: {
      'zh-CN': 'Simon Willison’s Weblog',
      'en': 'Simon Willison’s Weblog',
    },
    domain: 'simonwillison.net',
    href: 'https://simonwillison.net',
    rss: 'https://simonwillison.net/atom/everything/',
    tags: {
      'zh-CN': ['LLM', '编码 Agent', '开源'],
      'en': ['LLMs', 'Coding Agents', 'Open Source'],
    },
    note: {
      'zh-CN': '独立开源开发者、Datasette 与 LLM 工具的作者，持续记录大语言模型、编码智能体与 AI 安全。',
      'en': 'Independent open-source developer behind Datasette and LLM, writing about language models, coding agents, and AI security.',
    },
  },
  {
    id: 'josh-comeau',
    monogram: 'JC',
    avatar: '/friends/josh-comeau.webp',
    author: 'Josh W. Comeau',
    tone: 'rose',
    name: {
      'zh-CN': 'Josh W. Comeau',
      'en': 'Josh W. Comeau',
    },
    domain: 'joshwcomeau.com',
    href: 'https://joshwcomeau.com',
    rss: 'https://www.joshwcomeau.com/rss.xml',
    tags: {
      'zh-CN': ['CSS', 'React', '交互教程'],
      'en': ['CSS', 'React', 'Interactive Tutorials'],
    },
    note: {
      'zh-CN': '面向前端开发者的文章与交互教程，围绕 CSS、React 和界面开发原理展开。',
      'en': 'Articles and interactive tutorials for frontend developers, focused on CSS, React, and UI fundamentals.',
    },
  },
  {
    id: 'ruanyifeng',
    monogram: '阮',
    avatar: '/friends/ruanyifeng.webp',
    author: '阮一峰',
    tone: 'slate',
    name: {
      'zh-CN': '阮一峰的网络日志',
      'en': 'Ruan Yifeng’s Weblog',
    },
    domain: 'ruanyifeng.com/blog',
    href: 'https://ruanyifeng.com/blog',
    rss: 'https://feeds.feedburner.com/ruanyifeng',
    tags: {
      'zh-CN': ['科技周刊', '技术随笔'],
      'en': ['Tech Weekly', 'Tech Essays'],
    },
    note: {
      'zh-CN': '阮一峰的中文博客，包含《科技爱好者周刊》以及软件技术和社会思考相关文章。',
      'en': 'Ruan Yifeng’s Chinese-language weblog covering technology, software, society, and his weekly tech digest.',
    },
  },
  {
    id: 'gahing',
    monogram: 'GH',
    avatar: '/friends/gahing.webp',
    author: 'Gahing / francecil',
    tone: 'blue',
    name: {
      'zh-CN': 'Gahing\'s blog',
      'en': 'Gahing\'s blog',
    },
    domain: 'gahing.top',
    href: 'https://www.gahing.top/',
    tags: {
      'zh-CN': ['前端开发', '工程质量', '技术管理'],
      'en': ['Frontend', 'Engineering Quality', 'Technical Management'],
    },
    note: {
      'zh-CN': '记录前端、服务端与通用技术，亦分享代码质量、技术团队建设和年度回顾。',
      'en': 'Notes on frontend, backend, and general technology, plus engineering quality, team development, and annual reflections.',
    },
  },
  {
    id: 'windrunnermax',
    monogram: 'WM',
    avatar: '/friends/windrunnermax.webp',
    author: 'WindRunnerMax',
    tone: 'lavender',
    name: {
      'zh-CN': 'WindRunnerMax',
      'en': 'WindRunnerMax',
    },
    domain: 'blog.touchczy.top',
    href: 'https://blog.touchczy.top',
    tags: {
      'zh-CN': ['前端开发', '富文本编辑器', '学习笔记'],
      'en': ['Frontend', 'Rich Text Editors', 'Study Notes'],
    },
    note: {
      'zh-CN': 'EveryDay 个人博客与学习笔记，收录前端基础、浏览器、React、富文本编辑器及工程实践。',
      'en': 'The EveryDay blog and learning notes on frontend fundamentals, browsers, React, rich text editors, and engineering.',
    },
  },
  {
    id: 'peterchen97',
    monogram: '茶',
    avatar: '/friends/peterchen97.webp',
    author: 'Peter Chen',
    tone: 'sage',
    name: {
      'zh-CN': '龙场茶室',
      'en': 'Longchang Tea Room',
    },
    domain: 'blog.peterchen97.cn',
    href: 'https://blog.peterchen97.cn',
    rss: 'https://blog.peterchen97.cn/rss.xml',
    tags: {
      'zh-CN': ['Web 开发', 'AI Agent', '生活随笔'],
      'en': ['Web Development', 'AI Agents', 'Life'],
    },
    note: {
      'zh-CN': 'Web 开发者 Peter Chen 的杂文集，记录 Agent 开发、家庭网络、数字工具及个人生活。',
      'en': 'Web developer Peter Chen’s essays on agent development, home networking, digital tools, and daily life.',
    },
  },
  {
    id: 'shanyue',
    monogram: '山',
    avatar: '/friends/shanyue.webp',
    author: '山月 (shanyue)',
    tone: 'blue',
    name: {
      'zh-CN': '山月行',
      'en': 'Shanyue',
    },
    domain: 'shanyue.tech',
    href: 'https://shanyue.tech',
    rss: 'https://shanyue.tech/rss.xml',
    tags: {
      'zh-CN': ['AI 研发', 'Agent', 'Harness 与评测'],
      'en': ['AI Engineering', 'Agents', 'Harnesses & Evals'],
    },
    note: {
      'zh-CN': '记录 AI 研发中的 Agent 协作、Harness、评测、Cursor 工作流及实际工程取舍。',
      'en': 'Practical AI engineering notes on agent collaboration, harnesses, evaluations, Cursor workflows, and engineering trade-offs.',
    },
  },
  {
    id: 'xuco',
    monogram: 'XU',
    avatar: '/friends/xuco.webp',
    author: 'xuerzong',
    tone: 'slate',
    name: {
      'zh-CN': 'xuerzong',
      'en': 'xuerzong',
    },
    domain: 'xuerzong.com',
    href: 'https://xuerzong.com/',
    tags: {
      'zh-CN': ['独立开发', '个人项目'],
      'en': ['Indie Dev', 'Personal Projects'],
    },
    note: {
      'zh-CN': '独立开发者 xuerzong 的个人网站，分享自己的想法、软件项目以及开发实践。',
      'en': 'Independent developer xuerzong’s personal site, sharing ideas, software projects, and development work.',
    },
  },
  {
    id: 'ramsayleung',
    monogram: '菠',
    avatar: '/friends/ramsayleung.webp',
    author: 'Ramsay Leung',
    tone: 'rose',
    name: {
      'zh-CN': '菠萝油与天光墟',
      'en': 'Ramsay Leung',
    },
    domain: 'ramsayleung.github.io',
    href: 'https://ramsayleung.github.io/zh/',
    rss: 'https://ramsayleung.github.io/zh/index.xml',
    tags: {
      'zh-CN': ['工程技术', '阅读', '生活'],
      'en': ['Engineering', 'Books', 'Life'],
    },
    note: {
      'zh-CN': 'Ramsay Leung 的双语博客，记录工程技术问题、读书心得与个人生活。',
      'en': 'Ramsay Leung’s bilingual blog on engineering problems, reading, and personal life.',
    },
  },
  {
    id: 'pseudoyu',
    monogram: 'PY',
    avatar: '/friends/pseudoyu.webp',
    author: 'pseudoyu',
    tone: 'lavender',
    name: {
      'zh-CN': 'pseudoyu',
      'en': 'pseudoyu',
    },
    domain: 'www.pseudoyu.com',
    href: 'https://www.pseudoyu.com',
    rss: 'https://www.pseudoyu.com/feed.xml',
    tags: {
      'zh-CN': ['独立开发', 'AI', '日常记录'],
      'en': ['Indie Dev', 'AI', 'Daily Notes'],
    },
    note: {
      'zh-CN': '独立开发者与 AI 爱好者的个人网站，收录长文、笔记、日常动态和摄影。',
      'en': 'Independent developer and AI enthusiast sharing long-form posts, notes, daily updates, and photography.',
    },
  },
  {
    id: 'godbasin',
    monogram: 'GB',
    avatar: '/friends/godbasin.webp',
    author: '被删 (godbasin)',
    tone: 'blue',
    name: {
      'zh-CN': 'Here. There.',
      'en': 'Here. There.',
    },
    domain: 'godbasin.github.io',
    href: 'https://godbasin.github.io/',
    rss: 'https://godbasin.github.io/atom.xml',
    tags: {
      'zh-CN': ['前端开发', '工程实践', '生活'],
      'en': ['Frontend', 'Engineering', 'Life'],
    },
    note: {
      'zh-CN': '被删的个人博客，分享前端学习、开发实践、技术团队协作和生活随笔。',
      'en': 'Personal blog by godbasin, covering frontend learning, engineering, team collaboration, and life.',
    },
  },
  {
    id: 'sukka',
    monogram: 'SK',
    avatar: '/friends/sukka.webp',
    author: 'Sukka',
    tone: 'slate',
    name: {
      'zh-CN': '苏卡卡的有底洞',
      'en': 'Sukka’s Blog',
    },
    domain: 'blog.skk.moe',
    href: 'https://blog.skk.moe/',
    rss: 'https://blog.skk.moe/atom.xml',
    tags: {
      'zh-CN': ['前端开发', '开源', '网络性能'],
      'en': ['Frontend', 'Open Source', 'Network Performance'],
    },
    note: {
      'zh-CN': 'Hexo 核心团队成员、Next.js 开源贡献者，关注前端、网络技术和轻量化性能。',
      'en': 'Hexo core team member and Next.js contributor focused on frontend engineering, networking, and lightweight performance.',
    },
  },
  {
    id: 'tw93',
    monogram: 'TW',
    avatar: '/friends/tw93.webp',
    author: 'Tw93',
    tone: 'blue',
    name: {
      'zh-CN': 'Tw93 的博客',
      'en': 'Tw93’s Blog',
    },
    domain: 'tw93.fun',
    href: 'https://tw93.fun',
    rss: 'https://tw93.fun/feed.xml',
    tags: {
      'zh-CN': ['产品工程', 'AI', '开源'],
      'en': ['Product Engineering', 'AI', 'Open Source'],
    },
    note: {
      'zh-CN': '产品工程师 Tw93 的博客，记录产品设计与软件开发，分享 AI 工作流、开源工具和生活经验。',
      'en': 'Product engineer Tw93’s blog on product design, software development, AI workflows, open-source tools, and daily life.',
    },
  },
  {
    id: 'sugarat',
    monogram: '糖',
    avatar: '/friends/sugarat.webp',
    author: '粥里有勺糖 (SugarAT)',
    tone: 'rose',
    name: {
      'zh-CN': '粥里有勺糖',
      'en': 'SugarAT',
    },
    domain: 'sugarat.top',
    href: 'https://sugarat.top/',
    rss: 'https://sugarat.top/feed.rss',
    tags: {
      'zh-CN': ['前端开发', '学习笔记', '技术周刊'],
      'en': ['Frontend', 'Learning Notes', 'Tech Weekly'],
    },
    note: {
      'zh-CN': '记录大前端技术、学习笔记、面试经验与随笔，并整理技术周刊和开发工具。',
      'en': 'Notes on frontend development, learning, interviews, and personal essays, alongside a tech weekly and developer tools.',
    },
  },
  {
    id: 'diygod',
    monogram: 'DG',
    avatar: '/friends/diygod.webp',
    author: 'DIYgod',
    tone: 'sage',
    name: {
      'zh-CN': 'DIYgod',
      'en': 'DIYgod',
    },
    domain: 'diygod.cc',
    href: 'https://diygod.cc/',
    rss: 'https://diygod.cc/feed',
    tags: {
      'zh-CN': ['独立开发', '开源', '生活'],
      'en': ['Indie Dev', 'Open Source', 'Life'],
    },
    note: {
      'zh-CN': '开源开发者 DIYgod 的个人博客，分享软件项目、日常应用创作与生活记录。',
      'en': 'Open-source developer DIYgod’s personal blog, sharing software projects, everyday tools, and life updates.',
    },
  },
  {
    id: 'dejavu',
    monogram: 'DJ',
    avatar: '/friends/dejavu.webp',
    author: 'Dejavu Moe',
    tone: 'blue',
    name: {
      'zh-CN': 'Dejavu\'s Blog',
      'en': 'Dejavu’s Blog',
    },
    domain: 'blog.dejavu.moe',
    href: 'https://blog.dejavu.moe/',
    rss: 'https://blog.dejavu.moe/index.xml',
    tags: {
      'zh-CN': ['自托管', 'Hugo', 'AI 工具'],
      'en': ['Self-Hosting', 'Hugo', 'AI Tools'],
    },
    note: {
      'zh-CN': 'Dejavu Moe 的个人博客，记录自托管服务、Hugo 主题开发、博客运维及 AI 工具实践。',
      'en': 'Dejavu Moe’s personal blog on self-hosted services, Hugo themes, blog maintenance, and AI tools.',
    },
  },
  {
    id: 'baoyu',
    monogram: '宝',
    avatar: '/friends/baoyu.webp',
    author: '宝玉 (Jim Liu)',
    tone: 'lavender',
    name: {
      'zh-CN': '宝玉的分享',
      'en': 'Baoyu’s Blog',
    },
    domain: 'baoyu.io',
    href: 'https://baoyu.io/',
    rss: 'https://baoyu.io/feed.xml',
    tags: {
      'zh-CN': ['生成式 AI', 'AI Agent', '软件工程'],
      'en': ['Generative AI', 'AI Agents', 'Software Engineering'],
    },
    note: {
      'zh-CN': '《软件工程之美》专栏作者，分享 AI 原生开发、智能体、提示词实践及技术文章译介。',
      'en': 'Author of a software engineering column, sharing AI-native development, agents, prompting, and technical translations.',
    },
  },
  {
    id: 'thirdshire',
    monogram: '夏',
    avatar: '/friends/thirdshire.webp',
    author: '白石京 Kyo',
    tone: 'sage',
    name: {
      'zh-CN': '第三夏尔',
      'en': 'Third Shire',
    },
    domain: 'thirdshire.com',
    href: 'https://thirdshire.com/',
    rss: 'https://thirdshire.com/index.xml',
    tags: {
      'zh-CN': ['生活记录', '编织', '食谱'],
      'en': ['Life', 'Knitting', 'Recipes'],
    },
    note: {
      'zh-CN': '白石京的生活博客，记录加拿大的日常、编织与染线、家常食谱，也分享少量技术实践。',
      'en': 'Kyo’s lifestyle blog about life in Canada, knitting and dyeing yarn, recipes, and occasional technology notes.',
    },
  },
]
