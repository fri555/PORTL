import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ContentCenterDemoPage from '../ContentCenterDemoPage.vue'

const storageKey = 'tianma-content-center-demo-v1:smart-create'

function mountPage(props: Record<string, unknown> = {}) {
  return mount(ContentCenterDemoPage, {
    props: {
      moduleKey: 'smart-create',
      ...props,
    },
  })
}

describe('ContentCenterDemoPage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('默认显示智能画布及演示记录', () => {
    const wrapper = mountPage()

    expect(wrapper.get('.content-demo').attributes('data-module')).toBe('smart-create')
    expect(wrapper.get('[data-testid="content-demo-title"]').text()).toBe('智能画布')
    expect(wrapper.findAll('tbody tr')).toHaveLength(6)
    expect(wrapper.get('[data-testid="content-demo-row-smart-create-demo-1"]').text())
      .toContain('双11羽绒服创意看板')
  })

  it('搜索无匹配时显示空结果，并可清空筛选', async () => {
    const wrapper = mountPage()
    const search = wrapper.get('[data-testid="content-demo-search"]')

    await search.setValue('不存在的演示记录')
    expect(wrapper.get('[data-testid="content-demo-no-results"]').text()).toContain('未找到匹配数据')

    await wrapper.get('[data-testid="content-demo-no-results"] button').trigger('click')
    expect(wrapper.find('[data-testid="content-demo-no-results"]').exists()).toBe(false)
    expect((search.element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('tbody tr')).toHaveLength(6)
  })

  it('initialState=empty 时显示空态', () => {
    const wrapper = mountPage({ initialState: 'empty' })

    expect(wrapper.get('[data-testid="content-demo-empty"]').text()).toContain('暂无智能画布数据')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('initialState=error 时显示错误态，重新加载后使用假定时器恢复数据', async () => {
    vi.useFakeTimers()
    const wrapper = mountPage({ initialState: 'error' })

    expect(wrapper.get('[data-testid="content-demo-error"]').text()).toContain('数据加载失败')
    await wrapper.get('[data-testid="content-demo-error"] button').trigger('click')
    expect(wrapper.find('[data-testid="content-demo-loading"]').exists()).toBe(true)

    await vi.advanceTimersByTimeAsync(450)
    await nextTick()

    expect(wrapper.find('[data-testid="content-demo-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-demo-loading"]').exists()).toBe(false)
    expect(wrapper.findAll('tbody tr')).toHaveLength(6)
  })

  it('点击第一行打开详情抽屉，点击遮罩关闭', async () => {
    const wrapper = mountPage()

    await wrapper.get('[data-testid="content-demo-row-smart-create-demo-1"]').trigger('click')
    expect(wrapper.get('[role="dialog"][aria-label="演示数据详情"]').text())
      .toContain('双11羽绒服创意看板')

    await wrapper.get('.content-demo__drawer-mask').trigger('click')
    expect(wrapper.find('[role="dialog"][aria-label="演示数据详情"]').exists()).toBe(false)
  })

  it('异常记录可发起本地重试并恢复为已完成', async () => {
    vi.useFakeTimers()
    const wrapper = mountPage()

    await wrapper.get('[data-testid="content-demo-row-smart-create-demo-5"]').trigger('click')
    await wrapper.get('.content-demo__drawer footer button:last-child').trigger('click')
    expect(wrapper.get('.content-demo__notice').text()).toContain('本地演示重试')

    await vi.advanceTimersByTimeAsync(800)
    await nextTick()

    expect(wrapper.get('[data-testid="content-demo-row-smart-create-demo-5"]').text()).toContain('已完成')
    expect(wrapper.get('.content-demo__notice').text()).toContain('重试成功')
  })

  it('新建时校验必填名称，创建后显示新记录并持久化到 localStorage', async () => {
    const wrapper = mountPage()

    await wrapper.get('[data-testid="content-demo-create"]').trigger('click')
    await wrapper.get('[data-testid="content-demo-create-name"]').setValue('   ')
    await wrapper.get('.content-demo__modal form').trigger('submit')
    expect(wrapper.get('.content-demo__form-error').text()).toBe('请输入名称')
    expect(localStorage.getItem(storageKey)).toBeNull()

    await wrapper.get('[data-testid="content-demo-create-name"]').setValue('测试画布')
    await wrapper.get('input[placeholder="请输入分类，默认未分类"]').setValue('测试分类')
    await wrapper.get('textarea').setValue('测试描述')
    await wrapper.get('.content-demo__modal form').trigger('submit')

    expect(wrapper.find('[role="dialog"][aria-label="新建演示数据"]').exists()).toBe(false)
    expect(wrapper.get('.content-demo__notice').text()).toContain('已创建“测试画布”，状态为待处理')
    expect(wrapper.get('tbody tr').text()).toContain('测试画布')

    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({
      name: '测试画布',
      category: '测试分类',
      description: '测试描述',
      status: '待处理',
      tags: ['本地新建'],
    })

    wrapper.unmount()
    const restored = mountPage()
    expect(restored.get('.content-demo__count').text()).toBe('共 7 条')
    await restored.get('button[aria-label="下一页"]').trigger('click')
    expect(restored.get('tbody tr').text()).toContain('测试画布')
  })
})
