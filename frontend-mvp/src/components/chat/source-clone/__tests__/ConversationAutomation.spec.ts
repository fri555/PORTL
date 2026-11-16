import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ConversationAutomationCard from '../ConversationAutomationCard.vue'
import SourceChatDetail from '../SourceChatDetail.vue'
import AutomationView from '@/views/AutomationView.vue'
import { createConversationAutomation, isAutomationRequest, listConversationAutomations, parseAutomationSchedule } from '@/utils/conversationAutomation'
import { writePrototypeChatValue } from '@/utils/prototypeChatStore'
import { expertAgents } from '@/utils/expertPrototypeStore'
import { dailyAssistant } from '@/mock/agents'

const wrappers: ReturnType<typeof mount>[] = []
beforeEach(() => localStorage.clear())
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); localStorage.clear() })
async function setup(request = '帮我每天9点生成经营日报', requestKey = 'turn-1') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/chat/:sessionId', component: { template: '<div />' } }, { path: '/automation', component: { template: '<div />' } }] })
  await router.push('/chat/automation-test')
  const wrapper = mount(ConversationAutomationCard, { props: { request, requestKey, sessionId: 'automation-test', subjectId: 'assistant', subjectName: '天马小马' }, global: { plugins: [router] } })
  wrappers.push(wrapper)
  return { wrapper, router }
}

describe('conversation automation confirmation', () => {
  it('creates only after confirmation and restores the same receipt without duplicating a task', async () => {
    const { wrapper, router } = await setup()
    expect(listConversationAutomations()).toEqual([])
    expect((wrapper.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toBe('每天 09:00')
    await wrapper.get('[aria-label="任务名称"]').setValue('经营日报')
    await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
    expect(listConversationAutomations()).toMatchObject([{ name: '经营日报', schedule: '每天 09:00', subjectId: dailyAssistant.id, subjectName: dailyAssistant.name, sourceSessionId: 'automation-test' }])
    const taskId = listConversationAutomations()[0]!.id
    expect(wrapper.get('[data-testid="automation-created"]').text()).toContain('经营日报')
    const { wrapper: reopened } = await setup()
    expect(reopened.find('[data-testid="confirm-automation"]').exists()).toBe(false)
    expect(listConversationAutomations()).toHaveLength(1)
    await wrapper.get('[data-testid="view-automation"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.taskId).toBe(taskId)
  })

  it('blocks missing time and accepts a natural language time supplement', async () => {
    const { wrapper } = await setup('帮我创建自动化任务生成经营日报')
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(listConversationAutomations()).toEqual([])
    await wrapper.setProps({ request: '帮我创建自动化任务生成经营日报\n每天9点' })
    expect((wrapper.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toBe('每天 09:00')
    await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
    expect(listConversationAutomations()).toHaveLength(1)
  })

  it('cancels without creating a task and retains cancellation after reentry', async () => {
    const { wrapper } = await setup()
    await wrapper.get('[data-testid="cancel-automation"]').trigger('click')
    expect(listConversationAutomations()).toEqual([])
    const { wrapper: reopened } = await setup()
    expect(reopened.find('[data-testid="confirm-automation"]').exists()).toBe(false)
    expect(reopened.text()).toContain('已取消创建')
  })

  it('preserves a manually corrected schedule when reopening the draft', async () => {
    const { wrapper } = await setup()
    await wrapper.get('[aria-label="触发规则"]').setValue('每周一 10:00')
    const { wrapper: reopened } = await setup()
    expect((reopened.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toBe('每周一 10:00')
  })

  it('preserves an edited schedule when execution content is supplemented', async () => {
    const { wrapper } = await setup()
    await wrapper.get('[aria-label="触发规则"]').setValue('每周一 10:00')
    await wrapper.setProps({ request: '帮我每天9点生成经营日报\n执行内容是生成周报' })
    expect((wrapper.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toBe('每周一 10:00')
  })

  it('requires actual execution content rather than treating the creation request as instructions', async () => {
    const { wrapper } = await setup('帮我创建一个自动化任务')
    await wrapper.setProps({ request: '帮我创建一个自动化任务\n每天9点' })
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    await wrapper.setProps({ request: '帮我创建一个自动化任务\n每天9点\n执行内容是生成经营日报' })
    expect((wrapper.get('[aria-label="执行内容"]').element as HTMLTextAreaElement).value).toBe('生成经营日报')
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps the draft and shows an error if saving the task fails', async () => {
    const { wrapper } = await setup()
    vi.mocked(localStorage.setItem).mockImplementationOnce(() => { throw new Error('quota') })
    await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
    expect(wrapper.find('[data-testid="automation-created"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('未能保存')
    expect(listConversationAutomations()).toEqual([])
    expect(wrapper.find('[aria-label="执行内容"]').exists()).toBe(true)
  })

  it('isolates created tasks by the signed-in user', async () => {
    localStorage.setItem('tianma_ai_user', JSON.stringify({ id: 'creator-a' }))
    const { wrapper } = await setup()
    await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
    localStorage.setItem('tianma_ai_user', JSON.stringify({ id: 'creator-b' }))
    expect(listConversationAutomations()).toEqual([])
  })

  it('restores the latest draft in this app session after storage quota failures', async () => {
    const { wrapper } = await setup()
    await wrapper.get('[aria-label="触发规则"]').setValue('每周一 10:00')
    vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error('quota') })
    try {
      await wrapper.get('[aria-label="触发规则"]').setValue('每周五 18:00')
      await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
      const { wrapper: reopened } = await setup()
      expect((reopened.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toBe('每周五 18:00')
      expect(listConversationAutomations()).toEqual([])
    } finally {
      vi.restoreAllMocks()
      writePrototypeChatValue('automation-draft:automation-test:turn-1', null)
    }
  })

  it.each(['missing-expert', 'biz-03'])('blocks an unavailable execution object: %s', async subjectId => {
    const { wrapper } = await setup()
    await wrapper.setProps({ subjectId, subjectName: '历史专家' })
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(wrapper.text()).toContain('执行对象暂不可用')
    expect(listConversationAutomations()).toEqual([])
  })

  it('rechecks availability if the selected expert goes offline before confirmation', async () => {
    const expert = expertAgents.find(item => item.id === 'biz-01')!
    const previousStatus = expert.status
    const { wrapper } = await setup()
    await wrapper.setProps({ subjectId: expert.id, subjectName: expert.name })
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(false)
    try {
      expert.status = 'offline'
      await flushPromises()
      expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
      await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
      expect(listConversationAutomations()).toEqual([])
    } finally { expert.status = previousStatus }
  })

  it('shows the same current execution-object name that will be saved', async () => {
    const expert = expertAgents.find(item => item.id === 'biz-01')!
    const previousName = expert.name
    const { wrapper } = await setup()
    await wrapper.setProps({ subjectId: expert.id, subjectName: expert.name })
    try {
      expert.name = '更新后的专家名称'
      await flushPromises()
      expect(wrapper.get('.automation-subject').text()).toBe(expert.name)
      await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
      expect(listConversationAutomations()[0]?.subjectName).toBe(expert.name)
    } finally { expert.name = previousName }
  })
})

describe('natural language automation detection', () => {
  it.each([
    ['帮我每天9点生成经营日报', '每天 09:00'],
    ['工作日18:30汇总待办', '工作日 18:30'],
    ['每周一上午9点分析经营数据', '每周一 09:00'],
    ['每周五下午3点半生成周报', '每周五 15:30'],
    ['每月15日8点发送报表', '每月15日 08:00'],
    ['每天上午汇总日报', ''],
    ['每天25点生成日报', ''],
    ['每天9:75生成日报', ''],
    ['每天9点或10点生成日报', ''],
    ['每周生成报表', ''],
    ['每月35日8点生成报表', ''],
    ['每天晚上12点生成日报', '每天 00:00'],
    ['每周一和周五9点生成报表', ''],
    ['每周一到周五9点生成报表', ''],
    ['每月1日和15日9点生成报表', ''],
    ['每周1点生成报表', ''],
    ['每天上午12点生成日报', ''],
    ['每天早上12点生成日报', ''],
  ])('parses an explicit schedule or leaves it unresolved: %s', (text, expected) => {
    expect(parseAutomationSchedule(text)).toBe(expected)
  })
  it('does not treat ordinary discussion or a negated request as creation', () => {
    expect(isAutomationRequest('自动化支持每天执行吗？')).toBe(false)
    expect(isAutomationRequest('不要创建自动化任务')).toBe(false)
    expect(isAutomationRequest('分析今天的销售情况')).toBe(false)
    expect(isAutomationRequest('帮我每天9点生成经营日报')).toBe(true)
    expect(isAutomationRequest('将这件事设为自动化任务')).toBe(true)
    expect(isAutomationRequest('分析每天9点发送报表的情况')).toBe(false)
    expect(isAutomationRequest('介绍每周一9点汇总的功能')).toBe(false)
    expect(isAutomationRequest('帮我每天9点生成日报，内容不需要图表')).toBe(true)
  })
})

describe('conversation creation to automation management', () => {
  it('grows the editable automation prompt and persists the saved content', async () => {
    const task = createConversationAutomation({
      requestKey: 'editable-prompt',
      name: '经营日报',
      instruction: '汇总昨日经营数据并生成结论',
      schedule: '每天 09:00',
      subjectId: 'assistant',
      subjectName: dailyAssistant.name,
      sourceSessionId: 'daily-automation',
    })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/automation', component: AutomationView }, { path: '/chat/:sessionId', component: { template: '<div />' } }] })
    await router.push({ path: '/automation', query: { taskId: task.id } })
    const wrapper = mount(AutomationView, { global: { plugins: [router] } })
    wrappers.push(wrapper)
    const editor = wrapper.get('[data-testid="automation-prompt-editor"]')
    Object.defineProperty(editor.element, 'scrollHeight', { configurable: true, value: 248 })
    await editor.setValue('汇总昨日经营数据、异常原因、重点商品和下一步动作，并生成可直接发送的完整经营日报。')
    await editor.trigger('input')
    expect((editor.element as HTMLTextAreaElement).style.height).toBe('248px')
    await wrapper.get('[data-testid="save-automation-prompt"]').trigger('click')
    expect(listConversationAutomations().find(item => item.id === task.id)?.instruction).toContain('下一步动作')
  })

  async function chat(initialPrompt: string, persistState = false, agentId?: string) {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/chat/:sessionId', component: { template: '<div />' } }, { path: '/automation', component: AutomationView }] })
    await router.push('/chat/daily-automation')
    const wrapper = mount(SourceChatDetail, { props: { sessionId: 'daily-automation', initialPrompt, persistState, agentId }, global: { plugins: [router] } })
    wrappers.push(wrapper)
    return { wrapper, router }
  }
  it('handles an initial natural language request without rendering an unrelated answer', async () => {
    const { wrapper } = await chat('帮我每天9点生成经营日报')
    expect(wrapper.find('[data-testid="confirm-automation"]').exists()).toBe(true)
    expect(wrapper.find('.dws-auth-card').exists()).toBe(false)
    expect(wrapper.find('.answer').exists()).toBe(false)
    expect(listConversationAutomations()).toEqual([])
  })

  it('supplements the newest pending card, including after reentry', async () => {
    const initialPrompt = '创建自动化任务生成日报'
    const { wrapper } = await chat(initialPrompt, true)
    await wrapper.get('[aria-label="继续对话"]').setValue('创建自动化任务生成周报')
    await wrapper.get('[aria-label="发送"]').trigger('click')
    wrapper.unmount()
    const { wrapper: reopened } = await chat(initialPrompt, true)
    await reopened.get('[aria-label="继续对话"]').setValue('每周五18点')
    await reopened.get('[aria-label="发送"]').trigger('click')
    const schedules = reopened.findAll('[aria-label="触发规则"]').map(input => (input.element as HTMLInputElement).value)
    expect(schedules).toEqual(['', '每周五 18:00'])
  })

  it('retains an unknown execution object without silently using the daily assistant', async () => {
    const { wrapper } = await chat('帮我每天9点生成经营日报', false, 'missing-expert')
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(wrapper.text()).toContain('执行对象暂不可用')
  })

  it('keeps an unsupported time supplement unresolved rather than retaining an earlier valid time', async () => {
    const { wrapper } = await chat('帮我每天9点生成经营日报')
    await wrapper.get('[aria-label="继续对话"]').setValue('改为每周一和周五9点')
    await wrapper.get('[aria-label="发送"]').trigger('click')
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    expect((wrapper.get('[aria-label="触发规则"]').element as HTMLInputElement).value).toContain('每周一和周五')
    expect(listConversationAutomations()).toEqual([])
  })

  it('does not create a follow-up card from an invalid persisted expert selection', async () => {
    writePrototypeChatValue('plan:daily-automation', { status: 'waiting', selectedExpertId: 'missing-expert', followUps: [] })
    const { wrapper } = await chat('分析经营情况', true)
    await wrapper.get('[aria-label="继续对话"]').setValue('帮我每天9点生成经营日报')
    await wrapper.get('[aria-label="发送"]').trigger('click')
    expect(wrapper.find('[data-testid="confirm-automation"]').exists()).toBe(false)
    expect((wrapper.get('[aria-label="继续对话"]').element as HTMLTextAreaElement).value).toBe('帮我每天9点生成经营日报')
  })

  it('accepts a follow-up request and time supplement, then opens the same task in automation', async () => {
    const { wrapper, router } = await chat('分析经营情况')
    await wrapper.get('[aria-label="继续对话"]').setValue('帮我创建自动化任务生成经营日报')
    await wrapper.get('[aria-label="发送"]').trigger('click')
    expect(wrapper.findAll('[data-testid="confirm-automation"]')).toHaveLength(1)
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(true)
    await wrapper.get('[aria-label="继续对话"]').setValue('每天9点')
    await wrapper.get('[aria-label="发送"]').trigger('click')
    expect((wrapper.get('[data-testid="confirm-automation"]').element as HTMLButtonElement).disabled).toBe(false)
    await wrapper.get('[data-testid="confirm-automation"]').trigger('click')
    const task = listConversationAutomations()[0]!
    expect(task.schedule).toBe('每天 09:00')
    expect(router.currentRoute.value.path).toBe('/chat/daily-automation')
    await wrapper.get('[data-testid="view-automation"]').trigger('click')
    await flushPromises()
    const manager = mount(AutomationView, { global: { plugins: [router] } })
    wrappers.push(manager)
    expect(manager.get('[data-testid="conversation-automation-list"]').text()).toContain(task.name)
    expect((manager.get('select[aria-label="任务"]').element as HTMLSelectElement).value).toBe(task.id)
    expect(manager.get('[data-testid="selected-automation-config"]').text()).toContain('每天 09:00')
    await manager.findAll('button').find(b => b.text() === '运行示例')!.trigger('click')
    await flushPromises()
    expect(manager.get('.run-list').text()).toContain(task.name)
  })
})
