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
    expect(wrapper.get('.artifact-preview__missing').text()).toContain('返回主目录')
    expect(wrapper.get('.artifact-preview__missing').text()).not.toContain('重新加载')
    expect(wrapper.get('[title="下载文件"]').attributes('disabled')).toBeDefined()
  })

  it('打开文件后保留主目录标签，并可返回主目录', async () => {
    const store = useProjectsStore()
    const file: ArtifactFile = { id: 'report-file', name: '经营复盘.pdf', kind: 'PDF', size: '8 KB', scope: 'session', sessionId: 'report', createdAt: '2026-11-15', available: true, preview: '经营复盘摘要' }
    store.files = [file]
    const wrapper = mount(ArtifactPanel, { props: { sessionId: 'report' } })
    wrappers.push(wrapper)
    expect(wrapper.get('.artifact-tab--list').text()).toContain('主目录')
    await wrapper.get('.artifact-row').trigger('click')
    expect(wrapper.get('.artifact-panel__tabs').text()).toContain('经营复盘.pdf')
    await wrapper.get('.artifact-tab--list').trigger('click')
    expect(wrapper.find('.artifact-preview').exists()).toBe(false)
  })
})
