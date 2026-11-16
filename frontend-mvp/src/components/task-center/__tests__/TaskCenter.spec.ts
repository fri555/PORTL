import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import AppHeader from '@/components/common/AppHeader.vue'
import TaskCenter from '../TaskCenterFloat.vue'
import { useAppStore } from '@/stores/app'
import { useTaskCenterStore, type GlobalTask } from '@/stores/taskCenter'
import { readPrototypeChatValue } from '@/utils/prototypeChatStore'

const wrappers: ReturnType<typeof mount>[] = []
const sessionTask: GlobalTask = {
  id: 'session-task:review', name: '核对经营报告', type: '智能体会话任务',
  sourceModule: '首页对话', sourceLabel: '首页对话 · 智能体执行',
  sourcePath: '/chat/review', sourceAvailable: true, status: 'success',
  createdAt: '2026-11-13 10:00', updatedAt: '2026-11-13 10:00',
}

beforeEach(() => {
  useTaskCenterStore().tasks = [{ ...sessionTask }]
  useTaskCenterStore().open = false
  useTaskCenterStore().resetFilter()
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  useTaskCenterStore().open = false
})

async function render() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().login({ id: 'u_001', displayName: '朝暮', role: 'admin', department: '天马集团', avatarUrl: '' })
  const router = createRouter({ history: createMemoryHistory(), routes: [
    '/chat', '/chat/review', '/video-gen/capability-square', '/automation',
    '/portals', '/dashboards', '/knowledge', '/settings/agents',
  ].map(path => ({ path, component: { template: '<div />' } })) })
  await router.push('/chat')
  const wrapper = mount({ components: { AppHeader, TaskCenter }, template: '<AppHeader /><TaskCenter />' }, {
    global: { plugins: [pinia, router] }, attachTo: document.body,
  })
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

describe('任务中心与顶部入口', () => {
  it('从顶部入口打开抽屉，Esc 关闭后将焦点还给入口', async () => {
    const { wrapper } = await render()
    const trigger = wrapper.getComponent(AppHeader).get('button[aria-label="打开全局任务中心"]')
    ;(trigger.element as HTMLButtonElement).focus()
    await trigger.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="dialog"]').isVisible()).toBe(true)
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })

  it('没有产物的成功会话只提供回源和删除，并能从任务名称回到会话', async () => {
    const { wrapper, router } = await render()
    useTaskCenterStore().open = true
    await flushPromises()
    const card = wrapper.get('.task-card')
    expect(card.find('.task-card__artifact').exists()).toBe(false)
    expect(card.findAll('button').map(button => button.text())).not.toContain('取文件')
    await card.get('h3 button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/chat/review')
    expect(useTaskCenterStore().open).toBe(false)
  })

  it('执行中的会话在二次确认后真实终止并删除任务记录', async () => {
    const store = useTaskCenterStore()
    store.tasks[0].status = 'running'
    const { wrapper } = await render()
    store.open = true
    await flushPromises()
    await wrapper.get('.task-card__delete').trigger('click')
    expect(wrapper.get('[role="alertdialog"]').text()).toContain('同时终止后台执行')
    await wrapper.get('[role="alertdialog"] .danger').trigger('click')
    expect(store.tasks[0].status).toBe('terminated')
    expect(store.tasks[0].deleted).toBe(true)
    expect(readPrototypeChatValue<Record<string, unknown>>('plan:review')?.status).toBe('cancelled')
    expect(readPrototypeChatValue<Record<string, unknown>>('plan:review')?.terminatedByTaskCenter).toBe(true)
    expect(wrapper.find('.task-card').exists()).toBe(false)
  })

  it('过期文件隐藏下载，清空自定义日期恢复全部时间', async () => {
    const store = useTaskCenterStore()
    store.tasks[0] = { ...sessionTask, type: '商品作业系统文件下载', artifactName: '报告.xlsx', artifactExpiresAt: '2026-01-01T00:00:00Z' }
    const { wrapper } = await render()
    store.open = true
    await flushPromises()
    expect(wrapper.get('.task-card').text()).toContain('产物已过期')
    expect(wrapper.get('.task-card').findAll('button').map(button => button.text())).not.toContain('取文件')
    await wrapper.get('[aria-label="创建时间筛选"]').setValue('custom')
    await wrapper.get('[aria-label="开始日期"]').setValue('2026-11-13')
    await wrapper.get('[aria-label="结束日期"]').setValue('2026-11-13')
    await wrapper.get('[title="清空日期"]').trigger('click')
    expect(store.filter.period).toBe('all')
    expect(wrapper.find('[data-testid="task-custom-range"]').exists()).toBe(false)
  })
})
