<!-- 自研日历区间面板：禁止改用 ElDatePicker（用户裁决） -->
<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { buildMonthDays } from '@/lib/workbench-calendar'
import {
  isEmptyRange,
  localDateInput,
  rangeTextOf,
  validateRange,
  type CustomRange,
} from '@/utils/dateRange'

const props = withDefaults(defineProps<{
  modelValue: CustomRange
  label?: string
  initialMonth?: string // 'YYYY-MM'
}>(), {
  label: '日期范围',
  initialMonth: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: CustomRange]
}>()

// ── 内部状态：仅允许 3 个 ref ──────────────────────────────────────────────
function getInitialMonth(): string {
  if (props.initialMonth) return props.initialMonth
  if (props.modelValue.start) return props.modelValue.start.slice(0, 7)
  if (props.modelValue.end) return props.modelValue.end.slice(0, 7)
  return localDateInput().slice(0, 7)
}

const visibleMonth = ref(getInitialMonth()) // 'YYYY-MM'
const hoverKey = ref('')
// roving tabindex：当前应可获得焦点的格子 key（方向键 / Tab 时同步）。
const focusKey = ref('')
// 根元素引用，用于方向键跨月后按 data-date 定位焦点。
const rootEl = ref<HTMLElement | null>(null)

// ── 月历网格（仅依赖 visibleMonth 与一次时钟快照，不含 hoverKey）────────────
const calendarDays = computed(() => {
  const [y, m] = visibleMonth.value.split('-').map(Number)
  // R3：显式传入与 localDateInput 自然日口径一致的 today（单次快照），
  // 避免 buildMonthDays 默认 new Date() 被 computed 缓存在挂载时刻。
  const today = new Date(Date.now())
  return buildMonthDays(y, m - 1, today) // month 0-indexed
})

// 42 格按 6 行×7 列切分，供 role="row"/"gridcell" 结构使用。
const calendarRows = computed(() => {
  const days = calendarDays.value
  const rows: (typeof days)[] = []
  for (let i = 0; i < days.length; i += 7) rows.push(days.slice(i, i + 7))
  return rows
})

// 唯一 tabindex="0" 格子：优先今日 → 区间起点 → 当月 1 日 → 网格首格。
const tabbableKey = computed(() => {
  const days = calendarDays.value
  if (focusKey.value && days.some(d => d.key === focusKey.value)) return focusKey.value
  const today = days.find(d => d.isToday)
  if (today) return today.key
  const start = props.modelValue.start
  if (start && days.some(d => d.key === start)) return start
  const firstOfMonth = days.find(d => d.inCurrentMonth)
  return firstOfMonth ? firstOfMonth.key : days[0]?.key ?? ''
})

// ── 月份导航 ─────────────────────────────────────────────────────────────
function shiftMonth(delta: number) {
  const [y, m] = visibleMonth.value.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  visibleMonth.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function prevMonth() { shiftMonth(-1) }
function nextMonth() { shiftMonth(1) }

/**
 * 点击语义（C3）：交换判据 = 「start 非空且 end 为空」这一由 modelValue 派生的事实，
 * 不依赖内部 anchor（日历在 DateRangeFilter 里处于 v-if="open"，每次开合重新挂载会复位内部状态）。
 * - start 非空且 end 为空（半程）：点更早日期 → 交换为 {start:新点击, end:原start}；点更晚或相等 → 填 end。
 * - 其余（空 / 已选满）：重新开始选择 {start:新点击, end:''}。
 * 选满两端立即生效（无应用按钮、无草稿态），始终 emit 全新对象。
 */
function clickDay(key: string) {
  const { start, end } = props.modelValue
  let next: CustomRange
  if (start && !end) {
    // 半程区间：等待第二个端点
    if (key < start) next = { start: key, end: start } // 点更早 → 交换
    else next = { start, end: key } // 点更晚或相等 → 填 end
  } else {
    // 空区间或已选满 → 重新开始选择
    next = { start: key, end: '' }
  }
  emit('update:modelValue', next)
}

// ── 键盘无障碍（roving tabindex）─────────────────────────────────────────
/** 在当前可见网格内按天数偏移移动焦点，必要时翻到相邻月，绝不越界报错。 */
function moveFocus(delta: number) {
  const cur = focusKey.value || tabbableKey.value
  if (!cur) return
  const d = new Date(cur + 'T00:00:00')
  d.setDate(d.getDate() + delta)
  const targetKey = localDateInput(d)
  const targetMonth = targetKey.slice(0, 7)
  if (targetMonth !== visibleMonth.value) visibleMonth.value = targetMonth
  focusKey.value = targetKey
  void nextTick(() => {
    rootEl.value?.querySelector<HTMLElement>(`[data-date="${targetKey}"]`)?.focus()
  })
}

function onGridKeydown(event: KeyboardEvent) {
  const offsets: Record<string, number> = {
    ArrowRight: 1,
    ArrowLeft: -1,
    ArrowDown: 7,
    ArrowUp: -7,
  }
  const delta = offsets[event.key]
  if (delta === undefined) return
  event.preventDefault()
  moveFocus(delta)
}

function clearRange() {
  emit('update:modelValue', { start: '', end: '' })
}

// ── 视觉派生（字符串字典序，无需 Date.parse）────────────────────────────
function isInSelectedRange(key: string): boolean {
  const { start, end } = props.modelValue
  if (start && end) return key >= start && key <= end
  if (start && !end) return key === start
  return false
}

/** dayClass 里读取 hoverKey，但不影响 calendarDays computed。 */
function dayClass(key: string): string[] {
  const day = calendarDays.value.find(d => d.key === key)
  const cls: string[] = ['cal-day']
  if (day && !day.inCurrentMonth) cls.push('is-other-month')
  if (day?.isToday) cls.push('is-today')
  const { start, end } = props.modelValue
  if (start && key === start) cls.push('is-range-start')
  if (end && key === end) cls.push('is-range-end')
  if (start && end && key > start && key < end) cls.push('is-in-range')
  if (start && !end && key === start) cls.push('is-in-range')
  if (key === hoverKey.value) cls.push('is-hover')
  return cls
}

const monthLabel = computed(() => {
  const [y, m] = visibleMonth.value.split('-')
  return `${y} 年 ${parseInt(m, 10)} 月`
})

const statusText = computed(() => {
  const now = Date.now()
  if (isEmptyRange(props.modelValue)) return '当前已应用：全部时间'
  const check = validateRange(props.modelValue)
  if (!check.ok) return check.reason
  return '当前已应用：' + rangeTextOf(props.modelValue, now)
})
</script>

<template>
  <div
    ref="rootEl"
    class="date-range-calendar"
    data-testid="date-range-calendar"
    role="group"
    :aria-label="'日期区间日历'"
    @mouseleave="hoverKey = ''"
  >
    <!-- 头部：上月 / 月份标签 / 下月 -->
    <div class="cal-header">
      <button type="button" class="cal-nav-btn" data-testid="calendar-prev-month" aria-label="上一月" @click="prevMonth">‹</button>
      <span class="cal-month-label">{{ monthLabel }}</span>
      <button type="button" class="cal-nav-btn" data-testid="calendar-next-month" aria-label="下一月" @click="nextMonth">›</button>
    </div>

    <!-- 星期表头（周一起始，与 buildMonthDays 对齐） -->
    <div class="cal-weekdays" aria-hidden="true">
      <span v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w" class="cal-weekday">{{ w }}</span>
    </div>

    <!-- 42 格日历网格：role="grid" → 每行 role="row"、每格 role="gridcell"，roving tabindex -->
    <div class="cal-grid" role="grid" @keydown="onGridKeydown">
      <div
        v-for="(row, rowIndex) in calendarRows"
        :key="`row-${rowIndex}`"
        class="cal-week"
        role="row"
      >
        <button
          v-for="day in row"
          :key="day.key"
          type="button"
          role="gridcell"
          :data-testid="'calendar-day'"
          :data-date="day.key"
          :class="dayClass(day.key)"
          :tabindex="day.key === tabbableKey ? 0 : -1"
          :aria-label="day.key"
          :aria-selected="isInSelectedRange(day.key)"
          :aria-rangestart="day.key === props.modelValue.start && props.modelValue.start !== ''"
          :aria-rangeend="day.key === props.modelValue.end && props.modelValue.end !== ''"
          @click="clickDay(day.key)"
          @focus="focusKey = day.key"
          @mouseenter="hoverKey = day.key"
        >
          {{ day.day }}
        </button>
      </div>
    </div>

    <!-- 底部：清空 + 状态提示 -->
    <div class="cal-footer">
      <button
        type="button"
        class="cal-clear-btn"
        data-testid="calendar-clear"
        aria-label="清空日期筛选"
        @click="clearRange"
      >清空</button>
      <span class="cal-status" role="status">{{ statusText }}</span>
    </div>
  </div>
</template>

<style scoped>
.date-range-calendar {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  min-width: 280px;
  padding: 12px;
  border: 1px solid var(--drf-border, #e3e5e9);
  border-radius: var(--drf-radius, 12px);
  background: #fff;
  box-shadow: 0 8px 24px rgba(20, 24, 32, 0.12);
  font-size: 13px;
  color: #303846;
}

.cal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.cal-month-label {
  font-weight: 600;
  font-size: 14px;
  color: #1a1f2b;
}

.cal-nav-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 1px solid var(--drf-border, #e3e5e9);
  border-radius: 6px;
  background: var(--drf-surface, #f6f7f8);
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  color: #555;
  transition: border-color 0.15s;
}
.cal-nav-btn:hover { border-color: var(--drf-accent, #7ba7ea); }

.cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
  margin-bottom: 4px;
}
.cal-weekday {
  text-align: center;
  font-size: 11px;
  font-weight: 500;
  color: #9ca3af;
  padding: 2px 0;
}

.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 2px;
}

/* 行包裹层不参与布局，使 42 个格子仍作为 .cal-grid 的直接网格项、与星期表头对齐 */
.cal-week {
  display: contents;
}

.cal-day {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: #303846;
  transition: background 0.12s, color 0.12s;
  padding: 0;
}
.cal-day:hover { background: var(--drf-accent-bg, #eef4ff); }

.cal-day.is-other-month { color: #c5c9d0; }
.cal-day.is-today {
  font-weight: 700;
  color: var(--drf-accent, #176fe8);
}
.cal-day.is-range-start,
.cal-day.is-range-end {
  background: var(--drf-accent, #176fe8);
  color: #fff;
  border-radius: 6px;
}
.cal-day.is-range-start { border-top-right-radius: 0; border-bottom-right-radius: 0; }
.cal-day.is-range-end { border-top-left-radius: 0; border-bottom-left-radius: 0; }
.cal-day.is-range-start.is-range-end { border-radius: 6px; }
.cal-day.is-in-range {
  background: var(--drf-accent-bg, #eef4ff);
  color: var(--drf-accent, #176fe8);
  border-radius: 0;
}
.cal-day.is-hover {
  background: var(--drf-accent-bg, #eef4ff);
}

.cal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--drf-border, #e3e5e9);
}

.cal-clear-btn {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--drf-border, #e3e5e9);
  border-radius: 13px;
  background: var(--drf-surface, #f6f7f8);
  cursor: pointer;
  font-size: 12px;
  color: #555;
  transition: border-color 0.15s;
}
.cal-clear-btn:hover { border-color: var(--drf-accent, #7ba7ea); }

.cal-status {
  font-size: 11px;
  color: #707c8e;
  flex: 1;
  text-align: right;
  line-height: 1.4;
}
</style>
