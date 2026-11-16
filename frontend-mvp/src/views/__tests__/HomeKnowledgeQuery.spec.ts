import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConversationSearchDialog from '@/components/chat/source-clone/ConversationSearchDialog.vue'
import KnowledgeBaseView from '@/views/KnowledgeBaseView.vue'
import KnowledgeDialogs from '@/components/knowledge/source-clone/KnowledgeDialogs.vue'
import { EMPTY_CUSTOM_RANGE, matchesRange, validateRange } from '@/utils/dateRange'
import { useAppStore } from '@/stores/app'
import { mockUser } from '@/mock/user'

const wrappers: ReturnType<typeof mount>[] = []
beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/') })
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); localStorage.clear() })
async function applyDates(wrapper: ReturnType<typeof mount>, start: string, end: string) {
  await wrapper.get('[aria-label="日期范围"]').setValue('custom')
  await wrapper.get('[aria-label="筛选开始日期"]').setValue(start)
  await wrapper.get('[aria-label="筛选结束日期"]').setValue(end)
  await wrapper.get('[aria-label="应用日期筛选"]').trigger('click')
}
function search() {
  const wrapper = mount(ConversationSearchDialog)
  wrappers.push(wrapper)
  return wrapper
}
async function knowledge() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().login({ ...mockUser, role: 'admin' })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/knowledge', component: KnowledgeBaseView }] })
  await router.push('/knowledge')
  const wrapper = mount(KnowledgeBaseView, { global: { plugins: [pinia, router], stubs: { Teleport: true } } })
  wrappers.push(wrapper)
  return wrapper
}

describe('homepage message date query', () => {
  it('treats yesterday as the previous local calendar day instead of the previous 24 hours', () => {
    const now = new Date(2026, 10, 13, 9, 0, 0).getTime()
    expect(matchesRange('2026-11-12 00:01', 'yesterday', EMPTY_CUSTOM_RANGE, now)).toBe(true)
    expect(matchesRange('2026-11-12 23:59', 'yesterday', EMPTY_CUSTOM_RANGE, now)).toBe(true)
    expect(matchesRange('2026-11-11 23:59', 'yesterday', EMPTY_CUSTOM_RANGE, now)).toBe(false)
    expect(matchesRange('2026-11-13 00:01', 'yesterday', EMPTY_CUSTOM_RANGE, now)).toBe(false)
  })

  it('counts and filters all history consistently before and after clearing a date range', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-13T09:00:00+08:00'))
    const wrapper = search()
    expect(wrapper.get('.filters').text()).toContain('44 条结果')
    await wrapper.get('[aria-label="日期范围"]').setValue('earlier')
    expect(wrapper.get('.filters').text()).toContain('44 条结果')
    await wrapper.get('[aria-label="清空日期筛选"]').trigger('click')
    expect(wrapper.get('.filters').text()).toContain('44 条结果')
    await wrapper.get('[aria-label="搜索会话关键词"]').setValue('预约下周二')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(11)
  })

  it('combines the whole end date with the keyword and clears dates without clearing the keyword', async () => {
    const wrapper = search()
    await applyDates(wrapper, '2026-09-15', '2026-09-15')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(2)
    expect(wrapper.findAll('time').every(row => row.text().includes('23:05'))).toBe(true)
    await wrapper.get('[aria-label="搜索会话关键词"]').setValue('电脑')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(1)
    await wrapper.get('[aria-label="清空日期筛选"]').trigger('click')
    expect((wrapper.get('[aria-label="搜索会话关键词"]').element as HTMLInputElement).value).toBe('电脑')
    expect(wrapper.findAll('[data-testid="search-result-message"]').length).toBeGreaterThan(1)
  })

  it('finds older messages directly within a specified historical date range', async () => {
    const wrapper = search()
    await applyDates(wrapper, '2026-06-01', '2026-06-30')
    await wrapper.get('[aria-label="搜索会话关键词"]').setValue('预约下周二')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(5)
    expect(wrapper.findAll('time').every(row => row.text().includes('6月'))).toBe(true)
  })

  it('does not apply an incomplete or reversed custom range and gives recovery guidance', async () => {
    const wrapper = search()
    await wrapper.get('[aria-label="日期范围"]').setValue('custom')
    await wrapper.get('[aria-label="筛选开始日期"]').setValue('2026-09-15')
    expect((wrapper.get('[aria-label="应用日期筛选"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(20)
    await wrapper.get('[aria-label="筛选结束日期"]').setValue('2026-09-01')
    expect(wrapper.text()).toContain('结束日期不能早于开始日期')
    expect((wrapper.get('[aria-label="应用日期筛选"]').element as HTMLButtonElement).disabled).toBe(true)
    await wrapper.get('[aria-label="筛选结束日期"]').setValue('2026-09-15')
    await wrapper.get('[aria-label="应用日期筛选"]').trigger('click')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(2)
  })

  it('keeps the applied range visible while a valid custom draft awaits confirmation', async () => {
    const wrapper = search()
    await wrapper.get('[aria-label="日期范围"]').setValue('custom')
    await wrapper.get('[aria-label="筛选开始日期"]').setValue('2026-09-15')
    await wrapper.get('[aria-label="筛选结束日期"]').setValue('2026-09-15')
    expect(wrapper.get('[role="status"]').text()).toContain('当前已应用：全部时间')
    await wrapper.get('[aria-label="应用日期筛选"]').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('当前已应用：2026-09-15 至 2026-09-15')
  })
})

describe('knowledge list date query', () => {
  it('combines the knowledge-base creation date with its name, then resets the current-level query on entry', async () => {
    const wrapper = await knowledge()
    await applyDates(wrapper, '2026-06-15', '2026-06-15')
    await wrapper.get('[aria-label="搜索当前知识列表"]').setValue('集团')
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(1)
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    expect((wrapper.get('[aria-label="搜索当前知识列表"]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(2)
  })

  it('discards an unapplied date draft when entering another list level', async () => {
    const wrapper = await knowledge()
    await wrapper.get('[aria-label="日期范围"]').setValue('custom')
    await wrapper.get('[aria-label="筛选开始日期"]').setValue('2026-06-15')
    await wrapper.get('[aria-label="筛选结束日期"]').setValue('2026-06-15')
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    expect((wrapper.get('[aria-label="日期范围"]').element as HTMLSelectElement).value).toBe('all')
    expect(wrapper.find('[aria-label="筛选开始日期"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(2)
  })

  it('filters files by upload date and recovers an empty result by clearing the query', async () => {
    const wrapper = await knowledge()
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0]!.trigger('click')
    await applyDates(wrapper, '2026-10-12', '2026-10-12')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(2)
    await wrapper.get('[aria-label="搜索当前知识列表"]').setValue('不存在的文件')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(0)
    expect(wrapper.text()).toContain('没有符合筛选条件的内容')
    await wrapper.get('[aria-label="重置知识列表筛选"]').trigger('click')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(5)
  })

  it('keeps a new document in its upload-date results after a later content edit', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-13T09:00:00+08:00'))
    const wrapper = await knowledge()
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    const dialog = wrapper.getComponent(KnowledgeDialogs)
    dialog.vm.$emit('document', { name: '日期筛选验证', content: '原文', destinationId: 'kb-public-1' })
    await flushPromises()
    await applyDates(wrapper, '2026-11-13', '2026-11-13')
    const row = wrapper.get('[data-testid="knowledge-node-row"]')
    expect(row.text()).toContain('日期筛选验证')
    await row.get('button[aria-label="日期筛选验证操作菜单"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(item => item.text() === '编辑文档')!.trigger('click')
    vi.setSystemTime(new Date('2026-11-14T09:00:00+08:00'))
    dialog.vm.$emit('edit-document', { name: '日期筛选验证', content: '修改后' })
    await flushPromises()
    expect(wrapper.get('[data-testid="knowledge-node-row"]').text()).toContain('2026-11-13')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(1)
  })

  it('preserves hidden selected items and limits select-all to the filtered result', async () => {
    const wrapper = await knowledge()
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0]!.trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0]!.get('input[type="checkbox"]').setValue(true)
    await applyDates(wrapper, '2026-10-12', '2026-10-12')
    expect(wrapper.get('[data-testid="knowledge-batch-bar"]').text()).toContain('筛选外的已选项')
    await wrapper.get('[aria-label="全选"]').setValue(true)
    expect(wrapper.get('[data-testid="knowledge-batch-bar"] strong').text()).toBe('3')
    await wrapper.get('[aria-label="全选"]').setValue(false)
    expect(wrapper.get('[data-testid="knowledge-batch-bar"] strong').text()).toBe('1')
  })

  it('resets the previous user date filter when the account changes at the root list', async () => {
    const wrapper = await knowledge()
    await applyDates(wrapper, '2026-06-15', '2026-06-15')
    useAppStore().login({ ...mockUser, id: 'another-query-user', role: 'admin' })
    await flushPromises()
    expect((wrapper.get('[aria-label="日期范围"]').element as HTMLSelectElement).value).toBe('all')
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]').length).toBeGreaterThan(1)
  })
})

describe('calendar date validity', () => {
  it.each(['2026-02-30', '2026-13-01', '2026-04-31'])('rejects a non-existent date: %s', date => {
    expect(validateRange({ start: date, end: date }).ok).toBe(false)
  })
})
