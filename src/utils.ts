import type { SiteConfig } from './types'

/** 掩码展示密钥，仅保留首尾各 4 位。 */
export function maskKey(key: string): string {
  if (key.length <= 8) {
    return '****'
  }
  return `${key.slice(0, 4)}****${key.slice(-4)}`
}

/** 配额使用百分比（0-100 封顶）。 */
export function ratioOf(used: number, quota: number): number {
  return quota > 0 ? Math.min(100, (used / quota) * 100) : 0
}

/** 配额重置倒计时；resetTime <= 0 表示该窗口未启用。零单位一律省略（`5 小时 0 分` → `5 小时`）。 */
function resetCountdown(ms: number, now: number): string {
  if (ms <= 0) {
    return '—'
  }
  const diff = ms - now
  if (diff <= 0) {
    return '已重置'
  }
  const totalMinutes = Math.floor(diff / 60_000)
  if (totalMinutes < 1) {
    return '即将重置'
  }
  const hours = Math.floor(diff / 3_600_000)
  if (hours >= 48) {
    return `${Math.floor(hours / 24)} 天后重置`
  }
  const minutes = totalMinutes % 60
  if (hours > 0 && minutes > 0) {
    return `${hours} 小时 ${minutes} 分后重置`
  }
  if (hours > 0) {
    return `${hours} 小时后重置`
  }
  return `${minutes} 分钟后重置`
}

/** 配额重置倒计时；resetTime <= 0 表示该窗口未启用。 */
export function formatReset(ms: number): string {
  return resetCountdown(ms, Date.now())
}

/**
 * 倒计时 + 绝对时刻合并展示：`2 小时 1 分后重置（1/20 10:27）`。
 *
 * 绝对时刻默认只到 `M/D HH:mm`；仅当重置时间与当前时间**跨年**时补上年份，
 * 避免平年卡片里反复出现一眼可见的当前年份。
 */
export function formatResetAt(ms: number): string {
  const now = Date.now()
  const countdown = resetCountdown(ms, now)
  if (countdown === '—') {
    return countdown
  }
  const reset = new Date(ms)
  const current = new Date(now)
  const date =
    reset.getFullYear() !== current.getFullYear()
      ? `${reset.getFullYear()}/${reset.getMonth() + 1}/${reset.getDate()}`
      : `${reset.getMonth() + 1}/${reset.getDate()}`
  return `${countdown}（${date} ${formatClock(reset)}）`
}

/**
 * 时刻文案精确到分钟：`2026/11/30 08:00`。
 *
 * 秒对读者没有用 —— 上游给的重置时间本身就只到分钟，多出来的两位永远
 * 挤压脚注行（`剩余 · 重置于 · 状态说明`），却不提供任何对账价值。
 * 手写而不用 `toLocaleString`：后者在 Node/浏览器/Hermes 上给出的分隔与补零
 * 并不一致，跨端快照测试会被无意义地打爆。
 */
export function formatDateTime(at: number | Date): string {
  const date = at instanceof Date ? at : new Date(at)
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${formatClock(date)}`
}

/**
 * 只需要「几点几分」的场景（页脚「更新于 / 下次刷新」）：`08:00`。
 *
 * 与 {@link formatDateTime} 共用同一份补零逻辑，保证全站每一处时刻写法一致；
 * `toLocaleTimeString` 在不同运行时会给出不同的补零与分隔，测试会被无意义地打爆。
 */
export function formatClock(at: number | Date): string {
  const date = at instanceof Date ? at : new Date(at)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

/**
 * 通用窗口名。**平台专属语义走调用方的覆盖表**（见 `PlansDetail` 的
 * `PROVIDER_WINDOW_LABELS`：OpenCode Go 的 rolling 30 天不叫「每月窗口」）。
 *
 * `daily` 目前只有火山 Agent Plan 一个生产者，而它的 `AFPDaily` 是
 * **模型日额度** —— 仅图片生成 / 视频生成 / 语音模型与 Harness 计入，
 * 文本与向量化模型根本不受这个限额约束（文档 82379/2366394）。
 * 叫「每日窗口」会让人以为它是文本模型的日限额，进而把「只跑文本 → 已用恒为 0」
 * 误读成「每日限额已被取消」。所以这里直接按上游口径命名。
 */
export const PLAN_WINDOW_LABELS: Record<string, string> = {
  fiveHour: '5 小时窗口',
  daily: '模型日额度',
  weekly: '每周窗口',
  monthly: '每月窗口',
}

/**
 * 上游窗口状态的展示文案；未收录的状态**原样回退**显示，不隐藏信息。
 *
 * 放在这里而不是组件里：`.window-head` 上的状态标签由统一用量条渲染，
 * 谁能给出状态、谁能翻译状态必须是同一份映射，否则加了新平台又要在两处各写一遍。
 */
const WINDOW_STATUS_LABELS: Record<string, string> = {
  'rate-limited': '上游限流中',
}

export function windowStatusLabel(status: string): string {
  return WINDOW_STATUS_LABELS[status] ?? status
}

/**
 * 状态标签的解释文案（脚注行用）；与 `windowStatusLabel` 成对维护。
 *
 * `rate-limited` 返回 `null`：标题旁的「上游限流中」标签已经把话说完，
 * 再补一句「该窗口已被上游限流……」只是把同一件事说两遍，还挤占脚注行的宽度
 * （重置时刻往往会被折行）。未收录的状态仍要原样交代 —— 那时标签是生词，
 * 读者需要知道它来自上游而不是我们的措辞。
 */
export function windowStatusNote(status: string): string | null {
  return status === 'rate-limited' ? null : `上游返回的窗口状态：${status}`
}

/**
 * 窗口区容器：由**窗口个数**决定，不由平台决定（#18）。
 *
 * | 窗口数 | 容器                | 理由                     |
 * | ------ | ------------------- | ------------------------ |
 * | 1–2 个 | `.grid-metrics(--2)` | 并排等宽，读数好对比     |
 * | ≥3 个  | `.window-list`       | 纵向等分，跨账号逐行对齐 |
 *
 * 这条规则同时消灭了「同一张卡里混用两种容器」——历史上 `NewApiSection` 就是
 * 一张卡里用了一半 `.window-list`、一半 `.window-block` 网格，两处节奏不同。
 */
export function windowContainerClass(count: number): string {
  return count >= 3 ? 'window-list' : metricGridClass(count)
}

/**
 * 状态串 → 标签配色（#20）。
 *
 * 收敛的理由：改之前 4 个组件各写一份 `statusTheme()`，词表还互不相同
 * （Baidu 认 Active/Running，TokenPlan 只认 NORMAL，Aliyun 只认 Available）——
 * 同一个 `Expired` 在百度那里是 warning、在模力方舟那里没被收录，于是显示成灰色。
 *
 * 这里维护**一份共享词表**：认得的健康词给 success、停用词给 warning、
 * 不认识的给 default（中性灰）。不认识的**不猜** —— 把没见过的状态染成红色
 * 等于编造故障信号，而灰色只是「暂未归类」。
 */
const HEALTHY_STATUS = new Set([
  'AVAILABLE',
  'ACTIVE',
  'RUNNING',
  'NORMAL',
  'EFFECTIVE',
  'ENABLE',
  'ENABLED',
  'OK',
  'SUCCESS',
  'USING',
  '可用',
  '正常',
  '使用中',
  '运行中',
  '已开通',
  '生效中',
  '套餐内',
])

const INACTIVE_STATUS = new Set([
  'EXPIRED',
  'EXHAUSTED',
  'STOPPED',
  'DISABLED',
  'DISABLE',
  'NOT_OPEN',
  'NOTUSED',
  'DELETED',
  'FAILED',
  'ERROR',
  '已过期',
  '已用尽',
  '已停止',
  '已关闭',
  '未开通',
  '套餐外',
  '上游限流中',
])

export function statusTheme(status: string): 'success' | 'warning' | 'default' {
  const key = status.trim().toUpperCase()
  if (HEALTHY_STATUS.has(key)) {
    return 'success'
  }
  if (INACTIVE_STATUS.has(key)) {
    return 'warning'
  }
  return 'default'
}

/**
 * 平台名 → 锚点 slug（跨组件共享，保证「跳转方」与「落点方」用同一套命名）。
 *
 * 订阅套餐按平台拆卡后，每张卡一个锚点：`anchor-plans-<slug>`。
 * 若两处各写各的转换，改个平台名就会静默跳失（锚点找不到时 jumpToAnchor 直接 return，
 * 表现为「点了没反应」这种最难查的症状）。
 */
export function providerSlug(provider: string): string {
  return (
    provider
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'unknown'
  )
}

/**
 * 读数个数 → 读数网格的变体 class（#19）。
 *
 * 列数由**读数个数**声明，不由容器宽度偶然决定。改之前 `.grid-metrics--pair` 是按容器宽度
 * auto-fit 的，于是同一对读数（可用余额 / 账户余额）在半宽卡里 2 列、换到整行卡就变 3 列 ——
 * 列数没有语义依据，用户看到的是「有些一行 2 个、有些一行 3 个」。
 *
 * 做成函数而不是让模板各自挑 class：变体名只在这里出现一次，加一个新变体不必 grep 十个组件。
 * 与 CSS 的对应关系见 `layout.css` 第 2 节。
 */
export function metricGridClass(count: number): string {
  if (count === 2) {
    return 'grid-metrics grid-metrics--2'
  }
  if (count === 3) {
    return 'grid-metrics grid-metrics--3'
  }
  // 1 个、4 个及以上：数量不定，交给 auto-fit 按可用宽度铺满
  return 'grid-metrics'
}

/**
 * 卡内 Key（账号）数是否已多到需要独占整行。
 *
 * 半宽单元格放不下两张账号卡，2 个 Key 会被挤成「一行一个 + 换行」，
 * 既浪费纵向空间又看不出是对等账号。达到阈值的区块由 App.vue 加 .grid-span-all，
 * 卡内 .grid-cards 随即排成两列。阈值取 2：**2 个 Key 就该并排**。
 */
export const MIN_ACCOUNTS_FOR_FULL_ROW = 2

export function shouldSpanFullRow(accountCount: number): boolean {
  return accountCount >= MIN_ACCOUNTS_FOR_FULL_ROW
}

/** 账号卡一行最多排几个：固定上限，超出即换行并均分。 */
export const MAX_ACCOUNTS_PER_ROW = 5

/**
 * 账号卡的均衡列数：先用「一行最多 5 个」算出最少需要几行，再按行数均分取整。
 *
 *   6 个  → 2 行 → ceil(6/2)  = 3 列（每行 3 个）
 *   7 个  → 2 行 → ceil(7/2)  = 4 列（第一行 4，第二行 3）
 *   14 个 → 3 行 → ceil(14/3) = 5 列（5 + 5 + 4）
 *
 * 为什么不在 CSS 里靠 auto-fit 自然换行：auto-fit 永远先塞满 5 列，
 * 6 个 Key 会排成「5 + 1」的残行（屏幕下半边空出一整行）。把列数按此公式算好后
 * 由 App.vue 写到 `--grid-card-cols`，`layout.css` 据此封顶列数；容器不够宽时
 * 轨道下限 250px 仍会让 auto-fit 自动降级（4 / 3 / 2 / 1 列）。
 *
 * 与 `shouldSpanFullRow` 同源：都由 App.vue 按「这一节有几个 Key」决定，
 * 各 Section 自己不判断 —— 各写一遍必然漂。
 */
export function balancedGridColumns(accountCount: number): number {
  if (!Number.isFinite(accountCount) || accountCount <= 1) {
    return 1
  }
  const count = Math.floor(accountCount)
  const rows = Math.ceil(count / MAX_ACCOUNTS_PER_ROW)
  return Math.ceil(count / rows)
}

/**
 * 平台名首字母（中文取拼音首字母，拉丁取首字母）。
 *
 * 为什么不用 `localeCompare(name, 'zh')` 直接比整个名字：ICU 的 zh 排序规则把
 * **全部拉丁字母排在汉字之后**，于是 `DeepSeek / OpenRouter` 会掉到「智谱 / 火山」后面，
 * 完全不像「按首字母排序」。这里把首字母单独抽出来比较，中英文平台就能混在
 * 同一个 A→Z 序列里（阿里 A · 百度 B · DeepSeek D · 模力 M · OpenRouter O · 智谱 Z）。
 *
 * 实现方式是对 23 个拼音首字母的锚点字做一次 zh 排序定位（拼音无 i/u/v 开头的音节，
 * 且 zh/ch/sh 分别归入 z/c/s），因此不需要引入任何拼音词典。
 */
const PINYIN_ANCHORS: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'],
  ['B', '芭'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '七'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '夕'],
  ['Y', '压'],
  ['Z', '匝'],
]

const PINYIN_COLLATOR = new Intl.Collator('zh-Hans-CN')

export function platformInitial(name: string): string {
  // 只看首字符：平台名首字符是汉字或拉丁字母，charAt 足够（无需按码点切分）
  const first = name.trim().charAt(0)
  if (/[a-z]/i.test(first)) {
    return first.toUpperCase()
  }
  for (let index = PINYIN_ANCHORS.length - 1; index >= 0; index -= 1) {
    const anchor = PINYIN_ANCHORS[index]
    if (anchor && PINYIN_COLLATOR.compare(anchor[1], first) <= 0) {
      return anchor[0]
    }
  }
  return '#'
}

/**
 * 平台卡片排序：**Key（账号）多的平台优先**；账号数相同时按平台名首字母 A→Z。
 *
 * 用户实测场景：OpenCode Go 挂了 3 个 Key、某平台 2 个、某平台 1 个
 * → 顺序应为 OpenCode Go、2 Key 平台、1 Key 平台；同 Key 数的再按首字母。
 * 末位以全名做兜底比较，保证输出与输入顺序无关（即排序结果稳定可断言）。
 */
export function comparePlatformSections(
  a: { name: string; count: number; sortKey?: string },
  b: { name: string; count: number; sortKey?: string },
): number {
  if (a.count !== b.count) {
    return b.count - a.count
  }
  // 排序走稳定 ASCII key（sortKey）而非展示名：中英切换后卡片顺序必须完全一致。
  // 旧的调用方只传 name 时仍用原名排序（拼音首字母），保持向后兼容。
  const leftKey = a.sortKey ?? a.name
  const rightKey = b.sortKey ?? b.name
  const byInitial = platformInitial(leftKey).localeCompare(platformInitial(rightKey))
  if (byInitial !== 0) {
    return byInitial
  }
  return PINYIN_COLLATOR.compare(leftKey, rightKey)
}

export function sortPlatformSections<T extends { name: string; count: number; sortKey?: string }>(
  sections: readonly T[],
): T[] {
  return sections.toSorted(comparePlatformSections)
}

/**
 * 进度条状态：基于使用百分比映射 TDesign 桌面端 Progress status。
 * 桌面端 status 可选值 success/warning/error/active（无 danger）。
 */
export function progressStatus(percent: number): 'success' | 'warning' | 'error' {
  if (percent >= 90) {
    return 'error'
  }
  if (percent >= 70) {
    return 'warning'
  }
  return 'success'
}

/**
 * 按当前主题选出要展示的 Logo。
 *
 * 站点可以配两套 Logo（`SITE_LOGO_URL` 明亮 / `SITE_LOGO_URL_DARK` 暗黑）——
 * 深色字标落在深色导航上会糊成一片，这类「字标型」Logo 必须按主题换图。
 *
 * 取值是**有序回落**，不是「取一套、取不到就空白」：
 *   1. 当前主题那套（明亮模式取 `logoUrl`，暗黑模式取 `logoUrlDark`）；
 *   2. 另一套 —— 覆盖两种真实情况：暗色图**没配**（服务端不镜像，这里就是 null），
 *      或配了但**加载失败**（CDN 挂了 / 填错地址）；
 *   3. 都没有则返回 null，品牌位只显示站点名。
 * 回落到另一套而不是直接隐藏：暗色图缺失时，亮色图在深色底上虽然对比度差，
 * 但至少品牌位不空 —— 空掉是「功能消失」，发暗是「配置待补」，后者更容易被发现和修好。
 *
 * 宽度与高度由 `height` + `auto` 决定（见 layout.css 的 --app-logo-h），
 * 所以这里只需要给出一个 URL，不需要区分两套图的长宽比。
 */
export function pickLogoUrl(
  site: Pick<SiteConfig, 'logoUrl' | 'logoUrlDark'>,
  isDark: boolean,
  broken: ReadonlySet<string>,
): string | null {
  const candidates = isDark ? [site.logoUrlDark, site.logoUrl] : [site.logoUrl, site.logoUrlDark]
  return candidates.find((url) => url !== null && !broken.has(url)) ?? null
}
