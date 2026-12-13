import type { Locale } from '../i18n/config'
import type { MediaItem, MediaKind } from './about'
import { recentBooks, recentGames } from './about'
import mediaNotesRaw from './media-notes.json'

export interface MediaCommunityQuote {
  author: string
  text: string
  rating?: string
}

export interface MediaCommunityInfo {
  source: string
  score: string
  summary?: string
  quotes: readonly MediaCommunityQuote[]
}

export interface MediaDetail {
  id: string
  kind: MediaKind
  kindLabel: string
  title: string
  subtitle?: string
  origin?: string
  releaseDate?: string
  meta?: string
  cover: string
  coverAlt: string
  rating: number
  status?: string
  defaults?: { rating: number, status?: string }
  note: string
  aiNote: string
  community?: MediaCommunityInfo
}

export interface MediaUserOverride {
  note?: Partial<Record<Locale, string>>
  rating?: number
  status?: Partial<Record<Locale, string>>
}

export interface MediaShelfItem extends Omit<MediaItem, 'note'> {
  note: Record<Locale, string>
  aiNote: Record<Locale, string>
  kindLabel?: Record<Locale, string>
  editorDefaults?: Pick<MediaItem, 'rating' | 'status'>
  origin?: Record<Locale, string>
  releaseDate?: string
  meta?: Record<Locale, string>
  community?: MediaCommunityInfo
}

type MediaBaseItem = Omit<MediaShelfItem, 'note'>

const mediaNotes = mediaNotesRaw as Record<string, MediaUserOverride | undefined>

function withUserOverrides(item: MediaBaseItem): MediaShelfItem {
  const override = mediaNotes[item.id]
  const statusZh = override?.status?.['zh-CN'] ?? item.status?.['zh-CN']
  const statusEn = override?.status?.en ?? item.status?.en

  return {
    ...item,
    editorDefaults: import.meta.env.DEV ? { rating: item.rating, status: item.status } : undefined,
    rating: override?.rating ?? item.rating,
    status: (statusZh || statusEn)
      ? {
          'zh-CN': statusZh ?? statusEn ?? '',
          'en': statusEn ?? statusZh ?? '',
        }
      : undefined,
    note: {
      'zh-CN': override?.note?.['zh-CN'] ?? '',
      'en': override?.note?.en ?? '',
    },
  }
}

const aboutEnrichment: Record<string, Pick<MediaBaseItem, 'origin' | 'releaseDate' | 'meta' | 'community'>> = {
  'thinking-fast-and-slow': {
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2011-10-25',
    meta: {
      'zh-CN': '丹尼尔·卡尼曼 · 行为经济学 / 认知心理学',
      'en': 'Daniel Kahneman · Behavioral Economics',
    },
    community: {
      source: '豆瓣读书',
      score: '8.1 / 10',
      summary: '诺奖得主用大量实验拆解直觉与理性的边界，常被列为思维决策类必读经典。',
      quotes: [
        {
          author: '豆瓣读者共识',
          rating: '力荐',
          text: '不是速成方法论，而是一张人类认知偏误的体检表——读完之后每次下意识做决定前，都会多问一句“这是不是系统 1 在偷懒”。',
        },
      ],
    },
  },
  'almanack-of-naval-ravikant': {
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2020-09-25',
    meta: {
      'zh-CN': '埃里克·乔根森 编 · 财富与人生思考',
      'en': 'Eric Jorgenson · Wealth & Happiness',
    },
    community: {
      source: '豆瓣读书',
      score: '8.4 / 10',
      summary: '金句密度高、节奏轻快，前半本讲杠杆与专长，后半本讲内心平静与长期主义。',
      quotes: [
        {
          author: '豆瓣读者共识',
          rating: '推荐',
          text: '适合反复翻阅的案头小书。把代码、媒体这些无许可杠杆讲得很透彻，后半部分关于“欲望是和自己签下的不开心契约”也很点醒人。',
        },
      ],
    },
  },
  'phantom-blade-zero': {
    origin: {
      'zh-CN': '中国',
      'en': 'China',
    },
    releaseDate: '2026-10-29',
    meta: {
      'zh-CN': '灵游坊 S-GAME · 暗黑武侠动作',
      'en': 'S-GAME · Dark Wuxia Action RPG',
    },
    community: {
      source: '社区口碑',
      score: '高度期待 / 好评',
      summary: '功夫朋克美学与高速冷兵器连招获得动作玩家广泛认可。',
      quotes: [
        {
          author: '动作玩家评价',
          rating: '力荐',
          text: '刀光剑影的节奏和格挡反击手感非常利落，把传统武侠的招式拆解做出了现代高速动作游戏的爽感。',
        },
      ],
    },
  },
  'hades-2': {
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2025-09-25',
    meta: {
      'zh-CN': 'Supergiant Games · 希腊神话动作肉鸽',
      'en': 'Supergiant Games · Mythological Action Roguelike',
    },
    community: {
      source: 'Steam · English Reviews',
      score: '96%',
      summary: 'Steam 英文玩家评测的总体评价为「好评如潮」（Overwhelmingly Positive）。',
      quotes: [],
    },
  },
}

function enrichAboutItems(items: readonly MediaItem[]): MediaBaseItem[] {
  return items.map(({ note, ...rest }) => ({
    ...rest,
    aiNote: note,
    ...aboutEnrichment[rest.id],
  }))
}

const rawBooks: readonly MediaBaseItem[] = [
  {
    id: 'yi-ri-wei-jian',
    kind: 'book',
    origin: {
      'zh-CN': '中国',
      'en': 'China',
    },
    releaseDate: '2025-08',
    meta: {
      'zh-CN': '分析师 Boden · 开明出版社 · 社会经济观察',
      'en': 'Analyst Boden · Socioeconomic Essay',
    },
    title: {
      'zh-CN': '以日为鉴',
      'en': 'Yi Ri Wei Jian',
    },
    cover: '/media/yi-ri-wei-jian.webp',
    coverColor: '#b95853',
    coverAlt: {
      'zh-CN': '《以日为鉴：衰退时代生存指南》书籍封面',
      'en': 'Yi Ri Wei Jian book cover',
    },
    rating: 4,
    status: {
      'zh-CN': '已读',
      'en': 'Read',
    },
    aiNote: {
      'zh-CN': '分析师 Boden 复盘日本“失去的三十年”，从教育、考公、医疗与行业转型等切面拆解下行周期里普通人的择业与生存逻辑。',
      'en': 'Analyst Boden unpacks Japan’s “Lost Decades” across education, healthcare, and careers as a mirror for navigating slower growth.',
    },
    community: {
      source: '豆瓣读书',
      score: '7.3 / 10',
      summary: '结合日本衰退期案例对照当下就业、学历与行业选择，现实感强、可读性高。',
      quotes: [
        {
          author: '豆瓣短评摘录',
          rating: '推荐',
          text: '跳出了宏大叙事，直接拿日本当年的考公热、硕博扩招和医疗行业变化来做对照，给普通人看清周期提供了一面挺冷静的镜子。',
        },
      ],
    },
  },
  ...enrichAboutItems(recentBooks),
]

const rawShows: readonly MediaBaseItem[] = [
  {
    id: 'bang-dream-mygo',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2023-06-29',
    meta: {
      'zh-CN': '三次元 SANZIGEN · 原创乐队群像动画',
      'en': 'SANZIGEN · Original Music Drama',
    },
    title: {
      'zh-CN': 'BanG Dream! It\'s MyGO!!!!!',
      'en': 'BanG Dream! It\'s MyGO!!!!!',
    },
    cover: '/media/bang-dream-mygo.webp',
    coverColor: '#9253ae',
    coverAlt: {
      'zh-CN': '《BanG Dream! It\'s MyGO!!!!!》海报',
      'en': 'BanG Dream! It\'s MyGO!!!!! poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '披着少女乐队外衣的高密度情感群像剧，重力扭曲与名台词齐飞。笨拙迷茫的五个人在一地鸡毛里硬是唱出了最动人的《诗超绊》。',
      'en': 'High-voltage emotional band drama where five messy, lost girls somehow collide into an unforgettable live catharsis.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.1 / 10',
      summary: '近年讨论度与二创热度现象级的原创乐队番，台词回旋镖与情绪爆发力极强。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '前半段每一句台词都在精准引爆扭曲胃痛，结果第十集一场《诗超绊》直接把所有狼狈和笨拙唱成了青春最滚烫的告白。',
        },
      ],
    },
  },
  {
    id: 'rick-and-morty',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'TV',
      'en': 'TV',
    },
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2013-12-02',
    meta: {
      'zh-CN': 'Adult Swim · 科幻喜剧动画',
      'en': 'Adult Swim · Sci-Fi Comedy',
    },
    title: {
      'zh-CN': '瑞克与莫蒂',
      'en': 'Rick and Morty',
    },
    cover: '/media/rick-and-morty.webp',
    coverColor: '#2c9379',
    coverAlt: {
      'zh-CN': '《瑞克与莫蒂》海报',
      'en': 'Rick and Morty poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '脑洞大到离谱的科幻喜剧动画，用荒诞的多元宇宙冒险包裹存在主义焦虑与家庭关系，笑点密集又常在冷不丁的地方戳中人心。',
      'en': 'Wild sci-fi comedy animation that wraps existential dread and messy family dynamics inside absurd multiverse adventures.',
    },
    community: {
      source: '豆瓣剧集',
      score: '9.7 / 10',
      summary: '高概念科幻点子密度天花板，虚无主义表壳下藏着极其细腻的孤独感。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '别人拿来拍一整部电影的科幻设定，它二十分钟塞进去三个还能顺手解构一遍，笑完之后又常常被突然袭来的虚无感击中。',
        },
      ],
    },
  },
  {
    id: 'mob-psycho-100',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2016-07-12',
    meta: {
      'zh-CN': 'BONES 骨头社 · ONE 原作',
      'en': 'Studio Bones · Based on ONE',
    },
    title: {
      'zh-CN': '灵能百分百',
      'en': 'Mob Psycho 100',
    },
    cover: '/media/mob-psycho-100.webp',
    coverColor: '#7570b0',
    coverAlt: {
      'zh-CN': '《灵能百分百》海报',
      'en': 'Mob Psycho 100 poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': 'ONE 原作、骨头社封神级作画。表面是超能力热血番，内核却非常温柔——比起天生的强大，更动人的是影山茂夫一步步接纳自己、笨拙成长的过程。',
      'en': 'ONE’s story brought to life by Studio Bones—dazzling psychic action paired with a deeply warm coming-of-age tale about self-acceptance.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.6 / 10',
      summary: '三季全程高水准完结，骨头社巅峰作画与温柔克制的成长主题双双封神。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '“你是自己人生的主角”——明明拥有毁天灭地的超能力，却选择加入肉改部认真跑完每一公里，灵幻和龙套的师徒情永远最戳人。',
        },
      ],
    },
  },
  {
    id: 'jojos-bizarre-adventure',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2012-10-05',
    meta: {
      'zh-CN': 'David Production · 荒木飞吕彦原作',
      'en': 'David Production · Hirohiko Araki',
    },
    title: {
      'zh-CN': 'JOJO 的奇妙冒险',
      'en': 'JoJo\'s Bizarre Adventure',
    },
    cover: '/media/jojos-bizarre-adventure.webp',
    coverColor: '#af4f83',
    coverAlt: {
      'zh-CN': '《JOJO 的奇妙冒险》海报',
      'en': 'JoJo\'s Bizarre Adventure poster',
    },
    rating: 5,
    status: {
      'zh-CN': '全系列',
      'en': 'Series',
    },
    aiNote: {
      'zh-CN': '荒木飞吕彦的黄金精神史诗。替身智斗脑洞拉满、配色与演出辨识度独一档，跨世代的宿命感与热泪时刻百看不厌。',
      'en': 'Hirohiko Araki’s multi-generational saga of bold palettes, clever Stand battles, and unmistakable golden spirit.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.4 / 10',
      summary: '智斗战斗番标杆，从星尘斗士到不灭钻石、黄金之风各部风格鲜明，名梗与热泪齐飞。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '一开始会被夸张的画风和姿势劝退，真正看进去之后就会彻底爱上那种“人类的赞歌就是勇气的赞歌”的纯粹浪漫。',
        },
      ],
    },
  },
  {
    id: 'grand-blue',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2018-07-13',
    meta: {
      'zh-CN': 'Zero-G · 校园搞笑动画 (S1)',
      'en': 'Zero-G · Comedy (S1)',
    },
    title: {
      'zh-CN': '碧蓝之海',
      'en': 'Grand Blue Dreaming',
    },
    cover: '/media/grand-blue.webp',
    coverColor: '#2387b3',
    coverAlt: {
      'zh-CN': '《碧蓝之海》第一季海报',
      'en': 'Grand Blue Dreaming Season 1 poster',
    },
    rating: 4.5,
    status: {
      'zh-CN': '推荐 S1',
      'en': 'S1 Recommended',
    },
    aiNote: {
      'zh-CN': '强烈推荐第一季：颜艺、节奏和吐槽密度都是顶级解压神番，乌龙茶与可燃水名场面笑到停不下来；第二季动画制作落差较大，不太推荐。',
      'en': 'Strongly recommend Season 1 for peak deadpan comedy and pacing; Season 2 falls short in animation quality.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.3 / 10 (S1)',
      summary: '第一季口碑极高，被公认为近十年最解压的爆笑日常番之一；第二季作画与节奏评价明显回落。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐 S1',
          text: '名为潜水番，实为颜艺与可燃乌龙茶番。第一季的演出节奏和声优放飞程度简直一绝，心情不好时点开一集立刻回血。',
        },
      ],
    },
  },
  {
    id: 'arcane',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Series',
    },
    origin: {
      'zh-CN': '美国 / 法国',
      'en': 'United States / France',
    },
    releaseDate: '2021-11-06',
    meta: {
      'zh-CN': 'Riot Games · Fortiche · 游戏改编动画',
      'en': 'Riot Games · Fortiche · Animated Drama',
    },
    title: {
      'zh-CN': '英雄联盟：双城之战',
      'en': 'Arcane',
    },
    cover: '/media/arcane.webp',
    coverColor: '#5d609d',
    coverAlt: {
      'zh-CN': '《英雄联盟：双城之战》海报',
      'en': 'Arcane poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': 'Fortiche 的三渲二手绘质感与视听调度堪称动画天花板，不用玩过 LOL 也能完全沉浸在皮尔特沃夫与祖安的姐妹宿命里。',
      'en': 'A landmark in painterly animation and direction—Piltover and Zaun’s tragedy hits hard even without knowing League lore.',
    },
    community: {
      source: '豆瓣剧集',
      score: '9.0 / 10',
      summary: '游戏改编剧集的新标杆，美术质感、配乐与群像塑造获得跨圈层盛赞。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '几乎每一帧都可以截下来当概念原画，更难得的是剧本扎实、人物立体，完全打破了“游戏改动画只是粉丝向”的偏见。',
        },
      ],
    },
  },
  {
    id: 'takagi-san',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2018-01-08',
    meta: {
      'zh-CN': 'SHIN-EI 动画 · 校园恋爱日常',
      'en': 'Shin-Ei Animation · Romcom',
    },
    title: {
      'zh-CN': '擅长捉弄的高木同学',
      'en': 'Teasing Master Takagi-san',
    },
    cover: '/media/takagi-san.webp',
    coverColor: '#449cd3',
    coverAlt: {
      'zh-CN': '《擅长捉弄的高木同学》海报',
      'en': 'Teasing Master Takagi-san poster',
    },
    rating: 4.5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '小豆岛海风吹拂下的纯爱日常天花板。没有狗血误会，只有少年少女你来我往的小心机与藏不住的喜欢，看得嘴角全程上扬。',
      'en': 'Pure, breezy middle-school romance set on Shodoshima—no melodrama, just sweet back-and-forth teasing.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.3 / 10',
      summary: '三季加剧场版一路稳定高甜，氛围清新治愈，被称为纯爱日常番教科书。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '没有任何刻意制造的冲突，就是放学路上的并肩骑车和幼稚赌约，却把青春期那种笨拙又真诚的心动拍得无比动人。',
        },
      ],
    },
  },
  {
    id: 'tatami-galaxy',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'Anime',
      'en': 'Anime',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '2010-04-22',
    meta: {
      'zh-CN': 'MADHOUSE · 汤浅政明 / 森见登美彦',
      'en': 'Madhouse · Masaaki Yuasa',
    },
    title: {
      'zh-CN': '四叠半神话大系',
      'en': 'The Tatami Galaxy',
    },
    cover: '/media/tatami-galaxy.webp',
    coverColor: '#ba7b18',
    coverAlt: {
      'zh-CN': '《四叠半神话大系》海报',
      'en': 'The Tatami Galaxy poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '森见登美彦原作、汤浅政明神级演出。极速台词与重复轮回的京都大学生活，最终收束成“玫瑰色校园生活其实就在眼前”的释然与浪漫。',
      'en': 'Masaaki Yuasa’s whirlwind adaptation of Tomihiko Morimi—rapid-fire loops of Kyoto college life converging into a luminous finale.',
    },
    community: {
      source: '豆瓣动画',
      score: '9.3 / 10',
      summary: '风格极度鲜明的作者型神作，最后两集将前面所有平行时空精密收束。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '前面像坐过山车一样被语速和分镜轰炸，最后两集突然豁然开朗——抓住垂在眼前的好机会，其实哪条人生路都可以开出玫瑰。',
        },
      ],
    },
  },
  {
    id: 'airplane-1980',
    kind: 'movie',
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '1980-07-02',
    meta: {
      'zh-CN': '扎克兄弟 / 吉姆·艾布拉姆斯 · 经典恶搞喜剧',
      'en': 'ZAZ · Classic Spoof Comedy',
    },
    title: {
      'zh-CN': '空前绝后满天飞 (Airplane!)',
      'en': 'Airplane! (1980)',
    },
    cover: '/media/airplane-1980.webp',
    coverColor: '#518fc6',
    coverAlt: {
      'zh-CN': '《空前绝后满天飞》(Airplane!) 电影海报',
      'en': 'Airplane! (1980) movie poster',
    },
    rating: 5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '无厘头恶搞喜剧的祖师爷。每分钟都在密不透风地抖双关语与视觉冷笑话，一本正经地胡说八道，放今天看依然笑点拉满。',
      'en': 'The blueprint for deadpan spoof comedy—wall-to-wall puns and visual gags delivered with a completely straight face.',
    },
    community: {
      source: '豆瓣电影',
      score: '7.9 / 10',
      summary: '美式恶搞喜剧的里程碑，入选 AFI 百年百大喜剧片前十，台词梗影响深远。',
      quotes: [
        {
          author: '豆瓣影评共识',
          rating: '力荐',
          text: '“Surely you can’t be serious.” “I am serious, and don’t call me Shirley.” 笑点密度高到连背景里的路人都在演喜剧，完全不过时。',
        },
      ],
    },
  },
  {
    id: 'love-death-and-robots',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'TV',
      'en': 'TV',
    },
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2019-03-15',
    meta: {
      'zh-CN': 'Netflix · 成人科幻动画短片集',
      'en': 'Netflix · Animated Anthology',
    },
    title: {
      'zh-CN': '爱，死亡和机器人',
      'en': 'Love, Death & Robots',
    },
    cover: '/media/love-death-and-robots.webp',
    coverColor: '#b33843',
    coverAlt: {
      'zh-CN': '《爱，死亡和机器人》海报',
      'en': 'Love, Death & Robots poster',
    },
    rating: 4.5,
    status: {
      'zh-CN': '已看',
      'en': 'Watched',
    },
    aiNote: {
      'zh-CN': '脑洞大开的成人动画短片合集，每集画风与题材都截然不同。从赛博朋克到奇幻寓言，像《齐马蓝》《吉巴罗》这类神回看一遍记很久。',
      'en': 'Wildly varied adult animated anthology—distinct art styles every episode, with standouts like Zima Blue and Jibaro.',
    },
    community: {
      source: '豆瓣剧集',
      score: '9.2 / 10 (S1)',
      summary: '第一季惊艳全网，集结全球动画工作室的视觉实验，单集风格跨度极大。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '像一本打开就充满惊喜的科幻短篇画册，《齐马蓝》的哲思、《目击者》的张力和《吉巴罗》的视听压迫感都令人难忘。',
        },
      ],
    },
  },
  {
    id: 'family-guy',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'TV',
      'en': 'TV',
    },
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '1999-01-31',
    meta: {
      'zh-CN': 'FOX · 塞思·麦克法兰 · 成人喜剧动画',
      'en': 'FOX · Seth MacFarlane',
    },
    title: {
      'zh-CN': '恶搞之家 (Family Guy)',
      'en': 'Family Guy',
    },
    cover: '/media/family-guy.webp',
    coverColor: '#617aa9',
    coverAlt: {
      'zh-CN': '《恶搞之家》(Family Guy) 海报',
      'en': 'Family Guy poster',
    },
    rating: 4.5,
    status: {
      'zh-CN': '下饭神剧',
      'en': 'Comfort Show',
    },
    aiNote: {
      'zh-CN': '美式无厘头地狱笑话与闪回梗大合集。格里芬一家的日常主打一个百无禁忌、随时跑偏，放空大脑或吃饭时点开一集最合适不过。',
      'en': 'Relentless cutaway gags and irreverent American humor—the ultimate turn-your-brain-off comfort animation.',
    },
    community: {
      source: '豆瓣剧集',
      score: '9.1 / 10',
      summary: '长青美式成人喜剧动画，以高密度闪回吐槽与无下限流行文化恶搞闻名。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '推荐',
          text: '最棒的电子榨菜：不用追主线，随便点开哪一季哪一集都能被彼得和大头 Stewie 逗笑，闪回梗永远猜不到下一秒会切去哪。',
        },
      ],
    },
  },
  {
    id: 'yes-minister',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'TV',
      'en': 'TV',
    },
    origin: {
      'zh-CN': '英国',
      'en': 'United Kingdom',
    },
    releaseDate: '1980-02-25',
    meta: {
      'zh-CN': 'BBC 最早原版 (1980–1988) · 政治讽刺喜剧',
      'en': 'BBC Original (1980–1988) · Political Satire',
    },
    title: {
      'zh-CN': '是，大臣 / 是，首相',
      'en': 'Yes Minister / Yes, Prime Minister',
    },
    cover: '/media/yes-minister.webp',
    coverColor: '#816246',
    coverAlt: {
      'zh-CN': '《是，大臣》(1980) 经典原版海报',
      'en': 'Yes Minister (1980) original series poster',
    },
    rating: 5,
    status: {
      'zh-CN': '80 原版 · 神推',
      'en': '1980 Original · Top Pick',
    },
    aiNote: {
      'zh-CN': '务必看 1980–1988 年 BBC 最早原版，神级推荐、非常喜欢！官僚话术与英式冷幽默登峰造极，汉弗莱与哈克的每一次交锋都是教科书级台词艺术。',
      'en': 'The original 1980–1988 BBC series—an all-time favorite. Unmatched British political satire and razor-sharp dialogue.',
    },
    community: {
      source: '豆瓣剧集',
      score: '9.8 / 10',
      summary: '豆瓣最高分英剧之一，穿越四十余年依然犀利如昨的政治讽刺与职场官僚教科书。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '四十年过去了，汉弗莱的“四阶段战略”和“勇敢的决定”依然精准命中现实——台词密度、表演火候和讽刺辛辣度后无来者。',
        },
      ],
    },
  },
  {
    id: 'tales-of-the-unusual',
    kind: 'movie',
    kindLabel: {
      'zh-CN': 'TV',
      'en': 'TV',
    },
    origin: {
      'zh-CN': '日本',
      'en': 'Japan',
    },
    releaseDate: '1990-04-19',
    meta: {
      'zh-CN': '富士电视台 · 塔摩利主持 · 奇幻脑洞短片集',
      'en': 'Fuji TV · Hosted by Tamori · Anthology',
    },
    title: {
      'zh-CN': '世界奇妙物语',
      'en': 'Tales of the Unusual',
    },
    cover: '/media/tales-of-the-unusual.webp',
    coverColor: '#745bb2',
    coverAlt: {
      'zh-CN': '《世界奇妙物语》海报',
      'en': 'Tales of the Unusual poster',
    },
    rating: 5,
    status: {
      'zh-CN': '非常喜欢',
      'en': 'Favorite',
    },
    aiNote: {
      'zh-CN': '富士电视台跨越三十余年的脑洞短片常青树。由塔摩利引出一段段介于日常与诡异之间的奇想故事，涵盖科幻、悬疑、黑色幽默与温情反转，名篇无数。',
      'en': 'Fuji TV’s iconic anthology running since 1990—hosted by Tamori, blending sci-fi twists, eerie urban legends, dark humor, and bittersweet endings.',
    },
    community: {
      source: '豆瓣剧集',
      score: '8.7–9.3 / 10',
      summary: '日剧脑洞短片集的绝对标杆，各季特别篇屡出神回，《美女罐》《昨日公园》《奶奶》等至今常被反复安利。',
      quotes: [
        {
          author: '豆瓣热评共识',
          rating: '力荐',
          text: '熟悉的开头配乐一响起、塔摩利戴着墨镜走出来，就知道又要有让人脊背发凉或拍案叫绝的奇想故事了——每一季总能挖到惊艳多年的神回。',
        },
      ],
    },
  },
]

const rawGames: readonly MediaBaseItem[] = [
  {
    id: 'slay-the-spire',
    kind: 'game',
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2019-01-23',
    meta: {
      'zh-CN': 'Mega Crit · 卡牌构筑 Roguelike',
      'en': 'Mega Crit · Roguelike Deckbuilder',
    },
    title: {
      'zh-CN': '杀戮尖塔',
      'en': 'Slay the Spire',
    },
    cover: '/media/slay-the-spire.webp',
    coverColor: '#518c84',
    coverAlt: {
      'zh-CN': '《杀戮尖塔》游戏封面',
      'en': 'Slay the Spire game cover',
    },
    rating: 5,
    status: {
      'zh-CN': '常玩',
      'en': 'Favorite',
    },
    aiNote: {
      'zh-CN': '卡牌构筑肉鸽的教科书级神作。四个职业风格迥异，每一局删牌、拿遗物与路线规划的取舍都极有深度，打开就停不下来。',
      'en': 'The gold standard of roguelike deckbuilders—four distinct characters and endlessly rewarding decisions on every climb.',
    },
    community: {
      source: 'Steam 玩家',
      score: '好评如潮 (97%)',
      summary: '近十五万条评测保持 97% 好评，直接定义了现代 DBG 卡牌肉鸽品类。',
      quotes: [
        {
          author: 'Steam 评测摘要',
          rating: '力荐',
          text: '看起来只是简单的出牌打怪，实则平衡性与构筑深度深不见底——总觉得“再爬一层就睡”，抬头已经天亮了。',
        },
      ],
    },
  },
  {
    id: 'broforce',
    kind: 'game',
    origin: {
      'zh-CN': '南非',
      'en': 'South Africa',
    },
    releaseDate: '2015-10-15',
    meta: {
      'zh-CN': 'Free Lives · Devolver Digital · 像素横版射击',
      'en': 'Free Lives · Devolver Digital · Run-and-Gun',
    },
    title: {
      'zh-CN': '武装原型 (Broforce)',
      'en': 'Broforce',
    },
    cover: '/media/broforce.webp',
    coverColor: '#9c4935',
    coverAlt: {
      'zh-CN': '《武装原型》(Broforce) 游戏封面',
      'en': 'Broforce game cover',
    },
    rating: 4.5,
    status: {
      'zh-CN': '已通关',
      'en': 'Finished',
    },
    aiNote: {
      'zh-CN': '荷尔蒙爆棚的像素风横版拆迁射击神作。集结兰博、终结者等经典好莱坞动作片硬汉，全场景几乎都能炸穿，单人解压、多人联机互坑更是欢乐加倍。',
      'en': 'Over-the-top pixel run-and-gun packed with action-movie parodies and fully destructible levels—pure chaotic joy solo or in co-op.',
    },
    community: {
      source: 'Steam 玩家',
      score: '好评如潮 (97%)',
      summary: '数万条 Steam 评测稳居好评如潮，爽快的场景破坏与丰富的动作片致敬角色深受玩家喜爱。',
      quotes: [
        {
          author: 'Steam 评测摘要',
          rating: '力荐',
          text: '没有什么问题是一轮狂轰滥炸解决不了的——满屏爆炸、地形全毁、还能和朋友本地同屏互坑，纯粹到极致的街机快乐。',
        },
      ],
    },
  },
  {
    id: 'peak',
    kind: 'game',
    origin: {
      'zh-CN': '美国 / 瑞典',
      'en': 'United States / Sweden',
    },
    releaseDate: '2025-06-16',
    meta: {
      'zh-CN': 'Aggro Crab · Landfall · 多人合作攀岩生存',
      'en': 'Aggro Crab · Landfall · Co-op Climbing Survival',
    },
    title: {
      'zh-CN': 'PEAK',
      'en': 'PEAK',
    },
    cover: '/media/peak.webp',
    coverColor: '#25989a',
    coverAlt: {
      'zh-CN': '《PEAK》游戏封面',
      'en': 'PEAK game cover',
    },
    rating: 4.5,
    status: {
      'zh-CN': '联机神作',
      'en': 'Co-op Hit',
    },
    aiNote: {
      'zh-CN': 'Aggro Crab 与 Landfall 联手打造的多人合作攀岩游戏。每天刷新一座危机四伏的高山，近距离语音加上物理互坑，一边拉队友一把一边笑到掉崖。',
      'en': 'A chaotic co-op climbing survival hit from Aggro Crab and Landfall—daily rotating mountains, proximity voice chat, and hilarious physics mishaps.',
    },
    community: {
      source: 'Steam 玩家',
      score: '好评如潮 (95%)',
      summary: '2025 年现象级开黑独游，以近距离语音、每日随机山峰和极高节目效果口碑爆棚。',
      quotes: [
        {
          author: 'Steam 评测摘要',
          rating: '力荐',
          text: '本来是一场严肃的求生登山，结果全队不是乱吃毒蘑菇就是在悬崖边把队友背包踹下去，开黑笑声密度拉满。',
        },
      ],
    },
  },
  {
    id: 'minecraft',
    kind: 'game',
    origin: {
      'zh-CN': '瑞典',
      'en': 'Sweden',
    },
    releaseDate: '2011-11-18',
    meta: {
      'zh-CN': 'Mojang Studios · 沙盒建造与生存',
      'en': 'Mojang Studios · Sandbox Survival',
    },
    title: {
      'zh-CN': '我的世界 (Minecraft)',
      'en': 'Minecraft',
    },
    cover: '/media/minecraft.webp',
    coverColor: '#619348',
    coverAlt: {
      'zh-CN': '《我的世界》(Minecraft) 游戏封面',
      'en': 'Minecraft game cover',
    },
    rating: 5,
    status: {
      'zh-CN': '常驻神作',
      'en': 'Timeless Classic',
    },
    aiNote: {
      'zh-CN': '用最简单的方块撑起无限想象力的沙盒奇迹。从第一晚撸树挖三填一到红石电路、模组生态与联机开荒，隔段时间总想再开一个新存档。',
      'en': 'An endlessly replayable sandbox classic—from punching your first tree to redstone engineering, mods, and cozy co-op servers.',
    },
    community: {
      source: '玩家口碑',
      score: '豆瓣 9.5 / 10',
      summary: '史上最畅销的电子游戏之一，跨越世代的自由创造与联机回忆载体。',
      quotes: [
        {
          author: '玩家共识',
          rating: '力荐',
          text: '当 C418 的钢琴声在日落时响起，无论是独自盖一座小木屋还是和朋友建一整座城，它始终是最能让人安静下来的数字乐高。',
        },
      ],
    },
  },
  {
    id: 'binding-of-isaac',
    kind: 'game',
    origin: {
      'zh-CN': '美国',
      'en': 'United States',
    },
    releaseDate: '2014-11-04',
    meta: {
      'zh-CN': 'Nicalis / Edmund McMillen · 动作肉鸽',
      'en': 'Nicalis / Edmund McMillen · Action Roguelike',
    },
    title: {
      'zh-CN': '以撒的结合 (The Binding of Isaac)',
      'en': 'The Binding of Isaac: Rebirth',
    },
    cover: '/media/binding-of-isaac.webp',
    coverColor: '#bf7565',
    coverAlt: {
      'zh-CN': '《以撒的结合：重生》游戏封面',
      'en': 'The Binding of Isaac: Rebirth game cover',
    },
    rating: 5,
    status: {
      'zh-CN': '时间黑洞',
      'en': 'Endless Replay',
    },
    aiNote: {
      'zh-CN': '现代动作 Roguelike 的奠基神作。数百种道具之间的荒诞化学反应让每一局都充满惊喜，黑暗诡谲的童话美术下藏着让人欲罢不能的刷图魔力。',
      'en': 'A foundational action roguelike where hundreds of bizarre items synergize into wild, endlessly replayable runs.',
    },
    community: {
      source: 'Steam 玩家',
      score: '好评如潮 (97%)',
      summary: 'Steam 数十万评测稳居好评如潮，道具联动深度与内容体量至今罕逢敌手。',
      quotes: [
        {
          author: 'Steam 评测摘要',
          rating: '力荐',
          text: '玩了几百个小时依然能撞见没见过的道具组合和隐藏机制，每一把开局都像拆盲盒，一上手就是真正的时间黑洞。',
        },
      ],
    },
  },
  {
    id: 'probably-stolen',
    kind: 'game',
    title: {
      'zh-CN': '深空当铺',
      'en': 'Probably Stolen',
    },
    cover: '/about/probably-stolen.webp',
    coverColor: '#945a97',
    coverAlt: {
      'zh-CN': '《深空当铺：可能是偷的》游戏封面',
      'en': 'Probably Stolen game cover',
    },
    rating: 4,
    status: {
      'zh-CN': '在玩',
      'en': 'Playing',
    },
    aiNote: {
      'zh-CN': '反乌托邦空间站背景的赛博朋克当铺模拟经营。一边鉴定议价、倒卖来路不明的货物，一边在各路势力与高额房租间周旋，上头又耐玩。',
      'en': 'Cyberpunk pawnshop sim on a gritty space station. Haggling over shady goods amidst rival factions is addictive.',
    },
    href: 'https://store.steampowered.com/app/4348910/Probably_Stolen_Cyberpunk_Shopkeeper_Sim/',
    origin: {
      'zh-CN': '加拿大',
      'en': 'Canada',
    },
    releaseDate: '2026-10-28',
    meta: {
      'zh-CN': 'Questing Goose Studio · 赛博朋克当铺模拟经营',
      'en': 'Questing Goose Studio · Cyberpunk Pawnshop Sim',
    },
    community: {
      source: 'Steam 玩家',
      score: '特别好评',
      summary: '鉴定脏物、讨价还价与反乌托邦叙事结合，循环上头。',
      quotes: [
        {
          author: 'Steam 评测摘要',
          rating: '推荐',
          text: '像《请出示证件》遇上赛博当铺，一边算账交房租一边从奇奇怪怪的典当品里拼出空间站的暗线故事，很容易一玩就停不下来。',
        },
      ],
    },
  },
  ...enrichAboutItems(recentGames),
]

export const mediaBooks: readonly MediaShelfItem[] = rawBooks.map(withUserOverrides)
export const mediaShows: readonly MediaShelfItem[] = rawShows.map(withUserOverrides)
export const mediaGames: readonly MediaShelfItem[] = rawGames.map(withUserOverrides)
