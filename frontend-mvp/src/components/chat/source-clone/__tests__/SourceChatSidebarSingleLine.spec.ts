import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import Sidebar from '../SourceChatSidebar.vue'

const wrappers: VueWrapper[] = []

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 28, 12, 0, 0))
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.useRealTimers()
})

async function renderSidebar() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }],
  })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(Sidebar, {
    props: {
      dailySessions: [
        { id: 'daily-today', title: '今天这条会话的标题比较长需要省略', timestamp: '2026-11-28 09:05', mode: 'daily' },
        { id: 'daily-yesterday', title: '昨天会话', timestamp: '2026-11-27 01:00', mode: 'daily' },
        { id: 'daily-earlier', title: '更早会话', timestamp: '2026-11-20 10:00', mode: 'daily' },
        { id: 'daily-past-year', title: '去年会话', timestamp: '2025-12-31 23:00', mode: 'daily' },
        { id: 'daily-sorted', title: '按创建时间排序的会话', timestamp: '2026-11-28 11:50', createdAt: '2026-11-20 10:00', mode: 'daily' },
        { id: 'daily-polling', title: '轮询刷新会话', timestamp: '2026-11-28 11:59:30', mode: 'daily' },
      ],
      expertSessions: [],
      querySessions: [],
    },
    global: {
      plugins: [router],
      stubs: { Teleport: true },
    },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

function timeTextOf(wrapper: VueWrapper, sessionId: string) {
  return wrapper.get(`[data-testid="session-${sessionId}"] time`).text()
}

describe('会话侧栏历史任务单行展示', () => {
  it('每条会话只展示任务名称与右侧时间，两者同处一行', async () => {
    const wrapper = await renderSidebar()
    const row = wrapper.get('[data-testid="session-daily-today"]')
    const copy = row.get('.source-chat-sidebar__session-copy')

    expect(Array.from(copy.element.children).map(child => child.tagName)).toEqual(['STRONG', 'TIME'])
    expect(getComputedStyle(copy.element).flexDirection).toBe('row')
    expect(copy.findAll('time')).toHaveLength(1)
    expect(copy.get('strong').text()).toContain('今天这条会话的标题比较长需要省略')
    expect(copy.get('strong').text()).not.toContain('日常')
    expect(row.find('.source-chat-sidebar__expert-avatar').exists()).toBe(false)
  })

  it('时间文案按基座 PRD 档位展示，并保留模式标签', async () => {
    const wrapper = await renderSidebar()
    expect(timeTextOf(wrapper, 'daily-today')).toBe('2 小时前')
    expect(timeTextOf(wrapper, 'daily-yesterday')).toBe('昨天')
    expect(timeTextOf(wrapper, 'daily-earlier')).toBe('11-20')
    expect(timeTextOf(wrapper, 'daily-past-year')).toBe('2025-12-31')
  })

  it('时间文案跟随当前排序字段：按创建时间排序时取 createdAt', async () => {
    localStorage.setItem('tianma.prototype.chat.v1:prototype-anonymous:session-sort-mode', JSON.stringify('createdAt'))
    const wrapper = await renderSidebar()
    expect(timeTextOf(wrapper, 'daily-sorted')).toBe('11-20')
    expect(wrapper.get('[data-testid="session-daily-sorted"] time').attributes('title')).toBe('2026-11-20 10:00')
  })

  it('切换排序方式后时间文案立即改用新排序字段', async () => {
    const wrapper = await renderSidebar()
    expect(timeTextOf(wrapper, 'daily-sorted')).toBe('10 分钟前')

    await wrapper.get('[aria-label="筛选会话"]').trigger('click')
    await wrapper.get('[data-testid="filter-sort-trigger"]').trigger('click')
    await wrapper.get('[data-testid="filter-sort-option-createdAt"]').trigger('click')
    await flushPromises()

    expect(timeTextOf(wrapper, 'daily-sorted')).toBe('11-20')
    expect(wrapper.get('[data-testid="session-daily-sorted"] time').attributes('title')).toBe('2026-11-20 10:00')
  })

  it('每 60 秒按服务端时间重算一次相对时间', async () => {
    const wrapper = await renderSidebar()
    expect(timeTextOf(wrapper, 'daily-polling')).toBe('刚刚')
    vi.advanceTimersByTime(60_000)
    await flushPromises()
    expect(timeTextOf(wrapper, 'daily-polling')).toBe('1 分钟前')
  })

  it('time 元素携带完整时间戳作为悬停提示，文案不丢失原值', async () => {
    const wrapper = await renderSidebar()
    const time = wrapper.get('[data-testid="session-daily-earlier"] time')
    expect(time.attributes('title')).toBe('2026-11-20 10:00')
    expect(time.attributes('datetime')).toBe('2026-11-20 10:00')
  })
})
