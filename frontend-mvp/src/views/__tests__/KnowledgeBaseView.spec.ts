import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { toRaw } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import JSZip from 'jszip'
import { toast } from 'vue-sonner'
import { useAppStore } from '@/stores/app'
import { mockUser } from '@/mock/user'
import KnowledgeBaseView from '@/views/KnowledgeBaseView.vue'
import KnowledgeDialogs from '@/components/knowledge/source-clone/KnowledgeDialogs.vue'
import KnowledgeTable from '@/components/knowledge/source-clone/KnowledgeTable.vue'
import MoveFilesDialog from '@/components/knowledge/source-clone/MoveFilesDialog.vue'
import KnowledgeAccessPanel from '@/components/knowledge/source-clone/KnowledgeAccessPanel.vue'
import KnowledgeInsightsPanel from '@/components/knowledge/source-clone/KnowledgeInsightsPanel.vue'
import DingTalkDocumentImport from '@/components/knowledge/source-clone/DingTalkDocumentImport.vue'
import BatchMoveResultDialog from '@/components/knowledge/source-clone/BatchMoveResultDialog.vue'
import { boundDingTalkIdentity, personalDingTalkDocuments } from '@/components/knowledge/source-clone/dingtalkPrototype'
import type { DingTalkImportTask, SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

describe('KnowledgeBaseView source clone', () => {
  let wrapper: ReturnType<typeof mount>

  beforeEach(() => {
    vi.mocked(toast.error).mockClear()
    vi.mocked(toast.warning).mockClear()
    const pinia = createPinia(); setActivePinia(pinia); useAppStore().login({ ...mockUser, role: 'admin' })
    wrapper = mount(KnowledgeBaseView, {
      attachTo: document.body,
      global: { plugins: [pinia], stubs: { Teleport: true } },
    })
  })

  afterEach(() => wrapper.unmount())

  it('renders local mock knowledge bases in the captured four-column shell', () => {
    const rows = wrapper.findAll('[data-testid="knowledge-kb-row"]')
    expect(rows).toHaveLength(12)
    expect(rows[0].text()).toContain('集团制度知识库')
    expect(rows[0].text()).toContain('朝暮')
    expect(rows[11].text()).toContain('人力培训知识库')
    expect(wrapper.text()).not.toContain('权限04')
    expect(wrapper.get('[data-testid="knowledge-table-header"]').text()).toContain('名称')
    expect(wrapper.get('[data-testid="knowledge-table-header"]').text()).toContain('所有者')
    expect(wrapper.get('[data-testid="knowledge-table-header"]').text()).toContain('创建时间')
    expect(wrapper.get('[data-testid="knowledge-table-header"]').text()).toContain('操作')
    expect(wrapper.get('[data-testid="knowledge-table-header"]').text()).not.toContain('最近访问')
  })

  it('switches the top-right actions between all knowledge bases, a knowledge base, and a folder', async () => {
    const row = wrapper.get('[data-testid="knowledge-action-row"]')
    const topLevelLabels = () => row.findAll('button').filter((button) => {
      const parent = button.element.parentElement
      return parent === row.element || parent?.classList.contains('create-menu')
    }).map(button => button.attributes('aria-label'))
    expect(topLevelLabels()).toEqual(['知识接入', '小智问答', '全局图谱', '本体管理', '数据源管理', '新建'])
    expect(row.find('button[aria-label="上传"]').exists()).toBe(false)

    await row.get('button[aria-label="新建"]').trigger('click')
    expect(row.get('[role="menu"][aria-label="新建菜单"]').findAll('[role="menuitem"]').map(item => item.attributes('aria-label'))).toEqual(['新建知识库'])

    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    expect(topLevelLabels()).toEqual(['知识接入', '小智问答', '全局图谱', '本体管理', '数据源管理', '上传', '新建'])
    await row.get('button[aria-label="新建"]').trigger('click')
    expect(row.get('[role="menu"][aria-label="新建菜单"]').findAll('[role="menuitem"]').map(item => item.attributes('aria-label'))).toEqual(['新建文件夹'])
    await row.get('button[aria-label="上传"]').trigger('click')
    expect(row.get('[role="menu"][aria-label="上传菜单"]').findAll('[role="menuitem"]').map(item => item.attributes('aria-label'))).toEqual(['上传文件', '从钉钉导入'])

    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    expect(topLevelLabels()).toEqual(['知识接入', '小智问答', '全局图谱', '本体管理', '数据源管理', '上传'])
    expect(row.find('button[aria-label="新建"]').exists()).toBe(false)
  })

  it('does not resurrect removed legacy source grants after saving platform permissions', async () => {
    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]').find(item => item.text().includes('权限'))!.trigger('click')
    const dialog = wrapper.getComponent(KnowledgeDialogs)
    const target = dialog.props('target')!
    target.permission = { owner: '朝暮', members: ['向阳'], roles: { 向阳: 'READER' }, syncedRoles: { 清晖: 'MANAGER' }, inheritParent: false, revision: 1 }
    dialog.vm.$emit('permission', { resourceId: target.id, owner: '朝暮', members: ['向阳'], roles: { 向阳: 'READER' }, inheritParent: false, revision: 2 })
    await flushPromises()
    expect(target.permission?.syncedRoles).toBeUndefined()
    expect(target.permission?.roles).toEqual({ 向阳: 'READER' })
    expect(target.permission?.members).not.toContain('清晖')
  })

  it('opens the exact source sidebar and switches spaces', async () => {
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    expect(sidebar.get('button[aria-label="新建"]').text()).toContain('新建')
    expect(sidebar.get('button[aria-label="上传"]').text()).toContain('上传')
    await sidebar.get('button[aria-label="新建"]').trigger('click')
    expect(sidebar.get('[aria-label="新建菜单"]').text()).toContain('新建知识库')
    expect(sidebar.text()).toContain('公共空间')
    expect(sidebar.text()).toContain('个人空间')
    expect(sidebar.text()).toContain('集团制度知识库')

    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    expect(sidebar.text()).toContain('人事制度')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    expect(sidebar.text()).toContain('考勤管理制度_v3.pdf')

    await sidebar.get('button[aria-label="个人空间"]').trigger('click')
    expect(sidebar.get('button[aria-label="个人空间"]').attributes('aria-selected')).toBe('true')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(4)
    expect(wrapper.text()).toContain('我的客户资料')
  })

  it('opens top-right prototype panels and returns to all knowledge bases', async () => {
    const actions = wrapper.get('[data-testid="knowledge-action-row"]')
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    expect(sidebar.find('[data-testid="knowledge-panel-nav"]').exists()).toBe(false)
    expect(sidebar.find('button[aria-label="全局图谱"]').exists()).toBe(false)
    expect(sidebar.find('button[aria-label="本体管理"]').exists()).toBe(false)

    await actions.get('button[aria-label="全局图谱"]').trigger('click')
    const graph = wrapper.getComponent(KnowledgeInsightsPanel)
    expect(graph.props('mode')).toBe('graph')
    expect(graph.text()).toContain('原型演示')
    expect(graph.text()).toContain('未调用线上接口')
    expect(wrapper.get('[data-testid="knowledge-panel-breadcrumb"]').text()).toContain('全局图谱')
    expect(wrapper.find('[data-testid="knowledge-query-bar"]').exists()).toBe(false)

    await graph.findAll('.node-item').find(item => item.text().includes('人事制度'))!.trigger('click')
    expect(graph.get('.relation-panel').text()).toContain('集团制度知识库')
    expect(graph.get('.relation-panel').text()).toContain('包含')
    await graph.findAll('button').find(item => item.text() === '清空演示数据')!.trigger('click')
    expect(graph.get('[data-testid="knowledge-insights-empty"]').text()).toContain('暂无演示数据')
    await graph.get('[data-testid="knowledge-insights-empty"] button').trigger('click')
    expect(graph.find('[data-testid="knowledge-insights-empty"]').exists()).toBe(false)

    await wrapper.get('[data-testid="knowledge-panel-breadcrumb"] button').trigger('click')
    expect(wrapper.findComponent(KnowledgeInsightsPanel).exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(12)

    await actions.get('button[aria-label="本体管理"]').trigger('click')
    expect(wrapper.getComponent(KnowledgeInsightsPanel).props('mode')).toBe('ontology')
    expect(wrapper.getComponent(KnowledgeInsightsPanel).text()).toContain('不会修改线上本体')
    await wrapper.get('[data-testid="knowledge-panel-breadcrumb"] button').trigger('click')
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(12)
  })

  it('reuses the permission-aware access panel for knowledge access and data source management', async () => {
    const actions = wrapper.get('[data-testid="knowledge-action-row"]')
    await actions.get('button[aria-label="知识接入"]').trigger('click')
    expect(wrapper.getComponent(KnowledgeAccessPanel).props('canManage')).toBe(true)
    expect(wrapper.get('[data-testid="knowledge-panel-breadcrumb"]').text()).toContain('知识接入')
    expect(wrapper.getComponent(KnowledgeAccessPanel).text()).toContain('数据源')

    await wrapper.get('[data-testid="knowledge-panel-breadcrumb"] button').trigger('click')
    await actions.get('button[aria-label="数据源管理"]').trigger('click')
    expect(wrapper.getComponent(KnowledgeAccessPanel).props('canManage')).toBe(true)
    expect(wrapper.get('[data-testid="knowledge-panel-breadcrumb"]').text()).toContain('数据源管理')
    expect(wrapper.getComponent(KnowledgeAccessPanel).text()).toContain('配置连接')

    await wrapper.get('[data-testid="knowledge-panel-breadcrumb"] button').trigger('click')
    expect(wrapper.findComponent(KnowledgeAccessPanel).exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(12)
  })

  it('opens Q&A from the top-right actions and restores the knowledge list on close', async () => {
    const actions = wrapper.get('[data-testid="knowledge-action-row"]')
    await actions.get('button[aria-label="小智问答"]').trigger('click')
    expect(wrapper.get('[data-testid="knowledge-qa-panel"]').text()).toContain('小智问答')
    await wrapper.get('button[aria-label="关闭小智问答"]').trigger('click')
    expect(wrapper.find('[data-testid="knowledge-qa-panel"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="knowledge-kb-row"]')).toHaveLength(12)
  })

  it('defaults a new knowledge base to the currently selected space', async () => {
    await wrapper.get('[data-testid="knowledge-sidebar"] button[aria-label="个人空间"]').trigger('click')
    await wrapper.get('[data-testid="knowledge-action-row"] button[aria-label="新建"]').trigger('click')
    await wrapper.get('button[aria-label="新建知识库"]').trigger('click')
    expect((wrapper.get('input[value="personal"]').element as HTMLInputElement).checked).toBe(true)
  })

  it('opens a file preview from the file tree action menu', async () => {
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    await sidebar.get('button[aria-label="考勤管理制度_v3.pdf更多操作"]').trigger('click')
    expect(wrapper.get('[role="menu"]').findAll('[role="menuitem"]').map(item => item.text())).toEqual(['预览', '下载', '移动', '权限管理', '删除'])
    await wrapper.get('[role="menuitem"][aria-label="预览"]').trigger('click')
    expect(wrapper.get('[data-testid="knowledge-file-preview"]').text()).toContain('考勤管理制度_v3.pdf')
  })

  it('keeps every batch action clickable and explains an unsupported selection with a toast', async () => {
    await wrapper.get('input[aria-label="选择集团制度知识库"]').setValue(true)
    const bar = wrapper.get('[data-testid="knowledge-batch-bar"]')
    expect(bar.findAll('.knowledge-table__batch-button').map(button => button.text())).toEqual(['移动', '下载', '删除', '取消选择'])
    expect(bar.findAll('.knowledge-table__batch-button').some(button => button.attributes('disabled') !== undefined)).toBe(false)

    await bar.get('button[aria-label="批量移动"]').trigger('click')
    expect(toast.error).toHaveBeenCalledWith('本期仅支持文件移动，请取消选择知识库或文件夹后重试')
    expect(wrapper.findComponent(MoveFilesDialog).exists()).toBe(false)

    await bar.get('button[aria-label="批量下载"]').trigger('click')
    expect(toast.error).toHaveBeenCalledWith('仅支持下载文件，请取消选择知识库或文件夹后重试')
  })

  it('blocks batch move and download with a toast while a folder is selected inside a knowledge base', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.get('input[aria-label="选择行政制度"]').setValue(true)
    const bar = wrapper.get('[data-testid="knowledge-batch-bar"]')
    expect(bar.get('button[aria-label="批量移动"]').attributes()).not.toHaveProperty('disabled')
    expect(bar.get('button[aria-label="批量下载"]').attributes()).not.toHaveProperty('disabled')
    expect(bar.get('button[aria-label="批量删除"]').attributes()).not.toHaveProperty('disabled')

    await bar.get('button[aria-label="批量移动"]').trigger('click')
    expect(toast.error).toHaveBeenCalledWith('本期仅支持文件移动，请取消选择知识库或文件夹后重试')
    expect(wrapper.findComponent(MoveFilesDialog).exists()).toBe(false)
    await bar.get('button[aria-label="批量下载"]').trigger('click')
    expect(toast.error).toHaveBeenCalledWith('仅支持下载文件，请取消选择知识库或文件夹后重试')
  })

  it('refuses batch delete for an agent-referenced document with a toast instead of greying the button', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    await wrapper.get('input[aria-label="选择新员工入职指南.docx"]').setValue(true)
    const bar = wrapper.get('[data-testid="knowledge-batch-bar"]')
    expect(bar.get('button[aria-label="批量删除"]').attributes()).not.toHaveProperty('disabled')

    await bar.get('button[aria-label="批量删除"]').trigger('click')
    expect(toast.error).toHaveBeenCalledWith('文档已被智能体引用，请先解除引用')
    expect(wrapper.find('[data-testid="batch-delete-dialog"]').exists()).toBe(false)
  })

  it('opens the move dialog from the batch bar once the selection is limited to files', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    await wrapper.get('input[aria-label="选择员工手册2026版.docx"]').setValue(true)
    await wrapper.get('[data-testid="knowledge-batch-bar"]').get('button[aria-label="批量移动"]').trigger('click')

    expect(wrapper.getComponent(MoveFilesDialog).props('selections')).toEqual([
      expect.objectContaining({ id: 'policy-handbook', name: '员工手册2026版.docx', kind: 'file' }),
    ])
  })

  it('clears the selection on every view change so items can never be picked across views', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].get('input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="knowledge-batch-bar"]').exists()).toBe(true)

    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    expect(wrapper.find('[data-testid="knowledge-batch-bar"]').exists()).toBe(false)

    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].get('input[type="checkbox"]').setValue(true)
    expect(wrapper.find('[data-testid="knowledge-batch-bar"]').exists()).toBe(true)
    await wrapper.get('[data-testid="knowledge-breadcrumb"]').findAll('button')[0].trigger('click')
    expect(wrapper.find('[data-testid="knowledge-batch-bar"]').exists()).toBe(false)
  })

  it('keeps the current sidebar knowledge base visible while choosing a move target', async () => {
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    await sidebar.get('button[aria-label="员工手册2026版.docx更多操作"]').trigger('click')
    await wrapper.get('[role="menuitem"][aria-label="移动"]').trigger('click')

    expect(wrapper.getComponent(MoveFilesDialog).props('selections')).toEqual([
      expect.objectContaining({ id: 'policy-handbook', name: '员工手册2026版.docx', kind: 'file' }),
    ])
    expect(sidebar.text()).toContain('集团制度知识库')
    expect(sidebar.text()).toContain('人事制度')
  })

  it('matches the create, upload, and folder dialog copy and disabled states', async () => {
    await wrapper.get('[data-testid="knowledge-action-row"]').get('button[aria-label="新建"]').trigger('click')
    await wrapper.get('button[aria-label="新建知识库"]').trigger('click')
    expect(wrapper.get('[role="dialog"]').text()).toContain('所属空间')
    expect(wrapper.get('[role="dialog"]').text()).toContain('公共空间')
    expect(wrapper.get('[role="dialog"]').text()).toContain('个人空间')
    await wrapper.get('button[aria-label="关闭弹窗"]').trigger('click')

    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.get('[data-testid="knowledge-action-row"]').get('button[aria-label="上传"]').trigger('click')
    await wrapper.get('button[aria-label="上传文件"]').trigger('click')
    const upload = wrapper.get('[role="dialog"]')
    expect(upload.text()).toContain('上传至')
    expect(upload.text()).toContain('点击上传文件')
    expect(upload.text()).toContain('也可将文件拖拽或粘贴到此处')
    expect(upload.text()).toContain('单文件不超过 50MB；最多 100 个')
    expect(upload.text()).toContain('暂无本地文件')
    expect(upload.text()).toContain('请在上方点击、拖拽或粘贴文件')
    expect(upload.get('button[type="submit"]').attributes()).toHaveProperty('disabled')
    await wrapper.get('button[aria-label="关闭弹窗"]').trigger('click')

    await wrapper.get('button[aria-label="新建"]').trigger('click')
    await wrapper.get('button[aria-label="新建文件夹"]').trigger('click')
    expect(wrapper.get('[role="dialog"]').text()).toContain('文件名称')
    expect(wrapper.get('[role="dialog"]').text()).toContain('所属知识库')
  })

  it('offers move in the single file action menu of the knowledge base list', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    await wrapper.get('button[aria-label="员工手册2026版.docx操作菜单"]').trigger('click')
    expect(wrapper.get('[role="menu"]').findAll('[role="menuitem"]').map(item => item.text())).toEqual(['预览', '下载', '移动', '重命名', '权限管理', '删除'])

    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]').find(item => item.text() === '移动')!.trigger('click')
    expect(wrapper.getComponent(MoveFilesDialog).props('selections')).toEqual([
      expect.objectContaining({ id: 'policy-handbook', name: '员工手册2026版.docx', kind: 'file' }),
    ])
  })

  it('packs a multi-file batch download into one zip and reports the outcome', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    const nodes = wrapper.getComponent(KnowledgeTable).props('nodes')!
    nodes.find(node => node.name === '员工手册2026版.docx')!.content = 'handbook body'
    nodes.find(node => node.name === '新员工入职指南.docx')!.content = 'onboarding body'
    await wrapper.get('input[aria-label="选择员工手册2026版.docx"]').setValue(true)
    await wrapper.get('input[aria-label="选择新员工入职指南.docx"]').setValue(true)

    const blobs: Blob[] = []
    const createObjectURL = vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:mock' })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      await wrapper.get('[data-testid="knowledge-batch-bar"]').get('button[aria-label="批量下载"]').trigger('click')
      await vi.waitFor(() => expect(wrapper.findComponent(BatchMoveResultDialog).exists()).toBe(true))

      const result = wrapper.getComponent(BatchMoveResultDialog)
      expect(result.props('title')).toBe('下载结果')
      expect(result.props('targetLabel')).toBe('压缩包')
      expect(result.props('targetName')).toMatch(/^知识中心批量下载-[\d-]+\.zip$/)
      expect(result.props('results')).toEqual([
        expect.objectContaining({ id: 'policy-handbook', status: 'success' }),
        expect.objectContaining({ id: 'policy-import-onboarding', status: 'success' }),
      ])
      expect(anchorClick).toHaveBeenCalledTimes(1)
      const zip = await JSZip.loadAsync(await blobs.at(-1)!.arrayBuffer())
      expect(Object.keys(zip.files)).toEqual(['员工手册2026版.docx', '新员工入职指南.docx'])
      expect(await zip.file('员工手册2026版.docx')!.async('string')).toBe('handbook body')
    } finally {
      anchorClick.mockRestore()
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
  })

  it('downloads a single selected file directly and still reports the result', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    wrapper.getComponent(KnowledgeTable).props('nodes')!.find(node => node.name === '员工手册2026版.docx')!.content = 'handbook body'
    await wrapper.get('input[aria-label="选择员工手册2026版.docx"]').setValue(true)

    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: (blob: Blob) => { blobs.push(blob); return 'blob:mock' } })
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      await wrapper.get('[data-testid="knowledge-batch-bar"]').get('button[aria-label="批量下载"]').trigger('click')
      await vi.waitFor(() => expect(wrapper.findComponent(BatchMoveResultDialog).exists()).toBe(true))

      const result = wrapper.getComponent(BatchMoveResultDialog)
      expect(result.props('targetLabel')).toBe('文件')
      expect(result.props('targetName')).toBe('员工手册2026版.docx')
      expect(await blobs.at(-1)!.text()).toBe('handbook body')
    } finally {
      anchorClick.mockRestore()
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
  })

  it('keeps knowledge-base permissions compatible with the previous release', async () => {
    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    const menu = wrapper.get('[role="menu"]')
    expect(menu.text()).toContain('重命名')
    expect(menu.text()).toContain('权限管理')
    expect(menu.text()).toContain('删除')

    await menu.findAll('[role="menuitem"]')[0].trigger('click')
    expect(wrapper.get('[data-testid="knowledge-rename-panel"]').text()).toContain('重命名')
    await wrapper.get('button[aria-label="关闭重命名"]').trigger('click')

    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]')[1].trigger('click')
    expect(wrapper.get('[role="dialog"]').text()).toContain('权限管理')
    expect(wrapper.get('[role="dialog"]').text()).toContain('添加成员')
    expect(wrapper.get('[role="dialog"]').text()).toContain('管理层')
    expect(wrapper.get('[role="dialog"]').text()).not.toContain('单独设置')
    expect(wrapper.get('[role="dialog"]').text()).not.toContain('权限继承方式')
    expect(wrapper.find('input[aria-label="继承上级权限"]').exists()).toBe(false)
    expect(wrapper.get('button[aria-label="添加成员"]').attributes()).not.toHaveProperty('disabled')
    expect(wrapper.get('button[aria-label="管理层权限"]').attributes()).not.toHaveProperty('disabled')
    expect(wrapper.find('button[aria-label="移除管理层直接设置"]').exists()).toBe(false)
    await wrapper.get('button[aria-label="管理层权限"]').trigger('click')
    expect(wrapper.get('button[aria-label="移除管理层直接设置"]').attributes()).not.toHaveProperty('disabled')
    await wrapper.get('button[aria-label="添加成员"]').trigger('click')
    expect(wrapper.get('[data-testid="add-member-dialog"]').text()).toContain('已选：10个')
  })

  it('inherits parent permissions for folders and lets administrators break inheritance', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.get('button[aria-label="人事制度操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]').find((item) => item.text().includes('权限'))!.trigger('click')

    const dialog = wrapper.get('[role="dialog"]')
    expect(dialog.text()).toContain('权限管理')
    expect(dialog.text()).not.toContain('权限设置 - 人事制度')
    const inheritParent = dialog.get('input[aria-label="继承上级权限"]')
    expect((inheritParent.element as HTMLInputElement).checked).toBe(true)
    expect(dialog.text()).toContain('来自上级')
    expect(dialog.text()).toContain('管理层')
    expect(dialog.get('button[aria-label="管理层权限"]').attributes()).toHaveProperty('disabled')
    expect(dialog.text()).toContain('人力资源中心')
    const directMember = dialog.findAll('.member-area li').find((item) => item.text().includes('人力资源中心'))!
    expect(directMember.text()).toContain('直接设置')
    expect(directMember.text()).not.toContain('来自上级')
    expect(directMember.find('button[aria-label="移除人力资源中心直接设置"]').exists()).toBe(false)
    await directMember.get('button[aria-label="人力资源中心权限"]').trigger('click')
    expect(wrapper.get('[aria-label="人力资源中心权限选项"]').find('button[aria-label="移除人力资源中心直接设置"]').exists()).toBe(true)
    expect(dialog.text()).not.toContain('下载权限')

    await inheritParent.setValue(false)
    expect((inheritParent.element as HTMLInputElement).checked).toBe(false)
    const updatedDialog = wrapper.get('[role="dialog"]')
    expect(updatedDialog.text()).not.toContain('来自上级')
    expect(updatedDialog.text()).not.toContain('管理层')
    expect(updatedDialog.text()).toContain('人力资源中心')
    expect(updatedDialog.get('button[aria-label="添加成员"]').attributes()).not.toHaveProperty('disabled')
    await updatedDialog.get('button[type="submit"]').trigger('submit')
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).toContain('影响')
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).toContain('停止继承上级权限')
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).not.toContain('下载权限')
  })

  it('allows an inherited member to be selected again while keeping the dual-source row read-only', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.get('button[aria-label="人事制度操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]').find((item) => item.text().includes('权限'))!.trigger('click')

    await wrapper.get('button[aria-label="添加成员"]').trigger('click')
    const inheritedOption = wrapper.get('button[aria-label="选择管理层"]')
    expect(inheritedOption.attributes()).not.toHaveProperty('disabled')
    await inheritedOption.trigger('click')
    await wrapper.get('[data-testid="add-member-dialog"]').findAll('button').find((button) => button.text() === '确定')!.trigger('click')

    const dualSourceRow = wrapper.findAll('.member-area li').find((item) => item.text().includes('管理层'))!
    expect(dualSourceRow.text()).toContain('来自上级')
    expect(dualSourceRow.text()).toContain('直接设置')
    expect(dualSourceRow.get('button[aria-label="管理层权限"]').attributes()).toHaveProperty('disabled')
    expect(dualSourceRow.find('button[aria-label="移除管理层直接设置"]').exists()).toBe(false)
  })

  it('supports transactional member picking, search and impact confirmation', async () => {
    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]')[1].trigger('click')

    const permission = wrapper.get('.permission-form')
    const memberSearch = permission.get('input[aria-label="搜索部门/人员"]')
    await memberSearch.setValue('数字')
    await flushPromises()
    expect((memberSearch.element as HTMLInputElement).value).toBe('数字')
    expect(wrapper.get('.permission-form').text()).toContain('数字营销中心')
    expect(wrapper.get('.permission-form').text()).not.toContain('团购销售部')
    await permission.get('input[aria-label="搜索部门/人员"]').setValue('')

    await permission.get('button[aria-label="添加成员"]').trigger('click')
    const picker = wrapper.get('[data-testid="add-member-dialog"]')
    await picker.get('button[aria-label="选择仓储部"]').trigger('click')
    expect(wrapper.get('[data-testid="add-member-dialog"]').text()).toContain('已选：11个')
    await picker.findAll('button').find((button) => button.text() === '取消')!.trigger('click')
    expect(wrapper.get('.permission-form').text()).not.toContain('仓储部')

    await permission.get('button[aria-label="添加成员"]').trigger('click')
    const reopenedPicker = wrapper.get('[data-testid="add-member-dialog"]')
    await reopenedPicker.get('button[aria-label="选择仓储部"]').trigger('click')
    await reopenedPicker.findAll('button').find((button) => button.text() === '确定')!.trigger('click')
    expect(wrapper.get('.permission-form').text()).toContain('仓储部')

    await permission.get('button[type="submit"]').trigger('submit')
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).toContain(
      '本次变更将影响128个子资源的权限',
    )
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).toContain('全部成员：12项（含创建者）')
    expect(wrapper.get('[data-testid="permission-impact-dialog"]').text()).not.toContain('下载权限')
    await wrapper.get('button[aria-label="关闭影响确认"]').trigger('click')
    expect(wrapper.find('[data-testid="permission-impact-dialog"]').exists()).toBe(false)
    expect(wrapper.find('.permission-form').exists()).toBe(true)
  })

  it('rolls back main-dialog edits on cancel and persists only after final confirmation without standalone markers', async () => {
    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]')[1].trigger('click')
    await wrapper.get('button[aria-label="管理层权限"]').trigger('click')
    await wrapper.get('button[aria-label="移除管理层直接设置"]').trigger('click')
    expect(wrapper.find('button[aria-label="移除管理层直接设置"]').exists()).toBe(false)
    await wrapper.get('.permission-form').findAll('button').find((button) => button.text() === '取消')!.trigger('click')

    await wrapper.get('button[aria-label="集团制度知识库操作菜单"]').trigger('click')
    await wrapper.get('[role="menu"]').findAll('[role="menuitem"]')[1].trigger('click')
    expect(wrapper.get('.permission-form').text()).toContain('管理层')
    await wrapper.get('.permission-form').get('button[type="submit"]').trigger('submit')
    await wrapper.get('[data-testid="permission-impact-dialog"] button.button.primary').trigger('click')
    expect(wrapper.find('.permission-form').exists()).toBe(false)

    expect(wrapper.get('[data-testid="knowledge-sidebar"]').find('[aria-label="已单独设置权限"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="knowledge-main-pane"] [aria-label="已单独设置权限"]').exists()).toBe(false)
  })

  it('places a row action menu above a trigger near the viewport bottom so it remains visible', async () => {
    const trigger = wrapper.get('button[aria-label="集团制度知识库操作菜单"]')
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 720 })
    Object.defineProperty(trigger.element, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ x: 900, y: 690, top: 690, right: 930, bottom: 710, left: 900, width: 30, height: 20, toJSON: () => ({}) }),
    })

    await trigger.trigger('click')
    const menu = wrapper.get('[role="menu"]')
    expect(menu.attributes('data-placement')).toBe('top')
    expect(menu.attributes('style')).toContain('position: fixed')
  })

  it('uses a right-side Q&A panel and supports deterministic local chat', async () => {
    await wrapper.get('[data-testid="knowledge-action-row"] button[aria-label="小智问答"]').trigger('click')
    const panel = wrapper.get('[data-testid="knowledge-qa-panel"]')
    expect(panel.text()).toContain('内容由 AI 生成，请核实重要信息')
    expect(wrapper.get('[data-testid="knowledge-action-row"]').find('button[aria-label="小智问答"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="knowledge-sidebar"]').find('button[aria-label="小智问答"]').exists()).toBe(false)

    await panel.get('textarea[placeholder="输入你的问题..."]').setValue('集团制度知识库里有什么？')
    await panel.get('button[aria-label="发送"]').trigger('click')
    await flushPromises()
    expect(panel.text()).toContain('集团制度知识库里有什么？')
    expect(panel.text()).toContain('参考 1 篇资料')
  })

  it('navigates a one-level knowledge folder and previews a local file', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="knowledge-breadcrumb"]').text()).toContain('全部知识库')
    expect(wrapper.get('[data-testid="knowledge-breadcrumb"]').text()).toContain('集团制度知识库')
    expect(wrapper.get('[data-testid="knowledge-node-row"]').text()).toContain('人事制度')

    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    expect(wrapper.get('[data-testid="knowledge-breadcrumb"]').text()).toContain('人事制度')
    expect(wrapper.get('[data-testid="knowledge-node-row"]').text()).toContain('考勤管理制度_v3.pdf')

    await wrapper.findAll('[data-testid="knowledge-node-row"]')[0].trigger('click')
    expect(wrapper.get('[data-testid="knowledge-file-preview"]').text()).toContain('考勤管理制度_v3.pdf')
    expect(wrapper.get('[data-testid="knowledge-file-preview"]').text()).toContain('文件信息')
  })

  it('creates a folder in the current local mock location', async () => {
    await wrapper.findAll('[data-testid="knowledge-kb-row"]')[0].trigger('click')
    await wrapper.get('button[aria-label="新建"]').trigger('click')
    await wrapper.get('button[aria-label="新建文件夹"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"]')
    await dialog.get('#folder-name').setValue('本地新增目录')
    await flushPromises()
    await wrapper.get('[role="dialog"] form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[data-testid="knowledge-main-pane"]').text()).toContain('本地新增目录')
  })

  // 按映射当前落点写入：映射 currentDestinationId 与任务 destinationId 不同时，
  // 判重/写入解析到当前落点（而非任务默认落点）。
  it('resolves the sync write target to the mapping current destination when it differs from the task default', async () => {
    const pinia = createPinia(); setActivePinia(pinia); useAppStore().login({ ...mockUser, role: 'admin' })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/knowledge', component: KnowledgeBaseView }] })
    await router.push('/knowledge?kb=kb-public-1'); await router.isReady()
    const localWrapper = mount(KnowledgeBaseView, {
      attachTo: document.body,
      global: {
        plugins: [pinia, router],
        stubs: {
          Teleport: true,
          ElDialog: { props: ['modelValue'], template: '<section v-if="modelValue"><slot/><slot name="footer"/></section>' },
          ElSelect: { props: ['modelValue'], template: '<select :value="modelValue"><slot/></select>' },
          ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
        },
      },
    })
    await flushPromises()
    // 修改映射当前落点到与任务默认落点不同的位置
    const tasks = localWrapper.vm.importTasks as DingTalkImportTask[]
    const task = tasks.find(t => t.importTaskId === 'DT-20261012-0001')!
    task.documentMappings[0]!.currentDestinationId = 'kb-public-1'
    await localWrapper.vm.$nextTick()
    // 打开钉钉导入弹窗
    await localWrapper.get('[data-testid="knowledge-action-row"]').get('[aria-label="上传"]').trigger('click')
    await localWrapper.get('[aria-label="从钉钉导入"]').trigger('click')
    await flushPromises()
    const importDialog = localWrapper.getComponent(DingTalkDocumentImport)
    const existingSourceIds = importDialog.props('existingSourceIds') as Record<string, string[]>
    // 当前落点（kb-public-1）应包含 onboarding 源文档（判重使用当前落点解析）
    expect(existingSourceIds['kb-public-1']).toContain('onboarding')
    localWrapper.unmount()
  })

  // D5：删除同步任务保留文件/权限/历史；文件转已解除关联、去钉钉标签。
  it('deletes a sync task but keeps imported files with an unbound marker and moves the task to execution history', async () => {
    // 使用 user 角色以显示「同步记录」按钮
    useAppStore().login({ ...mockUser, role: 'user' })
    await flushPromises()
    await wrapper.get('[data-testid="knowledge-action-row"]').get('button[aria-label="同步记录"]').trigger('click')
    await flushPromises()
    const panel = wrapper.getComponent(KnowledgeAccessPanel)
    const tasksBefore = panel.props('records') as DingTalkImportTask[]
    const task = tasksBefore.find(item => item.importTaskId === 'DT-20261012-0001')!
    expect(task).toBeDefined()
    const mappingCount = task.documentMappings.length
    // 删除同步任务
    panel.vm.$emit('delete-task', task.importTaskId)
    await flushPromises()
    const tasksAfter = wrapper.getComponent(KnowledgeAccessPanel).props('records') as DingTalkImportTask[]
    // 任务从活动列表移除
    expect(tasksAfter.some(item => item.importTaskId === task.importTaskId)).toBe(false)
    // 任务转入执行历史
    const executionRecords = wrapper.getComponent(KnowledgeAccessPanel).props('executionRecords') as DingTalkImportTask[]
    expect(executionRecords.some(record => record.importTaskId === task.importTaskId)).toBe(true)
    // 文件保留，映射写入 unboundReason='task_deleted'
    const deletedTask = executionRecords.find(record => record.importTaskId === task.importTaskId)!
    expect(deletedTask.documentMappings).toHaveLength(mappingCount)
    expect(deletedTask.documentMappings.every(m => m.unboundReason === 'task_deleted')).toBe(true)
  })

  // Fix #1: 整批移动成功后结果弹窗仍显示目标位置（confirmMove 链路快照）
  it('shows the target path in the result dialog after a successful move via confirmMove', async () => {
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    await sidebar.get('button[aria-label="员工手册2026版.docx更多操作"]').trigger('click')
    await wrapper.get('[role="menuitem"][aria-label="移动"]').trigger('click')
    await flushPromises()

    const dialog = wrapper.getComponent(MoveFilesDialog)
    dialog.vm.$emit('confirm', { targetId: 'policy-admin' })
    await flushPromises()

    const result = wrapper.getComponent(BatchMoveResultDialog)
    expect(result.props('targetName')).toContain('行政制度')
  })
})

// ─── 任务 #55 / F3：同步任务编辑落库与追加文档落树（评审 High 项 + 用户裁决「允许追加，补齐落树与阻断」）───
describe('KnowledgeBaseView F3 dingtalk task editing and appended-document planting', () => {
  const localWrappers: ReturnType<typeof mount>[] = []

  afterEach(() => {
    localWrappers.splice(0).forEach(item => item.unmount())
    localStorage.clear()
    vi.useRealTimers()
  })

  async function openView(url = '/knowledge', role: 'admin' | 'user' = 'user') {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAppStore().login({ ...mockUser, role })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/knowledge', component: KnowledgeBaseView }] })
    await router.push(url)
    await router.isReady()
    const wrapper = mount(KnowledgeBaseView, {
      attachTo: document.body,
      global: {
        plugins: [pinia, router],
        stubs: {
          Teleport: true,
          ElDialog: { props: ['modelValue'], template: '<section v-if="modelValue"><slot/><slot name="footer"/></section>' },
          ElSelect: { props: ['modelValue'], template: '<select :value="modelValue"><slot/></select>' },
          ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
        },
      },
    })
    localWrappers.push(wrapper)
    await flushPromises()
    return wrapper
  }
  type ViewWrapper = Awaited<ReturnType<typeof openView>>

  // 读取组件内部真实状态（非 fixture 注入）：items 与 Vue 的全局组件属性名重合，类型上不可直读，此处仅做断言期转型。
  const viewState = (wrapper: ViewWrapper) => wrapper.vm as unknown as { items: SourceKnowledgeBase[]; importTasks: DingTalkImportTask[] }
  const liveTasks = (wrapper: ViewWrapper) => viewState(wrapper).importTasks
  const taskOf = (wrapper: ViewWrapper, importTaskId: string) => liveTasks(wrapper).find(item => item.importTaskId === importTaskId)!
  const knowledgeBases = (wrapper: ViewWrapper) => viewState(wrapper).items
  function findNodeById(nodes: SourceKnowledgeNode[], id: string): SourceKnowledgeNode | null {
    for (const node of nodes) if (node.id === id) return node
    for (const node of nodes) {
      const nested = node.children ? findNodeById(node.children, id) : null
      if (nested) return nested
    }
    return null
  }
  /** 取某个知识库或知识库下一层文件夹的实际子节点集合（落树与否以此为准，不看映射）。 */
  function childrenOf(wrapper: ViewWrapper, containerId: string): SourceKnowledgeNode[] {
    const base = knowledgeBases(wrapper).find(item => item.id === containerId)
    if (base) return base.nodes ?? []
    const folder = findNodeById(knowledgeBases(wrapper).flatMap(item => item.nodes ?? []), containerId)
    return folder?.children ?? []
  }
  const everyNode = (wrapper: ViewWrapper) => {
    const walk = (nodes: SourceKnowledgeNode[]): SourceKnowledgeNode[] => nodes.flatMap(node => [node, ...(node.children ? walk(node.children) : [])])
    return walk(knowledgeBases(wrapper).flatMap(item => item.nodes ?? []))
  }
  /** 影子映射自检：任务里每一份「成功」映射都必须能在知识库树上找到对应节点。 */
  const hasShadowMapping = (wrapper: ViewWrapper, task: DingTalkImportTask) =>
    task.documentMappings.filter(mapping => mapping.status === '成功').some(mapping => !findNodeById(everyNode(wrapper), mapping.localFileId))

  async function openSyncRecords(wrapper: ViewWrapper) {
    await wrapper.get('[data-testid="knowledge-action-row"]').get('button[aria-label="同步记录"]').trigger('click')
    await flushPromises()
    return wrapper.getComponent(KnowledgeAccessPanel)
  }
  async function openTaskEditor(wrapper: ViewWrapper, taskId: string) {
    await openSyncRecords(wrapper)
    await wrapper.get(`button[aria-label="任务${taskId}操作菜单"]`).trigger('click')
    await wrapper.get(`button[aria-label="编辑任务${taskId}"]`).trigger('click')
    await flushPromises()
    return wrapper.getComponent(DingTalkDocumentImport)
  }
  /** 走真实选择器把「集团制度知识库」整档勾进来（其中仅「费用报销规范」属于新增来源）。 */
  async function appendPolicyDocuments(importer: Awaited<ReturnType<typeof openTaskEditor>>) {
    await importer.get('[data-testid="choose-dingtalk-documents"]').trigger('click')
    await flushPromises()
    await importer.get('[aria-label="选择集团制度知识库"]').setValue(true)
    await importer.get('[data-testid="confirm-document-picker"]').trigger('click')
    await flushPromises()
  }
  async function saveImport(importer: Awaited<ReturnType<typeof openTaskEditor>>) {
    vi.useFakeTimers()
    await importer.get('[data-testid="submit-import"]').trigger('click')
    await vi.advanceTimersByTimeAsync(500)
    await flushPromises()
    vi.useRealTimers()
  }
  const sourceDocument = (id: string) => personalDingTalkDocuments(boundDingTalkIdentity(mockUser)).find(item => item.id === id)!

  // F3(1)+(2)：编辑已有任务时追加的文档必须与新建任务走同一条落树通道，且调度三件套真实回写。
  it('plants the documents appended while editing a task and persists the edited schedule', async () => {
    const wrapper = await openView()
    const importer = await openTaskEditor(wrapper, 'T001')
    expect(importer.props('initialTask')).toMatchObject({ importTaskId: 'DT-20261012-0001', destinationId: 'policy-hr', frequency: '每天' })
    const hrCountBefore = childrenOf(wrapper, 'policy-hr').length

    await importer.get('[aria-label="同步频率"]').setValue('每周')
    await flushPromises()
    await importer.get('[aria-label="同步星期"]').trigger('click')
    const weekOptions = importer.findAll('[aria-label="同步星期选项"] button')
    await weekOptions.find(button => button.attributes('aria-pressed') === 'true')!.trigger('click')
    await weekOptions.find(button => button.text() === '周三')!.trigger('click')
    await importer.get('[aria-label="同步星期"]').trigger('click')
    await importer.get('[aria-label="同步执行时间"]').setValue('03:30')
    await appendPolicyDocuments(importer)
    await saveImport(importer)

    const task = taskOf(wrapper, 'DT-20261012-0001')
    // 调度真实落库：频率、执行时间，以及只表达「是否自动同步」的 enabled（不与执行态混用）。
    expect(task).toMatchObject({ frequency: '每周', schedule: '周三 03:30', enabled: true })
    // 追加的文档真的落进知识库树，映射指向该节点，不产生「有映射、树上没有文档」的影子映射。
    const appended = task.documentMappings.find(mapping => mapping.sourceDocumentId === 'expense')
    expect(appended, 'appended document must produce a mapping').toBeDefined()
    expect(appended).toMatchObject({ status: '成功', localFileId: 'dingtalk-import-DT-20261012-0001-expense' })
    const planted = findNodeById(childrenOf(wrapper, 'policy-hr'), appended!.localFileId)
    expect(planted, 'appended document must exist in the knowledge tree').toMatchObject({ name: '费用报销规范.docx', kind: 'file', sourceDocumentId: 'expense' })
    expect(childrenOf(wrapper, 'policy-hr')).toHaveLength(hrCountBefore + 1)
    expect(hasShadowMapping(wrapper, task)).toBe(false)
    // 存量映射原样保留（D6：编辑不改写既有副本的当前落点）。
    expect(task.documentMappings.find(mapping => mapping.sourceDocumentId === 'onboarding'))
      .toMatchObject({ localFileId: 'policy-import-onboarding', currentDestinationId: 'policy-hr' })
    expect(findNodeById(childrenOf(wrapper, 'policy-hr'), 'policy-import-onboarding')).toBeTruthy()
    expect(knowledgeBases(wrapper).find(item => item.id === 'kb-public-1')?.count).toBe(129)
    // 阻断与交互沿用既有链路：保存成功后关闭对话框，无额外弹窗。
    expect(wrapper.findComponent(DingTalkDocumentImport).exists()).toBe(false)
  })

  // F3(1)：只改调度、不追加文档，同样必须落库（评审 High 的原始现象）。
  it('persists a schedule-only edit without touching the existing documents or the tree', async () => {
    const wrapper = await openView()
    const importer = await openTaskEditor(wrapper, 'T001')
    const mappingsBefore = JSON.parse(JSON.stringify(toRaw(taskOf(wrapper, 'DT-20261012-0001').documentMappings)))
    const hrCountBefore = childrenOf(wrapper, 'policy-hr').length

    await importer.get('[aria-label="同步频率"]').setValue('不自动同步')
    await flushPromises()
    await saveImport(importer)

    const task = taskOf(wrapper, 'DT-20261012-0001')
    expect(task.enabled).toBe(false)
    expect(task.frequency).toBe('不自动同步')
    expect(task.schedule).toBe('—')
    expect(JSON.parse(JSON.stringify(toRaw(task.documentMappings)))).toEqual(mappingsBefore)
    expect(childrenOf(wrapper, 'policy-hr')).toHaveLength(hrCountBefore)
    expect(wrapper.findComponent(DingTalkDocumentImport).exists()).toBe(false)
  })

  // F3(2)：编辑态追加命中同名硬阻断（D7）——不落树、不覆盖同名普通文件、不加「（2）」后缀。
  it('blocks an appended document that collides by name at the target position instead of planting a shadow copy', async () => {
    const wrapper = await openView()
    // 先用真实的本地上传链路在「人事制度」放一份同名普通文件（无钉钉来源，与同步文档判重键不同）。
    wrapper.getComponent(KnowledgeDialogs).vm.$emit('upload', [new File(['local'], '费用报销规范.docx')], 'policy-hr', { monthlyReport: false })
    await flushPromises()
    const uploaded = childrenOf(wrapper, 'policy-hr').find(node => node.name === '费用报销规范.docx')
    expect(uploaded?.id).toMatch(/^local-file-/)
    const hrCountBefore = childrenOf(wrapper, 'policy-hr').length

    const importer = await openTaskEditor(wrapper, 'T001')
    await appendPolicyDocuments(importer)
    await saveImport(importer)

    const task = taskOf(wrapper, 'DT-20261012-0001')
    const blocked = task.documentMappings.find(mapping => mapping.sourceDocumentId === 'expense')
    expect(blocked, 'the blocked append still reports its outcome on the mapping').toMatchObject({ status: '失败', localFileId: '' })
    expect(blocked!.failureReason).toContain('不自动重命名')
    const sameName = childrenOf(wrapper, 'policy-hr').filter(node => node.name === '费用报销规范.docx')
    expect(sameName).toHaveLength(1)
    expect(sameName[0]).toMatchObject({ id: uploaded!.id })
    expect(sameName[0]!.sourceDocumentId).toBeUndefined()
    expect(childrenOf(wrapper, 'policy-hr')).toHaveLength(hrCountBefore)
    expect(hasShadowMapping(wrapper, task)).toBe(false)
  })

  // F3(2)：编辑态追加命中同源硬阻断（D7）——整单不落库，绝不出现「半截编辑」。
  it('refuses the whole edit when an appended document is already synced to the same position', async () => {
    const wrapper = await openView('/knowledge?import=dingtalk')
    // 新建链路先把「费用报销规范」同步到人事制度（属于另一个任务）。
    wrapper.getComponent(DingTalkDocumentImport).vm.$emit('complete', {
      destinationId: 'policy-hr', documents: [sourceDocument('expense')], platformUserId: mockUser.id, frequency: '每天', schedule: '00:00',
    })
    await flushPromises()
    const owner = liveTasks(wrapper).find(item => item.documentMappings.some(mapping => mapping.sourceDocumentId === 'expense'))!
    expect(owner.importTaskId).toMatch(/^DT-/)
    expect(findNodeById(childrenOf(wrapper, 'policy-hr'), owner.documentMappings[0]!.localFileId)?.sourceDocumentId).toBe('expense')

    const before = JSON.parse(JSON.stringify(toRaw(taskOf(wrapper, 'DT-20261012-0001'))))
    const hrCountBefore = childrenOf(wrapper, 'policy-hr').length
    const countBefore = knowledgeBases(wrapper).find(item => item.id === 'kb-public-1')?.count
    // 再编辑 T001，把同一落点上已同步的来源当作追加项提交。
    // 对话框自身也会拦住同一操作，这里锁定视图 handler 的兜底契约（与新建分支同一道硬阻断），
    // 防止任何调用方（如后台登记入口）绕过对话框产生第二份副本或影子映射。
    const importer = await openTaskEditor(wrapper, 'T001')
    importer.vm.$emit('complete', {
      importTaskId: 'DT-20261012-0001', destinationId: 'policy-hr',
      documents: [sourceDocument('onboarding'), sourceDocument('attendance'), sourceDocument('expense')],
      platformUserId: mockUser.id, frequency: '每月', schedule: '15日 10:30',
    })
    await flushPromises()

    expect(JSON.parse(JSON.stringify(toRaw(taskOf(wrapper, 'DT-20261012-0001'))))).toEqual(before)
    expect(childrenOf(wrapper, 'policy-hr')).toHaveLength(hrCountBefore)
    expect(knowledgeBases(wrapper).find(item => item.id === 'kb-public-1')?.count).toBe(countBefore)
    expect(everyNode(wrapper).filter(node => node.sourceDocumentId === 'expense')).toHaveLength(1)
    // 静默阻断：既不新增弹窗，也不自动关闭对话框，用户可就地修正。
    expect(wrapper.findComponent(DingTalkDocumentImport).exists()).toBe(true)
  })

  // 补齐断言(3a)：详情里的「重新打开」是清除停止标记的唯一出路（D3）。
  it('clears the stop-sync marker when the record detail reopens that document', async () => {
    const wrapper = await openView()
    await openSyncRecords(wrapper)
    await wrapper.findAll('.records-tabs button').find(button => button.text() === '记录')!.trigger('click')
    await flushPromises()
    await wrapper.get('[aria-label="查看同步记录R007"]').trigger('click')
    await flushPromises()

    const detail = wrapper.get('[data-testid="dingtalk-sync-detail"]')
    expect(detail.get('[data-testid="detail-stopped-count"]').text()).toContain('1 篇已停止同步')
    const stopped = taskOf(wrapper, 'DT-20261006-0007').documentMappings.find(mapping => mapping.localFileId === 'training-import-new')!
    expect(stopped).toMatchObject({ syncStoppedAt: '2026-10-06 15:00', unboundReason: 'local_deleted' })

    await detail.get('button[aria-label="重新打开培训中心 / 新人培训课件的同步"]').trigger('click')
    await flushPromises()

    const resumed = taskOf(wrapper, 'DT-20261006-0007').documentMappings.find(mapping => mapping.localFileId === 'training-import-new')!
    expect(resumed.syncStoppedAt).toBeUndefined()
    expect(resumed.unboundReason).toBeUndefined()
    expect(resumed).toMatchObject({ status: '成功', contentResult: '已更新' })
    expect(resumed.failureReason).toBeUndefined()
  })

  it('hides the task-level destination in both lists while the detail shows the moved copy', async () => {
    const wrapper = await openView('/knowledge', 'admin')
    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    await sidebar.get('button[aria-label="新员工入职指南.docx更多操作"]').trigger('click')
    await wrapper.get('[role="menuitem"][aria-label="移动"]').trigger('click')
    await flushPromises()
    wrapper.getComponent(MoveFilesDialog).vm.$emit('confirm', { targetId: 'policy-admin' })
    await flushPromises()
    wrapper.getComponent(BatchMoveResultDialog).vm.$emit('close')
    await flushPromises()

    await wrapper.get('[data-testid="knowledge-action-row"] button[aria-label="知识接入"]').trigger('click')
    await flushPromises()
    const taskRow = wrapper.findAll('[data-testid="dingtalk-sync-task"]').find(row => row.text().includes('T001'))!
    expect(taskRow.find('[data-testid="task-destination"]').exists()).toBe(false)

    await wrapper.findAll('.records-tabs button').find(button => button.text() === '记录')!.trigger('click')
    const recordRow = wrapper.findAll('[data-testid="dingtalk-sync-record"]').find(row => row.text().includes('新员工入职指南'))!
    expect(recordRow.find('[data-testid="record-destination"]').exists()).toBe(false)
    await recordRow.trigger('click')
    const detail = wrapper.get('[data-testid="dingtalk-sync-detail"]')
    expect(detail.text()).toContain('集团制度知识库 / 行政制度')
    expect(detail.text()).toContain('集团制度知识库 / 人事制度')
  })

  // 补齐断言(3b)：移动与同步停止是两个正交状态——移动只回写当前落点，不得清除停止标记。
  it('keeps the stop-sync marker when the synced copy is moved to another position', async () => {
    const wrapper = await openView('/knowledge', 'admin')
    const mapping = taskOf(wrapper, 'DT-20261012-0001').documentMappings.find(item => item.localFileId === 'policy-import-onboarding')!
    // 前提：一份「已停止同步但仍在库树上」的副本（停止 ≠ 失效）。
    // 原型里该标记仅由删除副本写入、节点随即消失，没有任何 UI 手势能同时满足「带标记 + 仍在树上」，
    // 因此这里把前提种进映射；移动链路本身仍走真实的侧栏移动 → 确认对话框 → executeMove。
    mapping.syncStoppedAt = '2026-11-20 10:00'
    mapping.unboundReason = 'local_deleted'
    await flushPromises()

    const sidebar = wrapper.get('[data-testid="knowledge-sidebar"]')
    await sidebar.get('button[aria-label="展开集团制度知识库"]').trigger('click')
    await sidebar.get('button[aria-label="展开人事制度"]').trigger('click')
    await sidebar.get('button[aria-label="新员工入职指南.docx更多操作"]').trigger('click')
    await wrapper.get('[role="menuitem"][aria-label="移动"]').trigger('click')
    await flushPromises()
    wrapper.getComponent(MoveFilesDialog).vm.$emit('confirm', { targetId: 'policy-admin' })
    await flushPromises()

    // 正控制：移动确实发生了（节点换位置、映射当前落点被回写），断言不是空跑。
    expect(findNodeById(childrenOf(wrapper, 'policy-admin'), 'policy-import-onboarding')).toMatchObject({ sourceDocumentId: 'onboarding' })
    expect(findNodeById(childrenOf(wrapper, 'policy-hr'), 'policy-import-onboarding')).toBeNull()
    expect(mapping).toMatchObject({ currentDestinationId: 'policy-admin' })
    expect(mapping.currentDestinationPath).toContain('行政制度')
    // 停止标记与来源失效原因是两回事，移动不得顺手清除。
    expect(mapping.syncStoppedAt).toBe('2026-11-20 10:00')
    expect(mapping.unboundReason).toBe('local_deleted')
  })
})
