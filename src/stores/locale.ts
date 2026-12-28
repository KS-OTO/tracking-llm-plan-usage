/**
 * 语言 store：与 `theme.ts` 同构（localStorage 优先，首次跟随浏览器语言）。
 *
 * 初值在 store 创建时同步读出，并在 `main.ts` 挂载前通过 `setI18nLocale` 落到
 * vue-i18n 与 `<html lang>`，避免首屏闪中文。
 */
import { ref, watch } from 'vue'
import { defineStore } from 'pinia'

import { setI18nLocale, type Locale } from '../i18n'

const STORAGE_KEY = 'llm-usage-locale'

export function readInitialLocale(
  browserLanguage?: string,
  persistedLocale?: string | null,
): Locale {
  let stored = persistedLocale
  if (stored === undefined) {
    try {
      stored = localStorage.getItem(STORAGE_KEY)
    } catch {
      stored = null
    }
  }
  if (stored === 'zh-CN' || stored === 'en-US') {
    return stored
  }
  let language = browserLanguage
  if (language === undefined) {
    try {
      language = navigator.language
    } catch {
      return 'zh-CN'
    }
  }
  return language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US'
}

export const useLocaleStore = defineStore('locale', () => {
  const locale = ref<Locale>(readInitialLocale())

  watch(
    locale,
    (value) => {
      setI18nLocale(value)
      try {
        localStorage.setItem(STORAGE_KEY, value)
      } catch {
        // 存储被禁用时仅丢失偏好持久化，不影响当次会话
      }
    },
    { immediate: true },
  )

  function toggle(): void {
    locale.value = locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'
  }

  return { locale, toggle }
})
