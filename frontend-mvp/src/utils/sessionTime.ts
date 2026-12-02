import { parseTimestamp } from './dateRange'

/**
 * 服务器时钟偏移（服务器时间 − 本机时间）。真实链路在拿到服务端时间后写入，
 * 列表时间文案一律以 serverNow() 为基准，不直接采信本机时间。
 */
let serverClockOffsetMs = 0

export function setServerClockOffset(offsetMs: number): void {
  serverClockOffsetMs = Number.isFinite(offsetMs) ? offsetMs : 0
}

export function serverNow(): Date {
  return new Date(Date.now() + serverClockOffsetMs)
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * 历史任务相对时间文案，逐字对齐《20261125-【PRD】天马工作台基座V1.7.0》M2 的展示档位：
 * <60 秒「刚刚」；<1 小时「N 分钟前」；<24 小时「N 小时前」；前一自然日「昨天」；
 * 2~7 天「前天」/「N 天前」；超 7 天同年「MM-DD」；跨年「YYYY-MM-DD」。
 * 时间值跟随当前排序字段（更新时间或创建时间），由调用方传入。
 */
export function formatSessionTime(value: string, now: Date = serverNow()): string {
  const ts = parseTimestamp(value)
  if (Number.isNaN(ts)) return value
  const diff = now.getTime() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  const date = new Date(ts)
  const startOfDay = (target: Date) => new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime()
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (dayDiff === 1) return '昨天'
  if (dayDiff === 2) return '前天'
  if (dayDiff >= 3 && dayDiff <= 7) return `${dayDiff} 天前`
  if (date.getFullYear() === now.getFullYear()) return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}
