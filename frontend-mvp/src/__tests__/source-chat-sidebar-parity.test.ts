import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import Sidebar from '@/components/chat/source-clone/SourceChatSidebar.vue'
import sidebarSource from '@/components/chat/source-clone/SourceChatSidebar.vue?raw'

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
    expect(entries.map(entry => entry.text())).toEqual(['对话任务', '任务文件', '专家广场'])

    await entries[0]!.trigger('click')
    await entries[1]!.trigger('click')
    await entries[2]!.trigger('click')
    await flushPromises()

    expect(wrapper.emitted('new-chat')).toHaveLength(1)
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

  it('orders 置顶 → 项目 → 最近, and keeps the task row single-line', async () => {
    const { wrapper } = await renderSidebar('daily-recent')
    const pinned = wrapper.get('[data-testid="pinned-group"]')
    const recent = wrapper.get('[data-testid="all-sessions-group"]')
    const projects = wrapper.get('[data-testid="project-group"]')

    expect(getComputedStyle(pinned.element).order).toBe('1')
    expect(getComputedStyle(projects.element).order).toBe('2')
    expect(getComputedStyle(recent.element).order).toBe('3')
    expect(recent.get('#daily-session-heading').text()).toContain('最近')
    expect(projects.get('.group-toggle').attributes('aria-label')).toBe('展开项目')
    expect(projects.get('.group-toggle').attributes('aria-expanded')).toBe('false')

    const activeRow = recent.get('[data-testid="session-daily-recent"]')
    expect(activeRow.classes()).toContain('source-chat-sidebar__session--active')
    // Vitest 默认不注入 scoped CSS，行高按源码样式契约校验。
    expect(sidebarSource).toMatch(/\.source-chat-sidebar__session\s*\{[^}]*height:\s*36px/s)
    expect(Array.from(activeRow.get('.source-chat-sidebar__session-copy').element.children).map(child => child.tagName)).toEqual(['STRONG', 'TIME'])
    expect(activeRow.find('.source-chat-sidebar__session-avatar').exists()).toBe(false)
    expect(activeRow.find('.source-chat-sidebar__session-meta').exists()).toBe(false)

    await activeRow.get('[aria-label="更多操作"]').trigger('click')
    const menu = activeRow.get('[data-testid="session-row-menu"]')
    expect(menu.text()).toContain('重命名')
    expect(menu.text()).toContain('置顶')
    expect(menu.text()).toContain('移动')
    expect(menu.text()).toContain('删除')
    // 本期不做批量、分享、归档、打开文件夹
    expect(menu.text()).not.toContain('分享')
    expect(menu.text()).not.toContain('归档')
    expect(menu.text()).not.toContain('批量')
    await menu.findAll('[role="menuitem"]').find(item => item.text() === '重命名')!.trigger('click')
    expect(wrapper.emitted('rename-session')?.[0]).toEqual(['daily-recent'])
  })

  it('任务「移动」是级联子菜单，列出项目并保留「新建项目」', async () => {
    const { wrapper } = await renderSidebar()
    const row = wrapper.get('[data-testid="session-daily-recent"]')

    await row.get('[aria-label="更多操作"]').trigger('click')
    expect(wrapper.find('[data-testid="session-move-submenu"]').exists()).toBe(false)

    // Teleport 被 stub 后菜单子树在每次重渲染时重建，因此每步都从 wrapper 重新取节点。
    await wrapper.get('[data-testid="session-move-entry"]').trigger('click')
    const submenu = wrapper.get('[data-testid="session-move-submenu"]')
    expect(submenu.get('[data-testid="move-create-project"]').text()).toContain('新建项目')
    // 未归属项目时不出现「最近」出口
    expect(submenu.find('[data-testid="move-recent"]').exists()).toBe(false)

    await wrapper.get('[data-testid="move-create-project"]').trigger('click')
    expect(wrapper.emitted('new-project')?.[0]).toEqual(['daily-recent'])
  })

  it('标题行提供新建项目与全部展开/收起', async () => {
    const { wrapper } = await renderSidebar()

    expect(wrapper.get('[data-testid="new-project-entry"]').attributes('aria-label')).toBe('新建项目')
    const expandAll = () => wrapper.get('[data-testid="project-expand-all"]')
    const toggles = () => wrapper.findAll('[data-testid="project-card-toggle"]')

    // 项目区默认收起，先展开才看得到项目行
    await wrapper.get('[data-testid="project-group"] .group-toggle').trigger('click')
    await flushPromises()
    expect(expandAll().attributes('aria-label')).toBe('全部展开')
    expect(toggles().length).toBeGreaterThan(0)
    expect(toggles().every(toggle => toggle.attributes('aria-expanded') === 'false')).toBe(true)

    await expandAll().trigger('click')
    await flushPromises()
    expect(expandAll().attributes('aria-label')).toBe('全部收起')
    expect(toggles().every(toggle => toggle.attributes('aria-expanded') === 'true')).toBe(true)

    await expandAll().trigger('click')
    await flushPromises()
    expect(expandAll().attributes('aria-label')).toBe('全部展开')
    expect(toggles().every(toggle => toggle.attributes('aria-expanded') === 'false')).toBe(true)

    await wrapper.get('[data-testid="new-project-entry"]').trigger('click')
    // 标题行新建不带待移入任务
    expect(wrapper.emitted('new-project')?.[0]).toEqual([''])
  })
})
