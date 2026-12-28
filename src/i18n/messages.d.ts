import type zhCN from './locales/zh-CN'

/**
 * 让模板与 TS 模块里的 `t('a.b')` 走 vue-i18n 的 `JsonPaths` 类型推导。
 *
 * 这里列出顶层命名空间（非空接口，避开 `typescript/no-empty-object-type`）；
 * 新增命名空间时需同步加一行，嵌套键的类型直接来自 `zhCN`。
 */
declare module 'vue-i18n' {
  export interface DefineLocaleMessage {
    common: typeof zhCN.common
    header: typeof zhCN.header
    failure: typeof zhCN.failure
    empty: typeof zhCN.empty
    section: typeof zhCN.section
    providers: typeof zhCN.providers
    overview: typeof zhCN.overview
    detail: typeof zhCN.detail
    api: typeof zhCN.api
    footer: typeof zhCN.footer
  }
}
