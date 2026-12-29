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
import { SERVER_EN } from './locales/server-en'

interface DynamicRule {
  pattern: RegExp
  /** `$1`, `$2`… 对应捕获组；译文里保留原始动态数值。 */
  render: (...groups: string[]) => string
}

const ACCESS_403_TARGET: Record<string, string> = {
  该服务: 'this service',
  该套餐: 'this plan',
  订阅: 'subscription',
  Subscription: 'subscription',
  套餐: 'this plan',
  Plan: 'this plan',
}

const DYNAMIC_RULES: readonly DynamicRule[] = [
  // 重置倒计时（零单位已由 formatReset 省略；保留旧组合形态兼容历史数据）
  { pattern: /^(\d+) 天后重置$/, render: (d) => `Resets in ${d} days` },
  { pattern: /^(\d+) 小时后重置$/, render: (h) => `Resets in ${h}h` },
  { pattern: /^(\d+) 分钟后重置$/, render: (m) => `Resets in ${m}m` },
  { pattern: /^即将重置$/, render: () => 'Resetting soon' },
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

  // ---- server/** 错误文案（结构化规则，保持模板自身无中文残留）----
  {
    pattern: /^请求失败（已尝试 (\d+) 次）: ([\s\S]+)$/,
    render: (n, detail) => `Request failed after ${n} attempt(s): ${detail}`,
  },
  {
    pattern: /^([\s\S]+?)（已尝试 (\d+) 次）: ([\s\S]+)$/,
    render: (label, n, detail) => `${label} (after ${n} attempt(s)): ${detail}`,
  },
  {
    pattern: /^未配置 ([\s\S]+) 环境变量$/,
    render: (vars) => `Missing environment variable(s): ${vars}`,
  },
  {
    pattern: /^([A-Z0-9_]+) 只能是 cn 或 global$/,
    render: (name) => `${name} must be "cn" or "global"`,
  },
  {
    pattern: /^([A-Z0-9_]+) 不能为空$/,
    render: (name) => `${name} must not be empty`,
  },
  { pattern: /^未知接口: ([\s\S]+)$/, render: (path) => `Unknown endpoint: ${path}` },
  {
    pattern: /^([\s\S]+?) 站点地址无效: ([\s\S]+)$/,
    render: (provider, url) => `${provider}: invalid site URL: ${url}`,
  },
  {
    pattern:
      /^（当前配置值长度 (\d+)；若明显短于浏览器中复制的值，说明本地 \.env 里字面 \$ 未转义为 \\{1,2}\$）$/,
    render: (len) =>
      `(current value length: ${len}; if it is noticeably shorter than the value copied from the browser, the literal $ in local .env was not escaped as \\$)`,
  },
  {
    pattern:
      /^([\s\S]+?)（当前配置值长度 (\d+)；若明显短于浏览器中复制的值，说明本地 \.env 里字面 \$ 未转义为 \\{1,2}\$）$/,
    render: (message, len) =>
      `${message} (current value length: ${len}; if it is noticeably shorter than the value copied from the browser, the literal $ in local .env was not escaped as \\$)`,
  },
  {
    pattern:
      /^RAM 权限不足：调用 GenerateCLIAccessToken 需要 ([\s\S]+?)。请在 RAM 策略中补充该 Action，或改用 ALIYUN_TOKENPLAN_COOKIE（控制台会话 Cookie，无需授权）。$/,
    render: (missing) =>
      `Insufficient RAM permissions: calling GenerateCLIAccessToken requires ${missing}. Add this Action to the RAM policy, or use ALIYUN_TOKENPLAN_COOKIE (console session cookie, no authorization required).`,
  },
  {
    pattern: /^([\s\S]+?)：响应未提供错误详情 ([\s\S]+)$/,
    render: (code, detail) => `${code}: response did not include error details ${detail}`,
  },
  {
    pattern: /^控制台网关返回 (\d+): ([\s\S]+)$/,
    render: (status, detail) => `Console gateway returned ${status}: ${detail}`,
  },
  {
    pattern: /^([\s\S]+?) 返回错误[:：]\s*([\s\S]+)$/,
    render: (provider, message) => `${provider} returned an error: ${message}`,
  },
  {
    pattern: /^([\s\S]+?) 账户不可用：([\s\S]+)$/,
    render: (provider, reason) => `${provider} account unavailable: ${reason}`,
  },
  {
    pattern: /^([\s\S]+?) API Key 无效或已失效（HTTP 401）(?:：([\s\S]+))?$/,
    render: (provider, detail) =>
      `${provider} API key is invalid or expired (HTTP 401)${detail ? `: ${detail}` : ''}`,
  },
  {
    pattern: /^([\s\S]+?) 无权限或未开通(该服务|该套餐|订阅|套餐)（HTTP 403）(?:：([\s\S]+))?$/,
    render: (provider, target, detail) => {
      const noun = ACCESS_403_TARGET[target] ?? 'access'
      return `${provider}: no permission or ${noun} is not enabled (HTTP 403)${detail ? `: ${detail}` : ''}`
    },
  },
  {
    pattern: /^([\s\S]+?) 无权限访问该接口（HTTP 403）(?:：([\s\S]+))?$/,
    render: (provider, detail) =>
      `${provider}: no permission to access this endpoint (HTTP 403)${detail ? `: ${detail}` : ''}`,
  },
  {
    pattern: /^([\s\S]+?) 请求失败（HTTP (\d+)）(?:：?([\s\S]+))?$/,
    render: (provider, status, detail) =>
      `${provider} request failed (HTTP ${status})${detail ? `: ${detail}` : ''}`,
  },
  { pattern: /^([\s\S]+?) 请求失败$/, render: (provider) => `${provider} request failed` },
  {
    pattern: /^响应不是合法 JSON: ([\s\S]+)$/,
    render: (detail) => `Invalid JSON response: ${detail}`,
  },
  {
    pattern: /^([^：]+?)\s*响应不是合法 JSON: ([\s\S]+)$/,
    render: (subject, detail) => `${subject}: invalid JSON response: ${detail}`,
  },
  {
    pattern: /^([\s\S]+?) 响应结构无法解析（期望对象负载）: ([\s\S]+)$/,
    render: (subject, detail) =>
      `${subject}: could not parse response structure (expected an object payload): ${detail}`,
  },
  {
    pattern: /^响应结构无法解析: ([\s\S]+)$/,
    render: (detail) => `Could not parse response structure: ${detail}`,
  },
  {
    pattern: /^([^：]+?)\s*响应结构无法解析: ([\s\S]+)$/,
    render: (subject, detail) => `${subject}: could not parse response structure: ${detail}`,
  },
  {
    pattern: /^代金券接口 ([\s\S]+?) 响应结构无法解析$/,
    render: (label) => `Voucher API ${label} response structure could not be parsed`,
  },
  {
    pattern: /^([\s\S]+?) 响应结构无法解析$/,
    render: (provider) => `${provider}: could not parse response structure`,
  },
  {
    pattern: /^([\s\S]+?) 响应未包含可识别的额度窗口$/,
    render: (provider) => `${provider}: response contains no recognizable quota windows`,
  },
  {
    pattern: /^([\s\S]+?) 响应缺少 ([A-Za-z0-9_]+) 字段$/,
    render: (provider, field) => `${provider}: response is missing the ${field} field`,
  },
  {
    pattern: /^([\s\S]+?) 余额不是有效数字$/,
    render: (provider) => `${provider}: balance is not a valid number`,
  },
  {
    pattern: /^([\s\S]+?) 响应未包含 ([A-Za-z0-9_]+) 额度桶$/,
    render: (provider, bucket) =>
      `${provider}: response does not include the "${bucket}" quota bucket`,
  },
  {
    pattern: /^当前 ([\s\S]+?) 套餐不包含 ([A-Za-z0-9_]+) 额度$/,
    render: (provider, bucket) => `The current ${provider} plan does not include "${bucket}" quota`,
  },
  {
    pattern: /^(.+)查询失败: ([\s\S]+)$/,
    render: (subject, err) => `${subject.trim()} query failed: ${err}`,
  },
  { pattern: /^([\s\S]+?)失败$/, render: (subject) => `${subject} failed` },
  // 提示与上游详情的复合：「提示：详情」——左右两段各自递归翻译
  {
    pattern: /^([^：]+)：([\s\S]*)$/,
    render: (left, right) => (right ? `${left}. ${right}` : `${left}:`),
  },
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
  const exact = ADAPTER_EN[zh] ?? SERVER_EN[zh]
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
