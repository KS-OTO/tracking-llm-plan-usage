<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch, type Component } from 'vue'
import { storeToRefs } from 'pinia'
import { RefreshIcon, MoonIcon, SunnyIcon } from 'tdesign-icons-vue-next'
import enUSLocale from 'tdesign-vue-next/es/locale/en_US'
import zhCNLocale from 'tdesign-vue-next/es/locale/zh_CN'
import { useI18n } from 'vue-i18n'

import AccountSection from './components/AccountSection.vue'
import AliyunSection from './components/AliyunSection.vue'
import BaiduSection from './components/BaiduSection.vue'
import BalanceSection from './components/BalanceSection.vue'
import DeepSeekSection from './components/DeepSeekSection.vue'
import GiteeSection from './components/GiteeSection.vue'
import NewApiSection from './components/NewApiSection.vue'
import OverviewTab from './components/OverviewTab.vue'
import OpenRouterSection from './components/OpenRouterSection.vue'
import PlansSection from './components/PlansSection.vue'
import TokenPlanSection from './components/TokenPlanSection.vue'
import VolcPlanSection from './components/VolcPlanSection.vue'
import ZhipuSection from './components/ZhipuSection.vue'
import { isZhipuPlanAccount } from './components/ZhipuDetail'
import { useDashboardStore } from './stores/dashboard'
import { useLocaleStore } from './stores/locale'
import { useThemeStore } from './stores/theme'
import type { NewApiResponse } from './types'
import { DEFAULT_SITE_NAME, isFailedAccount } from './types'
import {
  balancedGridColumns,
  formatClock,
  pickLogoUrl,
  providerSlug,
  shouldSpanFullRow,
  sortPlatformSections,
} from './utils'

const dashboard = useDashboardStore()
const {
  deepseek,
  volcPlan,
  volcInference,
  zhipu,
  aliyun,
  tokenPlan,
  gitee,
  baidu,
  openrouter,
  plans,
  newapi,
  subapi,
  stepfun,
  siliconflow,
  novita,
  loading,
  lastUpdated,
  nextRefreshAt,
  site,
  refreshIntervalSeconds,
} = storeToRefs(dashboard)
const { refresh } = dashboard

const theme = useThemeStore()
const { isDark } = storeToRefs(theme)
const { toggle: toggleTheme } = theme

const localeStore = useLocaleStore()
const { locale } = storeToRefs(localeStore)
const { toggle: toggleLocale } = localeStore
const { t } = useI18n()
const tdesignLocale = computed(() => (locale.value === 'en-US' ? enUSLocale : zhCNLocale))

/** 服务端未配置 SITE_NAME 时返回中文默认名；英文界面下翻译该默认值，自定义名原样保留。 */
const displaySiteName = computed(() =>
  site.value.name === DEFAULT_SITE_NAME ? t('common.defaultSiteName') : site.value.name,
)

const activeTab = ref<string>('overview')

/** 菜单切换：归位滚动，落点可预期（UX：切 Tab 后滚动位置不可预期）。 */
function onMenuChange(): void {
  window.scrollTo({ top: 0 })
}

/** 锚点跳转：切 Tab → 等渲染 → 平滑滚动到卡片（手动补偿 sticky header 高度）→ 高亮闪烁。 */
async function jumpToAnchor(tab: string, anchor: string): Promise<void> {
  activeTab.value = tab
  await nextTick()
  // v-show 面板切换后等一帧，再取「可见」的锚点（隐藏面板中的同 id 元素 rect 恒为 0）
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const candidates = document.querySelectorAll(`#anchor-${anchor}`)
  const el = Array.from(candidates).find((node) => (node as HTMLElement).offsetParent !== null)
  if (!el) {
    return
  }
  const headerHeight = document.querySelector('.t-head-menu')?.getBoundingClientRect().height ?? 0
  const top = el.getBoundingClientRect().top + window.scrollY - headerHeight - 8
  window.scrollTo({ top, behavior: 'smooth' })
  el.classList.add('anchor-flash')
  window.setTimeout(() => el.classList.remove('anchor-flash'), 1600)
}

/** 全局失败聚合（P0-5）：任一平台刷新失败即在页面顶部给出统一信号与重试。 */
const failedProviders = computed(() => {
  const entries: Array<{ name: string; error: string }> = []
  const check = (name: string, slice: { error: string | null; notConfigured: boolean }) => {
    if (slice.error && !slice.notConfigured) {
      entries.push({ name, error: slice.error })
    }
  }
  check(t('providers.volc'), volcPlan.value)
  check(t('providers.volcInference'), volcInference.value)
  check(t('providers.zhipuPlan'), zhipu.value)
  check(t('providers.aliyunTokenPlan'), tokenPlan.value)
  check('DeepSeek', deepseek.value)
  check(t('providers.aliyunPacksShort'), aliyun.value)
  check(t('providers.gitee'), gitee.value)
  check(t('providers.baidu'), baidu.value)
  check('OpenRouter', openrouter.value)
  check(t('providers.plansAll'), plans.value)
  check('New API', newapi.value)
  check('Sub2API', subapi.value)
  check('StepFun', stepfun.value)
  check('SiliconFlow', siliconflow.value)
  check('Novita AI', novita.value)
  return entries
})

/** 取某个切片的账号数（尚未拿到数据时记 0）。 */
function accountCount(slice: { data: { accounts: readonly unknown[] } | null }): number {
  return slice.data?.accounts.length ?? 0
}

/**
 * 各区块的账号数：决定卡片是否需要**独占整行**、是否要**密排**。
 *
 * 半宽单元格放不下两张账号卡（1440 视口下每格约 676px，卡内可用约 628px < 2×360px），
 * 于是 2 个 Key 会被挤成「一行一个 + 换行」；整行后卡内 .grid-cards 自然排成两列。
 * 卡内列数按 balancedGridColumns 均衡（一行最多 5 个，避免「5 + 1」残行）。
 */
const accountCounts = computed(() => ({
  volcPlan: accountCount(volcPlan.value),
  zhipu: accountCount(zhipu.value),
  tokenPlan: accountCount(tokenPlan.value),
  deepseek: accountCount(deepseek.value),
  aliyun: accountCount(aliyun.value),
  gitee: accountCount(gitee.value),
  baidu: accountCount(baidu.value),
  openrouter: accountCount(openrouter.value),
  newapi: accountCount(newapi.value),
  subapi: accountCount(subapi.value),
  stepfun: accountCount(stepfun.value),
  siliconflow: accountCount(siliconflow.value),
  novita: accountCount(novita.value),
}))

/** 订阅套餐按平台展开：一个平台一个网格单元，卡片标题即平台名。 */
const plansGroups = computed(() => plans.value.data?.plans ?? [])

/** `/api/usage` 的 plans 切片即使「一个套餐 Key 都没配」也会返回 200，因此不能只看 notConfigured。 */
const plansConfigured = computed(() => (plans.value.data?.configured ?? 0) > 0)

/**
 * 智谱「套餐订阅」只收真正有 Coding Plan 的账号。
 *
 * 按量付费账号（`noPlan`）不属于套餐订阅，它的余额卡在「余额账户」Tab；
 * 若这里继续渲染，就会在套餐订阅下出现一张「未订阅（按量付费）」的空卡。
 */
const zhipuPlanAccounts = computed(() =>
  (zhipu.value.data?.accounts ?? []).filter(isZhipuPlanAccount),
)

/** 有 Coding Plan 账号才出套餐卡；整片查询失败时仍出卡（P0-4：失败平台不能静默蒸发）。 */
const hasZhipuCodingPlan = computed(
  () => zhipuPlanAccounts.value.length > 0 || zhipu.value.error !== null,
)

/** 未配置任何套餐 Key 时不再渲染「未配置订阅套餐密钥」兜底卡；整体失败仍要报错。 */
const showPlansFallback = computed(
  () => plansGroups.value.length === 0 && (plans.value.error !== null || plansConfigured.value),
)

/**
 * New API 按计费模式拆到两个 Tab。
 *
 * 同一个自托管站点可能同时存在「订阅额度（每周期重置）」与「钱包余额（只减不重置）」，
 * 服务端已经判定好 `mode`：有生效订阅的归「套餐订阅」（周期额度与 Coding Plan 同类），
 * 纯钱包的归「余额账户」。查询失败的账号没有 mode 可言，落到余额账户兜底展示错误。
 */
function newapiByMode(keepSubscription: boolean): NewApiResponse | null {
  const source = newapi.value.data
  if (!source) {
    return null
  }
  const accounts = source.accounts.filter((account) => {
    const hasSubscription = !isFailedAccount(account) && account.subscription !== null
    return keepSubscription ? hasSubscription : !hasSubscription
  })
  return accounts.length > 0 ? { accounts } : null
}

const newapiSubscription = computed(() => newapiByMode(true))
const newapiWallet = computed(() => newapiByMode(false))

/**
 * 平台卡描述符：「名字 / Key 数 / 锚点 / 组件 / props」收成一条数据，才能**排序后再渲染**。
 *
 * 为什么绕这一层：区块卡原本是写死在模板里的静态节点，而「Key 多的平台优先」要求
 * 顺序随运行时账号数变化，静态节点排不了序。收敛成数据后，顺序交给
 * utils.sortPlatformSections（Key 数降序 → 平台名首字母），模板只 v-for 渲染。
 * 泛型把 props 与组件绑定，写错 prop 名在类型检查阶段就会暴露，而不是运行时静默失效。
 */
interface PlatformSection<C extends Component> {
  key: string
  /** 稳定 ASCII 排序键，默认取 key；中英切换后卡片顺序恒定。 */
  sortKey?: string
  name: string
  /** 该平台的 Key（账号）数 —— 排序第一关键字。 */
  count: number
  anchor: string
  component: C
  props: PropsOf<C>
  /** 未配置密钥（或没有该类账号）：整块不渲染，页面只展示已配置的平台。 */
  hidden?: boolean
}

/** 组件公开 props（含 class/key 等 VNodeProps）：由实例类型反推，写错 prop 名能被类型检查拦下。 */
type PropsOf<C> = C extends abstract new (...args: never) => infer Instance
  ? Instance extends { $props: infer Props }
    ? Props
    : Record<string, unknown>
  : Record<string, unknown>

function platformSection<C extends Component>(
  component: C,
  meta: { key: string; name: string; count: number; anchor: string; hidden?: boolean },
  props: PropsOf<C>,
): PlatformSection<C> {
  return { ...meta, sortKey: meta.key, component, props }
}

/** 套餐订阅：火山 Agent Plan / 智谱 Coding Plan / 百炼 Token Plan / 各订阅套餐平台。 */
const subscriptionSections = computed(() =>
  sortPlatformSections([
    platformSection(
      VolcPlanSection,
      {
        key: 'volc-plan',
        name: t('providers.volcAgent'),
        count: accountCounts.value.volcPlan,
        anchor: 'volc-plan',
        hidden: volcPlan.value.notConfigured,
      },
      {
        data: volcPlan.value.data,
        inference: volcInference.value.data,
        inferenceError: volcInference.value.error,
        loading: loading.value && volcPlan.value.data === null,
        error: volcPlan.value.error,
        notConfigured: volcPlan.value.notConfigured,
      },
    ),
    platformSection(
      ZhipuSection,
      {
        key: 'zhipu',
        name: t('providers.zhipuCoding'),
        count: zhipuPlanAccounts.value.length,
        anchor: 'zhipu',
        hidden: zhipu.value.notConfigured || !hasZhipuCodingPlan.value,
      },
      {
        variant: 'plan',
        data: zhipu.value.data,
        loading: loading.value && zhipu.value.data === null,
        error: zhipu.value.error,
        notConfigured: zhipu.value.notConfigured,
      },
    ),
    platformSection(
      TokenPlanSection,
      {
        key: 'tokenplan',
        name: t('providers.tokenPlan'),
        count: accountCounts.value.tokenPlan,
        anchor: 'tokenplan',
        hidden: tokenPlan.value.notConfigured,
      },
      {
        data: tokenPlan.value.data,
        loading: loading.value && tokenPlan.value.data === null,
        error: tokenPlan.value.error,
        notConfigured: tokenPlan.value.notConfigured,
      },
    ),
    ...plansGroups.value.map((group) =>
      platformSection(
        PlansSection,
        {
          key: `plans-${providerSlug(group.provider)}`,
          name: group.provider,
          count: group.accounts.length,
          anchor: `plans-${providerSlug(group.provider)}`,
        },
        { group },
      ),
    ),
    // New API 订阅额度：周期制，与 Coding Plan / Token Plan 同属「套餐订阅」
    ...(newapiSubscription.value
      ? [
          platformSection(
            NewApiSection,
            {
              key: 'newapi-subscription',
              name: t('providers.newApi'),
              count: newapiSubscription.value.accounts.length,
              anchor: 'newapi-subscription',
            },
            {
              data: newapiSubscription.value,
              loading: loading.value && newapi.value.data === null,
              error: newapi.value.error,
              notConfigured: newapi.value.notConfigured,
            },
          ),
        ]
      : []),
    // 未配置任何订阅套餐密钥时不再出卡；只有「配了但整片查询失败」才给兜底错误卡
    ...(showPlansFallback.value
      ? [
          platformSection(
            AccountSection,
            {
              key: 'plans-empty',
              name: t('providers.subscriptionPlans'),
              count: 0,
              anchor: 'plans',
            },
            {
              title: t('providers.subscriptionPlans'),
              loading: loading.value && plans.value.data === null,
              error: plans.value.error,
              notConfigured: plans.value.notConfigured,
              empty: plans.value.data?.configured === 0,
              emptyText: t('empty.plansKeys'),
            },
          ),
        ]
      : []),
  ]).filter((section) => section.hidden !== true),
)

/** 余额账户：各平台的余额与资源包。 */
const balanceSections = computed(() =>
  sortPlatformSections([
    platformSection(
      ZhipuSection,
      {
        key: 'zhipu-balance',
        name: t('providers.zhipuBalance'),
        count: accountCounts.value.zhipu,
        anchor: 'zhipu-balance',
        hidden: zhipu.value.notConfigured,
      },
      {
        variant: 'balance',
        data: zhipu.value.data,
        loading: loading.value && zhipu.value.data === null,
        error: zhipu.value.error,
        notConfigured: zhipu.value.notConfigured,
      },
    ),
    platformSection(
      DeepSeekSection,
      {
        key: 'deepseek',
        name: t('providers.deepseekBalance'),
        count: accountCounts.value.deepseek,
        anchor: 'deepseek',
        hidden: deepseek.value.notConfigured,
      },
      {
        data: deepseek.value.data,
        loading: loading.value && deepseek.value.data === null,
        error: deepseek.value.error,
        notConfigured: deepseek.value.notConfigured,
      },
    ),
    platformSection(
      AliyunSection,
      {
        key: 'aliyun',
        name: t('providers.aliyunPacks'),
        count: accountCounts.value.aliyun,
        anchor: 'aliyun',
        hidden: aliyun.value.notConfigured,
      },
      {
        data: aliyun.value.data,
        loading: loading.value && aliyun.value.data === null,
        error: aliyun.value.error,
        notConfigured: aliyun.value.notConfigured,
      },
    ),
    platformSection(
      GiteeSection,
      {
        key: 'gitee',
        name: t('providers.giteeBalance'),
        count: accountCounts.value.gitee,
        anchor: 'gitee',
        hidden: gitee.value.notConfigured,
      },
      {
        data: gitee.value.data,
        loading: loading.value && gitee.value.data === null,
        error: gitee.value.error,
        notConfigured: gitee.value.notConfigured,
      },
    ),
    platformSection(
      BaiduSection,
      {
        key: 'baidu',
        name: t('providers.baiduBalance'),
        count: accountCounts.value.baidu,
        anchor: 'baidu',
        hidden: baidu.value.notConfigured,
      },
      {
        data: baidu.value.data,
        loading: loading.value && baidu.value.data === null,
        error: baidu.value.error,
        notConfigured: baidu.value.notConfigured,
      },
    ),
    platformSection(
      OpenRouterSection,
      {
        key: 'openrouter',
        name: 'OpenRouter',
        count: accountCounts.value.openrouter,
        anchor: 'openrouter',
        hidden: openrouter.value.notConfigured,
      },
      {
        data: openrouter.value.data,
        loading: loading.value && openrouter.value.data === null,
        error: openrouter.value.error,
        notConfigured: openrouter.value.notConfigured,
      },
    ),
    platformSection(
      BalanceSection,
      {
        key: 'stepfun',
        name: 'StepFun',
        count: accountCounts.value.stepfun,
        anchor: 'stepfun',
        hidden: stepfun.value.notConfigured,
      },
      {
        title: 'StepFun',
        envHint: 'STEPFUN_API_KEY',
        data: stepfun.value.data,
        loading: loading.value && stepfun.value.data === null,
        error: stepfun.value.error,
        notConfigured: stepfun.value.notConfigured,
      },
    ),
    platformSection(
      BalanceSection,
      {
        key: 'siliconflow',
        name: 'SiliconFlow',
        count: accountCounts.value.siliconflow,
        anchor: 'siliconflow',
        hidden: siliconflow.value.notConfigured,
      },
      {
        title: 'SiliconFlow',
        envHint: 'SILICONFLOW_API_KEY',
        data: siliconflow.value.data,
        loading: loading.value && siliconflow.value.data === null,
        error: siliconflow.value.error,
        notConfigured: siliconflow.value.notConfigured,
      },
    ),
    platformSection(
      BalanceSection,
      {
        key: 'novita',
        name: 'Novita AI',
        count: accountCounts.value.novita,
        anchor: 'novita',
        hidden: novita.value.notConfigured,
      },
      {
        title: 'Novita AI',
        envHint: 'NOVITA_API_KEY',
        data: novita.value.data,
        loading: loading.value && novita.value.data === null,
        error: novita.value.error,
        notConfigured: novita.value.notConfigured,
      },
    ),
    platformSection(
      BalanceSection,
      {
        key: 'subapi',
        name: 'Sub2API',
        count: accountCounts.value.subapi,
        anchor: 'subapi',
        hidden: subapi.value.notConfigured,
      },
      {
        title: 'Sub2API',
        envHint: 'SUB2API_BASE_URL / SUB2API_API_KEY',
        data: subapi.value.data,
        loading: loading.value && subapi.value.data === null,
        error: subapi.value.error,
        notConfigured: subapi.value.notConfigured,
      },
    ),
    // New API 钱包余额（无订阅的站点，或查询失败的账号）
    ...(newapiWallet.value
      ? [
          platformSection(
            NewApiSection,
            {
              key: 'newapi',
              name: t('providers.newApiWallet'),
              count: newapiWallet.value.accounts.length,
              anchor: 'newapi',
            },
            {
              data: newapiWallet.value,
              loading: loading.value && newapi.value.data === null,
              error: newapi.value.error,
              notConfigured: newapi.value.notConfigured,
            },
          ),
        ]
      : []),
  ]).filter((section) => section.hidden !== true),
)

const lastUpdatedText = computed(() => (lastUpdated.value ? formatClock(lastUpdated.value) : ''))

/** 距下次自动刷新的整秒倒计时，供 t-statistic 的数值动画逐秒更新。 */
const countdownSeconds = ref(0)
// TDesign 的 watch(value) 调 start() 时不传 from，只从 animation.valueFrom 取值；
// 所以每次递减前把「上一秒的值」写进 valueFrom，补间才是 299→298 而非 0→298。
const countdownAnimation = ref({ duration: 600, valueFrom: 0 })
let countdownTimer: ReturnType<typeof setInterval> | undefined

function updateCountdown(): void {
  const target = nextRefreshAt.value?.getTime()
  const next = target ? Math.max(0, Math.ceil((target - Date.now()) / 1000)) : 0
  countdownAnimation.value = { duration: 600, valueFrom: countdownSeconds.value }
  countdownSeconds.value = next
}

updateCountdown()
countdownTimer = setInterval(updateCountdown, 1000)
onUnmounted(() => clearInterval(countdownTimer))

// ---------------------------------------------------------------------------
// 站点自定义（站点名 / Logo / favicon）：由 /api/status 的 site 字段驱动
// ---------------------------------------------------------------------------

/** 已确认加载失败的 Logo 地址。记 URL 而不是一个布尔量：亮 / 暗两套各自独立失败，
 *  且 URL 一换（改了配置）就自动重试，不需要额外的重置分支。 */
const brokenLogos = ref<ReadonlySet<string>>(new Set())

/**
 * 当前主题下该展示哪一套 Logo。
 *
 * 站点可以配两套图（`SITE_LOGO_URL` 明亮 / `SITE_LOGO_URL_DARK` 暗黑）——深色字标
 * 落在深色导航上会糊成一片，字标型 Logo 必须按主题换图。取哪一套、失败怎么回落
 * 都收敛在 `utils.pickLogoUrl`（纯函数，可单测）。
 */
const activeLogoUrl = computed(() => pickLogoUrl(site.value, isDark.value, brokenLogos.value))

/**
 * 另一套 Logo 的**预热**地址。
 *
 * 换主题时 `.app-logo` 的 `src` 会变，而它是「高度固定、宽度自适应」——新图就绪前
 * 宽度为 0，右边的站点名会先左移再右移，肉眼可见地抖一下。把另一套也提前载入
 * （`<img>` 即使 `display:none` 也会发起请求）后，切换就是瞬时的。
 */
const inactiveLogoUrl = computed(() => (isDark.value ? site.value.logoUrl : site.value.logoUrlDark))

/** 当前这套加载失败 → 换另一套；两套都失败才退回纯文字品牌位（避免反复请求破图）。 */
function onLogoError(): void {
  const url = activeLogoUrl.value
  if (url !== null) {
    brokenLogos.value = new Set([...brokenLogos.value, url])
  }
}

/**
 * 品牌位是否显示。
 *
 * 站点名与 Logo 都可由环境变量控制，而 `SITE_NAME` **允许显式配成空**（只显示 Logo ——
 * 很多站点的 Logo 本身就是「图形 + 品牌名」的完整字标，再并一个站点名反而成了两个品牌名）。
 * 两个都没有时不渲染整个品牌位，让 `.t-menu__logo` 真正为空，避免留下一个带外边距的空壳。
 */
const showLogo = computed(() => activeLogoUrl.value !== null)
const showBrand = computed(() => showLogo.value || Boolean(displaySiteName.value))

/**
 * 站点名 → 浏览器标签页标题（index.html 里的 <title> 只是首屏默认值）。
 *
 * 站点名可以为空（品牌位只显示 Logo），但**标签页不能没有名字** ——
 * 空标题在浏览器标签栏/收藏夹里是一片空白，所以回落到默认名。
 */
watch(
  [displaySiteName, () => locale.value],
  ([name]) => {
    document.title = name || t('common.defaultSiteName')
  },
  { immediate: true },
)

/** 写入 <link rel="icon">：不存在则补一个（有些平台会剥掉标签），存在则改 href。 */
function setFaviconHref(url: string): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (link) {
    link.href = url
    return
  }
  const created = document.createElement('link')
  created.rel = 'icon'
  created.href = url
  document.head.append(created)
}

/**
 * 站点 favicon → 动态替换标签页图标。
 *
 * 先 `new Image()` 预探测再改 href：探测失败就保留 index.html 里原有的 /favicon.ico，
 * 不会把标签页图标换成破图。`Image` 加载**不受 CORS 限制**（只有 canvas 读回像素才受限），
 * 所以跨域图标可以直接用；但必须是 https —— http 图标在 https 页面上会被按混合内容拦掉。
 */
watch(
  () => site.value.faviconUrl,
  (url) => {
    if (!url) {
      return
    }
    // 用 addEventListener 而不是 onload 赋值：`onload =` 会覆盖已有监听器，
    // 且 { once: true } 更贴合「只探测一次」的意图。
    // 故意**不**注册 error 监听——探测失败就该什么都不做，保留默认图标。
    const probe = new Image()
    probe.addEventListener('load', () => setFaviconHref(url), { once: true })
    probe.src = url
  },
  { immediate: true },
)
</script>

<template>
  <t-config-provider :global-config="tdesignLocale">
    <t-layout class="app-layout">
      <t-header class="app-header">
        <t-head-menu v-model="activeTab" theme="light" class="app-menu" @change="onMenuChange">
          <template #logo>
            <!-- 站点名可被 SITE_NAME 显式配成空（只显示 Logo）。此时 .app-brand 只剩一个
                 子元素，flex 的 gap 自然不产生间距，不需要额外分支。 -->
            <span v-if="showBrand" class="app-brand">
              <!-- alt 留空：紧邻的文字标题已经承担了名称语义，再读一遍 Logo 只会重复。
                   主题切换时 src 换成另一套（明亮 / 暗黑），回落规则见 utils.pickLogoUrl。 -->
              <img
                v-if="showLogo"
                class="app-logo"
                :src="activeLogoUrl ?? ''"
                alt=""
                @error="onLogoError"
              />
              <span v-if="displaySiteName" class="app-title">{{ displaySiteName }}</span>
            </span>
          </template>
          <t-menu-item value="overview">{{ t('header.tabOverview') }}</t-menu-item>
          <t-menu-item value="subscription">{{ t('header.tabSubscription') }}</t-menu-item>
          <t-menu-item value="balance">{{ t('header.tabBalance') }}</t-menu-item>
          <template #operations>
            <t-space size="medium" align="center">
              <!-- 时间文案整块在窄屏撤出导航（≤1199 时 display 变 none，值见 layout.css
                   的 --app-last-updated-display），改由内容区顶部的 .app-status-compact
                   承担 —— 两处不会同时可见。自动刷新恒开，头部展示「更新于 HH:MM，将于 XXX 秒后更新」。 -->
              <span class="last-updated">
                <span class="num">{{
                  t('header.updatedAt', { time: lastUpdatedText || t('common.noData') })
                }}</span>
                <span v-if="nextRefreshAt" class="last-updated__countdown">
                  <span>{{ t('header.nextRefreshBefore') }}</span>
                  <t-statistic
                    :value="countdownSeconds"
                    :animation="countdownAnimation"
                    :decimal-places="0"
                    :separator="''"
                  />
                  <span>{{ t('header.nextRefreshAfter') }}</span>
                </span>
              </span>
              <t-tooltip :content="t('header.themeTooltip')">
                <t-button
                  theme="default"
                  variant="outline"
                  :aria-label="isDark ? t('header.switchToLight') : t('header.switchToDark')"
                  @click="toggleTheme"
                >
                  <template #icon>
                    <SunnyIcon v-if="isDark" />
                    <MoonIcon v-else />
                  </template>
                </t-button>
              </t-tooltip>
              <t-tooltip :content="t('header.languageLabel')">
                <t-button
                  theme="default"
                  variant="outline"
                  class="app-locale-button"
                  :aria-label="t('header.languageAria')"
                  @click="toggleLocale"
                >
                  {{ locale === 'zh-CN' ? 'EN' : '中' }}
                </t-button>
              </t-tooltip>
              <!-- 手动刷新：force=true —— 服务端跳过 TTL 缓存，并顺带刷新火山推理 -->
              <t-tooltip
                :content="t('header.headerRefreshTooltip', { seconds: refreshIntervalSeconds })"
              >
                <t-button theme="primary" :loading="loading" @click="refresh(true)">
                  <template #icon><RefreshIcon /></template>
                  <span class="app-refresh-text">{{ t('common.refresh') }}</span>
                </t-button>
              </t-tooltip>
            </t-space>
          </template>
        </t-head-menu>
      </t-header>

      <main class="app-main">
        <!-- 手机上导航只放得下「品牌 + 操作」，时间文案下移到内容区顶部
             （同一份数据渲染两次：header 那份在窄屏被 CSS 隐藏，此份加了 aria-hidden） -->
        <p class="app-status-compact" aria-hidden="true">
          {{ t('header.updatedAt', { time: lastUpdatedText || t('common.noData') }) }}
          <template v-if="nextRefreshAt">
            {{ t('header.nextRefreshBefore', { seconds: '' }) }}{{ countdownSeconds
            }}{{ t('header.nextRefreshAfter') }}
          </template>
        </p>
        <!-- 全局失败聚合：N 个平台失败 + 一键重试（P0-5） -->
        <t-alert v-if="failedProviders.length > 0" theme="error" class="global-failure-alert">
          <template #message>
            {{
              t('failure.summary', {
                count: failedProviders.length,
                names: failedProviders.map((p) => p.name).join(locale === 'zh-CN' ? '、' : ', '),
              })
            }}
          </template>
          <template #operation>
            <!-- 手动重试：force=true，让服务端绕过 TTL 缓存，别把缓存里的旧错误再拿回来 -->
            <t-button size="small" variant="outline" theme="danger" @click="refresh(true)">
              {{ t('common.retry') }}
            </t-button>
          </template>
        </t-alert>
        <div v-show="activeTab === 'overview'" id="tab-panel-overview">
          <OverviewTab @jump="jumpToAnchor" />
        </div>
        <div v-show="activeTab === 'subscription'">
          <!-- 未配置密钥的平台整块不渲染；一张卡都没有时给一条中性说明，而不是满屏「未配置」 -->
          <t-empty
            v-if="subscriptionSections.length === 0"
            :description="t('empty.subscription')"
          />
          <!-- 区块网格：同一行卡片强制等高、等宽（断点与原语见 assets/layout.css）。
               顺序由 subscriptionSections 决定：Key 多的平台优先，同数按平台名首字母；
               多 Key（≥2）的区块额外加 .grid-span-all 独占整行，让卡内 Key 并排；
               --grid-card-cols 按 balancedGridColumns 均衡列数（一行最多 5 个） -->
          <div v-else class="grid-sections">
            <div
              v-for="section in subscriptionSections"
              :key="section.key"
              :id="`anchor-${section.anchor}`"
              :class="{ 'grid-span-all': shouldSpanFullRow(section.count) }"
              :style="{ '--grid-card-cols': balancedGridColumns(section.count) }"
            >
              <component :is="section.component" v-bind="section.props" />
            </div>
          </div>
        </div>
        <div v-show="activeTab === 'balance'">
          <t-empty v-if="balanceSections.length === 0" :description="t('empty.balance')" />
          <div v-else class="grid-sections grid-sections--3">
            <div
              v-for="section in balanceSections"
              :key="section.key"
              :id="`anchor-${section.anchor}`"
              :class="{ 'grid-span-all': shouldSpanFullRow(section.count) }"
              :style="{ '--grid-card-cols': balancedGridColumns(section.count) }"
            >
              <component :is="section.component" v-bind="section.props" />
            </div>
          </div>
        </div>

        <footer class="app-footer">
          <span>{{ t('footer.keyNotice') }}</span>
          <span>{{ t('footer.dataSources') }}</span>
          <!-- 仓库地址是「有意公开」的信息，因此写死在模板里而非做成环境变量
               （自建实例的部署者改的是站点名/Logo，不是源码出处）。
               `rel` 不能省：少了 noreferrer，被打开的页面能通过 window.opener 反向操纵本站
               （tabnabbing），而本站页面上带着余额读数。 -->
          <span>
            <a
              href="https://github.com/KS-OTO/tracking-llm-plan-usage"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('footer.githubAria')"
            >
              {{ t('footer.githubText') }}
            </a>
          </span>
        </footer>
      </main>

      <!-- 另一套 Logo 的预热占位：不参与布局，只为在切主题前把图放进缓存（见 inactiveLogoUrl） -->
      <img
        v-if="inactiveLogoUrl"
        class="logo-preload"
        :src="inactiveLogoUrl"
        alt=""
        aria-hidden="true"
      />
      <t-back-top />
    </t-layout>
  </t-config-provider>
</template>

<style scoped>
.app-layout {
  min-height: 100vh;
  background: var(--td-bg-color-page);
}

.app-header {
  position: sticky;
  top: 0;
  z-index: 100;
  flex-shrink: 0;
}

/* 尺寸全部走变量：断点在 layout.css 第 6 节统一覆盖。
 * 写死在这里会被 scoped 的高特异性锁住，媒体查询改不动。 */
.app-menu {
  height: var(--app-menu-h);
  min-height: var(--app-menu-h);
  padding: 0 var(--app-gutter);
}

/* 品牌位：Logo + 站点名。min-width:0 让过长的站点名能被省略号截断，
 * 否则 flex 子项的「最小内容宽度」会把导航顶出视口（手机上尤其明显）。
 * 间距走变量：断点在 layout.css 统一覆盖（6px 会让图片里的字标和站点名读成一个词）。 */
.app-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--app-brand-gap);
  min-width: 0;
}

/* Logo 高度与最大宽度都走变量：断点在 layout.css 统一覆盖。
 * width:auto 由高度推出宽度、object-fit:contain 保证任意长宽比的图都不变形；
 * 上限靠 max-width 兜住——用户填的可能是很宽的文字 Logo。 */
.app-logo {
  display: block;
  /* 永不参与 flex 收缩。被压缩时 object-fit:contain 会把图按比例缩小（盒子高度不变、
   * 图形变小），又回到「Logo 看起来比站点名小一截」的老问题 —— 宽度不够应该由
   * 站点名去让（它本来就是可截断的文本）。 */
  flex: none;
  height: var(--app-logo-h);
  width: auto;
  max-width: var(--app-logo-max-w);
  object-fit: contain;
  /* max-width 兜住一个很宽的 Logo 时，contain 会在盒内留白；靠左对齐可以让
   * 「Logo → 站点名」的视觉间距保持稳定，而不是忽大忽小。 */
  object-position: left center;
}

/* 字号同样走变量：手机断点要降一号，写死会被 scoped 特异性锁住。
 * 站点名可自定义，因此必须能截断——绝不靠「名字不会太长」这个假设撑布局。 */
.app-title {
  font-size: var(--app-title-size);
  font-weight: 600;
  color: var(--td-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 另一套 Logo 的预热占位：不进渲染树（`<img>` 即使 display:none 仍会发起请求），
 * 目的是让切主题时换 src 命中的是缓存而不是网络。 */
.logo-preload {
  display: none;
}

/* inline-flex + gap：时间文案拆成多个 span 后，模板里的换行空白会被编译器折叠掉
 * （.text() 会变成「更新于15:20:36」），间距改由 gap 保证。
.last-updated {
  display: var(--app-last-updated-display, inline-flex);
  align-items: baseline;
  gap: var(--td-size-2);
  font-size: var(--td-font-size-body-small);
  color: var(--td-text-color-placeholder);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.last-updated__countdown {
  display: inline-flex;
  align-items: baseline;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
}

.last-updated__countdown .t-statistic {
  display: inline-flex;
  align-items: baseline;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
}

.last-updated__countdown .t-statistic-content {
  display: inline-flex;
  align-items: baseline;
  font-size: inherit;
  color: inherit;
}

.last-updated__countdown .t-statistic-content-value {
  font-size: inherit !important;
  line-height: inherit !important;
  font-family: inherit !important;
  font-weight: inherit !important;
  font-variant-numeric: tabular-nums;
}

/* 主容器：撑满视口后再限制最大宽度并居中。
 * 必须显式 width:100%——t-layout 是 flex column，交叉轴上的 auto 外边距会
 * **压过** align-items:stretch，使本元素退化为「按内容收缩」(实测 1440 视口下仅 1046px)，
 * 内层网格随之塌陷。显式宽度让 stretch 语义回到预期。 */
.app-main {
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  padding: var(--td-size-6) var(--app-gutter) var(--td-size-13);
}

.app-footer {
  display: flex;
  flex-direction: column;
  gap: var(--td-size-2);
  font-size: var(--td-font-size-body-small);
  color: var(--td-text-color-placeholder);
  text-align: center;
  padding: var(--td-size-10) 0 var(--td-size-4);
}

/* 锚点落点避开 sticky header（P0-3：scroll-anchoring 标准属性，非视觉样式）。
 * 手机导航换行后更高，偏移量由 layout.css 按断点给出。 */
[id^='anchor-'] {
  scroll-margin-top: var(--app-anchor-offset);
}

.anchor-flash :deep(.t-card) {
  outline: 2px solid var(--td-brand-color);
  outline-offset: 2px;
  transition: outline 0.3s ease;
}
</style>
