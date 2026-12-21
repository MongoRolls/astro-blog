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
    tone: 'sage',
    name: {
      'zh-CN': '椒盐豆豉',
      'en': 'Douchi’s Blog',
    },
    domain: 'blog.douchi.space',
    href: 'https://blog.douchi.space/',
    rss: 'https://blog.douchi.space/index.xml',
    tags: {
      'zh-CN': ['数字花园', '生活随笔'],
      'en': ['Digital Garden', 'Life Essays'],
    },
    note: {
      'zh-CN': '舒展安静的独立博客，文章列表排版与细水长流的日常记录感很耐看，也是本站列表样式的灵感来源之一。',
      'en': 'A calm, thoughtfully arranged independent blog whose unhurried writing and clean archive layout inspired parts of this site.',
    },
  },
  {
    id: 'idealclover',
    monogram: 'IC',
    tone: 'sage',
    name: {
      'zh-CN': 'idealclover',
      'en': 'idealclover',
    },
    domain: 'idealclover.top',
    href: 'https://idealclover.top/articles.html',
    rss: 'https://idealclover.top/feed',
    tags: {
      'zh-CN': ['知识管理', '生活随笔'],
      'en': ['Knowledge', 'Life'],
    },
    note: {
      'zh-CN': '从记笔记到搭建个人知识库，也写每年生日时对生活的回望。',
      'en': 'Personal knowledge systems, note-taking habits, and birthday reflections.',
    },
  },
  {
    id: 'overreacted',
    monogram: 'OR',
    tone: 'blue',
    name: {
      'zh-CN': 'overreacted',
      'en': 'overreacted',
    },
    domain: 'overreacted.io',
    href: 'https://overreacted.io',
    rss: 'https://overreacted.io/atom.xml',
    tags: {
      'zh-CN': ['React', 'Web 协议'],
      'en': ['React', 'Web Protocols'],
    },
    note: {
      'zh-CN': 'Dan Abramov 从具体问题讲起，拆解 React 的工作原理和开放社交协议的设计。',
      'en': 'Dan Abramov explores how React works and how open social protocols are designed.',
    },
  },
  {
    id: 'alex-macarthur',
    monogram: 'AM',
    tone: 'slate',
    name: {
      'zh-CN': 'Alex MacArthur',
      'en': 'Alex MacArthur',
    },
    domain: 'macarthur.me',
    href: 'https://macarthur.me/posts',
    rss: 'https://macarthur.me/rss/feed.xml',
    tags: {
      'zh-CN': ['JavaScript', '性能优化'],
      'en': ['JavaScript', 'Performance'],
    },
    note: {
      'zh-CN': '用小实验比较图片预加载方案，分析 DNS 查询等细节对网页速度的影响。',
      'en': 'Small experiments in JavaScript and web performance, from image preloading to the cost of DNS lookups.',
    },
  },
  {
    id: 'gq',
    monogram: 'GQ',
    tone: 'lavender',
    name: {
      'zh-CN': 'gq\'s blog',
      'en': 'gq\'s blog',
    },
    domain: 'zgq.me',
    href: 'https://zgq.me',
    rss: 'https://zgq.me/feed.xml',
    tags: {
      'zh-CN': ['全栈开发', '知识管理'],
      'en': ['Full Stack', 'Knowledge'],
    },
    note: {
      'zh-CN': '记录个人知识库、设计系统和全栈工具的开发过程，也梳理自己的学习路线。',
      'en': 'Notes on building a personal knowledge base, design systems, and full-stack tools.',
    },
  },
  {
    id: 'ahmad-alfy',
    monogram: 'AA',
    tone: 'sage',
    name: {
      'zh-CN': 'Ahmad Alfy',
      'en': 'Ahmad Alfy',
    },
    domain: 'alfy.blog',
    href: 'https://alfy.blog',
    rss: 'https://alfy.blog/feed.xml',
    tags: {
      'zh-CN': ['HTML', '浏览器'],
      'en': ['HTML', 'Browsers'],
    },
    note: {
      'zh-CN': '从下拉菜单和自适应高度的 iframe 等常见界面问题，讲解浏览器原生能力。',
      'en': 'Practical guides to native browser features, from select menus to iframes that fit their content.',
    },
  },
  {
    id: 'yunyoujun',
    monogram: '云',
    tone: 'blue',
    name: {
      'zh-CN': '云游君的小站',
      'en': 'YunYouJun',
    },
    domain: 'yunyoujun.cn',
    href: 'https://yunyoujun.cn',
    rss: 'https://yunyoujun.cn/feed.xml',
    tags: {
      'zh-CN': ['Valaxy', '开源'],
      'en': ['Valaxy', 'Open Source'],
    },
    note: {
      'zh-CN': '分享用 Valaxy 搭建个人网站的过程，也记录把日常想法做成应用的经历。',
      'en': 'Building personal sites with Valaxy and turning everyday ideas into apps.',
    },
  },
  {
    id: 'jt26wzz',
    monogram: 'JT',
    tone: 'slate',
    name: {
      'zh-CN': '从不说安全词',
      'en': 'jt26wzz',
    },
    domain: 'jt26wzz.com',
    href: 'https://jt26wzz.com',
    rss: 'https://jt26wzz.com/rss.xml',
    tags: {
      'zh-CN': ['Linux', '故障排查'],
      'en': ['Linux', 'Debugging'],
    },
    note: {
      'zh-CN': '从线上故障复盘到第一个 Linux 内核补丁，细写定位问题时的线索和取舍。',
      'en': 'Production incident reviews, debugging stories, and the path to a first Linux kernel patch.',
    },
  },
  {
    id: 'simon-willison',
    monogram: 'SW',
    tone: 'lavender',
    name: {
      'zh-CN': 'Simon Willison’s Weblog',
      'en': 'Simon Willison’s Weblog',
    },
    domain: 'simonwillison.net',
    href: 'https://simonwillison.net',
    rss: 'https://simonwillison.net/atom/everything/',
    tags: {
      'zh-CN': ['AI 工程', 'TIL 笔记'],
      'en': ['AI Engineering', 'TIL'],
    },
    note: {
      'zh-CN': '高密度记录 LLM 工具链、编码 Agent 与一手实验笔记，兼具工程师务实态度与独立博客活力。',
      'en': 'High-signal field notes on LLM tooling, coding agents, and independent web publishing.',
    },
  },
  {
    id: 'josh-comeau',
    monogram: 'JC',
    tone: 'rose',
    name: {
      'zh-CN': 'Josh Comeau',
      'en': 'Josh Comeau',
    },
    domain: 'joshwcomeau.com',
    href: 'https://joshwcomeau.com',
    rss: 'https://www.joshwcomeau.com/rss.xml',
    tags: {
      'zh-CN': ['CSS', 'React'],
      'en': ['CSS', 'React'],
    },
    note: {
      'zh-CN': '用可以动手调整的交互示例，讲清 CSS 布局、动画和 React 渲染机制。',
      'en': 'Interactive explanations of CSS layout, animation, and how React renders components.',
    },
  },
  {
    id: 'ruanyifeng',
    monogram: '阮',
    tone: 'slate',
    name: {
      'zh-CN': '阮一峰的网络日志',
      'en': 'Ruan Yifeng’s Weblog',
    },
    domain: 'ruanyifeng.com/blog',
    href: 'https://ruanyifeng.com/blog',
    rss: 'https://ruanyifeng.com/blog/atom.xml',
    tags: {
      'zh-CN': ['科技周刊', '中文常青树'],
      'en': ['Tech Weekly', 'Essays'],
    },
    note: {
      'zh-CN': '中文独立博客的长跑典范，每周五更新的《科技爱好者周刊》是常年翻阅的技术与趋势信息窗口。',
      'en': 'A long-running cornerstone of Chinese independent blogging; his Friday Tech Weekly remains a staple read.',
    },
  },
  {
    id: 'gahing',
    monogram: 'GH',
    tone: 'blue',
    name: {
      'zh-CN': 'gahing前端',
      'en': 'gahing',
    },
    domain: 'gahing.top',
    href: 'https://gahing.top',
    tags: {
      'zh-CN': ['前端开发'],
      'en': ['Frontend'],
    },
    note: {
      'zh-CN': 'gahing 的前端开发博客。',
      'en': 'A frontend development blog by gahing.',
    },
  },
  {
    id: 'windrunnermax',
    monogram: 'WM',
    tone: 'lavender',
    name: {
      'zh-CN': 'WindrunnerMax',
      'en': 'WindrunnerMax',
    },
    domain: 'blog.touchczy.top',
    href: 'https://blog.touchczy.top',
    tags: {
      'zh-CN': ['前端开发', '编辑器'],
      'en': ['Frontend', 'Editors'],
    },
    note: {
      'zh-CN': '记录前端开发实践，深入讨论富文本编辑器的设计与实现。',
      'en': 'Frontend engineering notes with a focus on the design and implementation of rich text editors.',
    },
  },
  {
    id: 'peterchen97',
    monogram: '茶',
    tone: 'sage',
    name: {
      'zh-CN': '龙场茶室',
      'en': 'Longchang Tea Room',
    },
    domain: 'blog.peterchen97.cn',
    href: 'https://blog.peterchen97.cn',
    rss: 'https://blog.peterchen97.cn/rss.xml',
    tags: {
      'zh-CN': ['AI 周刊', '生活随笔'],
      'en': ['AI Weekly', 'Life'],
    },
    note: {
      'zh-CN': '一位 Web 开发者的杂文集，收录 AI 周刊、项目心得和年终回顾。',
      'en': 'A web developer’s AI newsletter, project notes, and year-end reflections.',
    },
  },
  {
    id: 'shanyue',
    monogram: '山',
    tone: 'blue',
    name: {
      'zh-CN': '山月行',
      'en': 'Shanyue',
    },
    domain: 'shanyue.tech',
    href: 'https://shanyue.tech',
    rss: 'https://shanyue.tech/rss.xml',
    tags: {
      'zh-CN': ['工程实践', 'AI 编程'],
      'en': ['Engineering', 'AI Coding'],
    },
    note: {
      'zh-CN': '从命令行工具到项目里的 AGENTS.md，分享在日常开发中使用编程助手的经验。',
      'en': 'Practical notes on coding agents, from command-line tools to writing AGENTS.md for a project.',
    },
  },
  {
    id: 'xuco',
    monogram: 'XU',
    tone: 'slate',
    name: {
      'zh-CN': 'XUCO',
      'en': 'XUCO',
    },
    domain: 'xuco.me',
    href: 'https://xuco.me',
    tags: {
      'zh-CN': ['独立开发', '小工具'],
      'en': ['Indie Dev', 'Tools'],
    },
    note: {
      'zh-CN': '独立开发者徐聪的个人主页，展示 Favicon API、Redis Dash 等作品。',
      'en': 'Independent developer Xu Cong’s portfolio, featuring Favicon API and Redis Dash.',
    },
  },
  {
    id: 'ramsayleung',
    monogram: '菠',
    tone: 'rose',
    name: {
      'zh-CN': '菠萝油与天光墟',
      'en': 'Ramsay Leung',
    },
    domain: 'ramsayleung.github.io',
    href: 'https://ramsayleung.github.io/zh/',
    rss: 'https://ramsayleung.github.io/zh/index.xml',
    tags: {
      'zh-CN': ['技术随笔', '阅读'],
      'en': ['Engineering', 'Books'],
    },
    note: {
      'zh-CN': '写程序里意想不到的故障，也写读过的书和加拿大的四季。',
      'en': 'Unexpected software bugs, reading notes, and the changing seasons in Canada.',
    },
  },
  {
    id: 'pseudoyu',
    monogram: 'PY',
    tone: 'lavender',
    name: {
      'zh-CN': 'pseudoyu',
      'en': 'pseudoyu',
    },
    domain: 'www.pseudoyu.com',
    href: 'https://www.pseudoyu.com',
    rss: 'https://www.pseudoyu.com/feed.xml',
    tags: {
      'zh-CN': ['个人周报', '生活随笔'],
      'en': ['Weekly', 'Life'],
    },
    note: {
      'zh-CN': '用周报串起工作与生活，聊技术、创作和个人成长。',
      'en': 'Weekly reflections on work and daily life, technology, creative projects, and personal growth.',
    },
  },
  {
    id: 'godbasin',
    monogram: 'GB',
    tone: 'blue',
    name: {
      'zh-CN': 'godbasin',
      'en': 'godbasin',
    },
    domain: 'godbasin.github.io',
    href: 'https://godbasin.github.io/',
    rss: 'https://godbasin.github.io/atom.xml',
    tags: {
      'zh-CN': ['前端开发', '项目管理'],
      'en': ['Frontend', 'Management'],
    },
    note: {
      'zh-CN': '从真实项目出发，讨论如何在迭代业务的同时推进重构，以及团队如何协作。',
      'en': 'Lessons from refactoring live projects while shipping features and coordinating a team.',
    },
  },
  {
    id: 'sukka',
    monogram: 'SK',
    tone: 'slate',
    name: {
      'zh-CN': 'Sukka',
      'en': 'Sukka',
    },
    domain: 'blog.skk.moe',
    href: 'https://blog.skk.moe/',
    rss: 'https://blog.skk.moe/atom.xml',
    tags: {
      'zh-CN': ['网络技术', '性能优化'],
      'en': ['Networking', 'Performance'],
    },
    note: {
      'zh-CN': '深入讨论网络性能和数据结构，从改善网络延迟到高效匹配海量域名。',
      'en': 'Networking and data structures, from reducing latency to matching large sets of domain names.',
    },
  },
  {
    id: 'tw93',
    monogram: 'TW',
    tone: 'blue',
    name: {
      'zh-CN': 'Tw93 的博客',
      'en': 'Tw93’s Blog',
    },
    domain: 'tw93.fun',
    href: 'https://tw93.fun',
    rss: 'https://tw93.fun/feed.xml',
    tags: {
      'zh-CN': ['产品工程', '潮流周刊', '开源'],
      'en': ['Product', 'Weekly', 'Open Source'],
    },
    note: {
      'zh-CN': '《潮流周刊》作者，长期记录产品与工程实践，分享 AI 工作流、开源工具、Mac 效率软件与日常思考。',
      'en': 'Product engineer and author of Weekly—writing about building software, AI workflows, open-source tools, and macOS apps.',
    },
  },
  {
    id: 'sugarat',
    monogram: '糖',
    tone: 'rose',
    name: {
      'zh-CN': '粥里有勺糖',
      'en': 'SugarAT',
    },
    domain: 'sugarat.top',
    href: 'https://sugarat.top/',
    rss: 'https://sugarat.top/feed.rss',
    tags: {
      'zh-CN': ['视野修炼', '前端周刊'],
      'en': ['Frontend', 'Weekly'],
    },
    note: {
      'zh-CN': '《视野修炼》周刊，搜集有趣的开源项目、开发工具和技术文章。',
      'en': 'A weekly selection of open-source projects, developer tools, and technical articles.',
    },
  },
  {
    id: 'diygod',
    monogram: 'DG',
    tone: 'sage',
    name: {
      'zh-CN': 'DIYGod',
      'en': 'DIYGod',
    },
    domain: 'diygod.cc',
    href: 'https://diygod.cc/',
    rss: 'https://diygod.cc/feed',
    tags: {
      'zh-CN': ['开源', '生活记录'],
      'en': ['Open Source', 'Life'],
    },
    note: {
      'zh-CN': '从语音日记到家庭网络，记录为自己做工具、改善日常生活的过程。',
      'en': 'Building tools for everyday life, from a voice journal to a home network.',
    },
  },
  {
    id: 'dejavu',
    monogram: 'DJ',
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
      'zh-CN': '记录自托管服务的使用体验，分享开发 Hugo 博客主题、搭建评论系统和使用 AI 编程工具的心得。',
      'en': 'Hands-on notes on self-hosting, building a Hugo theme, setting up a comment system, and using AI coding tools.',
    },
  },
  {
    id: 'baoyu',
    monogram: '宝',
    tone: 'lavender',
    name: {
      'zh-CN': '宝玉的分享',
      'en': 'Baoyu',
    },
    domain: 'baoyu.io',
    href: 'https://baoyu.io/',
    rss: 'https://baoyu.io/feed.xml',
    tags: {
      'zh-CN': ['生成式 AI', '翻译'],
      'en': ['Generative AI', 'Translation'],
    },
    note: {
      'zh-CN': '分享 AI 工具的使用实例、提示词和工作流程，也翻译国外团队的技术文章。',
      'en': 'Hands-on AI workflows, prompts, and Chinese translations of technical writing from AI teams.',
    },
  },
  {
    id: 'thirdshire',
    monogram: '夏',
    tone: 'sage',
    name: {
      'zh-CN': '第三夏尔',
      'en': 'Third Shire',
    },
    domain: 'thirdshire.com',
    href: 'https://thirdshire.com/',
    rss: 'https://thirdshire.com/index.xml',
    tags: {
      'zh-CN': ['每月小结', '手作', '食谱'],
      'en': ['Monthly Notes', 'Crafts', 'Recipes'],
    },
    note: {
      'zh-CN': '用每月小结记录下班后的生活，写染毛线、办编织工作坊的经历，也分享家常食谱。',
      'en': 'Monthly notes on life after work, from dyeing yarn and hosting knitting workshops to sharing recipes.',
    },
  },
]
