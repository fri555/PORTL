import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readPrototypeChatValue, writePrototypeChatValue } from '../prototypeChatStore'
import { markSessionBackground, markSessionForeground } from '../sessionRuntime'

describe('background session queue runtime', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    vi.setSystemTime(new Date('2026-11-15T12:00:00+08:00'))
  })

  it('starts the next queued message after the background task completes', () => {
    writePrototypeChatValue('plan:queued-session', {
      status: 'running',
      startedAt: Date.now(),
      attempt: 1,
      followUps: [],
      queuedMessages: [
        { id: 1, text: '第一条排队消息', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:00', templateLabel: '普通模板', deliveryStatus: 'queued' },
        { id: 2, text: '第二条排队消息', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:01', templateLabel: '普通模板', deliveryStatus: 'queued' },
      ],
    })
    markSessionBackground('queued-session', Date.now(), 1800)

    vi.advanceTimersByTime(1800)

    const snapshot = readPrototypeChatValue<Record<string, any>>('plan:queued-session')!
    expect(snapshot.status).toBe('running')
    expect(snapshot.followUps[0].text).toBe('第一条排队消息')
    expect(snapshot.queuedMessages).toHaveLength(2)
    expect(snapshot.queuedMessages[0].deliveryStatus).toBe('started')
    expect(snapshot.queuedMessages[1].deliveryStatus).toBe('queued')

    vi.advanceTimersByTime(1800)
    vi.advanceTimersByTime(1000)
    const next = readPrototypeChatValue<Record<string, any>>('plan:queued-session')!
    expect(next.status).toBe('running')
    expect(next.followUps[1].text).toBe('第二条排队消息')
    expect(next.queuedMessages.find((item: { id: number }) => item.id === 2).deliveryStatus).toBe('started')

    vi.advanceTimersByTime(1800)
    vi.advanceTimersByTime(1000)
    const completed = readPrototypeChatValue<Record<string, any>>('plan:queued-session')!
    expect(completed.status).toBe('done')
    expect(completed.queuedMessages).toHaveLength(0)
  })

  it('stops advancing a background queue after the session is terminated', () => {
    writePrototypeChatValue('plan:terminated-session', {
      status: 'running',
      startedAt: Date.now(),
      attempt: 1,
      followUps: [],
      queuedMessages: [
        { id: 1, text: '不应继续执行', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:00', templateLabel: '普通模板', deliveryStatus: 'started' },
        { id: 2, text: '也不应继续执行', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:01', templateLabel: '普通模板', deliveryStatus: 'queued' },
      ],
    })
    markSessionBackground('terminated-session', Date.now(), 1800)
    writePrototypeChatValue('plan:terminated-session', {
      status: 'cancelled',
      startedAt: Date.now(),
      attempt: 1,
      followUps: [],
      queuedMessages: [
        { id: 1, text: '不应继续执行', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:00', templateLabel: '普通模板', deliveryStatus: 'unprocessed' },
        { id: 2, text: '也不应继续执行', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:01', templateLabel: '普通模板', deliveryStatus: 'unprocessed' },
      ],
    })

    vi.advanceTimersByTime(3600)

    const snapshot = readPrototypeChatValue<Record<string, any>>('plan:terminated-session')!
    expect(snapshot.status).toBe('cancelled')
    expect(snapshot.followUps).toHaveLength(0)
    expect(snapshot.queuedMessages.every((item: { deliveryStatus: string }) => item.deliveryStatus === 'unprocessed')).toBe(true)
  })

  it('can hand a running session back to the foreground without restarting its timer', () => {
    writePrototypeChatValue('plan:foreground-session', {
      status: 'running',
      startedAt: Date.now(),
      attempt: 1,
      followUps: [],
      queuedMessages: [
        { id: 1, text: '后台任务', expert: '数据分析师', expertId: 'biz-01', usesExpert: true, time: '2026-11-15 12:00', templateLabel: '普通模板', deliveryStatus: 'started' },
      ],
    })
    markSessionBackground('foreground-session', Date.now(), 1800)
    vi.advanceTimersByTime(900)

    markSessionForeground('foreground-session', Date.now(), 1800)
    vi.advanceTimersByTime(1000)

    const snapshot = readPrototypeChatValue<Record<string, any>>('plan:foreground-session')!
    expect(snapshot.status).toBe('running')
    expect(snapshot.queuedMessages).toHaveLength(1)
  })
})
