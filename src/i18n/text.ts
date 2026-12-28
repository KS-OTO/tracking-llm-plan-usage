/**
 * 把适配器产出的中文成品字符串译为当前语言。
 *
 * 10 个 `*Detail.ts` 适配器输出的是已经拼好的中文（标签、列名、告警、窗口名），
 * 由 `src/components/ui/*` 骨架统一渲染；`tr()` 就落在这一渲染边界上：
 *   1. 精确查 `ADAPTER_EN`（静态文案，覆盖率由 text.test.ts 守卫）；
 *   2. 命中动态组合规则（含插值、计数、错误后缀）；
 *   3. 未命中则回退原文，保证新文案不会变成空白或 `undefined`。
 */
import { i18n } from './index'
import { ADAPTER_EN } from './locales/adapter-en'

interface DynamicRule {
  pattern: RegExp
  /** `$1`, `$2`… 对应捕获组；译文里保留原始动态数值。 */
  render: (...groups: string[]) => string
}

const DYNAMIC_RULES: readonly DynamicRule[] = [
  // 重置倒计时
  { pattern: /^(\d+) 天后重置$/, render: (d) => `Resets in ${d} days` },
  { pattern: /^(\d+) 小时 (\d+) 分后重置$/, render: (h, m) => `Resets in ${h}h ${m}m` },
  // 账户 / 卡片计数与有效期
  { pattern: /^账号 (\d+)$/, render: (n) => `Account ${n}` },
  { pattern: /^(\d+) 张$/, render: (n) => `${n} cards` },
  {
    pattern: /^(\d+) 张（最近 (.+) 到期）$/,
    render: (n, date) => `${n} cards (next expires ${date})`,
  },
  { pattern: /^(\d+) 个包$/, render: (n) => `${n} packs` },
  { pattern: /^(\d+) 量包$/, render: (n) => `${n} token packs` },
  { pattern: /^(\d+) 座席$/, render: (n) => `${n} seats` },
  { pattern: /^(\d+) 账号$/, render: (n) => `${n} account(s)` },
  { pattern: /^(.+)（不限量）$/, render: (plan) => `${plan} (unlimited)` },
  { pattern: /^(.+) 充值$/, render: (currency) => `${currency} top-up` },
  { pattern: /^(.+) 赠金$/, render: (currency) => `${currency} bonus` },
  { pattern: /^(\d+) 天 \S+$/, render: (d, rest) => `${d}-day ${rest}` },
  // 明细与告警
  { pattern: /^(.+) 次 · (.+) tokens$/, render: (req, tok) => `${req} calls · ${tok} tokens` },
  { pattern: /^代金券 · (.+)$/, render: (ns) => `Voucher · ${ns}` },
  { pattern: /^周期 (\S+) 小时$/, render: (h) => `Cycle: ${h} hours` },
  { pattern: /^周期 (\S+) 天$/, render: (d) => `Cycle: ${d} days` },
  { pattern: /^订阅 \+ 钱包（(.+)）$/, render: (inner) => `Subscription + Wallet (${inner})` },
  { pattern: /^上游返回的窗口状态：(.+)$/, render: (s) => `Upstream window status: ${s}` },
  {
    pattern: /^(.+)查询失败：(.+)$/,
    render: (subject, err) => `${subject.trim()} query failed: ${err}`,
  },
  {
    pattern: /^(.+)不可用：(.+)$/,
    render: (subject, err) => `${subject.trim()} unavailable: ${err}`,
  },
  // 动态插值型后端错误（api.ts）
  { pattern: /^请求失败 \((\d+)\)$/, render: (status) => `Request failed (${status})` },
  // UI 骨架动态组合
  { pattern: /^(.+)（(\d+)）$/, render: (title, count) => `${title} (${count})` },
  { pattern: /^没有(.+)$/, render: (subject) => `No ${subject}` },
  { pattern: /^(.+) 查询失败$/, render: (subject) => `${subject} query failed` },
  { pattern: /^剩余 (.+)$/, render: (amount) => `Remaining ${amount}` },
  { pattern: /^重置于 (.+)$/, render: (time) => `Resets at ${time}` },
  // 币种等「中文名（符号）」标签：递归译名称，保留上游原符号
  { pattern: /^([^（）]+)（([^（）]+)）$/, render: (name, unit) => `${name} (${unit})` },
]

/** 递归翻译深度上限：防止译文再次命中某条规则导致无限递归。 */
const MAX_TR_DEPTH = 4

/**
 * 把中文原文译为当前语言；zh-CN 或英语未收录时直接返回原文。
 *
 * 动态规则的捕获组可能本身是中文（如「个人版用量查询失败：boom」的「个人版用量」），
 * 因此捕获组要先递归过一遍 `tr()`（先查精确表，再套规则），避免中英混排。
 */
export function tr(zh: string, depth = 0): string {
  if (depth > MAX_TR_DEPTH || i18n.global.locale.value === 'zh-CN') {
    return zh
  }
  const exact = ADAPTER_EN[zh]
  if (exact !== undefined) {
    return exact
  }
  for (const rule of DYNAMIC_RULES) {
    const matched = zh.match(rule.pattern)
    if (matched) {
      const groups = matched.slice(1).map((group) => tr(group ?? '', depth + 1))
      return rule.render(...groups)
    }
  }
  return zh
}

/** 供守卫测试使用：列出所有已覆盖的静态中文键。 */
export function translatedKeys(): string[] {
  return Object.keys(ADAPTER_EN)
}
