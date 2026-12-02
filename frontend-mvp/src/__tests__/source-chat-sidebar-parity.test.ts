import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import Sidebar from '@/components/chat/source-clone/SourceChatSidebar.vue'
import { useTaskCenterStore } from '@/stores/taskCenter'

const wrappers: VueWrapper[] = []

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
})

async function renderSidebar(activeSessionId = '') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/agent-square', component: { template: '<div>专家广场</div>' } },
    ],
  })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(Sidebar, {
    props: {
      activeSessionId,
      dailySessions: [
        { id: 'daily-auth', title: '获取下我钉钉上相关信息', timestamp: '2026-11-28 10:41', mode: 'daily' },
        { id: 'daily-recent', title: '帮我整理一下会议纪要', timestamp: '2026-11-28 11:09', mode: 'daily' },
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
  return { wrapper, router }
}

describe('production-aligned source chat sidebar', () => {
  it('exposes the production resource navigation while retaining local actions', async () => {
    const { wrapper, router } = await renderSidebar()
    const navigation = wrapper.get('[data-testid="sidebar-primary-nav"]')
    expect(navigation.attributes('aria-label')).toBe('会话资源')

    const entries = navigation.findAll('button')
    expect(entries.map(entry => entry.text())).toEqual(['对话', '任务', '任务文件', '专家广场'])

    await entries[0]!.trigger('click')
    await entries[1]!.trigger('click')
    await entries[2]!.trigger('click')
    await entries[3]!.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('new-chat')).toHaveLength(1)
    expect(useTaskCenterStore().open).toBe(true)
    expect(wrapper.emitted('open-files')).toHaveLength(1)
    expect(router.currentRoute.value.path).toBe('/agent-square')
  })

  it('emits collapse and expand from the same header control', async () => {
    const { wrapper } = await renderSidebar()

    await wrapper.get('[aria-label="折叠侧边栏"]').trigger('click')
    expect(wrapper.emitted('collapse')).toHaveLength(1)

    await wrapper.setProps({ collapsed: true })
    await wrapper.get('[aria-label="展开侧边栏"]').trigger('click')
    expect(wrapper.emitted('expand')).toHaveLength(1)
  })

  it('prioritizes pinned and recent sessions, while projects and contextual actions remain reachable', async () => {
    const { wrapper } = await renderSidebar('daily-recent')
    const pinned = wrapper.get('[data-testid="pinned-group"]')
    const recent = wrapper.get('[data-testid="all-sessions-group"]')
    const projects = wrapper.get('[data-testid="project-group"]')

    expect(getComputedStyle(pinned.element).order).toBe('1')
    expect(getComputedStyle(recent.element).order).toBe('2')
    expect(getComputedStyle(projects.element).order).toBe('3')
    expect(recent.get('#daily-session-heading').text()).toContain('最近会话')
    expect(projects.get('[aria-label="展开项目"]').attributes('aria-expanded')).toBe('false')

    const activeRow = recent.get('[data-testid="session-daily-recent"]')
    expect(activeRow.classes()).toContain('source-chat-sidebar__session--active')
    expect(getComputedStyle(activeRow.element).height).toBe('52px')

    await activeRow.get('[aria-label="更多操作"]').trigger('click')
    const menu = activeRow.get('[role="menu"]')
    expect(menu.text()).toContain('移入项目')
    expect(menu.text()).toContain('重命名')
    expect(menu.text()).toContain('删除')
    await menu.findAll('[role="menuitem"]').find(item => item.text() === '重命名')!.trigger('click')
    expect(wrapper.emitted('rename-session')?.[0]).toEqual(['daily-recent'])
  })
})
