/**
 * 日期筛选统一口径：快捷范围 + 自定义起止日期。
 * 任务中心、会话侧栏、HTML 报告预览共用同一套判断，避免三处各算一遍。
 */

export type QuickRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'earlier' | 'custom'

export interface CustomRange {
  start: string
  end: string
}

export const EMPTY_CUSTOM_RANGE: CustomRange = { start: '', end: '' }

export const QUICK_RANGE_LABEL: Record<Exclude<QuickRange, 'custom'>, string> = {
  all: '全部时间',
  today: '今日',
  yesterday: '昨日',
  week: '近一周',
  month: '近一月',
  earlier: '更早',
}

const DAY_MS = 24 * 3600_000

export function localDateInput(value: number | Date = Date.now()): string {
  const d = value instanceof Date ? value : new Date(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseTimestamp(value: string): number {
  if (!value) return Number.NaN
  return Date.parse(value.trim().replace(' ', 'T'))
}

/** 取业务时间所在的自然日，用于自定义范围的两端闭区间比较。 */
export function dateKeyOf(value: string): string {
  const matched = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim())
  if (matched) return matched[1]
  const stamp = parseTimestamp(value)
  return Number.isFinite(stamp) ? localDateInput(stamp) : ''
}

/** 自定义范围要求两端都填，且结束不早于开始；未填完整时不参与筛选。 */
export function validateRange(range: CustomRange): { ok: boolean; reason: string } {
  const start = (range.start ?? '').trim()
  const end = (range.end ?? '').trim()
  if (!start || !end) return { ok: false, reason: '请选择开始日期和结束日期' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return { ok: false, reason: '日期格式不正确' }
  }
  if ([start, end].some(value => {
    const stamp = Date.parse(value + 'T00:00:00Z')
    return !Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== value
  })) return { ok: false, reason: '请选择有效的日期' }
  if (start > end) return { ok: false, reason: '结束日期不能早于开始日期' }
  return { ok: true, reason: '' }
}

export function matchesRange(
  value: string,
  quick: QuickRange,
  range: CustomRange,
  now: number = Date.now(),
): boolean {
  if (quick === 'all') return true
  if (quick === 'custom') {
    const check = validateRange(range)
    if (!check.ok) return true
    const key = dateKeyOf(value)
    return !!key && key >= range.start && key <= range.end
  }
  const stamp = parseTimestamp(value)
  if (!Number.isFinite(stamp)) return true
  if (quick === 'today') return dateKeyOf(value) === localDateInput(now)
  if (quick === 'yesterday') {
    const previousDay = new Date(now)
    previousDay.setDate(previousDay.getDate() - 1)
    return dateKeyOf(value) === localDateInput(previousDay)
  }
  if (quick === 'week') return stamp >= now - 7 * DAY_MS
  if (quick === 'month') return stamp >= now - 30 * DAY_MS
  return stamp < now - 30 * DAY_MS
}

/** 列表上方的当前范围说明。 */
export function rangeSummary(quick: QuickRange, range: CustomRange): string {
  if (quick === 'custom') {
    const check = validateRange(range)
    return check.ok ? `${range.start} 至 ${range.end}` : '自定义范围待设置'
  }
  return QUICK_RANGE_LABEL[quick]
}

// ── 新契约：DatePreset 快捷预设（与旧 QuickRange 独立） ─────────────────────

export type DatePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month'

export const DATE_PRESET_ORDER: readonly DatePreset[] = ['all', 'today', 'yesterday', 'week', 'month']

export const DATE_PRESET_LABEL: Record<DatePreset, string> = {
  all: '全部',
  today: '今日',
  yesterday: '昨日',
  week: '近一周',
  month: '近一月',
}

/** start 与 end 去空格后皆为空 → 视为空区间（全部时间）。 */
export function isEmptyRange(range: CustomRange): boolean {
  return !range.start.trim() && !range.end.trim()
}

/**
 * 自然日偏移，返回 'YYYY-MM-DD'。
 * 使用 Date + setDate 做自然进位，禁止 DAY_MS 毫秒加减（DST / 月末问题）。
 */
export function shiftDay(days: number, now?: number): string {
  const d = new Date(now ?? Date.now())
  d.setDate(d.getDate() + days)
  return localDateInput(d)
}

/**
 * 根据预设计算对应的闭区间 CustomRange（含当日，自然日）。
 * 时钟快照：单次调用只读一次 Date.now()，避免 start/end 分别取时跨零点自相矛盾，
 * 也避免「近一周」被算成 7 天 / 8 天。
 */
export function resolvePresetRange(preset: DatePreset, now?: number): CustomRange {
  if (preset === 'all') return { start: '', end: '' }
  const stamp = now ?? Date.now()
  const today = shiftDay(0, stamp)
  if (preset === 'today') return { start: today, end: today }
  if (preset === 'yesterday') {
    const y = shiftDay(-1, stamp)
    return { start: y, end: y }
  }
  if (preset === 'week') return { start: shiftDay(-6, stamp), end: today }
  // month: 近一月 = 含当日往前 29 天，共 30 天
  return { start: shiftDay(-29, stamp), end: today }
}

/** 空区间 → 'all'；与某 resolvePresetRange 结果逐字段相等 → 该 preset；否则 null。 */
export function presetOf(range: CustomRange, now?: number): DatePreset | null {
  if (isEmptyRange(range)) return 'all'
  const presets: DatePreset[] = ['today', 'yesterday', 'week', 'month']
  for (const p of presets) {
    const r = resolvePresetRange(p, now)
    if (r.start === range.start && r.end === range.end) return p
  }
  return null
}

/**
 * 新版日期区间匹配（替代旧 matchesRange 的 custom 分支）。
 * - 空区间 → true（全部通过）
 * - validateRange 不通过 → true（不参与筛选，沿用旧行为）
 * - dateKeyOf 返回空串 → false
 * - 否则 dateKey 落在 [start, end]（含两端）
 */
export function matchesDateRange(value: string, range: CustomRange): boolean {
  if (isEmptyRange(range)) return true
  if (!validateRange(range).ok) return true
  const key = dateKeyOf(value)
  if (!key) return false
  return key >= range.start && key <= range.end
}

/**
 * 区间展示文本（C3 口径：五张卡片、无独立自定义项）：
 * - 空 → '全部时间'
 * - presetOf 命中（非 all 且非 null）→ `${start} 至 ${end}（${DATE_PRESET_LABEL[preset]}）`
 * - 区间不完整 / 非法 → 中性文案，不含「当前已应用」承诺，也不误导为「自定义范围」
 * - 合法区间 → `${start} 至 ${end}`
 */
export function rangeTextOf(range: CustomRange, now?: number): string {
  const stamp = now ?? Date.now()
  if (isEmptyRange(range)) return '全部时间'
  const preset = presetOf(range, stamp)
  if (preset !== null && preset !== 'all') {
    return `${range.start} 至 ${range.end}（${DATE_PRESET_LABEL[preset]}）`
  }
  if (!validateRange(range).ok) return '日期范围未填全'
  return `${range.start} 至 ${range.end}`
}
