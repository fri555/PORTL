import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatSessionTime, setServerClockOffset } from '../sessionTime'

const now = new Date(2026, 10, 28, 12, 0, 0)

afterEach(() => {
  setServerClockOffset(0)
  vi.useRealTimers()
})

describe('formatSessionTime', () => {
  it('不足 60 秒显示刚刚，未来时间同样按刚刚兜底', () => {
    expect(formatSessionTime('2026-11-28 11:59:30', now)).toBe('刚刚')
    expect(formatSessionTime('2026-11-28 12:10:00', now)).toBe('刚刚')
  })

  it('不足 1 小时显示 N 分钟前', () => {
    expect(formatSessionTime('2026-11-28 11:55', now)).toBe('5 分钟前')
    expect(formatSessionTime('2026-11-28 11:01', now)).toBe('59 分钟前')
  })

  it('不足 24 小时显示 N 小时前，优先于自然日档位', () => {
    expect(formatSessionTime('2026-11-28 09:00', now)).toBe('3 小时前')
    expect(formatSessionTime('2026-11-28 00:00', now)).toBe('12 小时前')
    expect(formatSessionTime('2026-11-27 13:00', now)).toBe('23 小时前')
  })

  it('前一自然日显示昨天', () => {
    expect(formatSessionTime('2026-11-27 01:00', now)).toBe('昨天')
  })

  it('2~7 天显示前天或 N 天前', () => {
    expect(formatSessionTime('2026-11-26 01:00', now)).toBe('前天')
    expect(formatSessionTime('2026-11-24 10:00', now)).toBe('4 天前')
    expect(formatSessionTime('2026-11-21 10:00', now)).toBe('7 天前')
  })

  it('超 7 天同年显示 MM-DD，跨年显示 YYYY-MM-DD', () => {
    expect(formatSessionTime('2026-11-20 10:00', now)).toBe('11-20')
    expect(formatSessionTime('2026-01-05 10:00', now)).toBe('01-05')
    expect(formatSessionTime('2025-12-31 23:00', now)).toBe('2025-12-31')
  })

  it('跨年边界先判小时档，再判自然日与往年日期', () => {
    const newYear = new Date(2027, 0, 1, 8, 0, 0)
    expect(formatSessionTime('2026-12-31 23:30', newYear)).toBe('8 小时前')
    expect(formatSessionTime('2026-12-30 10:00', newYear)).toBe('前天')
    expect(formatSessionTime('2026-06-18 10:00', newYear)).toBe('2026-06-18')
  })

  it('默认基准时间采用服务端时钟偏移，不直接采信本机时间', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 28, 12, 0, 0))
    setServerClockOffset(3_600_000)
    expect(formatSessionTime('2026-11-28 12:55')).toBe('5 分钟前')
    expect(formatSessionTime('2026-11-28 12:59:40')).toBe('刚刚')
  })

  it('无法解析时原样返回，不伪造时间', () => {
    expect(formatSessionTime('', now)).toBe('')
    expect(formatSessionTime('not-a-date', now)).toBe('not-a-date')
  })
})
