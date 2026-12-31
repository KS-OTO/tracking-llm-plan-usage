<script setup lang="ts">
/**
 * 统一用量条（issue #18）：时间窗口额度（W 语义）的**唯一**渲染方式。
 *
 * 改之前，5 个组件各写一份「标题行 + 进度条 + 数值行 + 脚注行」，于是同一语义有 3–4 种长相：
 *   - 属性不齐：`NewApiSection` 少了 `:status` 与 `:label="false"` → 进度条既不变色、
 *     又保留 TDesign 默认百分比标签（与数值行重复）；
 *   - 分段不齐：`TokenPlanSection` 没有脚注行、`NewApiSection` 没有标题行；
 *   - 同一数字一行出现两次：`PlansSection` / `TokenPlanSection` / `VolcPlanSection` 的
 *     数值行左右都是百分比（`已用 62.4%` 与 `62.4%`）。
 *
 * 现在四段结构固定、每段可选，**顺序与间距全部由本组件负责**，调用方只传数据。
 * 几何与属性取「TDesign 默认 + 项目多数派」（见 docs/design-baseline.md 第 0 节）：
 * 不覆盖进度条高度/圆角，只统一 `percentage` / `status` / `label` 三个属性。
 */
import type { WindowQuota } from '../../types'
import { computed } from 'vue'
import {
  formatCount,
  formatMoney,
  formatNumber,
  formatTokens,
  progressPercentage,
} from '../../format'
import { formatResetAt, progressStatus, windowStatusLabel, windowStatusNote } from '../../utils'
import { tr } from '../../i18n/text'

const props = defineProps<{
  quota: WindowQuota
  /** 数值行左标签，默认「已用」。 */
  usedLabel?: string
}>()

/**
 * 有 used/total 就显示「已用 40.0K / 64.0K」，否则退化成「已用 62.4%」。
 *
 * 退化时右侧**不再重复**百分比 —— 那正是三个组件的老毛病（同一数字一行两次）。
 */
const hasCounts = computed(() => props.quota.used !== null && props.quota.total !== null)

/**
 * 单位与数值的摆法（#19 的「单位是独立元素」在这一条里落地）。
 *
 * - **货币**：符号**前置到每个数值**（`¥12.00 / ¥100.00`）。写成行尾一个 `¥`
 *   （`12.00 / 100.00 ¥`）省字符，但两个数字之间没有分隔，读者要靠猜才知道单位作用于整个区间。
 * - **其他单位**（Tokens / 次）：量纲只出现**一次**、跟在整对数值之后（`40.0K / 64.0K 次`）。
 *   逐个数字挂量纲会把一行撑成 `40.0K 次 / 64.0K 次`，两倍的冗余。
 */
function countText(value: number): string {
  const kind = props.quota.countKind ?? 'tokens'
  if (kind === 'money') {
    return formatMoney(value)
  }
  return kind === 'count' ? formatCount(value) : formatTokens(value)
}

const isMoney = computed(() => props.quota.countKind === 'money')

/** 单个数值 + 单位（脚注的「剩余」用）。 */
function amountText(value: number): string {
  const text = countText(value)
  const unit = props.quota.unit
  if (!unit) {
    return text
  }
  return isMoney.value ? `${unit}${text}` : `${text} ${unit}`
}

/** 一对数值 + 单位（数值行的「已用 X / Y」用）。 */
function pairText(used: number, total: number): string {
  const unit = props.quota.unit
  if (isMoney.value) {
    return unit
      ? `${unit}${countText(used)} / ${unit}${countText(total)}`
      : `${countText(used)} / ${countText(total)}`
  }
  const pair = `${countText(used)} / ${countText(total)}`
  return unit ? `${pair} ${unit}` : pair
}

const usedText = computed(() => {
  const label = tr(props.usedLabel ?? '已用')
  const { used, total, percent } = props.quota
  if (used === null || total === null) {
    return `${label} ${formatNumber(percent)}%`
  }
  return `${label} ${pairText(used, total)}`
})

/** 右侧百分比：仅在有计数时出现，避免与左侧重复。 */
const percentText = computed(() => (hasCounts.value ? `${formatNumber(props.quota.percent)}%` : ''))

const resetText = computed(() => tr(formatResetAt(props.quota.resetAt ?? -1)))

const hasReset = computed(() => resetText.value !== '—')

/**
 * ④ 脚注行：上游状态说明 · 平台补充说明。
 *
 * 剩余量已并入数值行下方的「倒计时 + 剩余」合并行，重置时刻也由 `formatResetAt`
 * 并入倒计时，这里不再重复；上游状态说明与平台补充说明保持原样，信息不丢。
 */
/**
 * ④ 脚注行：上游状态说明 · 平台补充说明。
 * 剩余量与倒计时已合并到数值行下方的 `resetRowText`，这里不再重复。
 */
const footText = computed(() => {
  const { status, note } = props.quota
  const parts: string[] = []
  // `rate-limited` 不产生脚注文案（标签已说明），其余未知状态仍原样交代
  const statusNote = status ? windowStatusNote(status) : null
  if (statusNote) {
    parts.push(tr(statusNote))
  }
  if (note) {
    // 平台专属说明随窗口从模型里来（`WindowQuota.note`），不由调用方另外传 prop
    parts.push(tr(note))
  }
  return parts.join(' · ')
})

/** 「倒计时 + 剩余 XX」并成一行；任一项缺失时不留空位。 */
const resetRowText = computed(() => {
  const { remaining } = props.quota
  const text = hasReset.value ? resetText.value : ''
  const restText = remaining !== null ? tr(`剩余 ${amountText(remaining)}`) : ''
  return { reset: text, remaining: restText }
})
</script>

<template>
  <div class="window-block">
    <!-- ① 标题行：窗口名 + 上游状态标签（倒计时已移到数值行） -->
    <t-space align="center" size="small" class="window-head">
      <strong>{{ tr(quota.label) }}</strong>
      <t-tag v-if="quota.status" size="small" theme="warning" variant="light-outline">
        {{ tr(windowStatusLabel(quota.status)) }}
      </t-tag>
    </t-space>

    <!-- ② 进度条：三个属性与多数派一致；几何交给 TDesign 默认 -->
    <t-progress
      :percentage="progressPercentage(quota.percent)"
      :status="progressStatus(quota.percent)"
      :label="false"
    />

    <!-- ③ 数值行 + 合并的「倒计时 · 剩余」行 -->
    <div class="window-meta">
      <div class="window-meta-row">
        <span class="num-strong">{{ usedText }}</span>
        <span v-if="percentText" class="num-strong">{{ percentText }}</span>
        <span v-else-if="hasReset" class="muted window-reset">{{ resetText }}</span>
      </div>
      <div
        v-if="hasCounts && (resetRowText.reset || resetRowText.remaining)"
        class="muted window-reset-row"
      >
        <span v-if="resetRowText.reset" class="window-reset">{{ resetRowText.reset }}</span>
        <span v-if="resetRowText.remaining">{{ resetRowText.remaining }}</span>
      </div>
    </div>

    <!-- ④ 脚注行（可选）：平台说明/状态说明；剩余量已并入上方合并行 -->
    <div v-if="footText" class="muted window-foot">{{ footText }}</div>
  </div>
</template>

<style scoped>
/* 布局与卡片内公共块统一在 assets/layout.css，此处无区块特有样式 */
</style>
