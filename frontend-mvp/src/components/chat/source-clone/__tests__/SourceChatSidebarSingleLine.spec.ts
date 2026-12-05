import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import Sidebar from '../SourceChatSidebar.vue'
import sidebarSource from '../SourceChatSidebar.vue?raw'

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

describe('会话侧栏本期单行展示', () => {
  it('每条会话保持标题与时间的单行布局，不再恢复头像和模式双行', async () => {
    const wrapper = await renderSidebar()
    const row = wrapper.get('[data-testid="session-daily-today"]')
    const copy = row.get('.source-chat-sidebar__session-copy')

    expect(Array.from(copy.element.children).map(child => child.tagName)).toEqual(['STRONG', 'TIME'])
    // Vitest 默认不注入 scoped CSS；直接校验组件样式契约，避免 jsdom 样式缺失造成假失败。
    expect(sidebarSource).toMatch(/\.source-chat-sidebar__session-copy\s*\{[^}]*flex-direction:\s*row/s)
    expect(copy.findAll('time')).toHaveLength(1)
    expect(copy.get('strong').text()).toContain('今天这条会话的标题比较长需要省略')
    expect(row.find('.source-chat-sidebar__session-avatar').exists()).toBe(false)
    expect(row.find('.source-chat-sidebar__session-meta').exists()).toBe(false)
    // 行高对齐 Figma「对话列表标题状态」36px；Vitest 不注入 scoped CSS，按源码样式契约校验。
    expect(sidebarSource).toMatch(/\.source-chat-sidebar__session\s*\{[^}]*height:\s*36px/s)
  })

  it('时间文案按基座 PRD 档位展示', async () => {
    const wrapper = await renderSidebar()
    await wrapper.get('.group-pagination button').trigger('click')
    expect(timeTextOf(wrapper, 'daily-today')).toBe('2 小时前')
    expect(timeTextOf(wrapper, 'daily-yesterday')).toBe('昨天')
    expect(timeTextOf(wrapper, 'daily-earlier')).toBe('11-20')
    expect(timeTextOf(wrapper, 'daily-past-year')).toBe('2025-12-31')
  })

  it('每个分组默认展示 5 条，点「查看更多」补齐后可收起', async () => {
    const wrapper = await renderSidebar()
    const group = wrapper.get('[data-testid="all-sessions-group"]')
    expect(group.findAll('.source-chat-sidebar__session')).toHaveLength(5)
    expect(group.get('.group-pagination button').text()).toBe('查看更多（1）')

    await group.get('.group-pagination button').trigger('click')
    expect(group.findAll('.source-chat-sidebar__session')).toHaveLength(6)
    expect(group.get('.group-pagination button').text()).toBe('收起')

    await group.get('.group-pagination button').trigger('click')
    expect(group.findAll('.source-chat-sidebar__session')).toHaveLength(5)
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

    await wrapper.get('[data-testid="session-filter-trigger-recent"]').trigger('click')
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
