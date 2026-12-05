import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import Sidebar from '../SourceChatSidebar.vue'
import { useProjectsStore } from '@/stores/projects'
import { markSessionRunning } from '@/utils/sessionRuntime'

const wrappers: VueWrapper[] = []

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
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
        { id: 'daily-running', title: '执行中的未分组会话', timestamp: '2026-11-28 11:50', mode: 'daily' },
        { id: 'project-session-running', title: '执行中的项目内会话', timestamp: '2026-11-28 10:00', mode: 'daily' },
        { id: 'project-session-idle', title: '空闲的项目内会话', timestamp: '2026-11-27 10:00', mode: 'daily' },
      ],
      expertSessions: [],
      querySessions: [],
    },
    global: { plugins: [router], stubs: { Teleport: true } },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

async function openProjectFolder(wrapper: VueWrapper) {
  useProjectsStore().projects = [{
    id: 'project-demo',
    name: '演示项目',
    sessionIds: ['project-session-running', 'project-session-idle'],
    createdAt: '2026-11-20 09:00',
    updatedAt: '2026-11-21 09:00',
  }]
  await wrapper.get('[data-testid="project-group"] [aria-label="展开项目"]').trigger('click')
  await flushPromises()
  await wrapper.get('[data-testid="project-card-toggle"]').trigger('click')
  await flushPromises()
}

describe('条目状态与时间同排展示（C-20 裁决）', () => {
  it('项目内会话执行中时，标题后带状态点且右列仍显示相对时间', async () => {
    markSessionRunning('project-session-running', Date.now(), { durationMs: 60_000 })
    const wrapper = await renderSidebar()
    await openProjectFolder(wrapper)

    const running = wrapper.get('[data-testid="project-session-project-session-running"]')
    expect(running.find('.project-card__status').exists()).toBe(true)
    expect(running.get('time').text()).toBe('2 小时前')

    const idle = wrapper.get('[data-testid="project-session-project-session-idle"]')
    expect(idle.find('.project-card__status').exists()).toBe(false)
    expect(idle.get('time').text()).toBe('昨天')
  })

  it('置顶与最近会话同口径：状态点跟在标题后，时间不被替代', async () => {
    markSessionRunning('daily-running', Date.now(), { durationMs: 60_000 })
    const wrapper = await renderSidebar()
    const row = wrapper.get('[data-testid="session-daily-running"]')

    expect(row.find('.source-chat-sidebar__running').exists()).toBe(true)
    expect(row.get('time').text()).toBe('10 分钟前')
    expect(Array.from(row.get('.source-chat-sidebar__session-copy').element.children).map(child => child.tagName)).toEqual(['STRONG', 'TIME'])
  })
})
