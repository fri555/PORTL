import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import {
  // 新契约
  DATE_PRESET_LABEL,
  DATE_PRESET_ORDER,
  isEmptyRange,
  matchesDateRange,
  presetOf,
  rangeTextOf,
  resolvePresetRange,
  shiftDay,
  type CustomRange,
  type DatePreset,
  // 旧契约（回归哨兵）
  matchesRange,
  EMPTY_CUSTOM_RANGE,
} from '../dateRange'

// ── 固定时间戳工具 ──────────────────────────────────────────────────────────
/** 使用正午避免时区边界问题 */
function ts(dateStr: string): number {
  return new Date(dateStr + 'T12:00:00').getTime()
}

// ── shiftDay ──────────────────────────────────────────────────────────────
describe('shiftDay', () => {
  it('0 天返回当天', () => {
    expect(shiftDay(0, ts('2026-11-18'))).toBe('2026-11-18')
  })

  it('月末向前进位：2026-12-31 往前 6 天 = 2026-12-25', () => {
    expect(shiftDay(-6, ts('2026-12-31'))).toBe('2026-12-25')
  })

  it('跨年：2026-12-31 往后 1 天 = 2027-01-01', () => {
    expect(shiftDay(1, ts('2026-12-31'))).toBe('2027-01-01')
  })

  it('跨月：2026-03-05 往前 29 天 = 2026-02-04', () => {
    expect(shiftDay(-29, ts('2026-03-05'))).toBe('2026-02-04')
  })

  it('闰日 +1：2028-02-29 往后 1 天 = 2028-03-01', () => {
    expect(shiftDay(1, ts('2028-02-29'))).toBe('2028-03-01')
  })

  it('闰日 -1：2028-02-29 往前 1 天 = 2028-02-28', () => {
    expect(shiftDay(-1, ts('2028-02-29'))).toBe('2028-02-28')
  })

  it('月末回退：2026-03-31 往前 30 天 = 2026-03-01', () => {
    expect(shiftDay(-30, ts('2026-03-31'))).toBe('2026-03-01')
  })
})

// ── isEmptyRange ──────────────────────────────────────────────────────────
describe('isEmptyRange', () => {
  it('两端皆空 → true', () => {
    expect(isEmptyRange({ start: '', end: '' })).toBe(true)
  })

  it('空格等同于空', () => {
    expect(isEmptyRange({ start: '  ', end: ' ' })).toBe(true)
  })

  it('有一端有值 → false', () => {
    expect(isEmptyRange({ start: '2026-01-01', end: '' })).toBe(false)
  })
})

// ── DATE_PRESET_ORDER / DATE_PRESET_LABEL ─────────────────────────────────
describe('DATE_PRESET_ORDER & DATE_PRESET_LABEL', () => {
  it('顺序正确', () => {
    expect([...DATE_PRESET_ORDER]).toEqual(['all', 'today', 'yesterday', 'week', 'month'])
  })

  it('每个预设都有中文标签', () => {
    for (const p of DATE_PRESET_ORDER) {
      expect(DATE_PRESET_LABEL[p]).toBeTruthy()
    }
  })
})

// ── resolvePresetRange ────────────────────────────────────────────────────
describe('resolvePresetRange', () => {
  const NOW = ts('2026-11-18') // 周三

  it('all → 空区间', () => {
    expect(resolvePresetRange('all', NOW)).toEqual({ start: '', end: '' })
  })

  it('today → [today, today]', () => {
    expect(resolvePresetRange('today', NOW)).toEqual({ start: '2026-11-18', end: '2026-11-18' })
  })

  it('yesterday → [yesterday, yesterday]', () => {
    expect(resolvePresetRange('yesterday', NOW)).toEqual({ start: '2026-11-17', end: '2026-11-17' })
  })

  it('week → [today-6, today]（含当日 7 天）', () => {
    const r = resolvePresetRange('week', NOW)
    expect(r.start).toBe('2026-11-12')
    expect(r.end).toBe('2026-11-18')
  })

  it('month → [today-29, today]（含当日 30 天）', () => {
    const r = resolvePresetRange('month', NOW)
    expect(r.start).toBe('2026-10-20')
    expect(r.end).toBe('2026-11-18')
  })

  it('week 跨月边界：2026-03-03 往前 6 天 = 2026-02-25', () => {
    const r = resolvePresetRange('week', ts('2026-03-03'))
    expect(r.start).toBe('2026-02-25')
    expect(r.end).toBe('2026-03-03')
  })

  it('month 跨年边界：2027-01-10 往前 29 天 = 2026-12-12', () => {
    const r = resolvePresetRange('month', ts('2027-01-10'))
    expect(r.start).toBe('2026-12-12')
    expect(r.end).toBe('2027-01-10')
  })
})

// ── presetOf ──────────────────────────────────────────────────────────────
describe('presetOf', () => {
  const NOW = ts('2026-11-18')

  it('空区间 → all', () => {
    expect(presetOf({ start: '', end: '' }, NOW)).toBe('all')
  })

  it('today 区间 → today', () => {
    expect(presetOf(resolvePresetRange('today', NOW), NOW)).toBe('today')
  })

  it('yesterday 区间 → yesterday', () => {
    expect(presetOf(resolvePresetRange('yesterday', NOW), NOW)).toBe('yesterday')
  })

  it('week 区间 → week', () => {
    expect(presetOf(resolvePresetRange('week', NOW), NOW)).toBe('week')
  })

  it('month 区间 → month', () => {
    expect(presetOf(resolvePresetRange('month', NOW), NOW)).toBe('month')
  })

  it('自定义区间不匹配任何预设 → null', () => {
    expect(presetOf({ start: '2026-01-01', end: '2026-12-31' }, NOW)).toBe(null)
  })

  it('区间不完整（仅有 start）→ null', () => {
    expect(presetOf({ start: '2026-11-18', end: '' }, NOW)).toBe(null)
  })
})

// ── matchesDateRange ──────────────────────────────────────────────────────
describe('matchesDateRange', () => {
  it('空区间全部通过', () => {
    expect(matchesDateRange('2026-01-01 10:00', { start: '', end: '' })).toBe(true)
  })

  it('不完整区间（仅 start）不参与筛选 → true', () => {
    expect(matchesDateRange('2026-01-01 10:00', { start: '2026-06-01', end: '' })).toBe(true)
  })

  it('非法日期（2026-02-30）validateRange 不通过 → true（不参与筛选）', () => {
    expect(matchesDateRange('2026-01-01 10:00', { start: '2026-02-30', end: '2026-03-01' })).toBe(true)
  })

  it('value 在区间内 → true', () => {
    expect(matchesDateRange('2026-06-15 09:00', { start: '2026-06-01', end: '2026-06-30' })).toBe(true)
  })

  it('value 在区间外 → false', () => {
    expect(matchesDateRange('2026-07-01 00:00', { start: '2026-06-01', end: '2026-06-30' })).toBe(false)
  })

  it('value 在区间左端点（含）→ true', () => {
    expect(matchesDateRange('2026-06-01 00:00', { start: '2026-06-01', end: '2026-06-30' })).toBe(true)
  })

  it('value 在区间右端点（含）→ true', () => {
    expect(matchesDateRange('2026-06-30 23:59', { start: '2026-06-01', end: '2026-06-30' })).toBe(true)
  })

  it('dateKeyOf 返回空串 → false', () => {
    expect(matchesDateRange('not-a-date', { start: '2026-06-01', end: '2026-06-30' })).toBe(false)
  })
})

// ── rangeTextOf ───────────────────────────────────────────────────────────
describe('rangeTextOf', () => {
  const NOW = ts('2026-11-18')

  it('空区间 → 全部时间', () => {
    expect(rangeTextOf({ start: '', end: '' }, NOW)).toBe('全部时间')
  })

  it('今日预设 → 带（今日）标注', () => {
    const r = resolvePresetRange('today', NOW)
    expect(rangeTextOf(r, NOW)).toBe('2026-11-18 至 2026-11-18（今日）')
  })

  it('近一周预设 → 带（近一周）标注', () => {
    const r = resolvePresetRange('week', NOW)
    expect(rangeTextOf(r, NOW)).toBe('2026-11-12 至 2026-11-18（近一周）')
  })

  it('非法区间 → 中性文案（不含「当前已应用」承诺、不误导为自定义）', () => {
    expect(rangeTextOf({ start: 'bad-date', end: '' }, NOW)).toBe('日期范围未填全')
  })

  it('区间不完整（仅 start）→ 日期范围未填全', () => {
    expect(rangeTextOf({ start: '2026-11-18', end: '' }, NOW)).toBe('日期范围未填全')
  })

  it('不完整态文案绝不含「自定义范围待设置」旧表述', () => {
    expect(rangeTextOf({ start: '2026-11-18', end: '' }, NOW)).not.toContain('自定义范围待设置')
  })

  it('自定义合法区间 → 仅展示起止日期', () => {
    expect(rangeTextOf({ start: '2026-01-01', end: '2026-12-31' }, NOW)).toBe('2026-01-01 至 2026-12-31')
  })
})

// ── 旧 matchesRange 回归哨兵（证明未破坏既有行为） ─────────────────────────
describe('matchesRange 回归哨兵', () => {
  const NOW = ts('2026-11-18')

  it("'all' 始终通过", () => {
    expect(matchesRange('2026-01-01', 'all', EMPTY_CUSTOM_RANGE, NOW)).toBe(true)
  })

  it("'today' 匹配当日", () => {
    expect(matchesRange('2026-11-18 10:00', 'today', EMPTY_CUSTOM_RANGE, NOW)).toBe(true)
  })

  it("'today' 不匹配昨日", () => {
    expect(matchesRange('2026-11-17 10:00', 'today', EMPTY_CUSTOM_RANGE, NOW)).toBe(false)
  })

  it("'custom' 不完整区间不参与筛选 → true", () => {
    expect(matchesRange('2026-01-01', 'custom', { start: '2026-06-01', end: '' }, NOW)).toBe(true)
  })

  it("'custom' 合法区间正确过滤", () => {
    expect(matchesRange('2026-06-15', 'custom', { start: '2026-06-01', end: '2026-06-30' }, NOW)).toBe(true)
    expect(matchesRange('2026-07-15', 'custom', { start: '2026-06-01', end: '2026-06-30' }, NOW)).toBe(false)
  })
})
