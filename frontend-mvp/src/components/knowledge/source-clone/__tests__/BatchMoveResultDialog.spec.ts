import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BatchMoveResultDialog from '../BatchMoveResultDialog.vue'
import { useKnowledgeMove, type MoveResult } from '@/composables/useKnowledgeMove'
import type { DingTalkImportTask, SourceKnowledgeBase } from '@/types/knowledge-source'

const request = { targetId: 'target' }

describe('BatchMoveResultDialog', () => {
  it('groups every item, keeps the target line under the result groups, and explains the failed item', () => {
    const results: MoveResult[] = [
      { id: 'file-one', name: '制度.pdf', status: 'success', request },
      { id: 'file-two', name: '方案.docx', status: 'success', request },
      {
        id: 'folder-one',
        name: '人事制度',
        status: 'failed',
        reason: '目标位置不可写',
        request,
      },
    ]
    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '集团知识库 / 人事制度' },
      global: { stubs: { Teleport: true } },
    })

    expect(wrapper.find('[data-testid="move-result-summary"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('全部处理完成')
    const overview = wrapper.get('.result-overview').text()
    expect(overview).toContain('成功 2')
    expect(overview).toContain('跳过 0')
    expect(overview).toContain('失败 1')
    expect(wrapper.text()).toContain('目标位置：集团知识库 / 人事制度')
    expect(wrapper.text()).toContain('目标位置不可写')
    expect(wrapper.text()).toContain('不会整批回滚')

    const bodyChildren = Array.from(wrapper.get('.result-body').element.children)
    const targetIndex = bodyChildren.findIndex((child) => child.classList.contains('result-target'))
    const lastGroupIndex = bodyChildren
      .map((child, index) => (child.classList.contains('result-group') ? index : -1))
      .filter((index) => index >= 0)
      .pop()
    expect(targetIndex).toBeGreaterThan(lastGroupIndex!)
  })

  // 同步落点标记：成功移动同步副本显示「同步落点已更新」或「同步落点未更新」；
  // 删除副本显示「同步已停止」。
  it('shows sync destination markers for successful moves and a stopped marker for deleted copies', () => {
    const results: MoveResult[] = [
      { id: 'sync-file', name: '同步文档.pdf', status: 'success', request, syncDestinationUpdated: true },
      { id: 'local-file', name: '本地文档.pdf', status: 'success', request, syncDestinationUpdated: false },
      { id: 'stopped-file', name: '已停止副本.pdf', status: 'success', request, mappingStopped: true },
    ]
    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '集团知识库 / 人事制度' },
      global: { stubs: { Teleport: true } },
    })

    expect(wrapper.get('[data-testid="result-item-sync-file"]').text()).toContain('同步落点已更新')
    // C5 修正：本地非同步文件不显示任何同步落点标签（与本轮已冻结的 C 组移动落点展示规则一致，
    // 旧断言将 bug 行为固定为预期，现按真实产品语义纠正）。
    expect(wrapper.get('[data-testid="result-item-local-file"]').text()).not.toContain('同步落点')
    expect(wrapper.get('[data-testid="result-item-stopped-file"]').text()).toContain('同步已停止')
  })
  // Fix #2/C5: 三分支渲染——非同步副本不显示任何落点标签（fixture 不提供 isSyncCopy 键，
  // 与真实 moveOne 产出一致；旧 fixture 显式传 false 与实现形状不符，造成假绿）。
  it('shows no sync tag for a non-sync file', () => {
    const results: MoveResult[] = [
      { id: 'plain-file', name: '普通文档.pdf', status: 'success', request },
    ]
    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '集团知识库' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-plain-file"]').text()).not.toContain('同步落点')
  })

  // C5 锁死测试：直接拿真实 moveOne 产出验证——普通本地文件结果里 isSyncCopy 应为 false（而非 undefined），
  // 弹窗不会命中「同步落点未更新」分支。
  it('renders no sync tag for a plain local file moved through the real moveOne pipeline', () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-real',
        name: '真实库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'folder-a', name: 'A', kind: 'folder', owner: 'u', updatedAt: '2026-11-15', children: [] },
          { id: 'folder-b', name: 'B', kind: 'folder', owner: 'u', updatedAt: '2026-11-15', children: [] },
          { id: 'plain-file', name: 'plain.pdf', kind: 'file', owner: 'u', updatedAt: '2026-11-15' },
        ],
      },
    ])
    const move = useKnowledgeMove({ items, roleOf: () => 'MANAGER' })
    move.replaceSelection(['plain-file'])
    const results = move.executeMove({ targetId: 'folder-b' })
    // 数据契约：真实 moveOne 产出中 isSyncCopy 为显式 false（不是 undefined）。
    expect(results).toHaveLength(1)
    expect(results[0].status).toBe('success')
    expect(results[0].isSyncCopy).toBe(false)
    expect(results[0]).not.toHaveProperty('syncDestinationUpdated')

    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '真实库 / B' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-plain-file"]').text()).not.toContain('同步落点')
  })

  // Fix #2: 三分支渲染——同步副本且已更新显示「同步落点已更新」
  it('shows "同步落点已更新" for a sync copy whose destination was rewritten', () => {
    const results: MoveResult[] = [
      { id: 'sync-upDATED', name: '同步副本.pdf', status: 'success', request, isSyncCopy: true, syncDestinationUpdated: true },
    ]
    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '集团知识库' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-sync-upDATED"]').text()).toContain('同步落点已更新')
  })

  // Fix #2: 三分支渲染——同步副本但未更新显示「同步落点未更新」
  it('shows "同步落点未更新" for a sync copy whose destination was not rewritten', () => {
    const results: MoveResult[] = [
      { id: 'sync-plain', name: '同步副本.pdf', status: 'success', request, isSyncCopy: true },
    ]
    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '集团知识库' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-sync-plain"]').text()).toContain('同步落点未更新')
  })

  // F1（高危三）：混合批量删除（1 篇同步副本 + 2 篇普通本地文件）走真实 executeDelete 链路，
  // 只有真被停止那条带「同步已停止」；不再用批级 stopped > 0 给每条成功行误挂。
  it('tags only the truly stopped copy in a mixed batch delete through the real executeDelete pipeline', () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-del',
        name: '删除库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'sync-x', name: '同步台账.pdf', kind: 'file', owner: 'u', updatedAt: '2026-11-15', sourceDocumentId: 'src-x' },
          { id: 'plain-1', name: '普通一.pdf', kind: 'file', owner: 'u', updatedAt: '2026-11-15' },
          { id: 'plain-2', name: '普通二.pdf', kind: 'file', owner: 'u', updatedAt: '2026-11-15' },
        ],
      },
    ])
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-del',
        taskId: '7',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'kb-del',
        destinationPath: '删除库',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'src-x', sourceName: '来源 / 台账', localFileId: 'sync-x', status: '成功' },
        ],
      },
    ])
    const move = useKnowledgeMove({ items, roleOf: () => 'MANAGER', importTasks })
    move.replaceSelection(['sync-x', 'plain-1', 'plain-2'])
    const results = move.executeDelete()

    expect(results).toHaveLength(3)
    expect(results.every((result) => result.status === 'success')).toBe(true)
    expect(results.find((result) => result.id === 'sync-x')?.mappingStopped).toBe(true)
    expect(results.find((result) => result.id === 'plain-1')?.mappingStopped).toBeUndefined()
    expect(results.find((result) => result.id === 'plain-2')?.mappingStopped).toBeUndefined()

    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '删除结果' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-sync-x"]').text()).toContain('同步已停止')
    expect(wrapper.get('[data-testid="result-item-plain-1"]').text()).not.toContain('同步已停止')
    expect(wrapper.get('[data-testid="result-item-plain-2"]').text()).not.toContain('同步已停止')
  })

  // 非文件选择走真实 moveOne 链路被阻断，结果弹窗展示非空失败原因。
  it('shows the folder-into-folder blocking reason from the real moveOne pipeline', () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-block',
        name: '阻断库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'folder-a', name: '文件夹A', kind: 'folder', owner: 'u', updatedAt: '2026-11-15', children: [] },
          { id: 'folder-b', name: '文件夹B', kind: 'folder', owner: 'u', updatedAt: '2026-11-15', children: [] },
        ],
      },
    ])
    const move = useKnowledgeMove({ items, roleOf: () => 'MANAGER' })
    move.replaceSelection(['folder-a'])
    const results = move.executeMove({ targetId: 'folder-b' })

    expect(results).toHaveLength(1)
    expect(results[0]!.status).toBe('failed')
    expect(results[0]!.reason).toBeTruthy()

    const wrapper = mount(BatchMoveResultDialog, {
      props: { results, title: '移动结果', targetName: '阻断库 / 文件夹B' },
      global: { stubs: { Teleport: true } },
    })
    expect(wrapper.get('[data-testid="result-item-folder-a"]').text()).toContain(results[0]!.reason!)
  })
})
