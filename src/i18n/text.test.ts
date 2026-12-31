import { readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'

import { afterEach, describe, expect, it } from 'vite-plus/test'

import { setI18nLocale, t } from './index'
import { enUS } from './locales/en-US'
import { zhCN } from './locales/zh-CN'
import { tr } from './text'
import { readInitialLocale } from '../stores/locale'

const CJK = /[一-鿿]/

const dictShape = (dict: typeof zhCN | typeof enUS) =>
  Object.entries(dict)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([namespace, group]) => [namespace, Object.keys(group).toSorted()])

/** 去掉注释后抽出含中文的字符串字面量（静态译文守卫用）。 */
function chineseLiterals(source: string): string[] {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const literals: string[] = []
  for (const match of clean.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`/g)) {
    const value = match[1] ?? match[2] ?? match[3] ?? ''
    // 动态模板串由 text.ts 的规则处理；单字是 utils.ts 的拼音锚点，不是 UI 文案
    if (CJK.test(value) && !value.includes('${') && value.length > 1) {
      literals.push(value)
    }
  }
  return literals
}

describe('i18n 插值与语言切换', () => {
  afterEach(() => {
    setI18nLocale('zh-CN')
  })

  it('保留消息编译器，{name} 插值在运行时展开', () => {
    expect(t('header.headerRefreshTooltip', { seconds: 30 })).toContain('30')
    expect(t('header.headerRefreshTooltip', { seconds: 30 })).not.toContain('{seconds}')
  })

  it('切换 en-US 后 typed key 与 tr() 同步翻译', () => {
    setI18nLocale('en-US')
    expect(t('header.tabOverview')).toBe('Overview')
    expect(t('failure.summary', { count: 2, names: 'A, B' })).toContain('2')
    expect(tr('账户余额')).toBe('Account balance')
    expect(tr('未配置')).toBe('Not configured')
    expect(tr('5 小时窗口')).toBe('5-hour window')
    expect(tr('3 天后重置')).toBe('Resets in 3 days')
    expect(tr('5 小时后重置')).toBe('Resets in 5h')
    expect(tr('30 分钟后重置')).toBe('Resets in 30m')
    expect(tr('即将重置')).toBe('Resetting soon')
    expect(tr('2 小时 1 分后重置（1/20 10:27）')).toBe('Resets in 2h 1m (1/20 10:27)')
    expect(tr('18 天后重置（2027/1/20 10:27）')).toBe('Resets in 18 days (2027/1/20 10:27)')
    expect(tr('已重置（1/1 23:00）')).toBe('Reset (1/1 23:00)')
  })

  it('未收录的原文回退为原文，不返回空串或 undefined', () => {
    setI18nLocale('en-US')
    expect(tr('某个全新的平台提示')).toBe('某个全新的平台提示')
  })

  it('动态规则的中文捕获组递归翻译，不出现中英混排', () => {
    setI18nLocale('en-US')
    expect(tr('订阅 + 钱包（未指定优先）')).toBe('Subscription + Wallet (No billing preference)')
    expect(tr('人民币 充值')).toBe('CNY top-up')
    expect(tr('美元 赠金')).toBe('USD bonus')
    expect(tr('个人版（不限量）')).toBe('Personal plan (unlimited)')
    expect(tr('个人版用量查询失败：boom')).toBe('Personal plan usage query failed: boom')
    expect(tr('推理用量不可用：boom')).toBe('Inference usage unavailable: boom')
    expect(tr('Coding Plan 额度查询失败：boom')).toBe('Coding Plan quota query failed: boom')
    expect(tr('账户余额查询失败：boom')).toBe('Account balance query failed: boom')
    expect(tr('资源包查询失败：boom')).toBe('Resource pack query failed: boom')
    expect(tr('代金券查询失败：boom')).toBe('Vouchers query failed: boom')
    expect(tr('详情')).toBe('Details')
    expect(tr('额度窗口')).toBe('Quota windows')
    expect(tr('读数')).toBe('Readings')
    expect(tr('0 小时 59 分后重置')).toBe('Resets in 0h 59m')
    expect(tr('已重置')).toBe('Reset')
    expect(tr('美元（$）')).toBe('USD ($)')
    expect(tr('Coding Plan · 5 小时窗口')).toBe('Coding Plan · 5-hour window')
    expect(tr('3,473 次 · 979,588,145 tokens')).toBe('3,473 calls · 979,588,145 tokens')
    expect(tr('后付费')).toBe('Postpaid')
  })

  it('后端错误文案（含上游提示拼接）在 en-US 下完整翻译', () => {
    setI18nLocale('en-US')
    expect(tr('未配置 DEEPSEEK_API_KEY 环境变量')).toBe(
      'Missing environment variable(s): DEEPSEEK_API_KEY',
    )
    expect(tr('DeepSeek API Key 无效或已失效（HTTP 401）：bad key')).toBe(
      'DeepSeek API key is invalid or expired (HTTP 401): bad key',
    )
    expect(tr('OpenCode Go 请求失败（HTTP 500）：boom')).toBe(
      'OpenCode Go request failed (HTTP 500): boom',
    )
    expect(tr('供应商返回了无法解析的响应：响应结构无法解析: boom')).toBe(
      'Provider returned an unparseable response. Could not parse response structure: boom',
    )
    expect(tr('Sub2API 账户不可用：查询失败')).toBe('Sub2API account unavailable: Query failed')
    expect(tr('ZenMux 无权限或未开通套餐（HTTP 403）')).toBe(
      'ZenMux: no permission or this plan is not enabled (HTTP 403)',
    )
    expect(tr('MiniMax 返回错误: upstream msg')).toBe('MiniMax returned an error: upstream msg')
    expect(
      tr(
        '请重新登录 bailian.console.aliyun.com，复制新的 login_aliyunid_ticket 到 ALIYUN_TOKENPLAN_COOKIE（当前配置值长度 175；若明显短于浏览器中复制的值，说明本地 .env 里字面 $ 未转义为 \\$）',
      ),
    ).not.toMatch(CJK)
    expect(
      tr(
        '个人版用量查询失败：百炼控制台会话已失效，需更新 Cookie：请重新登录 bailian.console.aliyun.com，复制新的 login_aliyunid_ticket 到 ALIYUN_TOKENPLAN_COOKIE（当前配置值长度 175；若明显短于浏览器中复制的值，说明本地 .env 里字面 $ 未转义为 \\$）',
      ),
    ).not.toMatch(CJK)
    expect(tr('现金余额')).toBe('Cash balance')
  })
})

describe('locale store', () => {
  it('兼容非法持久化值与浏览器语言变体', () => {
    expect(readInitialLocale('en-US', 'not-a-locale')).toBe('en-US')
    expect(readInitialLocale('zh-TW', null)).toBe('zh-CN')
    expect(readInitialLocale('en-GB', null)).toBe('en-US')
    expect(readInitialLocale('ja-JP', null)).toBe('en-US')
    expect(readInitialLocale('zh-CN', 'en-US')).toBe('en-US')
  })
})

describe('适配器静态中文译文守卫', () => {
  afterEach(() => {
    setI18nLocale('zh-CN')
  })

  it('所有 *Detail.ts 与共享构件的中文成品串都有英文译文', () => {
    setI18nLocale('en-US')
    const files = readdirSync(join(import.meta.dirname, '../components'))
      .filter((name) => name.endsWith('Detail.ts'))
      .map((name) => join(import.meta.dirname, '../components', name))
    files.push(
      join(import.meta.dirname, '../detail.ts'),
      join(import.meta.dirname, '../utils.ts'),
      join(import.meta.dirname, '../consoleLinks.ts'),
    )

    const untranslated = files.flatMap((file) =>
      chineseLiterals(readFileSync(file, 'utf8'))
        .filter((literal) => CJK.test(tr(literal)))
        .map((literal) => `${file.split(/[\\/]/).pop()}: ${literal}`),
    )
    // 这条断言防止适配器新增中文文案时忘记补 adapter-en.ts
    expect(untranslated).toEqual([])
  })

  it('适配器动态模板串在 en-US 下不残留中文', () => {
    setI18nLocale('en-US')
    const files = readdirSync(join(import.meta.dirname, '../components'))
      .filter((name) => name.endsWith('Detail.ts'))
      .map((name) => join(import.meta.dirname, '../components', name))
    const leaks: string[] = []
    for (const file of files) {
      const clean = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      for (const match of clean.matchAll(/`([^`\n]*)`/g)) {
        // 用数字替代插值位置，专门校验模板自身的中英混排
        const sample = (match[1] ?? '').replace(/\$\{[^}]*\}/g, '9')
        if (CJK.test(sample) && CJK.test(tr(sample))) {
          leaks.push(`${file.split(/[\\/]/).pop()}: ${sample} -> ${tr(sample)}`)
        }
      }
    }
    expect(leaks).toEqual([])
  })

  it('server/** 的错误文案与数据标签在 en-US 下不残留中文', () => {
    setI18nLocale('en-US')
    const dir = join(import.meta.dirname, '../../server')
    const walk = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((entry) => {
        const full = join(d, entry.name)
        return entry.isDirectory()
          ? walk(full)
          : entry.name.endsWith('.ts') && !entry.name.includes('.test.')
            ? [full]
            : []
      })
    const leaks: string[] = []
    for (const file of walk(dir)) {
      // env-vars.ts 的分组标题只用于测试环境清理，不是用户可见文案
      if (file.endsWith('env-vars.ts')) {
        continue
      }
      const clean = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      for (const match of clean.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
        const raw = match[1] ?? match[2] ?? match[3] ?? ''
        // 控制台日志（[transport] / [volc] 前缀）与单字不是 UI 文案
        if (!CJK.test(raw) || raw.length < 2) {
          continue
        }
        if (raw.startsWith('[transport]') || raw.startsWith('[volc]')) {
          continue
        }
        const sample = raw.replace(/\$\{[^}]*\}/g, '9').replace(/\n/g, '\\n')
        // 嵌套模板串（如 `${detail ? `：${detail}` : ''}`）被外层匹配截断，
        // 其拼接结果由下面的针对性用例单独覆盖；这里跳过残缺片段。
        if (sample.includes('${')) {
          continue
        }
        // zhipu.ts 里用于识别上游「未订阅」响应的中文关键词，不进入 UI
        if (sample === '不存在' || sample === '没有') {
          continue
        }
        // 源码里的 `\\$` 在运行时是单个反斜杠
        const evaluated = sample.replace(/\\\\/g, '\\')
        if (CJK.test(tr(evaluated))) {
          leaks.push(`${file.split(/[\\/]/).pop()}: ${evaluated} -> ${tr(evaluated)}`)
        }
      }
    }
    expect(leaks).toEqual([])
  })

  it('中英文键集严格同构', () => {
    expect(dictShape(enUS)).toEqual(dictShape(zhCN))
  })

  it('源码里所有 t(key) 引用都在辞书中', () => {
    const root = import.meta.dirname
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name)
        return entry.isDirectory()
          ? walk(full)
          : /\.(ts|vue)$/.test(entry.name) && !entry.name.includes('.test.')
            ? [full]
            : []
      })

    const files = [join(root, '..'), join(root, '../components'), join(root, '../stores')]
      .flatMap(walk)
      .filter((file) => !file.includes('test-utils') && !file.includes(`${sep}i18n${sep}`))
    const missing: string[] = []
    for (const file of files) {
      for (const match of readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([a-z][\w.]+)'/g)) {
        const key = match[1] ?? ''
        let resolved: unknown = zhCN
        for (const part of key.split('.')) {
          if (typeof resolved !== 'object' || resolved === null || !(part in resolved)) {
            resolved = undefined
            break
          }
          resolved = Reflect.get(resolved, part)
        }
        if (resolved === undefined) {
          missing.push(`${file.split(/[\\/]/).pop()}: ${key}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})
