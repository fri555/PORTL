import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import ArtifactPanel from '../ArtifactPanel.vue'
import ProjectDetailPanel from '../ProjectDetailPanel.vue'
import { normalizeProjectFile, useProjectsStore, type ArtifactFile, type Project } from '@/stores/projects'
import { readImportTasks } from '@/utils/prototypeKnowledgeRef'
import { useKnowledgeMove } from '@/composables/useKnowledgeMove'
import type { DingTalkImportTask, SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

const KNOWLEDGE_KEY = 'tianma.prototype.knowledge-items.v2'
const TASKS_KEY = 'tianma.prototype.knowledge-import-tasks.v2'
const PROJECTS_KEY = 'tianma.prototype.projects.v1'

const wrappers: ReturnType<typeof mount>[] = []

function docNode(id: string, name: string, format = 'DOCX', size = '1.2 MB', extra: Record<string, unknown> = {}) {
  return { id, name, kind: 'file', owner: '当前用户', updatedAt: '2026-11-01', format, size, ...extra }
}
function folderNode(id: string, name: string, children: unknown[]) {
  return { id, name, kind: 'folder', owner: '当前用户', updatedAt: '2026-11-01', children }
}
function kbNode(id: string, name: string, nodes: unknown[]) {
  return { id, name, owner: '当前用户', createdAt: '2026-11-01', space: 'public', nodes }
}

/** 两个知识库 + 一份钉钉同步副本 + 一份停止同步的副本，覆盖选择器与失效判定的分支。 */
function knowledgeBases() {
  return [
    kbNode('kb-alpha', 'Alpha 知识库', [
      folderNode('alpha-folder', '活动资料', [
        docNode('alpha-review', '活动复盘.docx'),
        docNode('alpha-synced', '钉钉同步台账.pdf', 'PDF', '钉钉转存', { sourceDocumentId: 'src-alpha' }),
        docNode('alpha-stopped', '已停同步手册.pdf', 'PDF', '钉钉转存', { sourceDocumentId: 'src-stopped' }),
      ]),
      docNode('alpha-root-note', '库根说明.md', 'MD', '88 KB'),
    ]),
    kbNode('kb-beta', 'Beta 知识库', [
      docNode('beta-plan', '投放计划.xlsx', 'XLSX', '2.1 MB'),
    ]),
  ]
}

function importTasks(stopped = false) {
  return [{
    importTaskId: 'T-ALPHA', recordId: 'R-ALPHA', taskId: 'TASK-ALPHA',
    platformUserId: 'u_001', userAlias: '朝暮',
    destinationId: 'kb-alpha', destinationPath: 'Alpha 知识库',
    latestSyncAt: '2026-11-02 09:00', status: '同步成功',
    documentMappings: [
      { sourceDocumentId: 'src-alpha', sourceName: 'Alpha 知识库 / 活动资料 / 钉钉同步台账.pdf', localFileId: 'alpha-synced', status: '成功' },
      stopped
        ? { sourceDocumentId: 'src-stopped', sourceName: 'Alpha 知识库 / 活动资料 / 已停同步手册.pdf', localFileId: 'alpha-stopped', status: '成功', syncStoppedAt: '2026-11-03 10:00', unboundReason: 'local_deleted' }
        : { sourceDocumentId: 'src-stopped', sourceName: 'Alpha 知识库 / 活动资料 / 已停同步手册.pdf', localFileId: 'alpha-stopped', status: '成功' },
    ],
  }]
}

function seedKnowledge(options: { bases?: unknown[]; tasks?: unknown[] | null } = {}) {
  localStorage.setItem(KNOWLEDGE_KEY, JSON.stringify(options.bases ?? knowledgeBases()))
  if (options.tasks !== null) localStorage.setItem(TASKS_KEY, JSON.stringify(options.tasks ?? importTasks()))
}

function makeProject(id: string, name: string, sessionIds: string[] = []): Project {
  return { id, name, sessionIds, createdAt: '2026-11-01 09:00', updatedAt: '2026-11-02 09:00' }
}
function cloudRefFile(id: string, projectId: string, name: string, refKbId: string, refItemId: string): ArtifactFile {
  return { id, name, size: '1.2 MB', kind: 'LINK', scope: 'project', projectId, category: 'cloud', refKbId, refItemId, createdAt: '2026-11-03 09:00', available: true }
}

function resetStore(files: ArtifactFile[]) {
  const store = useProjectsStore()
  store.projects = [makeProject('project-a', '经营分析', ['expert-top-status']), makeProject('project-b', '供应链协同')]
  store.files = files
  store.promptSnapshots = {}
  store.activeProjectId = ''
  return store
}

function mountPanel(projectId = 'project-a') {
  const wrapper = mount(ProjectDetailPanel, { props: { projectId }, attachTo: document.body })
  wrappers.push(wrapper)
  return wrapper
}

async function openCloudDialog(panel: ReturnType<typeof mount>) {
  await panel.get('[data-testid="resource-add-cloud"]').trigger('click')
  await flushPromises()
  return panel.get('[data-testid="cloud-source-dialog"]')
}

describe('项目资源池：云端资源可以是从知识库导入的文档（B4 引用语义）', () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
    seedKnowledge()
    resetStore([])
  })
  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('从知识库选择文档生成引用型 cloud 条目：带引用字段、名称取文档名、不复制正文也不生成来源映射', async () => {
    const store = useProjectsStore()
    const tasksBefore = localStorage.getItem(TASKS_KEY)
    const panel = mountPanel()
    const dialog = await openCloudDialog(panel)

    // 选择器按知识库分组展示文档名与所属知识库，同名可区分
    expect(dialog.text()).toContain('Alpha 知识库')
    expect(dialog.text()).toContain('Beta 知识库')
    expect(dialog.get('[data-testid="cloud-picker-doc-kb-alpha/alpha-review"]').text()).toContain('活动复盘.docx')
    expect(dialog.get('[data-testid="cloud-picker-doc-kb-alpha/alpha-review"]').text()).toContain('Alpha 知识库 / 活动资料')
    // 钉钉同步副本一并列出
    expect(dialog.get('[data-testid="cloud-picker-doc-kb-alpha/alpha-synced"]').text()).toContain('钉钉同步')
    // 只列文档，文件夹不是可选项
    expect(dialog.find('[data-testid="cloud-picker-doc-kb-alpha/alpha-folder"]').exists()).toBe(false)

    await dialog.get('[data-testid="cloud-picker-doc-kb-alpha/alpha-review"]').get('input').setValue(true)
    await dialog.get('[data-testid="cloud-picker-confirm"]').trigger('click')
    await flushPromises()
    // 只建勾中的那一篇，不能把同库其他文档一并入池
    expect(store.projectSharedFiles('project-a')).toHaveLength(1)

    const added = store.projectSharedFiles('project-a')[0]!
    expect(added.category).toBe('cloud')
    expect(added.refKbId).toBe('kb-alpha')
    expect(added.refItemId).toBe('alpha-review')
    expect(added.name).toBe('活动复盘.docx')
    // 引用不复制：不落正文、不落路径，条目内容仍由知识中心决定
    expect(added.preview).toBeUndefined()
    expect(JSON.stringify(added)).not.toContain('活动资料 / 活动复盘')
    // 不生成新的来源映射
    expect(localStorage.getItem(TASKS_KEY)).toBe(tasksBefore)
    expect(readImportTasks().some(task => task.documentMappings.some(mapping => mapping.localFileId === 'alpha-review'))).toBe(false)
    // 可视区分：来自知识库
    const refTag = panel.get(`[data-testid="resource-ref-label-${added.id}"]`)
    expect(refTag.text()).toContain('来自知识库')
    expect(refTag.text()).toContain('Alpha 知识库 / 活动资料')
    expect(panel.text()).not.toContain('来源已失效')
  })

  it('跨知识库多选：一次确认可以为不同知识库的文档各建一条引用', async () => {
    const store = useProjectsStore()
    const panel = mountPanel()
    const dialog = await openCloudDialog(panel)
    await dialog.get('[data-testid="cloud-picker-doc-kb-alpha/alpha-review"]').get('input').setValue(true)
    await dialog.get('[data-testid="cloud-picker-doc-kb-beta/beta-plan"]').get('input').setValue(true)
    await dialog.get('[data-testid="cloud-picker-confirm"]').trigger('click')
    await flushPromises()

    const files = store.projectSharedFiles('project-a')
    expect(files).toHaveLength(2)
    expect(files.map(file => `${file.refKbId}/${file.refItemId}`).sort()).toEqual(['kb-alpha/alpha-review', 'kb-beta/beta-plan'])
    expect(files.every(file => file.category === 'cloud')).toBe(true)
  })

  it('批量入池的每条引用 id 必须互不相同：一次确认勾 3 篇即 3 条独立条目，删 1 条恰好少 1 条', async () => {
    const store = useProjectsStore()
    /* 批量入池是同一个同步循环里连续调用，真实场景就落在同一毫秒；钉住时钟让「时间基 id 撞号」可稳定复现。 */
    vi.spyOn(Date, 'now').mockReturnValue(1_780_000_000_000)
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const panel = mountPanel()
    const dialog = await openCloudDialog(panel)
    const picked = [['kb-alpha', 'alpha-review'], ['kb-alpha', 'alpha-synced'], ['kb-beta', 'beta-plan']]
    for (const [kbId, itemId] of picked) {
      await dialog.get(`[data-testid="cloud-picker-doc-${kbId}/${itemId}"]`).get('input').setValue(true)
    }
    await dialog.get('[data-testid="cloud-picker-confirm"]').trigger('click')
    await flushPromises()

    const added = store.projectSharedFiles('project-a')
    expect(added).toHaveLength(3)
    const addedIds = added.map(file => file.id)
    /* id 互不相同：不能靠 fixture 预先给好 id，这里走的就是弹窗确认后的 store 生成路径 */
    expect(new Set(addedIds).size).toBe(3)
    expect(new Set(store.files.map(file => file.id)).size).toBe(store.files.length)
    /* 渲染层同步成立：每行 data-testid 唯一，且列表没有重复 key 告警 */
    const rowTestIds = panel.findAll('[data-testid^="resource-item-"]').map(row => row.attributes('data-testid')!)
    expect(rowTestIds).toHaveLength(3)
    expect(new Set(rowTestIds).size).toBe(3)
    expect(warnSpy.mock.calls.map(call => String(call[0])).join('\n')).not.toContain('Duplicate keys')

    /* 删除其中一条：只带走被选那条，其余 2 条仍在 */
    const victim = added.find(file => file.name === '活动复盘.docx')!
    await panel.get(`[data-testid="resource-remove-${victim.id}"]`).trigger('click')
    await flushPromises()
    const remaining = store.projectSharedFiles('project-a')
    expect(remaining).toHaveLength(2)
    expect(remaining.map(file => file.id).sort()).toEqual(addedIds.filter(id => id !== victim.id).sort())
    expect(remaining.map(file => file.name).sort()).toEqual(['投放计划.xlsx', '钉钉同步台账.pdf'])
    expect(panel.findAll('[data-testid^="resource-item-"]')).toHaveLength(2)
  })

  it('源文档被删除后条目保留并显示「来源已失效」、置灰且不可打开，不会被自动移除', async () => {
    const store = useProjectsStore()
    resetStore([cloudRefFile('ref-1', 'project-a', '活动复盘.docx', 'kb-alpha', 'alpha-review')])
    const first = mountPanel()
    expect(first.get('[data-testid="resource-item-ref-1"]').text()).toContain('活动复盘.docx')
    first.unmount()

    // 知识中心里删掉该文档后重新打开项目详情（只读回查，条目本身不受影响）
    seedKnowledge({ bases: [kbNode('kb-alpha', 'Alpha 知识库', [folderNode('alpha-folder', '活动资料', [docNode('alpha-synced', '钉钉同步台账.pdf')])])] })
    const panel = mountPanel()
    const row = panel.get('[data-testid="resource-item-ref-1"]')
    expect(store.projectSharedFiles('project-a').map(file => file.id)).toContain('ref-1')
    expect(row.text()).toContain('来源已失效')
    expect(row.classes()).toContain('is-invalid')
    expect(row.attributes('aria-disabled')).toBe('true')
    expect(panel.text()).not.toContain('引用已失效')
    expect(panel.text()).not.toContain('标记引用失效')

    // 不可打开：产物栏里该条目置灰禁用，点击不进入预览
    const artifact = mount(ArtifactPanel, { props: { sessionId: 'expert-top-status' }, attachTo: document.body })
    wrappers.push(artifact)
    const artifactRow = artifact.get('[data-testid="artifact-project-row-ref-1"]')
    expect(artifactRow.text()).toContain('来源已失效')
    expect(artifactRow.attributes('disabled')).toBeDefined()
    await artifactRow.trigger('click')
    await flushPromises()
    expect(artifact.find('.artifact-panel__preview').exists()).toBe(false)
    expect(artifact.text()).toContain('本项目共享文件 1')

    // 删除失效条目仍不弹二次确认（既有裁决不变）
    const confirmSpy = vi.spyOn(window, 'confirm').mockImplementation(() => false)
    await panel.get('[data-testid="resource-remove-ref-1"]').trigger('click')
    await flushPromises()
    expect(store.projectSharedFiles('project-a')).toHaveLength(0)
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(panel.find('[role="alertdialog"]').exists()).toBe(false)
  })

  // F1 收敛口径·查不到①：同步副本被移出知识中心（库里已无该文档）→ 来源已失效。
  it('同步副本被移出知识中心后判定为来源已失效', async () => {
    // 知识中心里删除该文档（树中不再可枚举）后打开项目详情
    const bases = knowledgeBases() as unknown as SourceKnowledgeBase[]
    const folder = bases.find(base => base.id === 'kb-alpha')!.nodes!.find(node => node.id === 'alpha-folder')!
    folder.children = folder.children?.filter(child => child.id !== 'alpha-stopped')
    seedKnowledge({ bases, tasks: importTasks(true) })
    resetStore([cloudRefFile('ref-sync', 'project-a', '已停同步手册.pdf', 'kb-alpha', 'alpha-stopped')])
    const panel = mountPanel()
    const row = panel.get('[data-testid="resource-item-ref-sync"]')
    expect(row.classes()).toContain('is-invalid')
    expect(row.text()).toContain('来源已失效')
  })

  // F1 收敛口径·停止 ≠ 失效：文档仍在库树、映射带 syncStoppedAt（含 local_deleted
  // 标记但文档仍可枚举的数据不一致态）一律判有效，不新增用户可见状态。
  it('文档仍在树中、同步副本仅被停止同步时保持可用，不标来源已失效', async () => {
    const store = useProjectsStore()
    seedKnowledge({ tasks: importTasks(true) })
    resetStore([cloudRefFile('ref-sync', 'project-a', '已停同步手册.pdf', 'kb-alpha', 'alpha-stopped')])
    const panel = mountPanel()
    const stoppedRow = panel.get('[data-testid="resource-item-ref-sync"]')
    expect(stoppedRow.classes()).not.toContain('is-invalid')
    expect(stoppedRow.text()).toContain('来自知识库')
    expect(panel.text()).not.toContain('来源已失效')

    // 未停止同步的副本同样保持可用，只标来源
    resetStore([cloudRefFile('ref-ok', 'project-a', '钉钉同步台账.pdf', 'kb-alpha', 'alpha-synced')])
    const okPanel = mountPanel()
    expect(okPanel.get('[data-testid="resource-item-ref-ok"]').classes()).not.toContain('is-invalid')
    expect(okPanel.get('[data-testid="resource-item-ref-ok"]').text()).toContain('来自知识库')
    expect(store.files).toHaveLength(1)
  })

  // F1 收敛口径·映射侧唯一失效维：source_inaccessible（来源不可打开）→ 失效，
  // 文档在树中可枚举也必须标失效。
  it('来源映射标记 source_inaccessible 时判定为来源已失效，文档仍在树中', async () => {
    const tasks = importTasks() as unknown as DingTalkImportTask[]
    tasks[0]!.documentMappings[1]!.unboundReason = 'source_inaccessible'
    seedKnowledge({ tasks })
    resetStore([cloudRefFile('ref-sync', 'project-a', '已停同步手册.pdf', 'kb-alpha', 'alpha-stopped')])
    const panel = mountPanel()
    const row = panel.get('[data-testid="resource-item-ref-sync"]')
    expect(row.classes()).toContain('is-invalid')
    expect(row.text()).toContain('来源已失效')
  })

  // F1 收敛口径·不判失效的标记：task_deleted（同步任务被删但文档仍在）→ 有效。
  it('同步任务被删（task_deleted）但文档仍在库树中时引用保持有效', async () => {
    const tasks = importTasks() as unknown as DingTalkImportTask[]
    tasks[0]!.documentMappings[1]!.unboundReason = 'task_deleted'
    seedKnowledge({ tasks })
    resetStore([cloudRefFile('ref-sync', 'project-a', '已停同步手册.pdf', 'kb-alpha', 'alpha-stopped')])
    const panel = mountPanel()
    const row = panel.get('[data-testid="resource-item-ref-sync"]')
    expect(row.classes()).not.toContain('is-invalid')
    expect(row.text()).toContain('来自知识库')
    expect(panel.text()).not.toContain('来源已失效')
  })

  // F1 链路回归：走真实移动管线，把含同步副本的文件夹移进另一层文件夹——必须被
  // 同源阻断；随后把当前树整体写回持久化（模拟移动后落盘），被携带的同步副本仍在
  // 枚举内，项目资源池引用保持有效（从源头杜绝「造二层 → 掉出枚举 → 误判失效」链路）。
  it('文件夹移入文件夹被阻断后，被携带同步副本的项目引用仍判定有效', async () => {
    // 在默认树上补一个一层文件夹作为目标，其余保持 seed 不变
    const bases = knowledgeBases() as unknown as SourceKnowledgeBase[]
    const alpha = bases.find(base => base.id === 'kb-alpha')!
    alpha.nodes!.push(folderNode('alpha-folder-b', '备选夹', []) as unknown as SourceKnowledgeNode)
    localStorage.setItem(KNOWLEDGE_KEY, JSON.stringify(bases))
    localStorage.setItem(TASKS_KEY, JSON.stringify(importTasks(true)))

    const items = ref(bases)
    const move = useKnowledgeMove({ items, roleOf: () => 'MANAGER' })
    move.replaceSelection(['alpha-folder'])
    await nextTick()
    const [result] = move.executeMove({ targetId: 'alpha-folder-b', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ id: 'alpha-folder', status: 'failed' })
    expect(result.reason).toContain('本期不支持将文件夹移入文件夹')

    // 把阻断后的当前树写回持久化：副本仍可枚举，引用不得被误判失效
    localStorage.setItem(KNOWLEDGE_KEY, JSON.stringify(items.value))
    resetStore([cloudRefFile('ref-sync', 'project-a', '已停同步手册.pdf', 'kb-alpha', 'alpha-stopped')])
    const panel = mountPanel()
    const row = panel.get('[data-testid="resource-item-ref-sync"]')
    expect(row.classes()).not.toContain('is-invalid')
    expect(row.text()).toContain('来自知识库')
    expect(panel.text()).not.toContain('来源已失效')
  })

  it('双来源并存：知识库选择器与粘贴钉钉链接入口都在，链接子来源保留原有 seed 行为', async () => {
    const store = useProjectsStore()
    const panel = mountPanel()
    const dialog = await openCloudDialog(panel)
    expect(dialog.find('[data-testid="cloud-source-tab-library"]').exists()).toBe(true)
    expect(dialog.find('[data-testid="cloud-source-tab-link"]').exists()).toBe(true)

    // 粘贴链接：留空时沿用原型占位链接（现有行为）
    await dialog.get('[data-testid="cloud-source-tab-link"]').trigger('click')
    await flushPromises()
    expect(panel.find('[data-testid="cloud-link-input"]').exists()).toBe(true)
    await dialog.get('[data-testid="cloud-link-confirm"]').trigger('click')
    await flushPromises()
    const linked = store.projectSharedFiles('project-a')[0]!
    expect(linked.category).toBe('cloud')
    expect(linked.name).toBe('云端文档_1')
    expect(linked.preview).toBe('https://alidocs.dingtalk.com/i/nodes/prototype-resource-1')
    expect(linked.refKbId).toBeUndefined()
    expect(linked.refItemId).toBeUndefined()
    // 非引用型条目不参与失效判定
    expect(panel.get(`[data-testid="resource-item-${linked.id}"]`).text()).not.toContain('来源已失效')

    // 粘贴链接：填写链接时按该链接入池
    const dialog2 = await openCloudDialog(panel)
    await dialog2.get('[data-testid="cloud-source-tab-link"]').trigger('click')
    await dialog2.get('[data-testid="cloud-link-input"]').setValue('https://alidocs.dingtalk.com/i/nodes/custom-sheet')
    await dialog2.get('[data-testid="cloud-link-confirm"]').trigger('click')
    await flushPromises()
    expect(store.projectSharedFiles('project-a').map(file => file.preview)).toContain('https://alidocs.dingtalk.com/i/nodes/custom-sheet')
  })

  it('旧持久化数据向后兼容：不含引用字段的条目可正常读出并渲染，不做失效判定', async () => {
    // 纯函数层：缺引用字段不能报错，多余脏字段不影响读取
    const legacy = normalizeProjectFile({ id: 'old-1', name: '耶运动旗舰店·钉钉经营台账', size: '—', kind: 'LINK', scope: 'project', projectId: 'project-a', createdAt: '2026-08-27 09:40', preview: 'https://alidocs.dingtalk.com/i/nodes/prototype-top-products', available: true })
    expect(legacy).not.toBeNull()
    expect(legacy?.refKbId).toBeUndefined()
    expect(legacy?.refItemId).toBeUndefined()
    expect(legacy?.preview).toBe('https://alidocs.dingtalk.com/i/nodes/prototype-top-products')
    expect(normalizeProjectFile(null)).toBeNull()
    expect(normalizeProjectFile({ name: '缺少 id' })).toBeNull()

    // store 层：重新加载模块，模拟浏览器带着旧版持久化数据启动
    vi.resetModules()
    localStorage.setItem(PROJECTS_KEY, JSON.stringify({
      projects: [{ id: 'project-legacy', name: '旧项目', sessionIds: [], createdAt: '2026-01-01 09:00', updatedAt: '2026-01-02 09:00' }],
      files: [
        { id: 'old-cloud', name: '旧云端台账', size: '—', kind: 'LINK', scope: 'project', projectId: 'project-legacy', category: 'cloud', createdAt: '2026-01-03 09:00', available: true, preview: 'https://alidocs.dingtalk.com/i/nodes/legacy' },
        { id: 'old-file', name: '旧资料.xlsx', size: '9 KB', kind: 'XLSX', scope: 'project', projectId: 'project-legacy', createdAt: '2026-01-03 09:00' },
      ],
      promptSnapshots: {},
    }))
    const { useProjectsStore: loadLegacyStore } = await import('@/stores/projects')
    const legacyStore = loadLegacyStore()
    expect(legacyStore.projects.map(project => project.id)).toEqual(['project-legacy'])
    expect(legacyStore.projectSharedFiles('project-legacy').map(file => file.id)).toEqual(['old-cloud', 'old-file'])
    expect(legacyStore.projectSharedFiles('project-legacy').every(file => file.refKbId === undefined && file.refItemId === undefined)).toBe(true)

    // 视图层：旧条目正常显示，不带来源标签、也不被标为失效
    resetStore([
      { id: 'old-cloud', name: '旧云端台账', size: '—', kind: 'LINK', scope: 'project', projectId: 'project-a', category: 'cloud', createdAt: '2026-01-03 09:00', available: true, preview: 'https://alidocs.dingtalk.com/i/nodes/legacy' },
    ])
    const panel = mountPanel()
    expect(panel.get('[data-testid="resource-item-old-cloud"]').text()).toContain('旧云端台账')
    expect(panel.get('[data-testid="resource-item-old-cloud"]').classes()).not.toContain('is-invalid')
    expect(panel.find('[data-testid="resource-ref-label-old-cloud"]').exists()).toBe(false)
    expect(panel.find('[data-testid="resource-invalid-label-old-cloud"]').exists()).toBe(false)
    expect(panel.find('[data-testid="resource-add-cloud"]').exists()).toBe(true)
  })
})
