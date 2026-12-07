import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ArtifactPanel from '../ArtifactPanel.vue'
import { useProjectsStore, type ArtifactFile } from '@/stores/projects'

const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()))

describe('产物栏文件标签', () => {
  it('文件被撤回后保留标签，停止显示旧内容与下载入口', async () => {
    const store = useProjectsStore()
    const file: ArtifactFile = { id: 'review-file', name: '经营报告.html', kind: 'HTML', size: '1 KB', scope: 'session', sessionId: 'review', createdAt: '2026-11-13', available: true, preview: '<p>仅可见于授权期间</p>' }
    store.files = [file]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'review' } })
    wrappers.push(wrapper)
    await wrapper.get('.artifact-row').trigger('click')
    expect(wrapper.get('iframe').attributes('srcdoc')).toContain('仅可见于授权期间')
    store.files = []
    await flushPromises()
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.get('.artifact-panel__tabs').text()).toContain('经营报告.html')
    expect(wrapper.get('.artifact-preview__missing').text()).toContain('暂不可预览')
    expect(wrapper.get('.artifact-preview__missing').text()).toContain('打开文件列表')
    expect(wrapper.get('.artifact-preview__missing').text()).not.toContain('重新加载')
    expect(wrapper.get('[title="下载文件"]').attributes('disabled')).toBeDefined()
  })

  it('打开文件后列表标签保留，切回列表标签即回到文件列表', async () => {
    const store = useProjectsStore()
    const file: ArtifactFile = { id: 'report-file', name: '经营复盘.pdf', kind: 'PDF', size: '8 KB', scope: 'session', sessionId: 'report', createdAt: '2026-11-15', available: true, preview: '经营复盘摘要' }
    store.files = [file]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'report' } })
    wrappers.push(wrapper)
    expect(wrapper.get('[data-testid="artifact-list-tab"]').text()).toContain('新标签页')
    await wrapper.get('.artifact-row').trigger('click')
    expect(wrapper.get('.artifact-panel__tabs').text()).toContain('经营复盘.pdf')
    await wrapper.get('[data-testid="artifact-list-tab"]').trigger('click')
    expect(wrapper.find('.artifact-panel__preview').exists()).toBe(false)
  })

  it('预览态可全屏与退出全屏，Esc 同样退出', async () => {
    const store = useProjectsStore()
    store.files = [{ id: 'fs-file', name: '日报.html', kind: 'HTML', size: '2 KB', scope: 'session', sessionId: 'fs', createdAt: '2026-12-03', available: true, preview: '<p>日报</p>' }]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'fs' }, attachTo: document.body })
    wrappers.push(wrapper)
    await wrapper.get('.artifact-row').trigger('click')
    expect(wrapper.find('.artifact-panel__tabs [data-testid="artifact-fullscreen"]').exists()).toBe(true)
    expect(wrapper.find('.artifact-panel__head [data-testid="artifact-fullscreen"]').exists()).toBe(false)
    await wrapper.get('[data-testid="artifact-fullscreen"]').trigger('click')
    expect(wrapper.get('.artifact-panel').classes()).toContain('is-fullscreen')
    expect(wrapper.get('[data-testid="artifact-fullscreen"]').attributes('aria-label')).toBe('退出全屏')
    expect(wrapper.find('[data-testid="artifact-collapse"]').exists()).toBe(false)
    expect(wrapper.emitted('fullscreen-change')?.[0]).toEqual([true])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()
    expect(wrapper.get('.artifact-panel').classes()).not.toContain('is-fullscreen')
    expect(wrapper.find('[data-testid="artifact-collapse"]').exists()).toBe(true)
    expect(wrapper.emitted('fullscreen-change')?.at(-1)).toEqual([false])
  })

  it('「+」新增列表标签，标签上的关闭只收起该标签', async () => {
    const store = useProjectsStore()
    store.files = [{ id: 'tab-file', name: '周报.html', kind: 'HTML', size: '1 KB', scope: 'session', sessionId: 'tabs', createdAt: '2026-12-03', available: true, preview: '<p>周报</p>' }]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'tabs' } })
    wrappers.push(wrapper)
    await wrapper.get('[data-testid="artifact-add-tab"]').trigger('click')
    expect(wrapper.findAll('[data-testid="artifact-list-tab"]')).toHaveLength(2)
    await wrapper.get('.artifact-row').trigger('click')
    expect(wrapper.findAll('.artifact-tab')).toHaveLength(3)
    await wrapper.get('[data-testid="artifact-file-tab"] svg').trigger('click')
    expect(wrapper.findAll('.artifact-tab')).toHaveLength(2)
    expect(wrapper.find('[data-testid="artifact-panel"]').exists()).toBe(true)
  })

  it('列表顶部可按文件名搜索，无匹配时提示，清空恢复完整列表', async () => {
    const store = useProjectsStore()
    store.files = [
      { id: 's-1', name: '经营周报.html', kind: 'HTML', size: '1 KB', scope: 'session', sessionId: 'search', createdAt: '2026-12-01', available: true, preview: '<p>周报</p>' },
      { id: 's-2', name: '品牌方案.xlsx', kind: 'XLSX', size: '2 KB', scope: 'session', sessionId: 'search', createdAt: '2026-12-02', available: true, preview: '品牌方案' },
    ]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'search' } })
    wrappers.push(wrapper)
    expect(wrapper.findAll('.artifact-row')).toHaveLength(2)
    await wrapper.get('[data-testid="artifact-search"]').setValue('周报')
    expect(wrapper.findAll('.artifact-row')).toHaveLength(1)
    expect(wrapper.get('.artifact-row').text()).toBe('经营周报.html')
    await wrapper.get('[data-testid="artifact-search"]').setValue('不存在')
    expect(wrapper.findAll('.artifact-row')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有匹配的文件')
    await wrapper.get('[data-testid="artifact-search"]').setValue('')
    expect(wrapper.findAll('.artifact-row')).toHaveLength(2)
  })

  it('会话不属于项目时不显示本项目共享文件分组', () => {
    const store = useProjectsStore()
    store.files = []
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'no-project' } })
    wrappers.push(wrapper)
    expect(wrapper.text()).not.toContain('本项目共享文件')
  })

  it('列表扁平无分组标题，行内「···」菜单提供下载与保存到知识库', async () => {
    const store = useProjectsStore()
    store.files = [{ id: 'menu-file', name: '会议纪要.pdf', kind: 'PDF', size: '3 KB', scope: 'session', sessionId: 'menu', createdAt: '2026-12-04', available: true, preview: '会议纪要' }]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'menu' } })
    wrappers.push(wrapper)
    expect(wrapper.find('.artifact-group h3').exists()).toBe(false)
    expect(wrapper.get('.artifact-row').text()).toBe('会议纪要.pdf')
    await wrapper.get('[data-testid="artifact-row-more"]').trigger('click')
    expect(wrapper.get('[data-testid="artifact-row-menu"]').text()).toContain('保存到知识库')
    await wrapper.get('[data-testid="artifact-menu-save"]').trigger('click')
    expect(wrapper.get('[data-testid="artifact-row-menu"]').text()).toContain('会议纪要.pdf')
    const targets = wrapper.findAll('[data-testid^="artifact-menu-target-"]')
    expect(targets.length).toBeGreaterThan(0)
    await targets[0].trigger('click')
    expect(wrapper.get('.artifact-notice').text()).toContain('已保存到')
    expect(wrapper.get('.artifact-row').text()).toContain('已保存')
    expect(wrapper.find('[data-testid="artifact-row-menu"]').exists()).toBe(false)
  })
})
