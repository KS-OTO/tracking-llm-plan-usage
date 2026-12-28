import { mount, type ComponentMountingOptions, type VueWrapper } from '@vue/test-utils'
import { nextTick, type Component } from 'vue'
import { expect } from 'vite-plus/test'

import { i18n } from '../i18n'
import { TDesignComponents } from '../tdesign'

/**
 * 组件契约测试的统一挂载器。
 *
 * 注册的是**生产同一份** `TDesignComponents`（`src/tdesign.ts`）—— 不是整库插件。
 * 这一点是有意的：注册表漏掉某个组件时，生产上 Vue 只会把它当未解析的自定义元素
 * 静默渲染（无内容、无报错），而这里会立刻让用例失败。用整库插件挂载就盖不出这个洞。
 */
export function mountWithTDesign<T extends Component>(
  component: T,
  options: ComponentMountingOptions<T> = {},
) {
  return mount(component, {
    ...options,
    global: {
      plugins: [i18n, TDesignComponents],
      ...options.global,
    },
  })
}

/**
 * 打开第 `index` 个「详情」弹窗，返回**弹窗内**的文本。
 *
 * TDesign Dialog 会 teleport 到 `attach`（默认 body），弹窗内容**不在** wrapper 里，
 * 因此这类断言必须直接读弹窗 DOM——这本身也印证了「低优先级字段已移出卡片」：
 * 同一段文案不会出现在 `wrapper.text()` 中。
 *
 * 每个用例都会留下一个未关闭的弹窗，读取前先清掉前序用例残留的弹窗上下文，
 * 否则跨用例的文案会互相污染断言。
 *
 * **顺带断言身份区两项都在**（`#20` 词汇表：别名 / Key），并且控制台入口在弹窗标题行。
 * 放在这里而不是 10 个 Section 测试里各写一遍：「每个弹窗都有统一身份区与标题行控制台链接」
 * 是一条不变量，断言写一次、10 个平台一起覆盖；某个适配器漏掉时，任意一个弹窗用例当场失败。
 */
export async function openDetail(wrapper: VueWrapper, index = 0): Promise<string> {
  document.body.querySelectorAll('.t-dialog__ctx').forEach((node) => node.remove())

  const triggers = wrapper.findAll('.detail-trigger')
  const trigger = triggers[index]
  if (!trigger) {
    throw new Error(`第 ${index} 个「详情」按钮不存在（共 ${triggers.length} 个）`)
  }
  await trigger.trigger('click')
  await nextTick()
  await nextTick()

  const contexts = document.body.querySelectorAll('.t-dialog__ctx')
  const dialog = contexts[contexts.length - 1]
  const text = dialog?.textContent ?? ''
  // 身份区两项：全站统一叫法（别处叫「密钥名 / 用户名」的都并过来了）。
  // 不写自定义失败文案：vitest 的 valid-expect 规则只许 1 个参数。
  expect(text).toContain('别名')
  expect(text).toContain('Key')
  // 每个平台的详情弹窗都必须有控制台入口，且必须在标题行；正文只放数据。
  const headerLink = dialog?.querySelector<HTMLAnchorElement>('.t-dialog__header-content a')
  expect(headerLink?.textContent).toContain('控制台')
  const bodyConsoleLinks = Array.from(
    dialog?.querySelectorAll('.account-detail .detail-links a') ?? [],
  ).filter((link) => link.textContent?.includes('控制台'))
  expect(bodyConsoleLinks).toHaveLength(0)
  return text
}
