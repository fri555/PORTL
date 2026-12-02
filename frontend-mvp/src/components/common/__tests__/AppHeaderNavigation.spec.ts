import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import AppHeader from '@/components/common/AppHeader.vue'
import { useAppStore } from '@/stores/app'
import type { MockUser } from '@/types/user'

const routes = [
  '/chat', '/video-gen/capability-square', '/automation', '/portals', '/dashboards', '/knowledge', '/settings/usage', '/settings/agents',
].map(path => ({ path, component: { template: '<div />' } }))

const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()))

async function mountHeader(path: string, user: MockUser) {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().login(user)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(AppHeader, { global: { plugins: [pinia, router] }, attachTo: document.body })
  wrappers.push(wrapper)
  await flushPromises()
  return wrapper
}

function navigationLabels(wrapper: ReturnType<typeof mount>) {
  return wrapper.get('nav[aria-label="主导航"]').findAll('.nav-label').map(label => label.text().trim())
}

describe('AppHeader production navigation', () => {
  const systemAdmin: MockUser = { id: 'u_001', displayName: '朝暮', department: '天马集团', role: 'admin', avatarUrl: '' }
  const quotaAdmin: MockUser = { id: 'manager-zhang', displayName: '张婷', department: '数字技术中心', role: 'editor', avatarUrl: '' }

  it('keeps one navigation structure and production labels across modules', async () => {
    const expected = ['天马智擎', '内容中心', '自动化', '工作台', '数据中心', '知识中心', '设置']
    expect(navigationLabels(await mountHeader('/chat', systemAdmin))).toEqual(expected)
    expect(navigationLabels(await mountHeader('/video-gen/capability-square', systemAdmin))).toEqual(expected)
    expect(navigationLabels(await mountHeader('/settings/usage', systemAdmin))).toEqual(expected)
  })

  it('shows settings to a configured quota administrator even without the system-admin role', async () => {
    expect(navigationLabels(await mountHeader('/chat', quotaAdmin))).toContain('设置')
  })

  it('renders the current workbench identity and utility hierarchy without dropping local controls', async () => {
    const wrapper = await mountHeader('/chat', systemAdmin)

    const brand = wrapper.get('[data-testid="header-brand-anchor"]')
    expect(brand.attributes('aria-label')).toBe('天马工作台首页')
    expect(brand.get('img').attributes('alt')).toBe('天马工作台')
    expect(wrapper.get('nav[aria-label="主导航"] img[alt="AI Agent"]').attributes('src')).toContain('header-ai-agent.svg')

    expect(wrapper.get('button[aria-label="新建任务"]').text()).toContain('新建任务')
    expect(wrapper.get('button[aria-label="搜索会话"]').text()).toContain('搜索会话')
    expect(wrapper.find('button[aria-label="展开或收起侧边栏"]').exists()).toBe(true)
    expect(wrapper.get('a[aria-label="帮助手册"]').attributes('target')).toBe('_blank')
    expect(wrapper.get('a[aria-label="我要吐槽"]').attributes('target')).toBe('_blank')

    expect(wrapper.find('button[aria-label="打开全局任务中心"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="header-user-anchor"]').exists()).toBe(true)
  })

  it('dispatches the stable chat action payloads from the production utility controls', async () => {
    const details: string[] = []
    const listener = (event: Event) => details.push((event as CustomEvent<string>).detail)
    window.addEventListener('tianma:chat-action', listener)

    const wrapper = await mountHeader('/chat', systemAdmin)
    await wrapper.get('button[aria-label="新建任务"]').trigger('click')
    await wrapper.get('button[aria-label="搜索会话"]').trigger('click')
    await wrapper.get('button[aria-label="展开或收起侧边栏"]').trigger('click')

    window.removeEventListener('tianma:chat-action', listener)
    expect(details).toEqual(['new', 'search', 'toggle-sidebar'])
  })

  it('keeps module-specific sidebar event contracts', async () => {
    let videoSidebarEvents = 0
    let genericSidebarEvents = 0
    const onVideoSidebar = () => { videoSidebarEvents += 1 }
    const onGenericSidebar = () => { genericSidebarEvents += 1 }
    window.addEventListener('tianma:video-sidebar', onVideoSidebar)
    window.addEventListener('tianma:toggle-sidebar', onGenericSidebar)

    const videoHeader = await mountHeader('/video-gen/capability-square', systemAdmin)
    await videoHeader.get('button[aria-label="展开或收起侧边栏"]').trigger('click')
    const knowledgeHeader = await mountHeader('/knowledge', systemAdmin)
    await knowledgeHeader.get('button[aria-label="展开或收起侧边栏"]').trigger('click')

    window.removeEventListener('tianma:video-sidebar', onVideoSidebar)
    window.removeEventListener('tianma:toggle-sidebar', onGenericSidebar)
    expect(videoSidebarEvents).toBe(1)
    expect(genericSidebarEvents).toBe(1)
  })
})
