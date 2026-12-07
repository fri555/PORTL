import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsManagementView from '@/views/SettingsManagementView.vue'
import { useAppStore } from '@/stores/app'
import { mockUser } from '@/mock/user'
import { getExpertDraft, saveExpertDraft } from '@/utils/expertPrototypeStore'
import { createQuickPromptCategory, quickPromptCategories } from '@/utils/quickPromptCategoryStore'
import { prototypeCases } from '@/utils/casePrototypeStore'

vi.mock('@/utils/caseAssets', async importOriginal => ({
  ...(await importOriginal<typeof import('@/utils/caseAssets')>()),
  readCaseImage: vi.fn(async (file: File) => ({ id: 'case-image-1', name: file.name, size: file.size, dataUrl: 'data:image/png;base64,iVBORw0KGgo=' })),
}))

async function mountSettings(path = '/settings/agents', attachTo?: HTMLElement) {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().login({ ...mockUser, id: 'u_001', role: 'admin' })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/settings', component: SettingsManagementView },
      { path: '/settings/quota', component: SettingsManagementView },
      { path: '/settings/models', component: SettingsManagementView },
      { path: '/settings/tools', component: SettingsManagementView },
      { path: '/settings/agents', component: SettingsManagementView },
    ],
  })
  router.push(path)
  await router.isReady()
  return mount(SettingsManagementView, { attachTo, global: { plugins: [pinia, router] } })
}

async function uploadCaseImage(wrapper: Awaited<ReturnType<typeof mountSettings>>) {
  const input = wrapper.get('input[type="file"][accept="image/png,image/jpeg,image/webp,image/gif"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['x'], 'cover.png', { type: 'image/png' })] })
  await input.trigger('change')
  await flushPromises()
}

describe('SettingsManagementView', () => {
  it('opens the agent management workspace from /settings/agents', async () => {
    const wrapper = await mountSettings('/settings/agents')

    expect(wrapper.get('[data-testid="settings-production-shell"]').classes()).toContain('bg-[#f5f5f6]')
    expect(wrapper.get('[data-testid="settings-production-card"]').classes()).toContain('rounded-lg')
    expect(wrapper.text()).toContain('智能体管理')
    expect(wrapper.text()).toContain('创建智能体')
    expect(wrapper.text()).toContain('耶虎')
    expect(wrapper.text()).toContain('组货专家')
  })

  it('keeps the production list controls compact and interactive', async () => {
    const wrapper = await mountSettings('/settings/agents')

    expect(wrapper.get('[data-testid="settings-list-head"]').classes()).toContain('h-10')
    expect(wrapper.get('[data-testid="settings-agent-row-daily-assistant"]').classes()).toContain('h-14')

    const statusSwitch = wrapper.get('[data-testid="settings-agent-switch-daily-assistant"]')
    expect(statusSwitch.attributes('aria-checked')).toBe('true')
    await statusSwitch.trigger('click')
    expect(statusSwitch.attributes('aria-checked')).toBe('false')
    expect(wrapper.get('[data-testid="settings-agent-row-daily-assistant"]').text()).toContain('已停用')

    await wrapper.get('input[placeholder="搜索智能体名称..."]').setValue('组货专家')
    await wrapper.get('button[aria-label="查询智能体"]').trigger('click')
    expect(wrapper.find('[data-testid="settings-agent-row-daily-assistant"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="settings-agent-row-biz-02"]').exists()).toBe(true)

    await wrapper.get('button[aria-label="清空智能体筛选"]').trigger('click')
    expect(wrapper.find('[data-testid="settings-agent-row-daily-assistant"]').exists()).toBe(true)
  })

  it('opens the production-aligned agent editor with case templates in step four', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const createButton = wrapper.findAll('button').find((button) => button.text().includes('创建智能体'))

    expect(createButton).toBeTruthy()
    await createButton!.trigger('click')

    expect(wrapper.text()).toContain('基础设定')
    expect(wrapper.text()).toContain('角色设定')
    expect(wrapper.text()).toContain('能力扩展')
    expect(wrapper.text()).toContain('快速上手')
    expect(wrapper.text()).toContain('模型配置')
    expect(wrapper.text()).toContain('适用部门')
    expect(wrapper.text()).toContain('接入系统标签')
    expect(wrapper.text()).toContain('最多选择 3 个')
  })

  it('only shows cases configured for the current agent in the merged step', async () => {
    const wrapper = await mountSettings('/settings/agents')
    await wrapper.findAll('button').find(button => button.text().includes('创建智能体'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    await flushPromises()

    const step = wrapper.get('[data-testid="agent-case-template-step"]')
    expect(step.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(0)
    expect(step.text()).toContain('暂无案例')
  })

  it('keeps the configured case templates of an expert snapshot', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-biz-02"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')

    expect(wrapper.get('[data-testid="agent-case-template-step"]').text()).toContain('组货方案生成')

    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('使用说明'))!.trigger('click')
    await wrapper.findAll('button').find(button => button.text() === '保存')!.trigger('click')
    await flushPromises()

    const saved = JSON.parse(localStorage.getItem('tianma.prototype.expert-publications.v1') ?? '{}')
    expect(saved['biz-02'].published.capabilities.caseTemplateIds).toEqual(['TM-028', 'TM-031', 'TM-032', 'TM-034'])
    expect(wrapper.find('[data-testid="agent-settings-form"]').exists()).toBe(false)
  })

  it('normalizes invalid and duplicate case template ids when editing an expert', async () => {
    const original = getExpertDraft('biz-03')!
    expect(saveExpertDraft({
      ...original,
      capabilities: { ...original.capabilities, caseTemplateIds: ['missing-case', 'TM-035', 'TM-035'] },
    })).toBeNull()

    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-biz-03"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')

    expect(wrapper.get('[data-testid="agent-case-template-step"]').text()).toContain('货号批量比价')
    saveExpertDraft(original)
  })

  it('maintains Yehu cases without listing global cases', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-daily-assistant"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')

    const categories = wrapper.get('[data-testid="agent-shared-categories"]')
    expect(categories.findAll('button[data-testid^="agent-category-"]').map(button => button.text()).slice(0, 6)).toEqual(['协同办公', '数据分析', '内容创作', 'PPT制作', '选品找货', '知识检索'])
    expect(wrapper.get('[data-testid="agent-category-协同办公"]').classes()).toContain('bg-blue-50')
    // 页签行只负责切换：改名、删除、新增都不在行内
    expect(categories.find('[data-testid^="category-edit-"]').exists()).toBe(false)
    expect(categories.find('[data-testid^="category-delete-"]').exists()).toBe(false)
    expect(categories.find('[data-testid="agent-add-category"]').exists()).toBe(false)
    expect(categories.find('[data-testid="agent-manage-categories"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(7)
    await wrapper.get('[data-testid="agent-category-数据分析"]').trigger('click')
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(4)

    await wrapper.get('[data-testid="agent-manage-categories"]').trigger('click')
    await wrapper.get('[data-testid="agent-add-category"]').trigger('click')
    await wrapper.get('[data-testid="agent-new-category"]').setValue('协同办公')
    await wrapper.get('[data-testid="agent-category-confirm"]').trigger('click')
    expect(wrapper.get('[data-testid="category-add-error"]').text()).toContain('已有同名分类')
    expect(wrapper.find('[data-testid="agent-new-category"]').exists()).toBe(true)
    await wrapper.get('[data-testid="agent-new-category"]').setValue('经营分析')
    await wrapper.get('[data-testid="agent-category-confirm"]').trigger('click')
    expect(wrapper.get('[data-testid="agent-category-经营分析"]').classes()).toContain('bg-blue-50')
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(0)
    expect(localStorage.getItem('tianma.prototype.quick-prompt-categories.v2')).toContain('经营分析')
    await wrapper.get('[data-testid="category-manage-close"]').trigger('click')
    expect(wrapper.find('[data-testid="category-manage-dialog"]').exists()).toBe(false)

    await wrapper.get('[data-testid="agent-category-协同办公"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')
    expect(wrapper.find('[data-testid="agent-case-field-agent"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="agent-case-field-tag"]').element).toHaveProperty('tagName', 'SELECT')
    expect(wrapper.find('[data-testid="agent-case-field-subcategory"]').exists()).toBe(false)
    expect((wrapper.get('[data-testid="agent-case-field-category"]').element as HTMLInputElement).value).toBe('协同办公')
    expect(wrapper.find('[data-testid="agent-case-field-dept"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="agent-case-field-intro"]').attributes('maxlength')).toBe('200')
    expect(wrapper.get('[data-testid="agent-case-user-trigger"]').text()).toContain('请选择执行人')
    await wrapper.get('[data-testid="agent-case-user-trigger"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-user"]').setValue('东')
    expect(wrapper.get('[data-testid="agent-case-user-options"]').text()).toContain('东离')
    await wrapper.findAll('[data-testid="agent-case-user-option"]').find(option => option.text() === '东离')!.trigger('click')
    expect(wrapper.get('[data-testid="agent-case-user-trigger"]').text()).toContain('东离')
    expect(wrapper.find('[data-testid="agent-case-user-options"]').exists()).toBe(false)
    expect(wrapper.find('input[aria-label="上传案例图片"]').exists()).toBe(true)
    expect(wrapper.find('input[aria-label="上传案例产物文件"]').exists()).toBe(true)
  })

  async function openYehuQuickStart() {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-daily-assistant"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    return wrapper
  }

  it('renames a shared category and its prompts and cases follow', async () => {
    const wrapper = await openYehuQuickStart()
    await wrapper.get('[data-testid="agent-category-数据分析"]').trigger('click')
    expect(wrapper.get('[data-testid="agent-category-数据分析"]').classes()).toContain('bg-blue-50')
    await wrapper.get('[data-testid="agent-manage-categories"]').trigger('click')
    await wrapper.get('[data-testid="category-edit-数据分析"]').trigger('click')
    expect(wrapper.get('[data-testid="category-rename-input"]').attributes('maxlength')).toBe('8')
    await wrapper.get('[data-testid="category-rename-input"]').setValue('复盘分析')
    await wrapper.get('[data-testid="category-rename-confirm"]').trigger('click')

    expect(wrapper.find('[data-testid="agent-category-数据分析"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="agent-category-复盘分析"]').classes()).toContain('bg-blue-50')
    // 该分类下的 4 个案例跟着新分类走，选中态没有丢内容
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(4)
    expect(localStorage.getItem('tianma.prototype.quick-prompt-categories.v2')).toContain('复盘分析')

    // 改名撞已有分类时拒绝：输入框保留可继续改，列表不变
    await wrapper.get('[data-testid="category-edit-复盘分析"]').trigger('click')
    await wrapper.get('[data-testid="category-rename-input"]').setValue('内容创作')
    await wrapper.get('[data-testid="category-rename-confirm"]').trigger('click')
    expect(wrapper.findAll('[data-testid="category-rename-input"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="category-rename-error"]').text()).toContain('已有同名分类')
    // 经营分析是上一条用例新建的，这里只核对原有分类的顺序未被替换式改名打乱
    expect([...quickPromptCategories].filter(name => name !== '经营分析')).toEqual(['协同办公', '复盘分析', '内容创作', 'PPT制作', '选品找货', '知识检索'])
    await wrapper.get('[data-testid="category-rename-cancel"]').trigger('click')
    expect(wrapper.find('[data-testid="category-rename-input"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="agent-category-复盘分析"]').exists()).toBe(true)

    // 改回原名，避免污染同文件后续用例
    await wrapper.get('[data-testid="category-edit-复盘分析"]').trigger('click')
    await wrapper.get('[data-testid="category-rename-input"]').setValue('数据分析')
    await wrapper.get('[data-testid="category-rename-confirm"]').trigger('click')
    expect(wrapper.find('[data-testid="agent-category-复盘分析"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="agent-category-数据分析"]').exists()).toBe(true)
    await wrapper.get('[data-testid="category-manage-close"]').trigger('click')
  })

  it('asks before deleting a category and removes its cases with it', async () => {
    const categorySnapshot = [...quickPromptCategories]
    const caseSnapshot = prototypeCases.map(item => ({ ...item }))
    const wrapper = await openYehuQuickStart()
    try {
      await wrapper.get('[data-testid="agent-manage-categories"]').trigger('click')
      await wrapper.get('[data-testid="category-delete-PPT制作"]').trigger('click')
      const dialog = wrapper.get('[data-testid="category-delete-dialog"]')
      expect(dialog.text()).toContain('删除分类「PPT制作」？')
      expect(dialog.text()).toContain('该分类下的快捷提示词和案例会同时删除')
      expect(dialog.text()).toContain('不可恢复')

      await wrapper.get('[data-testid="category-delete-cancel"]').trigger('click')
      expect(wrapper.find('[data-testid="category-delete-dialog"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="agent-category-PPT制作"]').exists()).toBe(true)

      await wrapper.get('[data-testid="agent-category-PPT制作"]').trigger('click')
      await wrapper.get('[data-testid="category-delete-PPT制作"]').trigger('click')
      await wrapper.get('[data-testid="category-delete-confirm"]').trigger('click')
      expect(wrapper.find('[data-testid="agent-category-PPT制作"]').exists()).toBe(false)
      // 删掉当前选中分类后落到剩余第一个，页面不留空
      expect(wrapper.get('[data-testid="agent-category-协同办公"]').classes()).toContain('bg-blue-50')
      expect(quickPromptCategories).not.toContain('PPT制作')
      expect((JSON.parse(localStorage.getItem('tianma.prototype.quick-prompt-categories.v2') ?? '{}') as { categories: string[] }).categories).not.toContain('PPT制作')
      expect(prototypeCases.filter(item => item.category === 'PPT制作')).toHaveLength(0)
    } finally {
      createQuickPromptCategory('PPT制作')
      quickPromptCategories.splice(0, quickPromptCategories.length, ...categorySnapshot)
      prototypeCases.splice(0, prototypeCases.length, ...caseSnapshot)
    }
  })


  it('prefills the prompt dialog category from the active filter and creates a category inside the dialog', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-daily-assistant"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')

    expect(wrapper.get('[data-testid="agent-shared-categories"]').text()).toContain('协同办公')
    expect(wrapper.get('[data-testid="agent-shared-categories"]').text()).toContain('知识检索')

    await wrapper.get('[data-testid="agent-category-知识检索"]').trigger('click')
    await wrapper.get('[data-testid="agent-prompt-add"]').trigger('click')
    const promptCategory = wrapper.get('[data-testid="agent-prompt-field-group"]')
    expect((promptCategory.element as HTMLInputElement).value).toBe('知识检索')
    await promptCategory.trigger('focus')
    expect(wrapper.findAll('[data-testid="agent-prompt-field-group-option"]').length).toBeGreaterThan(0)

    await promptCategory.setValue('门店运营')
    await wrapper.get('[data-testid="agent-prompt-field-group-create"]').trigger('click')
    expect((wrapper.get('[data-testid="agent-prompt-field-group"]').element as HTMLInputElement).value).toBe('门店运营')

    await wrapper.get('input[placeholder="用于在列表中快速识别该提示词"]').setValue('门店周报')
    await wrapper.get('textarea[placeholder="填写用户可直接复用的提示词内容，需要用户调整的使用【】标出"]').setValue('按门店输出上周经营周报')
    await wrapper.findAll('button').find(button => button.text() === '确定')!.trigger('click')
    expect(wrapper.get('[data-testid="agent-shared-categories"]').text()).toContain('门店运营')
    expect(wrapper.get('[data-testid="agent-category-门店运营"]').classes()).toContain('bg-blue-50')
    expect(wrapper.text()).toContain('门店周报')
  })

  it('saves a Yehu case into the category chosen in the dialog', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-daily-assistant"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')

    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-category"]').setValue('直播复盘')
    await wrapper.get('[data-testid="agent-case-field-category-create"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-title"]').setValue('直播复盘案例')
    await wrapper.get('[data-testid="agent-case-field-intro"]').setValue('把直播数据整理成复盘。')
    await wrapper.get('[data-testid="agent-case-field-value"]').setValue('复盘从 1 天压到 1 小时')
    await wrapper.get('[data-testid="agent-case-user-trigger"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-user"]').setValue('东')
    await wrapper.findAll('[data-testid="agent-case-user-option"]').find(option => option.text() === '东离')!.trigger('click')
    await wrapper.get('[data-testid="agent-case-field-prompt"]').setValue('帮我复盘这场直播')
    await uploadCaseImage(wrapper)
    await wrapper.get('[data-testid="agent-case-confirm"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="agent-category-直播复盘"]').classes()).toContain('bg-blue-50')
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]').map(option => option.text())).toEqual([expect.stringContaining('直播复盘案例')])
  })

  it('selects a hit from the category combobox and reverts unmatched input on blur', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const row = wrapper.get('[data-testid="settings-agent-row-daily-assistant"]')
    await row.get('button[aria-label="更多操作"]').trigger('click')
    await row.findAll('[role="menuitem"]').find(button => button.text().includes('编辑'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')

    const field = wrapper.get('[data-testid="agent-case-field-category"]')
    await field.setValue('数据分析')
    const options = wrapper.findAll('[data-testid="agent-case-field-category-option"]')
    expect(options.map(option => option.text())).toEqual(['数据分析'])
    expect(wrapper.find('[data-testid="agent-case-field-category-create"]').exists()).toBe(false)
    await options[0]!.trigger('click')
    expect((wrapper.get('[data-testid="agent-case-field-category"]').element as HTMLInputElement).value).toBe('数据分析')

    await field.setValue('临时输入')
    expect(wrapper.get('[data-testid="agent-case-field-category-create"]').text()).toContain('临时输入')
    await field.trigger('blur')
    expect((wrapper.get('[data-testid="agent-case-field-category"]').element as HTMLInputElement).value).toBe('数据分析')
    expect(localStorage.getItem('tianma.prototype.quick-prompt-categories.v2') ?? '').not.toContain('临时输入')

    await field.setValue('季度复盘')
    await field.trigger('keyup', { key: 'Enter' })
    await flushPromises()
    expect((wrapper.get('[data-testid="agent-case-field-category"]').element as HTMLInputElement).value).toBe('季度复盘')
    expect(localStorage.getItem('tianma.prototype.quick-prompt-categories.v2') ?? '').toContain('季度复盘')
  })


  it('adds and edits only the configured cases of a new agent', async () => {
    const wrapper = await mountSettings('/settings/agents')
    await wrapper.findAll('button').find(button => button.text().includes('创建智能体'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')
    expect(wrapper.find('[data-testid="agent-case-field-category"]').exists()).toBe(false)
    await wrapper.get('[data-testid="agent-case-field-title"]').setValue('新增案例：周会纪要')
    await wrapper.get('[data-testid="agent-case-field-intro"]').setValue('把周会录音整理成结构化纪要。')
    await wrapper.get('[data-testid="agent-case-field-value"]').setValue('纪要整理从 2 小时压到 10 分钟')
    await wrapper.get('[data-testid="agent-case-user-trigger"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-user"]').setValue('东')
    await wrapper.findAll('[data-testid="agent-case-user-option"]').find(option => option.text() === '东离')!.trigger('click')
    await wrapper.get('[data-testid="agent-case-field-prompt"]').setValue('帮我把周会录音整理成纪要和待办')
    await uploadCaseImage(wrapper)
    await wrapper.get('[data-testid="agent-case-confirm"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(1)
    const created = wrapper.findAll('[data-testid^="agent-case-option-"]').find(option => option.text().includes('新增案例：周会纪要'))!
    expect(created.findAll('button[aria-label^="编辑案例模板"]')).toHaveLength(1)
    expect(created.findAll('button[aria-label^="删除案例模板"]')).toHaveLength(1)

    await wrapper.findAll('[data-testid^="agent-case-option-"]').find(option => option.text().includes('新增案例：周会纪要'))!.get('button[aria-label^="编辑案例模板"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-title"]').setValue('新增案例：周会纪要（改）')
    await wrapper.get('[data-testid="agent-case-confirm"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('新增案例：周会纪要（改）')

    await wrapper.findAll('[data-testid^="agent-case-option-"]').find(option => option.text().includes('新增案例：周会纪要（改）'))!.get('button[aria-label^="删除案例模板"]').trigger('click')
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(0)
  })

  it('blocks saving a case until every required field is filled and focuses the first missing field', async () => {
    const wrapper = await mountSettings('/settings/agents', document.body)
    await wrapper.findAll('button').find(button => button.text().includes('创建智能体'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-confirm"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="agent-case-modal"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="agent-case-option-"]')).toHaveLength(0)
    expect(wrapper.get('[data-testid="agent-case-field-title"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-field-intro"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-field-value"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-user-trigger"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-field-prompt"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-image-dropzone"]').classes()).toContain('usage-invalid')
    expect(wrapper.get('[data-testid="agent-case-field-tag"]').classes()).not.toContain('usage-invalid')
    expect(document.activeElement).toBe(wrapper.get('[data-testid="agent-case-field-title"]').element)
  })

  it('truncates a case title to 20 characters when saving', async () => {
    const wrapper = await mountSettings('/settings/agents')
    await wrapper.findAll('button').find(button => button.text().includes('创建智能体'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find(button => button.text().includes('快速上手'))!.trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="agent-case-add"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-title"]').setValue('一二三四五六七八九十一二三四五六七八九十甲乙丙')
    await wrapper.get('[data-testid="agent-case-field-intro"]').setValue('把周会录音整理成结构化纪要。')
    await wrapper.get('[data-testid="agent-case-field-value"]').setValue('纪要整理从 2 小时压到 10 分钟')
    await wrapper.get('[data-testid="agent-case-user-trigger"]').trigger('click')
    await wrapper.get('[data-testid="agent-case-field-user"]').setValue('东')
    await wrapper.findAll('[data-testid="agent-case-user-option"]').find(option => option.text() === '东离')!.trigger('click')
    await wrapper.get('[data-testid="agent-case-field-prompt"]').setValue('帮我把周会录音整理成纪要和待办')
    await uploadCaseImage(wrapper)
    await wrapper.get('[data-testid="agent-case-confirm"]').trigger('click')
    await flushPromises()

    const created = wrapper.findAll('[data-testid^="agent-case-option-"]').find(option => option.text().includes('一二三四五六七八九十一二三四五六七八九十'))
    expect(created?.exists()).toBe(true)
    expect(created!.text()).not.toContain('甲乙丙')
  })

  it('uses a wider card workspace for tool and skill selection', async () => {
    const wrapper = await mountSettings('/settings/agents')
    await wrapper.findAll('button').find((button) => button.text().includes('创建智能体'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find((button) => button.text().includes('能力扩展'))!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="agent-settings-form"]').attributes('data-layout')).toBe('wide')
    expect(wrapper.get('[data-testid="tool-card-grid"]').attributes('data-layout')).toBe('cards')
    expect(wrapper.get('[data-testid="skill-card-grid"]').attributes('data-layout')).toBe('cards')
    expect(wrapper.get('[data-testid="tool-card-grid"]').findAll('button').length).toBeGreaterThan(1)
    expect(wrapper.get('[data-testid="skill-card-grid"]').findAll('[data-testid^="settings-skill-"]').length).toBeGreaterThan(1)
  })

  it('edits usage instructions as four plain labeled fields without grouped cards', async () => {
    const wrapper = await mountSettings('/settings/agents')
    const createButton = wrapper.findAll('button').find((button) => button.text().includes('创建智能体'))
    await createButton!.trigger('click')
    const usageTab = wrapper.findAll('[role="tab"]').find((button) => button.text().includes('使用说明'))
    await usageTab!.trigger('click')

    expect(wrapper.find('textarea[aria-label="使用说明"]').exists()).toBe(false)
    const usageForm = wrapper.get('.usage-form-fields')
    expect(usageForm.findAll('[data-testid^="usage-field-"]')).toHaveLength(4)
    const labels = [
      ['systems', '能力标签'],
      ['input', '输入要求'],
      ['output', '输出形式'],
      ['limits', '使用限制'],
    ]
    for (const [field, label] of labels) {
      const control = usageForm.get('[data-testid="usage-field-' + field + '"]')
      expect(control.element.closest('label')?.textContent).toContain(label)
    }
    expect(usageForm.findAll('section, fieldset, h3')).toHaveLength(0)
    expect(wrapper.findAll('h3').map(node => node.text())).not.toContain('能力范围')
    expect(wrapper.findAll('h3').map(node => node.text())).not.toContain('能力边界')
  })

  it('keeps the sidebar selection synced with settings sub-routes', async () => {
    const wrapper = await mountSettings('/settings/agents')
    await wrapper.vm.$router.push('/settings/models')
    await flushPromises()

    expect(wrapper.vm.$route.path).toBe('/settings/models')
    expect(wrapper.text()).toContain('模型管理')
    expect(wrapper.text()).toContain('接入模型')
  })
})




