import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import SourceChatView from '@/views/SourceChatView.vue'
import TaskFilesView from '@/views/TaskFilesView.vue'
import DateRangeFilter from '@/components/common/DateRangeFilter.vue'
import { homeDraft } from '@/composables/useHomeDraft'
import { agents } from '@/mock/agents'
import { expertAgents } from '@/utils/expertPrototypeStore'
import { getDailyCases } from '@/utils/casePrototypeStore'
import { customQuickPromptLimit, defaultDailyQuickPrompts } from '@/utils/dailyQuickPromptStore'
import { dailyQuickPrompts } from '@/utils/dailyQuickPromptListStore'

const wrappers: ReturnType<typeof mount>[] = []
/** 首页快捷提示词现在是共享持久化列表，逐条用例前恢复内置种子，避免上一条的新增泄漏。 */
function restoreDefaultQuickPrompts() {
  dailyQuickPrompts.splice(0, dailyQuickPrompts.length, ...defaultDailyQuickPrompts.map(item => ({ ...item })))
}
const defaultCaseTemplates = new Map(expertAgents.map(agent => [agent.id, agent.capabilities?.caseTemplateIds]))
function restoreDefaultCaseTemplates() {
  expertAgents.forEach(agent => {
    const ids = defaultCaseTemplates.get(agent.id)
    if (!ids) {
      if (agent.capabilities) delete agent.capabilities.caseTemplateIds
      return
    }
    agent.capabilities = { ...agent.capabilities, caseTemplateIds: [...ids] }
  })
}
const seededCustomCount = defaultDailyQuickPrompts.filter(item => item.isCustom).length
async function openQuickPromptManager(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('button[aria-label="管理快捷提示词"]').trigger('click')
  return wrapper.get('[role="dialog"][aria-label="快捷提示词"]')
}
function openQuickPromptForm(wrapper: ReturnType<typeof mount>) {
  const form = () => wrapper.get('[data-testid="quick-prompt-form"]')
  return {
    async fill({ name, group, body }: { name?: string; group?: string; body?: string }) {
      if (name !== undefined) await form().get('input[aria-label="提示词名称"]').setValue(name)
      if (group !== undefined) await form().get('select[aria-label="提示词分类"]').setValue(group)
      if (body !== undefined) await form().get('textarea[aria-label="提示词正文"]').setValue(body)
    },
    async save() {
      await form().get('button[data-testid="quick-prompt-save"]').trigger('click')
      await flushPromises()
    },
  }
}
async function addQuickPrompt(
  wrapper: ReturnType<typeof mount>,
  { name, group = '协同办公', body }: { name: string; group?: string; body: string },
) {
  const dialog = await openQuickPromptManager(wrapper)
  await dialog.get('[data-testid="quick-prompt-create"]').trigger('click')
  const form = openQuickPromptForm(wrapper)
  await form.fill({ name, group, body })
  await form.save()
  // 保存会触发父级重渲染，Teleport stub 下弹窗根节点被重建，需重新查询
  return wrapper.get('[role="dialog"][aria-label="快捷提示词"]')
}
async function closeQuickPromptManager(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('[role="dialog"][aria-label="快捷提示词"] header button[aria-label="关闭"]').trigger('click')
}
const bubbleNames = (wrapper: ReturnType<typeof mount>) =>
  wrapper
    .findAll('[data-testid="quick-prompt-bubble"]')
    .map((item) => item.get('.source-chat-home__prompt-pill-name').text())

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/chat', name: 'chat', component: SourceChatView },
      { path: '/chat/:sessionId', name: 'chat-session', component: SourceChatView },
      { path: '/files', name: 'task-files', component: TaskFilesView },
    ],
  })
}

async function mountAt(path: string) {
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(
    { template: '<router-view />' },
    {
      attachTo: document.body,
      global: { plugins: [router], stubs: { Teleport: true } },
    },
  )
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

describe('authenticated source chat flows', () => {
  beforeEach(() => {
    localStorage.clear()
    homeDraft.value = ''
    document.body.innerHTML = ''
    window.history.replaceState({}, '', '/')
    restoreDefaultQuickPrompts()
    restoreDefaultCaseTemplates()
  })
  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    vi.restoreAllMocks()
    vi.useRealTimers()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
    localStorage.clear()
    homeDraft.value = ''
    restoreDefaultCaseTemplates()
  })

  it('navigates histories, task files, and new conversation as distinct routes', async () => {
    const { wrapper, router } = await mountAt('/chat')
    // 侧栏首页只渲染 5 条，哨兵取置顶且在首页一定可见的历史会话
    expect(wrapper.text()).toContain('获取下我钉钉上相关信息')
    expect(wrapper.text()).toContain('任务文件')
    await wrapper
      .get('[data-testid="session-daily-auth"] .source-chat-sidebar__session-main')
      .trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toContain('/chat/')
    expect(wrapper.get('[data-testid="conversation-log"]').attributes('role')).toBe('log')
    await wrapper.get('[data-testid="sidebar-primary-nav"] button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/chat')
  })

  it('opens the existing conversation search when forwarded from expert center', async () => {
    const { wrapper } = await mountAt('/chat?sidebar=1&action=search')
    expect(wrapper.find('[role="dialog"][aria-label="搜索会话"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="source-chat-sidebar"]').isVisible()).toBe(true)
  })

  it('switches the session mode from the icon filter submenu', async () => {
    const { wrapper } = await mountAt('/chat?sidebar=1')

    expect(wrapper.find('select[aria-label="按模式筛选"]').exists()).toBe(false)
    const trigger = wrapper.get('button[aria-label="筛选任务"]')
    expect(trigger.attributes('aria-pressed')).toBe('false')

    await trigger.trigger('click')
    const filterMenu = wrapper.get('[role="group"][aria-label="任务筛选"]')
    expect(filterMenu.text()).toContain('任务模式')
    expect(filterMenu.text()).toContain('全部模式')
    // 守门：侧栏筛选浮层内不再出现原生下拉与日期输入
    expect(filterMenu.findAll('select, input[type="date"]')).toHaveLength(0)

    await filterMenu.get('button[aria-label="选择任务模式"]').trigger('click')
    const modeMenu = wrapper.get('[role="menu"][aria-label="选择任务模式"]')
    await modeMenu.findAll('button').find(button => button.text().includes('智能问数'))!.trigger('click')

    expect(wrapper.find('[data-testid="session-query-brand-daily"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="session-daily-auth"]').exists()).toBe(false)
    expect(wrapper.get('button[aria-label="筛选任务"]').attributes('aria-pressed')).toBe('true')
  })

  it('filters sessions by a quick time preset from the sidebar popover', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-18T12:00:00+08:00'))
    const { wrapper } = await mountAt('/chat?sidebar=1')

    await wrapper.get('button[aria-label="筛选任务"]').trigger('click')
    await wrapper.get('button[aria-label="选择时间范围"]').trigger('click')
    const timeMenu = wrapper.get('[role="group"][aria-label="选择时间范围"]')
    // 守门：时间子容器里只有快捷卡片与日历，没有原生下拉/日期输入
    expect(timeMenu.findAll('select, input[type="date"]')).toHaveLength(0)
    // 空态：未选日期时触发按钮回显「全部时间」，区间两端皆空
    expect(timeMenu.get('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
    expect(timeMenu.getComponent(DateRangeFilter).props('modelValue')).toEqual({ start: '', end: '' })
    expect(timeMenu.findAll('[data-testid="date-preset"]')).toHaveLength(5)
    await timeMenu.get('[data-testid="date-range-trigger"]').trigger('click')
    expect(timeMenu.find('[data-testid="date-range-calendar"]').exists()).toBe(true)
    await timeMenu.get('[data-testid="date-preset"][data-preset="month"]').trigger('click')

    expect(wrapper.find('[data-testid="session-query-brand-daily"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="session-daily-auth"]').exists()).toBe(false)
  })

  it('resets the session page size when the sidebar time range changes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-18T12:00:00+08:00'))
    const { wrapper } = await mountAt('/chat?sidebar=1')
    const group = wrapper.get('[data-testid="all-sessions-group"]')
    expect(group.findAll('.source-chat-sidebar__session')).toHaveLength(5)

    // 先展开全部会话，分页停留在第二页（「收起」可见）
    await group.get('.group-pagination button').trigger('click')
    expect(group.findAll('.source-chat-sidebar__session').length).toBeGreaterThan(5)
    expect(group.get('.group-pagination').text()).toContain('收起')

    await wrapper.get('button[aria-label="筛选任务"]').trigger('click')
    await wrapper.get('button[aria-label="选择时间范围"]').trigger('click')
    const timeMenu = wrapper.get('[role="group"][aria-label="选择时间范围"]')
    await timeMenu.get('[data-testid="date-preset"][data-preset="month"]').trigger('click')

    // 切时间范围后分页与切模式一样复位：回到首页 5 条以内，不再残留第二页的「收起」
    expect(group.findAll('.source-chat-sidebar__session').length).toBeLessThanOrEqual(5)
    expect(group.findAll('.group-pagination button').map(b => b.text()).join('')).not.toContain('收起')
  })

  it('closes the sidebar filter popover when the window is resized', async () => {
    const { wrapper } = await mountAt('/chat?sidebar=1')
    await wrapper.get('button[aria-label="筛选任务"]').trigger('click')
    expect(wrapper.find('[role="group"][aria-label="任务筛选"]').exists()).toBe(true)

    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(wrapper.find('[role="group"][aria-label="任务筛选"]').exists()).toBe(false)
  })

  it('forwards rename and deletion to confirmations without deleting the session', async () => {
    const { wrapper, router } = await mountAt('/chat/daily-auth?sidebar=1&action=rename&target=daily-auth')
    expect(wrapper.find('[role="dialog"][aria-label="重命名任务"]').exists()).toBe(true)
    await router.push('/chat/daily-auth?sidebar=1&action=delete&target=daily-auth')
    await flushPromises()
    expect(wrapper.find('[role="alertdialog"][aria-label="删除任务"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="session-daily-auth"]').exists()).toBe(true)
    const confirmation = wrapper.get('[role="alertdialog"][aria-label="删除任务"]')
    await confirmation.findAll('button').find(button => button.text() === '取消')!.trigger('click')
    expect(wrapper.find('[data-testid="session-daily-auth"]').exists()).toBe(true)
    expect(router.currentRoute.value.path).toBe('/chat/daily-auth')
  })

  // 收藏功能已移除，相关测试延至v2
//   it('shows only favorite experts on the home page, filters their business groups, and selects a compact card', async () => {
//     const { wrapper } = await mountAt('/chat')
//     const modeSwitcher = wrapper.get('[data-testid="mode-switcher"]')
//     expect(modeSwitcher.findAll('button').map(button => button.text())).toEqual(['日常办公', '业务专家'])
//     await wrapper.get('button[data-mode="expert"]').trigger('click')
//     expect(wrapper.findAll('[data-testid="expert-card"]')).toHaveLength(0)
//     expect(wrapper.text()).toContain('还没有收藏专家')
//
//     seedFavorites(['biz-04', 'biz-01', 'biz-09'])
//     window.dispatchEvent(new StorageEvent('storage', { key: favoriteStorage }))
//     await flushPromises()
//     expect(wrapper.findAll('[data-testid="expert-card"]')).toHaveLength(3)
//     const first = agents.find(agent => agent.id === 'biz-04')!
//     const firstExpertCard = wrapper.get('[data-testid="expert-card"]')
//     expect(firstExpertCard.get('[data-testid="expert-name-row"]').text()).toBe(first.name)
//     expect(firstExpertCard.get('[data-testid="expert-description-row"]').text()).toBe(first.description)
//     expect(firstExpertCard.get('[data-testid="expert-description-row"]').attributes('title')).toBe(first.description)
//     expect(firstExpertCard.find('[data-testid="readonly-expert-tags"]').exists()).toBe(false)
//     expect(firstExpertCard.find('.source-chat-home__expert-arrow').exists()).toBe(true)
//     expect(firstExpertCard.get('.source-chat-home__unfavorite').attributes('aria-label')).toBe('取消收藏' + first.name)
//
//     expect(wrapper.get('[data-testid="expert-department-tabs"]').findAll('button').map(tab => tab.text()))
//       .toEqual(['收藏', '通用', '直播', '门店'])
//     await wrapper.get('button[data-department="通用"]').trigger('click')
//     expect(wrapper.findAll('[data-testid="expert-card"]')).toHaveLength(1)
//     expect(wrapper.get('[data-testid="expert-card"]').text()).toContain('数据分析师')
//     await wrapper.get('button[data-department="收藏"]').trigger('click')
//     await wrapper.get('input[aria-label="搜索专家"]').setValue('视频脚本')
//     expect(wrapper.findAll('[data-testid="expert-card"]')).toHaveLength(1)
//     expect(wrapper.get('[data-testid="expert-card"]').text()).toContain('视频脚本大师')
//     await wrapper.get('input[aria-label="搜索专家"]').setValue('营销图文')
//     await wrapper.get('[data-testid="expert-card"]').trigger('click')
//     expect(wrapper.get('[data-testid="selected-expert-chip"]').text()).toContain(first.name)
//   })

  it('shows the M10 DingTalk authorization and write-confirmation flow in the conversation', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    const { wrapper } = await mountAt('/chat/dws-action?humanRequired=1')
    const authCard = wrapper.get('[data-testid="dws-auth-card"]')
    expect(authCard.text()).toContain('需要授权钉钉账号')
    expect(authCard.text()).toContain('日程、待办、消息和文档')

    const authorizeButton = authCard.get('button[aria-label="去授权钉钉账号"]')
    const authorizedButton = authCard.get('button[aria-label="已完成钉钉授权"]')
    expect(authCard.findAll('button')).toHaveLength(2)
    expect(authorizeButton.text()).toContain('去授权')
    expect(authorizedButton.text()).toContain('已授权')
    await authorizeButton.trigger('click')
    expect(openSpy).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="dws-confirm-card"]').exists()).toBe(false)

    await authorizedButton.trigger('click')
    expect(wrapper.get('[data-testid="dws-auth-success"]').text()).toContain(
      '账号授权成功，操作仍需你确认',
    )
    const confirmCard = wrapper.get('[data-testid="dws-confirm-card"]')
    expect(confirmCard.text()).toContain('确认后才会创建待办')
    expect(confirmCard.text()).toContain('创建待办')

    await confirmCard.get('button[aria-label="确认执行钉钉操作"]').trigger('click')
    expect(wrapper.get('[data-testid="dws-result-card"]').text()).toContain('待办创建成功')
  })

  it('renders daily and expert session detail actions and task files', async () => {
    const { wrapper } = await mountAt('/chat/daily-auth')
    expect(wrapper.text()).toContain('全部完成')
    expect(wrapper.text()).toContain('回答锚点')
    expect(wrapper.text()).toContain('展开任务文件')
    expect(wrapper.find('button[aria-label="复制回答"]').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="引用回答"]').exists()).toBe(true)
    await wrapper.get('button[aria-label="分享回答"]').trigger('click')
    expect(wrapper.get('[data-testid="share-bar"]').text()).toContain('发送到钉钉')
  })

  it('keeps the task-file toggle and close control reachable at a 390px viewport', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    const { wrapper } = await mountAt('/chat/daily-auth?sidebar=1')
    const toggle = wrapper.get('button[title="展开任务文件"]')

    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[data-testid="conversation-task-files"]').element).toBeTruthy()
    const close = wrapper.get('button[data-testid="artifact-collapse"]')
    expect(close.attributes('aria-label')).toBe('收起产物栏')

    await close.trigger('click')
    expect(wrapper.find('[data-testid="conversation-task-files"]').exists()).toBe(false)
    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('expands a task group and opens a working preview drawer', async () => {
    const { wrapper } = await mountAt('/files')
    expect(wrapper.text()).toContain('本页面展示所有任务中系统产生的文件')
    await wrapper.get('[data-testid="task-group-0"]').trigger('click')
    expect(wrapper.text()).toContain('天猫耶运动旗舰店_重点货号_20260819-20260825.html')
    await wrapper.get('[data-testid="task-file-html"]').trigger('click')
    expect(wrapper.get('[data-testid="file-preview-drawer"]').text()).toContain('HTML')
    expect(wrapper.get('[data-testid="file-preview-content"]').text()).toContain('TOP款经营分析')
  })

  it('exposes hover help on icon-only controls', async () => {
    const { wrapper } = await mountAt('/chat')
    expect(wrapper.get('button[aria-label="搜索会话"]').attributes('title')).toBe('搜索会话')
    expect(wrapper.get('button[aria-label="添加参考文件"]').attributes('title')).toBe(
      '添加参考文件',
    )
    expect(wrapper.get('button[aria-label="发送"]').attributes('title')).toBe('请输入内容')
  })

  it('opens session search and all secondary menu states', async () => {
    const { wrapper } = await mountAt('/chat')
    await wrapper.get('button[aria-label="搜索会话"]').trigger('click')
    expect(wrapper.get('[role="dialog"][aria-label="搜索会话"]').text()).toContain('主对话')
    await wrapper.get('button[aria-label="关闭搜索"]').trigger('click')

    const row = wrapper.get('[data-testid="session-daily-auth"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    expect(row.get('[role="menu"]').text()).toContain('重命名')
    await row.findAll('[role="menuitem"]').find(item => item.text().includes('重命名'))!.trigger('click')
    expect(wrapper.get('[role="dialog"][aria-label="重命名任务"]').element).toBeTruthy()
    await wrapper.get('button[aria-label="关闭重命名"]').trigger('click')

    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(item => item.text().includes('删除'))!.trigger('click')
    expect(wrapper.get('[role="alertdialog"][aria-label="删除任务"]').text()).toContain('无法恢复')
  })

  it('searches message content with tab filters, loads older results, and opens the matching message', async () => {
    const { wrapper, router } = await mountAt('/chat')
    await wrapper.get('button[aria-label="搜索会话"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="搜索会话"]')
    const tabs = () => dialog.findAll('.search-tabs [role="tab"]')
    const tab = (label: string) => tabs().find(t => t.text().includes(label))!
    // 业务专家页签文案会随选中智能体变化，固定按下标定位第三个页签
    const expertTab = () => tabs()[2]!
    expect(dialog.get('.search-tabs [role="tab"][aria-selected="true"]').text()).toContain('全部')
    expect(tabs()).toHaveLength(3)
    expect(tabs().every(button => button.attributes('aria-controls') === 'search-results-panel')).toBe(true)
    expect(dialog.get('#search-results-panel').attributes('role')).toBe('tabpanel')
    expect(dialog.get('#search-results-panel').attributes('aria-labelledby')).toBe('search-tab-all')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(20)
    expect(dialog.get('.filters').text()).toContain('44 条结果')
    expect(dialog.find('button[aria-label="加载更多消息"]').exists()).toBe(true)
    await dialog.get('.results').trigger('scroll')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(40)
    await dialog.get('button[aria-label="加载更多消息"]').trigger('click')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(44)

    await tab('业务专家').trigger('click')
    expect(dialog.get('#search-results-panel').attributes('aria-labelledby')).toBe('search-tab-expert')
    expect(dialog.get('.filters').text()).toContain('22 条结果')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(20)
    expect(dialog.findAll('[data-testid="search-result-message"]').every(row => !row.text().includes('主对话') && !row.text().includes('工作日志'))).toBe(true)
    expect(dialog.findAll('.cascade-col')[0]!.findAll('button').map(button => button.text())).toEqual([
      '数据分析师', '组货专家', '评论分析师', '营销图文设计师', '销售订单分析师', '现货销售分析师',
      '全网比价助手', 'TOP款分析师', '视频脚本大师', '企微沟通分析师', '跟进记录分析师', '商品问数/分货专家',
      '商品信息查询助手', '运动健康专家', '门店经营分析师', '综合画像分析师', 'AI标题大师', '链接分析师',
    ])
    await dialog.findAll('.cascade-col button').find(button => button.text() === '数据分析师')!.trigger('click')
    expect(expertTab().text()).toContain('数据分析师')
    expect(dialog.get('.filters').text()).toContain('22 条结果')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(20)
    await expertTab().trigger('click')
    await dialog.findAll('.cascade-col button').find(button => button.text() === '组货专家')!.trigger('click')
    expect(expertTab().text()).toContain('组货专家')
    expect(dialog.text()).toContain('没有找到符合筛选条件的消息')
    await tabs()[0]!.trigger('click')
    expect(expertTab().text()).toContain('业务专家')
    expect(dialog.get('#search-results-panel').attributes('aria-labelledby')).toBe('search-tab-all')

    await dialog.get('input[aria-label="搜索会话关键词"]').setValue('预约下周二')
    expect(dialog.findAll('[data-testid="search-result-message"]')).toHaveLength(11)
    expect(dialog.get('[data-testid="search-result-message"]').text()).toContain('工作日志')
    const matchedExcerpt = dialog.get('[data-testid="search-result-message"] .result-excerpt')
    expect(matchedExcerpt.text()).toContain('预约下周二专项培训会议')
    expect(matchedExcerpt.get('mark').text()).toBe('预约下周二')
    await dialog.get('[data-testid="search-result-message"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.params.sessionId).toBe('daily-auth')
    expect(router.currentRoute.value.query.message).toBeTruthy()
    expect(wrapper.find('[role="dialog"][aria-label="搜索会话"]').exists()).toBe(false)
  })

  it('opens a search result without highlighting or reordering the left conversation list', async () => {
    const { wrapper, router } = await mountAt('/chat')
    await wrapper.get('button[aria-label="筛选任务"]').trigger('click')
    await wrapper.get('button[aria-label="选择时间范围"]').trigger('click')
    const timeMenu = wrapper.get('[role="group"][aria-label="选择时间范围"]')
    expect(timeMenu.findAll('[data-testid="date-preset"]').map(card => card.text())).toEqual(['全部', '今日', '昨日', '近一周', '近一月'])
    // 快照只取会话列表项：复合选择器避开同用 session- 前缀的浮层控件（排序触发器等）
    const before = wrapper.findAll('.source-chat-sidebar__session[data-testid^="session-"]').map(row => row.attributes('data-testid'))
    await wrapper.get('button[aria-label="搜索会话"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="搜索会话"]')
    await dialog.get('[data-testid="search-result-message"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params.sessionId).toBe('daily-auth')
    expect(wrapper.findAll('.source-chat-sidebar__session[data-testid^="session-"]').map(row => row.attributes('data-testid'))).toEqual(before)
    expect(wrapper.get('[data-testid="session-daily-auth"]').classes()).not.toContain('source-chat-sidebar__session--active')

    await wrapper.get('[data-testid="session-daily-auth"] .source-chat-sidebar__session-main').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="session-daily-auth"]').classes()).toContain('source-chat-sidebar__session--active')
  })

  it('creates a daily quick prompt into its category and fills the composer on click', async () => {
    const { wrapper } = await mountAt('/chat')
    const composer = wrapper.get('[data-testid="hero-composer"]').element
    const bubbles = wrapper.get('[data-testid="quick-prompt-bubbles"]').element
    expect(
      composer.compareDocumentPosition(bubbles) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const quickStart = wrapper.get('[data-testid="quick-start-bar"]').element
    expect(
      quickStart.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    const dialog = await addQuickPrompt(wrapper, { name: '晨会速记', group: '协同办公', body: '整理今天晨会的结论与待办。' })
    expect(dialog.get('[data-testid="quick-prompt-limit-text"]').text()).toBe(
      `自定义 ${seededCustomCount + 1}/${customQuickPromptLimit}`,
    )
    await closeQuickPromptManager(wrapper)

    const created = wrapper
      .findAll('[data-testid="quick-prompt-bubble"]')
      .find((item) => item.text().includes('晨会速记'))
    expect(created).toBeTruthy()
    expect(wrapper.find('[role="dialog"][aria-label="快捷提示词"]').exists()).toBe(false)
    await created!.trigger('click')
    expect(
      (wrapper.get('textarea[aria-label="向小马提问"]').element as HTMLTextAreaElement).value,
    ).toBe('整理今天晨会的结论与待办。')
    expect(wrapper.find('[data-testid="conversation-log"]').exists()).toBe(false)
  })

  it('previews the quick prompt body in the composer on hover and only fills it on click', async () => {
    const { wrapper, router } = await mountAt('/chat')
    const composer = () => wrapper.get('textarea[aria-label="向小马提问"]')
    await composer().setValue('我原来的草稿')
    const bubble = wrapper.findAll('[data-testid="quick-prompt-bubble"]')[0]!
    const body = bubble.attributes('title')!

    await bubble.trigger('mouseenter')
    expect((composer().element as HTMLTextAreaElement).value).toBe(body)
    expect(composer().attributes('readonly')).toBeDefined()
    expect(composer().classes()).toContain('is-preview')

    await composer().trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/chat')

    await bubble.trigger('mouseleave')
    expect((composer().element as HTMLTextAreaElement).value).toBe('我原来的草稿')
    expect(composer().attributes('readonly')).toBeUndefined()

    await bubble.trigger('mouseenter')
    await bubble.trigger('click')
    expect((composer().element as HTMLTextAreaElement).value).toBe(`我原来的草稿 ${body}`)
    expect(composer().attributes('readonly')).toBeUndefined()
    expect(composer().classes()).not.toContain('is-preview')
  })

  it('previews an expert shortcut in the composer on hover and only fills it on click', async () => {
    const { wrapper, router } = await mountAt('/chat')
    await wrapper.get('button[data-mode="expert"]').trigger('click')
    await flushPromises()
    await wrapper.findAll('[data-testid="expert-card"] button')[0]!.trigger('click')
    await flushPromises()

    const composer = () => wrapper.get('textarea[aria-label="向小马提问"]')
    await composer().setValue('我原来的草稿')
    const pill = wrapper.get('[data-testid="expert-shortcut-row"] button')
    const shortcut = pill.attributes('title')!.replace('使用快捷入口：', '')

    await pill.trigger('mouseenter')
    expect((composer().element as HTMLTextAreaElement).value).toBe(shortcut)
    expect(composer().attributes('readonly')).toBeDefined()
    expect(composer().classes()).toContain('is-preview')

    await composer().trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/chat')

    await pill.trigger('mouseleave')
    expect((composer().element as HTMLTextAreaElement).value).toBe('我原来的草稿')
    expect(composer().attributes('readonly')).toBeUndefined()

    await pill.trigger('mouseenter')
    await pill.trigger('click')
    expect((composer().element as HTMLTextAreaElement).value).toBe(shortcut)
    expect(composer().attributes('readonly')).toBeUndefined()
    expect(composer().classes()).not.toContain('is-preview')
  })

  it('lists custom quick prompts before the system presets of their category', async () => {
    const { wrapper } = await mountAt('/chat')
    for (const [name, body] of [
      ['第一条', '第一条内容'],
      ['第二条', '第二条内容'],
    ] as const) {
      await addQuickPrompt(wrapper, { name, group: '数据分析', body })
    }
    await closeQuickPromptManager(wrapper)
    await wrapper.get('[data-testid="quick-start-group"][data-group="数据分析"]').trigger('click')
    expect(bubbleNames(wrapper)).toEqual([
      '店铺异常排查',
      '第一条',
      '第二条',
      '查今日销售',
      '分析动销',
      '查库存在途',
      '写个取数脚本',
      '修一下报错',
      '写个 SQL 查询',
    ])
  })

  it('edits an existing quick prompt without changing the total count', async () => {
    const { wrapper } = await mountAt('/chat')
    let dialog = await addQuickPrompt(wrapper, { name: '晨会速记', group: '内容创作', body: '整理今天晨会的结论与待办。' })
    const row = dialog.findAll('[data-testid="quick-prompt-row"]').find(item => item.text().includes('晨会速记'))!
    await row.get('[data-testid="quick-prompt-edit"]').trigger('click')
    const form = wrapper.get('[data-testid="quick-prompt-form"]')
    expect(form.text()).toContain('编辑提示词')
    expect(form.findAll('select[aria-label="提示词分类"] option').map(option => option.text())).toEqual(['协同办公', '数据分析', '内容创作', 'PPT制作', '选品找货', '知识检索'])
    await openQuickPromptForm(wrapper).fill({
      name: '晨会行动清单',
      group: '数据分析',
      body: '整理晨会结论、负责人和截止时间。',
    })
    await openQuickPromptForm(wrapper).save()

    dialog = wrapper.get('[role="dialog"][aria-label="快捷提示词"]')
    expect(dialog.get('[data-testid="quick-prompt-limit-text"]').text()).toBe(
      `自定义 ${seededCustomCount + 1}/${customQuickPromptLimit}`,
    )
    expect(dialog.text()).toContain('晨会行动清单')
    expect(dialog.text()).not.toContain('晨会速记')
    await closeQuickPromptManager(wrapper)
    await wrapper.get('[data-testid="quick-start-group"][data-group="数据分析"]').trigger('click')
    const bubble = wrapper.findAll('[data-testid="quick-prompt-bubble"]').find(item => item.text().includes('晨会行动清单'))!
    expect(bubble.attributes('title')).toBe('整理晨会结论、负责人和截止时间。')
  })

  it('matches the daily home hierarchy with category bubbles and the case template row', async () => {
    const { wrapper } = await mountAt('/chat')
    const welcome = wrapper.get('[data-testid="home-welcome"]')
    const switcher = wrapper.get('[data-testid="mode-switcher"]')
    const quickStart = wrapper.get('[data-testid="quick-start-bar"]')
    const composer = wrapper.get('[data-testid="hero-composer"]')
    const bubbles = wrapper.get('[data-testid="quick-prompt-bubbles"]')
    const cases = wrapper.get('[data-testid="home-case-block"]')
    expect(
      welcome.element.compareDocumentPosition(switcher.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      switcher.element.compareDocumentPosition(quickStart.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      quickStart.element.compareDocumentPosition(composer.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      composer.element.compareDocumentPosition(bubbles.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      bubbles.element.compareDocumentPosition(cases.element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(wrapper.findAll('[data-testid="quick-start-group"]').map((item) => item.text())).toEqual([
      '协同办公',
      '数据分析',
      '内容创作',
      'PPT制作',
      '选品找货',
      '知识检索',
    ])
    expect(bubbleNames(wrapper)).toEqual([
      '晨会待办跟进',
      '写会议纪要',
      '写一条通知',
      '发消息',
      '建待办',
      '建日程',
      '发起审批',
      '聊天消息总结',
      '搭个定时任务',
    ])
    expect(wrapper.find('[data-testid="home-featured-prompts"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="home-case-card"]')).toHaveLength(getDailyCases('协同办公').length)
    expect(cases.text()).toContain('不知道做什么，试试最佳实践案例')

    await wrapper.get('[data-testid="quick-start-group"][data-group="数据分析"]').trigger('click')
    expect(bubbleNames(wrapper)).toEqual([
      '店铺异常排查',
      '查今日销售',
      '分析动销',
      '查库存在途',
      '写个取数脚本',
      '修一下报错',
      '写个 SQL 查询',
    ])
    await wrapper.findAll('[data-testid="quick-prompt-bubble"]').find(item => item.text().includes('查今日销售'))!.trigger('click')
    const value = (wrapper.get('textarea[aria-label="向小马提问"]').element as HTMLTextAreaElement).value
    expect(value).toContain('查询今天的销售数据')
  })

  it('seeds mock quick prompts for every category', async () => {
    const { wrapper } = await mountAt('/chat')
    const groups: Array<[string, string[]]> = [
      ['内容创作', ['小红书种草文案', '写一份周报', '做张促销海报', '换一版视觉风格', '设计详情页版式', '设计朋友圈九宫格', '生成商品主图']],
      ['PPT制作', ['制作产品手卡', '制作方案 PPT', '制作品牌介绍', '制作商品画册']],
      ['选品找货', ['竞品爆款拆解', '查商品', '货盘筛选', '明星同款查找']],
      ['知识检索', ['查知识库', '网络查询', '商品知识查询']],
    ]
    for (const [group, names] of groups) {
      await wrapper.get(`[data-testid="quick-start-group"][data-group="${group}"]`).trigger('click')
      expect(bubbleNames(wrapper)).toEqual(names)
    }
  })

  it('marks custom quick prompts with the 自定义 tag on the home chips', async () => {
    const { wrapper } = await mountAt('/chat')
    const tagged = wrapper
      .findAll('[data-testid="quick-prompt-bubble"]')
      .filter((item) => item.find('[data-testid="quick-prompt-custom-tag"]').exists())
    expect(tagged.map((item) => item.get('.source-chat-home__prompt-pill-name').text())).toEqual(['晨会待办跟进'])
    expect(tagged[0]!.get('[data-testid="quick-prompt-custom-tag"]').text()).toBe('自定义')

    const dialog = await openQuickPromptManager(wrapper)
    expect(dialog.findAll('[data-testid="quick-prompt-custom-tag"]')).toHaveLength(seededCustomCount)
  })

  it('moves the case row with triangle buttons instead of a visible scrollbar', async () => {
    const { wrapper } = await mountAt('/chat')
    const row = wrapper.get('[data-testid="home-case-row"]').element as HTMLElement
    Object.defineProperties(row, {
      clientWidth: { configurable: true, value: 800 },
      scrollWidth: { configurable: true, value: 1200 },
      scrollLeft: { configurable: true, writable: true, value: 0 },
    })
    row.scrollBy = vi.fn(function (this: HTMLElement, options?: ScrollToOptions | number) {
      const left = typeof options === 'number' ? options : Number(options?.left ?? 0)
      this.scrollLeft += left
      this.dispatchEvent(new Event('scroll'))
    })
    row.dispatchEvent(new Event('scroll'))
    await flushPromises()

    expect(wrapper.get('[data-testid="home-case-prev"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="home-case-next"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="home-case-next"]').trigger('click')
    expect(row.scrollBy).toHaveBeenLastCalledWith({ left: 640, behavior: 'smooth' })
    expect(wrapper.get('[data-testid="home-case-prev"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="home-case-prev"]').trigger('click')
    expect(row.scrollBy).toHaveBeenLastCalledWith({ left: -640, behavior: 'smooth' })
  })

  it('enforces the custom quick prompt cap when saving quick prompts', async () => {
    const { wrapper } = await mountAt('/chat')
    const liveDialog = () => wrapper.get('[role="dialog"][aria-label="快捷提示词"]')
    const form = openQuickPromptForm(wrapper)
    await openQuickPromptManager(wrapper)
    for (let i = 0; i < customQuickPromptLimit - seededCustomCount + 2; i += 1) {
      await liveDialog().get('[data-testid="quick-prompt-create"]').trigger('click')
      await form.fill({ name: `补充 ${i + 1}`, body: `正文 ${i + 1}` })
      await form.save()
    }
    expect(liveDialog().get('[data-testid="quick-prompt-limit-text"]').text()).toBe(
      `自定义 ${customQuickPromptLimit}/${customQuickPromptLimit}`,
    )

    await liveDialog().get('[data-testid="quick-prompt-create"]').trigger('click')
    await form.fill({ name: '超出上限', body: '超出上限的内容' })
    await form.save()
    expect(liveDialog().findAll('[data-testid="quick-prompt-row"]')).toHaveLength(
      defaultDailyQuickPrompts.length + customQuickPromptLimit - seededCustomCount,
    )
    expect(liveDialog().text()).not.toContain('超出上限')

    await liveDialog().findAll('[data-testid="quick-prompt-row"]')[0]!.get('[data-testid="quick-prompt-edit"]').trigger('click')
    await form.fill({ name: '上限内编辑' })
    await form.save()
    expect(liveDialog().get('[data-testid="quick-prompt-limit-text"]').text()).toBe(
      `自定义 ${customQuickPromptLimit}/${customQuickPromptLimit}`,
    )
    expect(liveDialog().text()).toContain('上限内编辑')
    expect(liveDialog().text()).not.toContain('晨会待办跟进')
  })

  it('opens a case detail and fills its prompt into the composer', async () => {
    const { wrapper } = await mountAt('/chat')
    const target = getDailyCases('协同办公').find(item => item.prompt)!
    await wrapper.findAll('[data-testid="home-case-card"]').find(card => card.text().includes(target.title))!.trigger('click')
    const dialog = wrapper.get('[data-testid="case-detail-dialog"]')
    expect(dialog.text()).toContain(target.title)
    expect(dialog.get('[data-testid="case-detail-intro"]').text()).toBe(target.intro)
    expect(dialog.get('[data-testid="case-clone-count"]').text()).toBe(`${target.cloneCount} 人做同款`)
    expect(dialog.get('[data-testid="case-detail-prompt"]').text()).toContain(target.prompt.slice(0, 12))
    expect(dialog.text()).not.toContain('个产物')

    const textarea = wrapper.get('textarea[aria-label="向小马提问"]')
    await textarea.setValue('我原来的草稿')
    await dialog.get('[data-testid="case-use-button"]').trigger('click')
    expect((textarea.element as HTMLTextAreaElement).value).toContain(target.prompt.slice(0, 12))
    expect(wrapper.find('[data-testid="case-detail-dialog"]').exists()).toBe(false)
    const attachmentList = wrapper.get('[data-testid="home-attachment-list"]')
    const images = attachmentList.findAll('[data-testid="home-attachment-image"]')
    expect(images).toHaveLength(target.artifacts?.length ?? 0)
    expect(attachmentList.text()).toContain(target.artifacts![0].name)
    const caseTags = attachmentList.findAll('[data-testid="home-attachment-case-tag"]')
    expect(caseTags).toHaveLength(target.artifacts?.length ?? 0)
    expect(caseTags[0]!.text()).toBe('参考产物')
  })

  it('shows the case approach when a case has no public prompt', async () => {
    const { wrapper } = await mountAt('/chat')
    const target = getDailyCases('协同办公').find(item => !item.prompt)!
    await wrapper.findAll('[data-testid="home-case-card"]').find(card => card.text().includes(target.title))!.trigger('click')
    const dialog = wrapper.get('[data-testid="case-detail-dialog"]')
    expect(dialog.find('[data-testid="case-detail-prompt"]').exists()).toBe(false)
    expect(dialog.get('[data-testid="case-detail-approach"]').text()).toBe(target.approach)
    expect(dialog.find('[data-testid="case-use-button"]').exists()).toBe(false)
    expect(dialog.get('[data-testid="case-copy-approach-button"]').text()).toBe('复制做法')
  })

  it('switches the daily case row together with the quick-prompt category', async () => {
    const { wrapper } = await mountAt('/chat')
    const before = wrapper.findAll('[data-testid="home-case-card"]').map(card => card.text()).join('|')
    const expected = getDailyCases('数据分析')
    await wrapper.get('[data-testid="quick-start-group"][data-group="数据分析"]').trigger('click')
    await flushPromises()
    const cards = wrapper.findAll('[data-testid="home-case-card"]')
    expect(cards).toHaveLength(expected.length)
    expected.forEach((item, index) => expect(cards[index].text()).toContain(item.title))
    expect(before).not.toContain(expected[0].title)
  })

  it('renders the whole category without a cap', async () => {
    const { wrapper } = await mountAt('/chat')
    const dataCases = getDailyCases('数据分析')
    expect(dataCases.length).toBeGreaterThan(3)
    await wrapper.get('[data-testid="quick-start-group"][data-group="数据分析"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="home-case-card"]')).toHaveLength(dataCases.length)
    expect(getDailyCases('PPT制作').map(item => item.id).sort()).toEqual(['TM-042', 'TM-043', 'TM-045', 'TM-058'])
  })

  it('copies the prompt from the case detail', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      const { wrapper } = await mountAt('/chat')
      const target = getDailyCases('协同办公').find(item => item.prompt)!
      await wrapper.findAll('[data-testid="home-case-card"]').find(card => card.text().includes(target.title))!.trigger('click')
      await wrapper.get('[data-testid="case-copy-button"]').trigger('click')
      await flushPromises()
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining(target.prompt.slice(0, 12)))
      const copyButton = wrapper.get('[data-testid="case-copy-button"]')
      expect(copyButton.classes()).toContain('is-copied')
      expect(copyButton.attributes('aria-label')).toBe('提示词已复制')
    } finally {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
    }
  })

  // 收藏功能已移除，相关测试延至v2
//   it('starts a separate expert conversation after choosing a favorite expert', async () => {
//     seedFavorites()
//     const { wrapper, router } = await mountAt('/chat')
//     await wrapper.get('button[data-mode="expert"]').trigger('click')
//     await wrapper.findAll('[data-testid="expert-card"]')[0].trigger('click')
//     await wrapper.get('textarea[aria-label="向小马提问"]').setValue('帮我完成专项分析')
//     await wrapper.get('button[aria-label="发送"]').trigger('click')
//     await flushPromises()
//
//     expect(router.currentRoute.value.path).toMatch(/^\/chat\/expert-plan-/)
//     expect(wrapper.get('.answer-agent strong').text()).toBe('营销图文设计师')
//   })

//   it('shows the selected favorite expert shortcuts and prepends its own quick prompts', async () => {
//     seedFavorites()
//     const { wrapper } = await mountAt('/chat')
//     await wrapper.get('button[data-mode="expert"]').trigger('click')
//     await wrapper.get('[data-testid="expert-card"]').trigger('click')
//     const chosen = agents.find(agent => agent.id === 'biz-04')!
//     expect(wrapper.get('[data-testid="selected-expert-chip"]').text()).toContain(chosen.name)
//     expect(wrapper.get('[data-testid="quick-prompt-entry"]').text()).toContain(chosen.name + '专属')
//     expect(wrapper.get('[data-testid="expert-shortcut-grid"]').findAll('button').map(button => button.text())).toEqual(chosen.quickCommands)
//
//     const dialog = await openCreatePrompt(wrapper)
//     await dialog.get('input[aria-label="提示语名称"]').setValue('周经营复盘')
//     await dialog.get('textarea[aria-label="提示语内容"]').setValue('分析本周经营指标和异常原因')
//     await dialog.trigger('submit')
//     await closeQuickPromptList(wrapper)
//
//     const expertButtons = wrapper.get('[data-testid="expert-shortcut-grid"]').findAll('button')
//     expect(expertButtons[0].attributes('data-testid')).toBe('user-quick-prompt-card')
//     expect(expertButtons[0].text()).toContain('周经营复盘')
//     await expertButtons[0].trigger('click')
//     expect((wrapper.get('textarea[aria-label="向小马提问"]').element as HTMLTextAreaElement).value).toBe('分析本周经营指标和异常原因')
//   })

  it('shows prototype case templates for experts with default configurations', async () => {
    const { wrapper } = await mountAt('/chat')
    await wrapper.get('button[data-mode="expert"]').trigger('click')
    await wrapper.get('button[aria-label^="选择全网比价助手"]').trigger('click')
    await flushPromises()

    const block = wrapper.get('[data-testid="home-case-block"]')
    expect(block.text()).toContain('不知道做什么，试试最佳实践案例')
    expect(block.findAll('[data-testid="home-case-card"]')).toHaveLength(3)
    expect(block.text()).toContain('品牌系列比价')
    expect(block.text()).toContain('货号批量比价')
  })

  it('shows configured case templates only for the selected expert', async () => {
    const expert = expertAgents.find(agent => agent.id === 'biz-07')!
    expert.capabilities = { ...expert.capabilities, caseTemplateIds: ['TM-035', 'TM-029'] }
    const { wrapper } = await mountAt('/chat')
    await wrapper.get('button[data-mode="expert"]').trigger('click')
    expect(wrapper.find('[data-testid="home-case-block"]').exists()).toBe(false)
    await wrapper.get('button[aria-label^="选择全网比价助手"]').trigger('click')
    await flushPromises()

    const block = wrapper.get('[data-testid="home-case-block"]')
    expect(block.text()).toContain('不知道做什么，试试最佳实践案例')
    expect(block.findAll('[data-testid="home-case-card"]')).toHaveLength(2)
    await block.findAll('[data-testid="home-case-card"]')[0].trigger('click')
    expect(wrapper.get('[data-testid="case-detail-dialog"]').text()).toContain('货号批量比价')
  })

  it('isolates newly created quick prompts by mode', async () => {
    const { wrapper } = await mountAt('/chat')
    await addQuickPrompt(wrapper, { name: '仅日常可见', group: '协同办公', body: '日常提示语内容' })
    await closeQuickPromptManager(wrapper)
    expect(wrapper.text()).toContain('仅日常可见')
    await wrapper.get('button[data-mode="expert"]').trigger('click')
    expect(wrapper.find('[data-testid="quick-prompt-bubbles"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('仅日常可见')
    await wrapper.get('button[data-mode="daily"]').trigger('click')
    expect(wrapper.text()).toContain('仅日常可见')
  })

  it('shows three contextual follow-ups and consumes them after a click', async () => {
    const { wrapper } = await mountAt('/chat/daily-auth')
    const suggestions = wrapper.get('[data-testid="context-suggestions"]')
    expect(suggestions.findAll('button')).toHaveLength(3)
    const selected = suggestions.findAll('button')[0].text()
    await suggestions.findAll('button')[0].trigger('click')
    expect(wrapper.find('[data-testid="context-suggestions"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="sent-follow-up"]').text()).toContain(selected)
  })
})


