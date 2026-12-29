/**
 * 服务端错误文案与数据标签的英文对照（source-as-key）。
 *
 * 后端（`server/**`）仍以中文作为对外错误文案与部分数据标签（现金余额等），
 * 与适配器同样保留中文为权威键，由 `tr()` 在渲染边界统一译出：
 *   - 静态文案查本表；
 *   - 带插值的模板串由 `src/i18n/text.ts` 的动态规则处理；
 *   - `src/i18n/text.test.ts` 守卫 `server/**` 中所有中文文案都有英文译文。
 *
 * 注意：上游供应商原样返回的错误详情（如 `MiniMax 返回错误: ...` 的 msg）
 * 若不在对照表中，会保留原文——不编造翻译。
 */
export const SERVER_EN: Record<string, string> = {
  // app.ts：错误提示
  未配置对应密钥: 'Credentials not configured',
  网络请求失败: 'Network request failed',
  '无访问权限（RAM 策略不足）': 'No access permission (insufficient RAM policy)',
  'AccessKey 不存在或无效': 'AccessKey does not exist or is invalid',
  签名不匹配: 'Signature mismatch',
  供应商返回了无法解析的响应: 'Provider returned an unparseable response',
  接口已下线: 'Endpoint has been retired',
  '无访问权限（RAM/IAM 策略不足）': 'No access permission (insufficient RAM/IAM policy)',
  '签名不匹配（SecretKey 可能填错）': 'Signature mismatch (SecretKey may be incorrect)',
  'API Key 无效': 'Invalid API key',
  '鉴权失败（Key 可能已失效）': 'Authentication failed (the key may have expired)',
  '会话 Cookie 已过期，需重新获取': 'Session cookie has expired; please obtain a new one',
  无权限访问该资源: 'No permission to access this resource',
  '百炼控制台会话已失效，需更新 Cookie': 'Bailian console session has expired; update the cookie',
  '智谱上游内部错误（未订阅 GLM Coding Plan 的账号查额度也会这样报，可先到控制台确认订阅状态）':
    'Zhipu upstream internal error (accounts without a GLM Coding Plan subscription also report this when querying quota; check the subscription status in the console first)',
  '智谱 API Key 无效或已失效': 'Zhipu API key is invalid or expired',
  '未携带鉴权头（智谱 API Key 可能是空值）':
    'Missing authorization header (the Zhipu API key may be empty)',
  'LLM 用量监控': 'LLM Usage Monitor',
  '智谱团队版需同时配置 ZHIPU_ORGANIZATION_ID 与 ZHIPU_PROJECT_ID':
    'Zhipu Team requires both ZHIPU_ORGANIZATION_ID and ZHIPU_PROJECT_ID',
  '未配置 ALIYUN_ACCESS_KEY_ID / ALIYUN_SECRET_KEY（组织与座席）或 ALIYUN_TOKENPLAN_COOKIE（个人版用量）环境变量':
    'Missing ALIYUN_ACCESS_KEY_ID / ALIYUN_SECRET_KEY (organization & seats) or ALIYUN_TOKENPLAN_COOKIE (personal plan usage) environment variables',

  // 静态请求失败文案与配置提示
  控制台网关: 'Console gateway',
  '请求阿里云 BSS 失败': 'Failed to request Aliyun BSS',
  请求百度千帆失败: 'Failed to request Baidu Qianfan',
  请求火山方舟失败: 'Failed to request Volcano Ark',
  'New API 账单接口响应结构无法解析': 'New API billing API response structure could not be parsed',
  'New API 用量接口响应结构无法解析': 'New API usage API response structure could not be parsed',
  'Sub2API 账户': 'Sub2API account',
  请求模力方舟失败: 'Failed to request Gitee AI',
  请求模力方舟内部接口失败: 'Failed to request Gitee AI internal API',
  '请求 Model Studio GenerateCLIAccessToken 失败':
    'Failed to request Model Studio GenerateCLIAccessToken',
  '请求 Model Studio Token Plan 失败': 'Failed to request Model Studio Token Plan',
  控制台网关请求失败: 'Console gateway request failed',
  'ALIYUN_TOKENPLAN_COOKIE 为空': 'ALIYUN_TOKENPLAN_COOKIE is empty',
  '缺少 ALIYUN_TOKENPLAN_COOKIE 或 ALIYUN_ACCESS_KEY_ID / ALIYUN_SECRET_KEY，无法查询个人版用量':
    'Missing ALIYUN_TOKENPLAN_COOKIE or ALIYUN_ACCESS_KEY_ID / ALIYUN_SECRET_KEY; cannot query personal plan usage',
  '国际站会话页未返回 SEC_TOKEN，请重新登录 home.qwencloud.com 并更新 Cookie':
    'International site session page did not return SEC_TOKEN; sign in again at home.qwencloud.com and update the cookie',
  '国际站 Token Plan 仅支持 ALIYUN_TOKENPLAN_COOKIE（AK/SK 通道只覆盖国内站）':
    'International Token Plan only supports ALIYUN_TOKENPLAN_COOKIE (the AK/SK path only covers the China site)',
  '请重新登录 bailian.console.aliyun.com，复制新的 login_aliyunid_ticket 到 ALIYUN_TOKENPLAN_COOKIE':
    'Sign in again at bailian.console.aliyun.com and copy the new login_aliyunid_ticket into ALIYUN_TOKENPLAN_COOKIE',
  'userinfo 未返回 namespace_path': 'userinfo did not return namespace_path',
  '模力方舟会话 Cookie 已过期：请重新登录 ai.gitee.com 后更新 GITEE_AI_SESSION_COOKIE 环境变量':
    'Gitee AI session cookie expired: sign in again at ai.gitee.com and update the GITEE_AI_SESSION_COOKIE environment variable',
  响应结构无法解析: 'Could not parse response structure',
  'New API 返回业务失败': 'New API returned a business failure',
  未知模型: 'Unknown model',
  'New API 站点已停用该账号：令牌本身有效，但账号被禁用 / 封禁。请在站点侧解封该用户，或改用其他账号的令牌':
    'The New API site has disabled this account: the token itself is valid, but the account is disabled / banned. Re-enable the user on the site or use a token from another account.',
  'OpenCode Go API Key 有效，但该账号未开通 Go 订阅（HTTP 403）':
    'OpenCode Go API key is valid, but this account has no Go subscription (HTTP 403)',
  'Sub2API 响应缺少额度或套餐信息': 'Sub2API response is missing quota or plan info',

  // zhipu.ts：查询标签（作为动态错误的前缀/主语）
  'Coding Plan 额度查询': 'Coding Plan quota query',
  账户余额查询: 'Account balance query',
  资源包查询: 'Resource pack query',
  'Coding Plan 额度查询失败': 'Coding Plan quota query failed',
  账户余额查询失败: 'Account balance query failed',
  资源包查询失败: 'Resource pack query failed',
  'MiniMax 响应未包含 general 额度桶':
    'MiniMax response does not include the "general" quota bucket',
  '当前 MiniMax 套餐不包含 general 额度':
    'The current MiniMax plan does not include "general" quota',

  // balances.ts / sub2api.ts 等数据标签
  现金余额: 'Cash balance',
  代金券余额: 'Voucher balance',
  充值余额: 'Top-up balance',
  赠费余额: 'Granted balance',
  信用额度: 'Credit limit',
  待付账单: 'Outstanding bill',
  账户状态: 'Account status',
  'SiliconFlow（国际站）': 'SiliconFlow (Global)',
  点: 'pts',
}
