import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConversationSearchDialog from '@/components/chat/source-clone/ConversationSearchDialog.vue'
import KnowledgeBaseView from '@/views/KnowledgeBaseView.vue'
import KnowledgeDialogs from '@/components/knowledge/source-clone/KnowledgeDialogs.vue'
import { matchesDateRange, resolvePresetRange, validateRange } from '@/utils/dateRange'
import DateRangeFilter from '@/components/common/DateRangeFilter.vue'
import { useAppStore } from '@/stores/app'
import { mockUser } from '@/mock/user'

const wrappers: ReturnType<typeof mount>[] = []
beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/') })
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); localStorage.clear() })
async function goToMonth(wrapper: ReturnType<typeof mount>, ym: string) {
  const [ty, tm] = ym.split('-').map(Number)
  const target = ty * 12 + (tm - 1)
  for (let i = 0; i < 48; i++) {
    const label = wrapper.get('.cal-month-label').text()
    const parsed = /(\d{4})\D+(\d{1,2})/.exec(label)
    const cur = Number(parsed![1]) * 12 + (Number(parsed![2]) - 1)
    if (cur === target) return
    if (cur > target) await wrapper.get('[data-testid="calendar-prev-month"]').trigger('click')
    else await wrapper.get('[data-testid="calendar-next-month"]').trigger('click')
  }
  throw new Error('month not reached: ' + ym)
}
async function clickDay(wrapper: ReturnType<typeof mount>, date: string) {
  await goToMonth(wrapper, date.slice(0, 7))
  await wrapper.get(`[data-testid="calendar-day"][data-date="${date}"]`).trigger('click')
}
async function pickRange(wrapper: ReturnType<typeof mount>, start: string, end: string) {
  await wrapper.get('[data-testid="date-range-trigger"]').trigger('click')
  await clickDay(wrapper, start)
  await clickDay(wrapper, end)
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
    const yesterday = resolvePresetRange('yesterday', now)
    expect(yesterday).toEqual({ start: '2026-11-12', end: '2026-11-12' })
    expect(matchesDateRange('2026-11-12 00:01', yesterday)).toBe(true)
    expect(matchesDateRange('2026-11-12 23:59', yesterday)).toBe(true)
    expect(matchesDateRange('2026-11-11 23:59', yesterday)).toBe(false)
    expect(matchesDateRange('2026-11-13 00:01', yesterday)).toBe(false)
  })

  // F4（任务 #60 #4）：删除「页面不存在 select/input[type=date]」反向锁死断言——它把尚未裁决的
  // 日期筛选器改造（账本 A14 遗留② HA-08）钉成不可回退的设计；保留 HEAD 层验证过的初始态保证：
  // 默认进入 = 全部时间、空区间。
  it('starts the message surface filter in the all-time state with an empty range', () => {
    const wrapper = search()
    const filter = wrapper.getComponent(DateRangeFilter)
    expect(wrapper.get('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
    expect(filter.props('modelValue')).toEqual({ start: '', end: '' })
  })

  it('renders result timestamps in the ISO shape used online', () => {
    const wrapper = search()
    const times = wrapper.findAll('[data-testid="search-result-message"] time')
    expect(times.length).toBeGreaterThan(0)
    expect(times.every(time => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(time.text()))).toBe(true)
    expect(times.every(time => time.attributes('datetime') === time.text())).toBe(true)
  })

  it('counts and filters all history consistently before and after clearing a date range', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-13T09:00:00+08:00'))
    const wrapper = search()
    expect(wrapper.get('.filters').text()).toContain('44 条结果')
    // F4（任务 #60 #6）：移除档位卡片数量恒为 5 的硬编码——它锁死「earlier 已删除」的未裁决设计；
    // 「近一月筛出 0 条 / 全部恢复 44 条」的结果一致性保证（HEAD 同名用例核心）保留。
    await wrapper.get('[data-testid="date-preset"][data-preset="month"]').trigger('click')
    expect(wrapper.get('.filters').text()).toContain('0 条结果')
    await wrapper.get('[data-testid="date-preset"][data-preset="all"]').trigger('click')
    expect(wrapper.get('.filters').text()).toContain('44 条结果')
    await wrapper.get('[aria-label="搜索会话关键词"]').setValue('预约下周二')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(11)
  })

  it('combines the whole end date with the keyword and clears dates without clearing the keyword', async () => {
    const wrapper = search()
    await pickRange(wrapper, '2026-09-15', '2026-09-15')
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
    await pickRange(wrapper, '2026-06-01', '2026-06-30')
    await wrapper.get('[aria-label="搜索会话关键词"]').setValue('预约下周二')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(5)
    expect(wrapper.findAll('time').every(row => row.text().includes('2026-06'))).toBe(true)
  })

  // F4（任务 #60 #9/#10/#14）：恢复 HEAD 被删的既有保证「不完整或反向区间不得被错误应用，且给出引导」。
  // 旧模型靠“应用按钮禁用 + 结束日期不能早于开始日期提示”；日历模型从源头阻断：半程时点更早日期自动
  // 交换为合法区间，反向区间不可能被应用。此处以状态文本与正反顺序结果一致性做等价且更稳的验证。
  it('does not apply an incomplete or reversed custom range and gives recovery guidance', async () => {
    const wrapper = search()
    await wrapper.get('[data-testid="date-range-trigger"]').trigger('click')
    await clickDay(wrapper, '2026-09-15')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(20)
    expect(wrapper.get('[role="status"]').text()).toContain('请选择开始日期和结束日期')
    await clickDay(wrapper, '2026-09-01')
    // 反序点击被交换为「2026-09-01 至 2026-09-15」后生效，不会形成反向过滤区间
    expect(wrapper.get('[role="status"]').text()).toContain('当前已应用：2026-09-01 至 2026-09-15')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(4)
    // 与正序选择同一区间的结果完全一致
    const forward = search()
    await pickRange(forward, '2026-09-01', '2026-09-15')
    expect(forward.findAll('[data-testid="search-result-message"]')).toHaveLength(4)
  })

  it('applies a complete range immediately and reflects it in the status', async () => {
    const wrapper = search()
    await wrapper.get('[data-testid="date-range-trigger"]').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('当前已应用：全部时间')
    await clickDay(wrapper, '2026-09-15')
    await clickDay(wrapper, '2026-09-15')
    expect(wrapper.get('[role="status"]').text()).toContain('当前已应用：2026-09-15 至 2026-09-15')
    expect(wrapper.findAll('[data-testid="search-result-message"]')).toHaveLength(2)
  })
})

describe('knowledge list date query', () => {
  // F4（任务 #60 #4）：同消息面处理——删除对旧 DOM 缺席的反向锁死，保留初始全时区间保证。
  it('starts the knowledge surface filter in the all-time state with an empty range', async () => {
    const wrapper = await knowledge()
    const filter = wrapper.getComponent(DateRangeFilter)
    expect(wrapper.get('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
    expect(filter.props('modelValue')).toEqual({ start: '', end: '' })
  })

  it('combines the knowledge-base creation date with its name, then resets the current-level query on entry', async () => {
    const wrapper = await knowledge()
    await pickRange(wrapper, '2026-06-15', '2026-06-15')
    await wrapper.get('[aria-label="搜索当前知识列表"]').setValue('集团')
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(1)
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    expect((wrapper.get('[aria-label="搜索当前知识列表"]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(2)
  })

  it('discards an unapplied date draft when entering another list level', async () => {
    const wrapper = await knowledge()
    await wrapper.get('[data-testid="date-range-trigger"]').trigger('click')
    await clickDay(wrapper, '2026-06-15')
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    expect(wrapper.get('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
    expect(wrapper.findAll('[data-testid="knowledge-node-row"]')).toHaveLength(2)
  })

  it('filters files by upload date and recovers an empty result by clearing the query', async () => {
    const wrapper = await knowledge()
    await wrapper.get('[data-testid="knowledge-kb-row"]').trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0]!.trigger('click')
    await pickRange(wrapper, '2026-10-12', '2026-10-12')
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
    await pickRange(wrapper, '2026-11-13', '2026-11-13')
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
    await pickRange(wrapper, '2026-10-12', '2026-10-12')
    expect(wrapper.get('[data-testid="knowledge-batch-bar"]').text()).toContain('筛选外的已选项')
    await wrapper.get('[aria-label="全选"]').setValue(true)
    expect(wrapper.get('[data-testid="knowledge-batch-bar"] strong').text()).toBe('3')
    await wrapper.get('[aria-label="全选"]').setValue(false)
    expect(wrapper.get('[data-testid="knowledge-batch-bar"] strong').text()).toBe('1')
  })

  it('resets the previous user date filter when the account changes at the root list', async () => {
    const wrapper = await knowledge()
    await pickRange(wrapper, '2026-06-15', '2026-06-15')
    useAppStore().login({ ...mockUser, id: 'another-query-user', role: 'admin' })
    await flushPromises()
    expect(wrapper.get('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]').length).toBeGreaterThan(1)
  })
})

describe('calendar date validity', () => {
  it.each(['2026-02-30', '2026-13-01', '2026-04-31'])('rejects a non-existent date: %s', date => {
    expect(validateRange({ start: date, end: date }).ok).toBe(false)
  })
  it('reports a reversed range', () => {
    expect(validateRange({ start: '2026-09-15', end: '2026-09-01' }).reason).toBe('结束日期不能早于开始日期')
  })
})
