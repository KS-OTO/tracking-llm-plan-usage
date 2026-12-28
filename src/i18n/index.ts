/**
 * vue-i18n 实例（Composition API + 完整 esm-bundler 构建）。
 *
 * 构建侧通过 `vite.config.ts` 的 `__VUE_I18N_*` flags 裁掉 full install 与 legacy API，
 * 但**保留消息编译器**：否则 `{name}` 插值在运行时不展开（runtime-only 直接返回原文）。
 * 字典保持纯字符串 + `{name}` 插值，`messages.d.ts` 增强 `DefineLocaleMessage`，
 * 让 `t('namespace.key')` 全量类型检查。
 */
import { createI18n } from 'vue-i18n'

import enUS from './locales/en-US'
import zhCN from './locales/zh-CN'

export type Locale = 'zh-CN' | 'en-US'

export const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  fallbackLocale: 'zh-CN',
  messages: { 'zh-CN': zhCN, 'en-US': enUS },
  silentTranslationWarn: true,
})

/** 非组件 TS 模块（api / store / 工具）里的全局翻译入口；组件内用 `useI18n()`。 */
export function t(key: string, named?: Record<string, unknown>): string {
  return named === undefined ? i18n.global.t(key) : i18n.global.t(key, named)
}

/** 同步 vue-i18n、`<html lang>`（两处必须始终一致）。 */
export function setI18nLocale(locale: Locale): void {
  i18n.global.locale.value = locale
  // cloud-functions / Workers 等非 DOM 宿主里只更新 i18n 实例
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
  }
}
