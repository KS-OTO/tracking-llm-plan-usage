/**
 * 单元测试全局装配：vue-i18n 实例对所有组件挂载默认可用。
 *
 * 壳层组件（App / OverviewTab / *Section）在 setup 里调用 `useI18n()`，
 * 若某个测试直接 mount 组件而没显式传插件，未装配时会抛 `Not available in legacy mode`。
 */
import { config } from '@vue/test-utils'

import { i18n } from '../i18n'

config.global.plugins = [i18n]
