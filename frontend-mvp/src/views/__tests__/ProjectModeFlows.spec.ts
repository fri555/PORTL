import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type DOMWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import SourceChatView from '@/views/SourceChatView.vue'
import { resolveSessionSystemPrompt, useAIChat } from '@/composables/useAIChat'
import { getHistoricalExpert } from '@/utils/expertPrototypeStore'
import {
  PROJECT_NAME_ISSUE_LABEL,
  PROJECT_NAME_MAX_LENGTH,
  composeSessionSystemPrompt,
  useProjectsStore,
  validateProjectName,
  type ArtifactFile,
  type Project,
} from '@/stores/projects'

const wrappers: ReturnType<typeof mount>[] = []

function makeProject(id: string, name: string, sessionIds: string[] = [], systemPrompt?: string): Project {
  return { id, name, sessionIds, createdAt: '2026-11-01 09:00', updatedAt: '2026-11-02 09:00', ...(systemPrompt ? { systemPrompt } : {}) }
}
function projectFile(id: string, projectId: string, name: string, category: ArtifactFile['category']): ArtifactFile {
  return { id, name, size: '12.0 KB', kind: category === 'image' ? 'PNG' : 'XLSX', scope: 'project', projectId, category, createdAt: '2026-11-03 09:00', available: true }
}
function sessionFile(id: string, sessionId: string, name: string): ArtifactFile {
  return { id, name, size: '8.0 KB', kind: 'PDF', scope: 'session', sessionId, createdAt: '2026-11-03 09:00', available: true }
}

/** 项目 store 是模块级单例，每条用例前显式重置到已知状态。 */
function resetStore(projects: Project[], files: ArtifactFile[]) {
  const store = useProjectsStore()
  // 手动顺序写入 sortOrder 后项目区就以手动顺序为准，不清掉会泄漏到下一条用例。
  store.projects = projects.map(project => ({ ...project, sortOrder: undefined }))
  store.files = files
  store.promptSnapshots = {}
  store.activeProjectId = ''
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/chat', name: 'chat', component: SourceChatView },
      { path: '/chat/:sessionId', name: 'chat-session', component: SourceChatView },
    ],
  })
}

async function mountAt(path: string) {
  const router = makeRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount({ template: '<router-view />' }, {
    attachTo: document.body,
    global: { plugins: [router], stubs: { Teleport: true } },
  })
  wrappers.push(wrapper)
  await flushPromises()
  return { wrapper, router }
}

/** 菜单项查找：根可以是整个 wrapper 也可以是菜单子树，用最小结构类型同时接住 VueWrapper 与 DOMWrapper。 */
function menuItem(scope: { findAll: (...args: any[]) => unknown[] }, label: string): DOMWrapper<Element> {
  const items = scope.findAll('[role="menuitem"]') as DOMWrapper<Element>[]
  const hit = items.find(item => item.text().includes(label))
  if (!hit) throw new Error(`menu item not found: ${label}`)
  return hit
}

/** 项目分组沿用线上默认收起，需要看文件夹卡片时先点标题展开。 */
async function openProjectGroup(wrapper: { get: (selector: string) => { attributes: (key: string) => string | undefined; trigger: (type: string) => Promise<unknown> } }) {
  const toggle = wrapper.get('[data-testid="project-group"] .group-toggle')
  if (toggle.attributes('aria-expanded') === 'false') await toggle.trigger('click')
  await flushPromises()
}

describe('天马智擎项目模式（增删改查 / 项目提示词 / 资源池）', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    window.history.replaceState({}, '', '/')
    resetStore([
      makeProject('project-a', '经营分析', ['expert-top-status', 'expert-sales-change'], '先给结论再给数据口径。'),
      makeProject('project-b', '供应链协同'),
    ], [
      projectFile('file-a1', 'project-a', '重点货号.xlsx', 'file'),
      projectFile('file-a2', 'project-a', '主图对照.png', 'image'),
      projectFile('file-a3', 'project-a', '钉钉经营台账', 'cloud'),
      projectFile('file-b1', 'project-b', '周报.pdf', undefined),
      sessionFile('file-s1', 'expert-top-status', '会话内历史报告.pdf'),
    ])
  })
  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('名称校验覆盖空值、超长与同层重名，且不再回落「未命名项目」', () => {
    const store = useProjectsStore()
    expect(store.createProject('   ')).toEqual({ ok: false, reason: 'empty' })
    expect(store.createProject('一二三四五六七八九十一二三四五六七八九十一二三四五六')).toEqual({ ok: false, reason: 'too_long' })
    expect(store.createProject('  经营分析  ')).toEqual({ ok: false, reason: 'duplicate' })
    expect(store.projects.some(project => project.name === '未命名项目')).toBe(false)

    const created = store.createProject('  新项目  ')
    expect(created.ok).toBe(true)
    expect(created.project?.name).toBe('新项目')

    // 重命名沿用同一套规则：改成自身当前名称不算重名，改撞别的项目名要报错
    expect(store.renameProject('project-a', '经营分析')).toEqual({ ok: true })
    expect(store.renameProject('project-a', '')).toEqual({ ok: false, reason: 'empty' })
    expect(store.renameProject('project-a', '新项目')).toEqual({ ok: false, reason: 'duplicate' })
    expect(store.renameProject('project-a', '经营分析复盘')).toEqual({ ok: true })
    expect(store.projects.find(project => project.id === 'project-a')?.name).toBe('经营分析复盘')
  })

  it('名称边界为 20 字符，逐字符相同才算重名', () => {
    expect(validateProjectName('一'.repeat(PROJECT_NAME_MAX_LENGTH), []).ok).toBe(true)
    expect(validateProjectName('一'.repeat(PROJECT_NAME_MAX_LENGTH + 1), []).reason).toBe('too_long')
    expect(validateProjectName('ABC', ['abc']).ok).toBe(true)
    expect(validateProjectName('ABC', ['ABC ']).reason).toBe('duplicate')
  })

  it('删除项目只解散分组：项目提示词快照与资源池文件保留，会话保留并变为未分组', () => {
    const store = useProjectsStore()
    store.putSessionPromptSnapshot('expert-top-status', 'project-a', composeSessionSystemPrompt('智能体基础提示词', '项目补充提示词'))
    store.removeProject('project-a')

    expect(store.projects.some(project => project.id === 'project-a')).toBe(false)
    // 项目提示词快照与资源池文件不随分组解散而清除
    expect(store.sessionPromptSnapshot('expert-top-status')?.systemPrompt).toContain('项目补充提示词')
    expect(store.files.filter(file => file.scope === 'project' && file.projectId === 'project-a').map(file => file.id))
      .toEqual(['file-a1', 'file-a2', 'file-a3'])
    expect(store.files.map(file => file.id)).toEqual(['file-a1', 'file-a2', 'file-a3', 'file-b1', 'file-s1'])
    // 会话本身没有被删除，只是不再有归属，即未分组
    expect(store.projectOfSession('expert-top-status')).toBeUndefined()
    expect(store.sessionFiles('expert-top-status').map(file => file.id)).toEqual(['file-s1'])
  })

  it('仅项目内新建会话固化提示词快照，且拼接顺序是智能体系统提示词在前', async () => {
    const store = useProjectsStore()
    const { router } = await mountAt('/chat?sidebar=1&project=project-a')
    const panel = store.projects.find(project => project.id === 'project-a')!
    panel.systemPrompt = '项目补充：所有金额保留两位小数'

    const panelWrapper = wrappers[wrappers.length - 1]!.get('[data-testid="project-detail"]')
    await panelWrapper.findAll('button').find(button => button.text().includes('新建对话'))!.trigger('click')
    await flushPromises()

    const sessionId = router.currentRoute.value.params.sessionId as string
    expect(sessionId).toMatch(/^project-chat-/)
    const snapshot = store.sessionPromptSnapshot(sessionId)
    const agentPrompt = useAIChat().config.value.systemPrompt.trim()
    expect(snapshot?.projectId).toBe('project-a')
    expect(snapshot?.systemPrompt).toContain(agentPrompt.slice(0, 20))
    expect(snapshot?.systemPrompt).toContain('项目补充：所有金额保留两位小数')
    expect(snapshot!.systemPrompt.indexOf(agentPrompt)).toBeLessThan(snapshot!.systemPrompt.indexOf('项目补充：所有金额保留两位小数'))
    expect(snapshot!.systemPrompt).toContain('## 项目补充提示词')
  })

  it('移入的存量会话不被追加提示词，其历史文件也不进资源池', async () => {
    const store = useProjectsStore()
    const { wrapper } = await mountAt('/chat?sidebar=1&project=project-a')
    const panel = wrapper.get('[data-testid="project-detail"]')

    await panel.get('select[aria-label="选择要移入的会话"]').setValue('daily-auth')
    await panel.findAll('button').find(button => button.text().includes('移入项目'))!.trigger('click')
    await flushPromises()

    expect(store.projects.find(project => project.id === 'project-a')?.sessionIds).toContain('daily-auth')
    expect(store.sessionPromptSnapshot('daily-auth')).toBeUndefined()
    expect(store.projectSharedFiles('project-a').map(file => file.name)).not.toContain('会话内历史报告.pdf')
    // 归属变了但会话内文件仍留在会话自己名下
    expect(store.sessionFiles('expert-top-status').map(file => file.id)).toEqual(['file-s1'])
  })

  it('资源池提供文件/图片/云端资源三类入口，条目点击即删、不弹二次确认', async () => {
    const store = useProjectsStore()
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => false)
    const { wrapper } = await mountAt('/chat?sidebar=1&project=project-a')
    const panel = wrapper.get('[data-testid="project-detail"]')

    expect(panel.find('[data-testid="resource-add-file"]').exists()).toBe(true)
    expect(panel.find('[data-testid="resource-add-image"]').exists()).toBe(true)
    expect(panel.find('[data-testid="resource-add-cloud"]').exists()).toBe(true)

    await panel.get('[data-testid="resource-add-image"]').trigger('click')
    await panel.get('[data-testid="resource-add-cloud"]').trigger('click')
    const categories = store.projectSharedFiles('project-a').map(file => file.category ?? 'file')
    expect(categories).toContain('image')
    expect(categories).toContain('cloud')

    const target = store.projectSharedFiles('project-a')[0]!
    await panel.get(`[data-testid="resource-remove-${target.id}"]`).trigger('click')
    expect(store.projectSharedFiles('project-a').some(file => file.id === target.id)).toBe(false)
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
  })

  it('项目提示词落库并只展示字符计数，不设长度上限', async () => {
    const store = useProjectsStore()
    const { wrapper } = await mountAt('/chat?sidebar=1&project=project-a')
    const panel = wrapper.get('[data-testid="project-detail"]')
    const input = panel.get('[data-testid="project-prompt-input"]')

    expect(input.attributes('maxlength')).toBeUndefined()
    const longText = '补充要求：'.repeat(200)
    await input.setValue(longText)
    await flushPromises()

    expect(store.projects.find(project => project.id === 'project-a')?.systemPrompt).toBe(longText)
    expect(panel.get('[data-testid="project-prompt-count"]').text()).toContain(`${Array.from(longText).length} 字符`)
    expect(panel.text()).toContain('仅对项目内新建会话生效，拼接在智能体系统提示词之后；已移入的对话不追加')
  })

  it('侧栏视觉顺序为置顶/项目/最近，旧锚点与项目入口全部保留', async () => {
    const { wrapper } = await mountAt('/chat?sidebar=1')
    const heading = wrapper.get('#daily-session-heading')
    expect(heading.text()).toContain('最近')
    expect(heading.text()).not.toContain('全部会话')
    expect(wrapper.find('[data-testid="all-sessions-group"]').exists()).toBe(true)
    expect(wrapper.find('#all-session-heading').exists()).toBe(true)
    expect(wrapper.find('[data-testid="project-group"]').exists()).toBe(true)

    const pinnedGroup = wrapper.get('[data-testid="pinned-group"]').element
    const projectGroup = wrapper.get('[data-testid="project-group"]').element
    const looseGroup = wrapper.get('[data-testid="all-sessions-group"]').element
    expect(getComputedStyle(pinnedGroup).order).toBe('1')
    expect(getComputedStyle(projectGroup).order).toBe('2')
    expect(getComputedStyle(looseGroup).order).toBe('3')
  })

  it('项目「更多」菜单承载重命名/删除，删除弹窗使用权威文案并带任务计数', async () => {
    const store = useProjectsStore()
    const { wrapper } = await mountAt('/chat?sidebar=1')
    const renameDialog = () => wrapper.get('[role="dialog"][aria-label="重命名项目"]')
    const nameInput = () => renameDialog().get('input[aria-label="项目名称"]')
    const confirmDialog = () => wrapper.get('[role="alertdialog"][aria-label="删除项目确认"]')

    // 项目区默认收起，展开后才展示项目行
    const heading = () => wrapper.get('[data-testid="project-group"] .group-toggle')
    expect(heading().attributes('aria-label')).toBe('展开项目')
    await openProjectGroup(wrapper)
    expect(heading().attributes('aria-label')).toBe('收起项目')
    expect(wrapper.get('[data-testid="project-project-a"] [data-testid="project-card-toggle"]').attributes('title')).toBe('经营分析')

    await wrapper.get('[data-testid="project-menu-trigger-project-a"]').trigger('click')
    const menu = wrapper.get('[data-testid="project-menu-project-a"]')
    expect(menu.text()).toContain('重命名')
    expect(menu.text()).not.toContain('移动')
    expect(menu.text()).toContain('删除')

    await menuItem(menu, '重命名').trigger('click')
    // Teleport 被 stub 后弹窗子树会在每次重渲染时重建，因此每步都重新取节点。
    expect(nameInput().attributes('maxlength')).toBe('20')

    await nameInput().setValue('')
    expect(renameDialog().get('[data-testid="project-name-count"]').text()).toBe('0 / 20')
    expect(renameDialog().get('[data-testid="project-name-error"]').text()).toBe('请输入项目名称。')
    expect(renameDialog().get('[data-testid="project-form-submit"]').attributes('disabled')).toBeDefined()

    await nameInput().setValue('一二三四五六七八九十一二三四五六七八九十一二三四五六')
    expect(renameDialog().get('[data-testid="project-name-error"]').text()).toBe(`项目名称最多 ${PROJECT_NAME_MAX_LENGTH} 个字符。`)

    await nameInput().setValue('供应链协同')
    expect(renameDialog().get('[data-testid="project-name-error"]').text()).toBe('已有同名项目，请更换名称。')
    expect(renameDialog().get('[data-testid="project-form-submit"]').attributes('disabled')).toBeDefined()

    await nameInput().setValue('重点货号复盘')
    expect(renameDialog().find('[data-testid="project-name-error"]').exists()).toBe(false)
    await renameDialog().get('[data-testid="project-form-submit"]').trigger('click')
    await flushPromises()
    expect(store.projects.find(project => project.id === 'project-a')?.name).toBe('重点货号复盘')
    expect(wrapper.find('[role="dialog"][aria-label="重命名项目"]').exists()).toBe(false)

    await wrapper.get('[data-testid="project-menu-trigger-project-a"]').trigger('click')
    await menuItem(wrapper.get('[data-testid="project-menu-project-a"]'), '删除').trigger('click')
    expect(confirmDialog().get('[data-testid="delete-project-desc"]').text())
      .toBe('删除后该项目将被删除，项目内的任务将保留并移入最近。此操作不可撤销。')
    expect(confirmDialog().get('[data-testid="delete-project-count"]').text()).toBe('本项目包含 2 个任务')
    expect(confirmDialog().text()).not.toContain('资源池')
    expect(confirmDialog().text()).not.toContain('项目提示词')
    expect(confirmDialog().get('[data-testid="delete-project-confirm"]').text()).toBe('删除项目')
    await confirmDialog().get('[data-testid="delete-project-confirm"]').trigger('click')
    await flushPromises()

    expect(store.projects.some(project => project.id === 'project-a')).toBe(false)
    expect(store.files.filter(file => file.scope === 'project' && file.projectId === 'project-a')).toHaveLength(3)
    expect(wrapper.find('[data-testid="project-project-a"]').exists()).toBe(false)
    const looseGroup = wrapper.get('[data-testid="all-sessions-group"]')
    expect(looseGroup.find('[data-testid="session-expert-top-status"]').exists()).toBe(true)
  })

  it('重命名不存在的项目返回 not_found，其余三态语义不变', () => {
    const store = useProjectsStore()
    expect(store.renameProject('project-missing', '任意名称')).toEqual({ ok: false, reason: 'not_found' })
    expect(PROJECT_NAME_ISSUE_LABEL.not_found).toBe('项目不存在或已被删除，请刷新后重试。')

    // 其余校验语义保持原样：空值 / 超长 / 同层重名
    expect(store.validateName('  ').reason).toBe('empty')
    expect(store.validateName('一'.repeat(PROJECT_NAME_MAX_LENGTH + 1)).reason).toBe('too_long')
    expect(store.validateName('经营分析').reason).toBe('duplicate')
    expect(store.validateName('重点货号复盘').reason).toBeUndefined()
  })

  it('任务「更多 › 移动」级联子菜单移入项目：只改归属，不提示共享文件', async () => {
    const store = useProjectsStore()
    const { wrapper } = await mountAt('/chat?sidebar=1')
    const looseGroup = wrapper.get('[data-testid="all-sessions-group"]')
    // 最近默认只展示 5 条，目标任务落在首页之外时先「查看更多」补齐
    if (looseGroup.find('.group-pagination button').exists()) await looseGroup.get('.group-pagination button').trigger('click')
    const row = wrapper.get('[data-testid="session-daily-document"]')
    await row.get('[aria-label="更多操作"]').trigger('click')
    const menu = wrapper.get('[data-testid="session-row-menu"]')
    expect(menu.text()).toContain('移动')
    // Teleport 被 stub 后菜单子树在每次重渲染时重建，因此每步都从 wrapper 重新取节点。
    await wrapper.get('[data-testid="session-move-entry"]').trigger('click')

    const submenu = wrapper.get('[data-testid="session-move-submenu"]')
    expect(submenu.find('[data-testid="move-folder-project-a"]').exists()).toBe(true)
    expect(submenu.find('[data-testid="move-folder-project-b"]').exists()).toBe(true)
    expect(submenu.text()).not.toContain('共享文件')
    await wrapper.get('[data-testid="move-folder-project-a"]').trigger('click')
    await flushPromises()

    expect(store.projectOfSession('daily-document')?.id).toBe('project-a')
    expect(store.sessionPromptSnapshot('daily-document')).toBeUndefined()
    expect(store.projectSharedFiles('project-a')).toHaveLength(3)
    expect(wrapper.get('[data-testid="all-sessions-group"]').find('[data-testid="session-daily-document"]').exists()).toBe(false)
    await openProjectGroup(wrapper)
    expect(store.projects.find(project => project.id === 'project-a')?.sessionIds).toContain('daily-document')
  })

  it('点项目行只展开收起：可同时展开多个，不进项目主页', async () => {
    const { wrapper, router } = await mountAt('/chat?sidebar=1')
    await openProjectGroup(wrapper)
    const cardA = wrapper.get('[data-testid="project-project-a"]')
    const cardB = wrapper.get('[data-testid="project-project-b"]')
    const toggle = (card: typeof cardA) => card.get('[data-testid="project-card-toggle"]')
    const rows = (card: typeof cardA) => card.findAll('.project-card__session-row')

    // 项目区展开后项目行仍默认收起，只暴露名称
    expect(rows(cardA)).toHaveLength(0)
    expect(toggle(cardA).attributes('aria-expanded')).toBe('false')

    await toggle(cardA).trigger('click')
    expect(rows(cardA)).toHaveLength(2)
    expect(toggle(cardA).attributes('aria-expanded')).toBe('true')

    await toggle(cardB).trigger('click')
    // 空项目展开后显示空态文案，且不影响已展开的项目
    expect(cardB.get('[data-testid="project-empty-folder"]').text()).toBe('暂无任务')
    expect(toggle(cardB).attributes('aria-expanded')).toBe('true')
    await toggle(cardA).trigger('click')
    expect(rows(cardA)).toHaveLength(0)
    expect(toggle(cardB).attributes('aria-expanded')).toBe('true')

    // 空项目同样可以收起
    await toggle(cardB).trigger('click')
    expect(cardB.find('[data-testid="project-empty-folder"]').exists()).toBe(false)
    expect(toggle(cardB).attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="project-detail"]').exists()).toBe(false)
    expect(router.currentRoute.value.query.project).toBeUndefined()
  })

  it('项目菜单只有重命名与删除，项目顺序按项目内最新任务时间倒序、无任务时取项目创建时间，且不提供手动调整', async () => {
    const store = useProjectsStore()
    store.projects = [
      { id: 'project-late', name: '早建立·无任务', sessionIds: [], createdAt: '2026-01-01 09:00', updatedAt: '2026-11-30 09:00' },
      { id: 'project-fresh', name: '新建立·无任务', sessionIds: [], createdAt: '2026-11-20 09:00', updatedAt: '2026-11-21 09:00' },
      { id: 'project-with-task', name: '有任务', sessionIds: ['expert-sales-change'], createdAt: '2026-01-02 09:00', updatedAt: '2026-01-03 09:00' },
    ]
    const { wrapper } = await mountAt('/chat?sidebar=1')
    await openProjectGroup(wrapper)
    const cardIds = () => wrapper.findAll('[data-testid^="project-project-"]').map(el => el.attributes('data-testid')!.replace('project-', ''))
    // 有任务的项目取项目内最新任务时间；无任务的项目取项目创建时间，与 updatedAt 无关
    expect(cardIds()).toEqual(['project-with-task', 'project-fresh', 'project-late'])

    await wrapper.get('[data-testid="project-menu-trigger-project-late"]').trigger('click')
    const menu = wrapper.get('[data-testid="project-menu-project-late"]')
    expect(menu.findAll('button').map(button => button.text().trim())).toEqual(['重命名', '删除'])
    expect(menu.find('[data-testid="project-move-entry"]').exists()).toBe(false)
    expect(cardIds()).toEqual(['project-with-task', 'project-fresh', 'project-late'])
  })

  it('新建项目：无项目时只展示「创建新项目」入口，创建后自动展开并给出任务空态', async () => {
    const store = useProjectsStore()
    store.projects = []
    const { wrapper, router } = await mountAt('/chat?sidebar=1')
    // 无项目时标题行只留「项目」标签，不提供收起、全部展开、新建与筛选入口
    expect(wrapper.find('[data-testid="project-group"] .group-toggle').exists()).toBe(false)
    expect(wrapper.find('[data-testid="project-expand-all"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="new-project-entry"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="session-filter-trigger-project"]').exists()).toBe(false)
    const createEntry = () => wrapper.get('[data-testid="project-empty-group"]')
    expect(createEntry().text()).toBe('创建新项目')
    expect(createEntry().attributes('aria-label')).toBe('创建新项目')

    await createEntry().trigger('click')
    const createDialog = () => wrapper.get('[role="dialog"][aria-label="新建项目"]')
    expect(createDialog().get('[data-testid="project-name-count"]').text()).toBe('0 / 20')
    await createDialog().get('input[aria-label="项目名称"]').setValue('双十一大促')
    await createDialog().get('[data-testid="project-form-submit"]').trigger('click')
    await flushPromises()

    const created = store.projects.find(project => project.name === '双十一大促')
    expect(created).toBeTruthy()
    expect(router.currentRoute.value.query.project).toBeUndefined()
    expect(wrapper.find('[data-testid="project-detail"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="project-empty-folder"]').text()).toBe('暂无任务')
  })

  it('无项目时「移动」子菜单只留「新建项目」，建好即把该任务移入', async () => {
    const store = useProjectsStore()
    store.projects = []
    const { wrapper } = await mountAt('/chat?sidebar=1')
    const looseGroup = wrapper.get('[data-testid="all-sessions-group"]')
    if (looseGroup.find('.group-pagination button').exists()) await looseGroup.get('.group-pagination button').trigger('click')
    const row = wrapper.get('[data-testid="session-daily-document"]')
    await row.get('[aria-label="更多操作"]').trigger('click')
    await wrapper.get('[data-testid="session-move-entry"]').trigger('click')

    const submenu = wrapper.get('[data-testid="session-move-submenu"]')
    expect(submenu.findAll('[data-testid^="move-folder-"]')).toHaveLength(0)
    expect(submenu.get('[data-testid="move-create-project"]').text()).toContain('新建项目')

    await wrapper.get('[data-testid="move-create-project"]').trigger('click')
    await flushPromises()
    const createDialog = () => wrapper.get('[role="dialog"][aria-label="新建项目"]')
    expect(createDialog().text()).toContain('创建后会把所选任务移入该项目。')
    await createDialog().get('input[aria-label="项目名称"]').setValue('会议纪要归档')
    await createDialog().get('[data-testid="project-form-submit"]').trigger('click')
    await flushPromises()

    const created = store.projects.find(project => project.name === '会议纪要归档')
    expect(created?.sessionIds).toEqual(['daily-document'])
    expect(store.projectOfSession('daily-document')?.id).toBe(created?.id)
  })

  it('项目行「＋」常显，点击即在该项目内新建任务', async () => {
    const store = useProjectsStore()
    const { wrapper, router } = await mountAt('/chat?sidebar=1')
    await openProjectGroup(wrapper)

    const add = wrapper.get('[data-testid="project-new-session-project-a"]')
    expect(add.attributes('aria-label')).toBe('在「经营分析」中新建任务')
    await add.trigger('click')
    await flushPromises()

    const sessionId = router.currentRoute.value.params.sessionId as string
    expect(sessionId).toMatch(/^project-chat-/)
    expect(store.projects.find(project => project.id === 'project-a')?.sessionIds).toContain(sessionId)
  })

  it('会话级请求装配只对项目内新建会话追加项目提示词，不写回全局配置', async () => {
    const store = useProjectsStore()
    const ai = useAIChat()
    const originalConfig = { ...ai.config.value }
    const bodies: Record<string, any>[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')))
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '已收到' } }] }),
      } as unknown as Response
    }))

    const agentPrompt = '你是天马AI门户的方案中心主管智能体。'
    const projectPrompt = '项目补充：所有金额保留两位小数。'
    // 项目内新建会话：创建时已固化「智能体原提示词 → 项目提示词」的拼接快照
    const snapshot = composeSessionSystemPrompt(agentPrompt, projectPrompt)
    expect(snapshot).toBe(`${agentPrompt}\n\n## 项目补充提示词\n${projectPrompt}`)
    store.putSessionPromptSnapshot('project-new-session', 'project-a', snapshot)
    // 移入会话：只改归属，永远不会有快照
    store.addSessionToProject('moved-session', 'project-a')

    expect(resolveSessionSystemPrompt('project-new-session')).toBe(snapshot)
    expect(resolveSessionSystemPrompt('moved-session')).toBeUndefined()
    expect(resolveSessionSystemPrompt(undefined)).toBeUndefined()

    // 非模拟模式会逐步 sleep，这里用问候语命中最短思考链，并放宽本用例超时。
    // 自纠（属本轮新增用例的校正、非历史断言改写）：原先手工 createConversation() 再显式传 sessionId
    // 才能命中装配，掩盖了真实链路的键空间断裂。键空间统一后快照 key 就是会话 id，
    // 这里改用界面同款的 ensureConversation 绑定，发消息不再手传 sessionId。
    const send = (sessionId?: string) => {
      if (sessionId) ai.ensureConversation(sessionId, '装配用例')
      else ai.createConversation('装配用例')
      return ai.sendMessage('你好')
    }

    try {
      ai.updateConfig({
        provider: 'openai-compatible',
        apiBase: 'https://prototype.test/v1',
        apiKey: 'test-key',
        model: 'prototype-model',
        systemPrompt: agentPrompt,
      })
      await send('project-new-session')
      await send('moved-session')
      await send()

      const openaiBodies = bodies.slice()
      expect(openaiBodies).toHaveLength(3)
      // 项目内新建会话：system 段就是快照，智能体原提示词在前、项目提示词在后
      expect(openaiBodies[0]!.messages[0]).toEqual({ role: 'system', content: snapshot })
      expect(snapshot.indexOf(agentPrompt)).toBeLessThan(snapshot.indexOf(projectPrompt))
      // 移入会话与非项目会话：请求体与改动前逐字一致，不含任何项目内容
      expect(openaiBodies[1]!.messages[0]).toEqual({ role: 'system', content: agentPrompt })
      expect(openaiBodies[2]!.messages[0]).toEqual({ role: 'system', content: agentPrompt })
      expect(JSON.stringify(openaiBodies[1]!.messages)).not.toContain('项目补充')
      expect(JSON.stringify(openaiBodies[2]!.messages)).not.toContain('项目补充')

      // anthropic 分支走 body.system，同样只对该会话生效，拼接顺序不变
      bodies.length = 0
      ai.updateConfig({ provider: 'anthropic', apiBase: 'https://anthropic.test' })
      await send('project-new-session')
      await send('moved-session')
      expect(bodies[0]!.system).toBe(snapshot)
      expect(bodies[1]!.system).toBe(agentPrompt)

      // 全局单例配置未被会话级装配改写，不会泄漏到其它会话
      expect(ai.config.value.systemPrompt).toBe(agentPrompt)
      expect(ai.config.value.systemPrompt).not.toContain('项目补充提示词')
    } finally {
      ai.updateConfig(originalConfig)
      vi.unstubAllGlobals()
    }
  }, 20_000)

  it('真实链路：项目面板新建对话后，发消息路径不传任何 id 也能命中快照装配', async () => {
    const store = useProjectsStore()
    const ai = useAIChat()
    const originalConfig = { ...ai.config.value }
    const bodies: Record<string, any>[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body ?? '{}')))
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: '已收到' } }] }),
      } as unknown as Response
    }))

    const { wrapper, router } = await mountAt('/chat?sidebar=1&project=project-a')
    const panel = wrapper.get('[data-testid="project-detail"]')
    await panel.get('[data-testid="project-prompt-input"]').setValue('项目补充：所有金额保留两位小数。')
    await panel.findAll('button').find(button => button.text().includes('新建对话'))!.trigger('click')
    await flushPromises()

    // 界面入口创建的项目会话：快照 key 就是路由里的界面会话 id
    const sessionKey = router.currentRoute.value.params.sessionId as string
    expect(sessionKey).toMatch(/^project-chat-/)
    const snapshot = store.sessionPromptSnapshot(sessionKey)
    expect(snapshot?.projectId).toBe('project-a')
    expect(snapshot?.systemPrompt).toBe(composeSessionSystemPrompt(ai.config.value.systemPrompt.trim(), '项目补充：所有金额保留两位小数。'))

    try {
      ai.updateConfig({ provider: 'openai-compatible', apiBase: 'https://prototype.test/v1', apiKey: 'test-key', model: 'prototype-model' })
      // 关键断言：不传 conversationId、不传 sessionId，装配必须靠「会话 id＝快照 key」的可信来源命中
      await ai.sendMessage('你好')
      expect(bodies).toHaveLength(1)
      expect(bodies[0]!.messages[0]).toEqual({ role: 'system', content: snapshot!.systemPrompt })
      // 项目补充段只随请求下发，不写回全局配置
      expect(ai.config.value.systemPrompt).not.toContain('项目补充')
    } finally {
      ai.updateConfig(originalConfig)
      vi.unstubAllGlobals()
    }
  }, 20_000)

  it('真实链路：带专家进入项目再新建对话，快照取该专家已发布的系统提示词而非默认', async () => {
    const store = useProjectsStore()
    const ai = useAIChat()
    const expert = getHistoricalExpert('ag01')
    // 前提守卫：若该专家已发布提示词为空，本用例将退化成默认回落、失去意义
    const expertPrompt = expert?.systemPrompt?.trim() ?? ''
    expect(expertPrompt.length).toBeGreaterThan(0)

    const { wrapper, router } = await mountAt('/chat?sidebar=1&project=project-a&agent=ag01')
    const panel = wrapper.get('[data-testid="project-detail"]')
    await panel.get('[data-testid="project-prompt-input"]').setValue('项目补充：先给结论。')
    await panel.findAll('button').find(button => button.text().includes('新建对话'))!.trigger('click')
    await flushPromises()

    const sessionKey = router.currentRoute.value.params.sessionId as string
    const snapshot = store.sessionPromptSnapshot(sessionKey)!
    expect(snapshot.systemPrompt.startsWith(expertPrompt)).toBe(true)
    expect(snapshot.systemPrompt).toContain('## 项目补充提示词')
    expect(snapshot.systemPrompt).toContain('项目补充：先给结论。')
    // 不再恒回落默认系统提示词（与 resolveAgentSystemPrompt 的既有口径注释一致）
    expect(snapshot.systemPrompt).not.toContain(ai.config.value.systemPrompt.trim().slice(0, 20))
  })

  it('编辑项目提示词只落库内容，不刷新 updatedAt、不重排侧栏项目卡片', async () => {
    const store = useProjectsStore()
    const { wrapper } = await mountAt('/chat?sidebar=1&project=project-a')
    const project = store.projects.find(item => item.id === 'project-a')!
    const updatedAtBefore = project.updatedAt
    const orderBefore = store.projectList.map(item => item.id)

    const panel = wrapper.get('[data-testid="project-detail"]')
    await panel.get('[data-testid="project-prompt-input"]').setValue('逐字符输入：口径先行。')
    await flushPromises()

    // 即时落库保留（既有 R8 行为），但提示词编辑不算项目活跃信号
    expect(project.systemPrompt).toBe('逐字符输入：口径先行。')
    expect(project.updatedAt).toBe(updatedAtBefore)
    expect(store.projectList.map(item => item.id)).toEqual(orderBefore)
  })
})
