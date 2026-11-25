<script setup lang="ts">
import { computed, ref } from 'vue'
import DateRangeCalendar from './DateRangeCalendar.vue'
import {
  DATE_PRESET_LABEL,
  DATE_PRESET_ORDER,
  EMPTY_CUSTOM_RANGE,
  isEmptyRange,
  localDateInput,
  presetOf,
  rangeTextOf,
  resolvePresetRange,
  validateRange,
  type CustomRange,
  type DatePreset,
} from '@/utils/dateRange'

const props = withDefaults(defineProps<{
  modelValue: CustomRange
  label?: string
  variant?: 'inline' | 'compact'
  presets?: DatePreset[]
}>(), {
  label: '时间',
  variant: 'inline',
  presets: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: CustomRange]
}>()

const open = ref(false)

// 时钟快照：每个派生 computed 内部只取一次 Date.now()，避免同一次求值跨零点自相矛盾。
const activePreset = computed(() => presetOf(props.modelValue, Date.now()))

const shownPresets = computed<DatePreset[]>(() => props.presets ?? [...DATE_PRESET_ORDER])

// R8：打开面板时传入区间所属月份（start 优先，次 end，否则当前月），使 initialMonth 真正生效。
const calendarInitialMonth = computed(() => {
  const s = props.modelValue.start
  if (s) return s.slice(0, 7)
  const e = props.modelValue.end
  if (e) return e.slice(0, 7)
  return localDateInput(Date.now()).slice(0, 7)
})

function clickPreset(preset: DatePreset) {
  const now = Date.now()
  if (preset === 'all' || activePreset.value === preset) {
    // 点击「全部」或点击已选中的卡片 → 清空
    emit('update:modelValue', { ...EMPTY_CUSTOM_RANGE })
  } else {
    emit('update:modelValue', resolvePresetRange(preset, now))
  }
  // R5/C2：回填后保持日历面板展开，让用户看到起止日期被写入日历；不再无条件收起。
  open.value = true
}

function onCalendarUpdate(value: CustomRange) {
  emit('update:modelValue', value)
}

const triggerText = computed(() => rangeTextOf(props.modelValue, Date.now()))

// R4：区间不完整/非法时不给“当前已应用”承诺，与日历侧 [role=status] 语义一致。
const statusText = computed(() => {
  const r = props.modelValue
  if (isEmptyRange(r)) return '当前已应用：全部时间'
  const check = validateRange(r)
  if (!check.ok) return check.reason
  return '当前已应用：' + rangeTextOf(r, Date.now())
})
</script>

<template>
  <div
    class="date-range-filter"
    :class="[`variant-${variant}`]"
    role="group"
    :style="{
      '--drf-surface': '#f6f7f8',
      '--drf-border': '#e3e5e9',
      '--drf-accent': '#176fe8',
      '--drf-accent-bg': '#eef4ff',
      '--drf-ring': 'rgba(48,119,226,.08)',
      '--drf-radius': '12px',
    }"
    :aria-label="label + '筛选'"
  >
    <!-- 标签文字 -->
    <span class="drf-label">{{ label }}</span>

    <!-- 快捷预设卡片组 -->
    <div class="drf-presets" role="group" :aria-label="label + '快捷选择'">
      <button
        v-for="p in shownPresets"
        :key="p"
        type="button"
        class="drf-preset-card"
        :class="{ 'is-active': activePreset === p }"
        :data-testid="'date-preset'"
        :data-preset="p"
        :aria-pressed="activePreset === p"
        @click="clickPreset(p)"
      >
        {{ DATE_PRESET_LABEL[p] }}
      </button>
    </div>

    <!-- 触发按钮 + 日历面板 -->
    <div class="drf-trigger-wrap">
      <button
        type="button"
        class="drf-trigger"
        :class="{ open }"
        data-testid="date-range-trigger"
        aria-label="日期范围"
        @click="open = !open"
      >
        <span class="drf-trigger-text">{{ triggerText }}</span>
        <svg class="drf-chevron" :class="{ up: open }" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>

      <DateRangeCalendar
        v-if="open"
        :model-value="props.modelValue"
        :label="label"
        :initial-month="calendarInitialMonth"
        @update:model-value="onCalendarUpdate"
      />
    </div>

    <!-- 状态提示 -->
    <span class="drf-status" role="status">{{ statusText }}</span>
  </div>
</template>

<style scoped>
.date-range-filter {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 12px;
  color: #707c8e;
}

.drf-label {
  font-size: 12px;
  font-weight: 500;
  color: #707c8e;
  letter-spacing: 0.01em;
}

/* ── 快捷预设卡片 ── */
.drf-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.variant-compact .drf-presets {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}

.drf-preset-card {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--drf-border, #e3e5e9);
  border-radius: 14px;
  background: var(--drf-surface, #f6f7f8);
  cursor: pointer;
  font-size: 12px;
  color: #555;
  font-family: inherit;
  white-space: nowrap;
  gap: 4px;
  transition: background 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s;
  user-select: none;
}
.drf-preset-card:hover {
  border-color: var(--drf-accent, #176fe8);
  color: var(--drf-accent, #176fe8);
}
.drf-preset-card.is-active {
  background: var(--drf-accent-bg, #eef4ff);
  color: var(--drf-accent, #176fe8);
  border-color: var(--drf-accent, #176fe8);
  font-weight: 500;
}
.drf-preset-card:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--drf-ring, rgba(48,119,226,.08));
}

/* ── 触发按钮 ── */
.drf-trigger-wrap {
  position: relative;
}

.drf-trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--drf-border, #e3e5e9);
  border-radius: 16px;
  background: var(--drf-surface, #f6f7f8);
  color: #333;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
  width: 100%;
  box-sizing: border-box;
  transition: border-color 0.15s, box-shadow 0.15s;
  text-align: left;
}
.drf-trigger:hover {
  border-color: #c8cad0;
}
.drf-trigger.open {
  border-color: #7ba7ea;
  box-shadow: 0 0 0 3px var(--drf-ring, rgba(48,119,226,.08));
}
.drf-trigger:focus-visible {
  outline: none;
  box-shadow: 0 0 0 3px var(--drf-ring, rgba(48,119,226,.08));
}

.drf-trigger-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.drf-chevron {
  flex-shrink: 0;
  color: #999;
  transition: transform 0.18s;
}
.drf-chevron.up {
  transform: rotate(180deg);
}

/* ── 紧凑变体 ── */
.variant-compact .drf-trigger-wrap :deep(.date-range-calendar) {
  min-width: 260px;
}

/* ── 状态行 ── */
.drf-status {
  font-size: 11px;
  color: #9ca3af;
  line-height: 1.4;
}
</style>
