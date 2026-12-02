import { nextTick, ref, type Ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { useKnowledgeMove } from '../useKnowledgeMove'
import type { DingTalkImportTask, SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

/**
 * 测试树：
 *   kb-source
 *     folder-one-level  (depth=1，文件项的合法 D1 目标；文件夹项不得移入，F1)
 *       file-source
 *     folder-deep       (depth=1，文件项的合法 D1 目标；文件夹项不得移入，F1)
 *       folder-deep-2   (depth=2，保留在树中但 selectable=false)
 *   kb-target
 *     folder-target     (depth=1，跨库目标，D1 下不可出现在可选列表)
 */
function buildItems(): SourceKnowledgeBase[] {
  return [
    {
      id: 'kb-source',
      name: '来源知识库',
      owner: '测试用户',
      createdAt: '2026-11-15',
      space: 'public',
      nodes: [
        {
          id: 'folder-one-level',
          name: '一层文件夹',
          kind: 'folder',
          owner: '测试用户',
          updatedAt: '2026-11-15',
          children: [
            { id: 'file-source', name: '复盘.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15' },
          ],
        },
        {
          id: 'folder-deep',
          name: '深层文件夹',
          kind: 'folder',
          owner: '测试用户',
          updatedAt: '2026-11-15',
          children: [
            {
              id: 'folder-deep-2',
              name: '二层子文件夹',
              kind: 'folder',
              owner: '测试用户',
              updatedAt: '2026-11-15',
              children: [],
            },
          ],
        },
      ],
    },
    {
      id: 'kb-target',
      name: '目标知识库',
      owner: '测试用户',
      createdAt: '2026-11-15',
      space: 'public',
      nodes: [
        {
          id: 'folder-target',
          name: '目标文件夹',
          kind: 'folder',
          owner: '测试用户',
          updatedAt: '2026-11-15',
          children: [
            { id: 'file-target', name: '目标文件.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15' },
          ],
        },
      ],
    },
  ]
}

function moveFor(items: Ref<SourceKnowledgeBase[]>, importTasks?: Ref<DingTalkImportTask[]>) {
  return useKnowledgeMove({ items, roleOf: () => 'MANAGER', importTasks })
}

describe('useKnowledgeMove', () => {
  it('refuses to move a folder and leaves the tree untouched', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    expect(move.moveTargets.value).toEqual([])
    const [result] = move.executeMove({ targetId: 'folder-one-level', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ id: 'folder-deep', name: '深层文件夹', status: 'failed' })
    expect(result?.reason).toBe('本期仅支持文件移动，请取消选择知识库或文件夹后重试')
    const kbSource = items.value.find(item => item.id === 'kb-source')!
    expect(kbSource.nodes?.map(node => node.id)).toEqual(['folder-one-level', 'folder-deep'])
    const oneLevel = kbSource.nodes!.find(node => node.id === 'folder-one-level')!
    expect(oneLevel.children?.map(node => node.id)).toEqual(['file-source'])
    expect(move.selectedIds.value.has('folder-deep')).toBe(true)
  })

  it('does not offer move targets for knowledge-base selections', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['kb-source'])
    await nextTick()

    expect(move.moveTargets.value).toEqual([])
    const [result] = move.executeMove({ targetId: 'kb-target', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'failed', itemKind: 'kb' })
    expect(result?.reason).toContain('仅支持文件移动')
  })

  // F1：执行层消费 selectable——移入 depth≥2 目标必须失败且原因沿用 unavailableReason。
  it('blocks moving a file into a deeper-than-one-level folder at the execution layer', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-deep-2', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ id: 'file-source', status: 'failed' })
    expect(result.reason).toBe('本期不支持更深层级')
    // 失败项保留勾选且树未被打扰
    expect(move.selectedIds.value.has('file-source')).toBe(true)
    const oneLevel = items.value.find(item => item.id === 'kb-source')!.nodes!.find(node => node.id === 'folder-one-level')!
    expect(oneLevel.children?.map(node => node.id)).toContain('file-source')
  })

  // D1：移动目标树按同库枚举；跨库目标不出现在可选列表。
  it('enumerates only same-knowledge-base targets and hides cross-kb options', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source'])
    await nextTick()

    const targetIds = move.moveTargets.value.map(target => target.id)
    expect(targetIds).toContain('kb-source')
    expect(targetIds).toContain('folder-one-level')
    expect(targetIds).toContain('folder-deep')
    expect(targetIds).not.toContain('kb-target')
    expect(targetIds).not.toContain('folder-target')
  })

  // D1：二层及更深的文件夹在树中可见但置灰不可选（selectable=false，unavailableReason 标注）。
  it('keeps deeper folders visible but not selectable with an unavailable reason', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source'])
    await nextTick()

    const deep = move.moveTargets.value.find(target => target.id === 'folder-deep-2')
    expect(deep).toBeDefined()
    expect(deep?.selectable).toBe(false)
    expect(deep?.unavailableReason).toBe('本期不支持更深层级')
  })

  // D1：批量选中若跨库则整体阻断并提示分开操作。
  it('blocks a pure-file batch selection that spans multiple knowledge bases without partial moves', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([{
      importTaskId: 'task-cross-kb',
      taskId: 'cross-kb',
      platformUserId: 'u1',
      userAlias: '测试',
      destinationId: 'folder-one-level',
      destinationPath: '来源知识库 / 一层文件夹',
      latestSyncAt: '2026-11-15',
      status: '同步成功',
      documentMappings: [
        { sourceDocumentId: 'doc-source', sourceName: '来源.pdf', localFileId: 'file-source', status: '成功', currentDestinationId: 'folder-one-level', currentDestinationPath: '来源知识库 / 一层文件夹' },
        { sourceDocumentId: 'doc-target', sourceName: '目标.pdf', localFileId: 'file-target', status: '成功', currentDestinationId: 'folder-target', currentDestinationPath: '目标知识库 / 目标文件夹' },
      ],
    }])
    const move = moveFor(items, importTasks)
    const before = JSON.parse(JSON.stringify(items.value))
    const mappingsBefore = JSON.parse(JSON.stringify(importTasks.value[0]!.documentMappings))
    move.replaceSelection(['file-source', 'file-target'])
    await nextTick()

    const analysis = move.analyzeMove('folder-one-level')
    expect(analysis.blockedCrossKb).toBe(true)
    expect(analysis.blockedCrossKbReason).toContain('本期移动不支持跨库')
    expect(analysis.sameKnowledgeBase).toBe(false)
    expect(move.moveTargets.value).toEqual([])

    const results = move.executeMove({ targetId: 'folder-one-level', policy: 'follow', duplicatePolicy: 'rename' })
    expect(results.map(result => result.status)).toEqual(['failed', 'failed'])
    expect(results.every(result => !result.syncDestinationUpdated)).toBe(true)
    expect(items.value).toEqual(before)
    expect(importTasks.value[0]!.documentMappings).toEqual(mappingsBefore)
    expect(move.selectedIds.value).toEqual(new Set(['file-source', 'file-target']))
  })

  // D2：移动成功后原子回写命中映射的当前落点（同库一层内移动不触发重新同步）。
  it('atomically rewrites the mapping current destination after a successful move', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-1',
        taskId: '1',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-one-level',
        destinationPath: '来源知识库 / 一层文件夹',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          {
            sourceDocumentId: 'doc-1',
            sourceName: '来源 / 复盘',
            localFileId: 'file-source',
            status: '成功',
            currentDestinationId: 'folder-one-level',
            currentDestinationPath: '来源知识库 / 一层文件夹',
          },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    move.replaceSelection(['file-source'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-deep', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ id: 'file-source', status: 'success', syncDestinationUpdated: true })
    const mapping = importTasks.value[0]!.documentMappings[0]!
    expect(mapping.currentDestinationId).toBe('folder-deep')
    expect(mapping.currentDestinationPath).toBe('来源知识库 / 深层文件夹')
  })

  // D7：同源同库软提示——同库另有未一并移动的同源副本时命中；自身映射与跨库副本不计入。
  it('reports a same-knowledge-base soft hint for another copy of the selected sync document', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-dup',
        name: '副本库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          {
            id: 'folder-a',
            name: '甲',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'file-a', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
            ],
          },
          {
            id: 'folder-b',
            name: '乙',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'file-b', name: '方案备份.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
            ],
          },
        ],
      },
      {
        id: 'kb-other',
        name: '其他库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'file-c', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
        ],
      },
    ])
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-main',
        name: '主任务',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-a',
        destinationPath: '副本库 / 甲',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-a', status: '成功', currentDestinationId: 'folder-a', currentDestinationPath: '副本库 / 甲' },
        ],
      },
      {
        importTaskId: 'task-archive',
        name: '归档任务',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-b',
        destinationPath: '副本库 / 乙',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-b', status: '成功', currentDestinationId: 'folder-b', currentDestinationPath: '副本库 / 乙' },
        ],
      },
      {
        importTaskId: 'task-other',
        name: '外部任务',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'kb-other',
        destinationPath: '其他库',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-c', status: '成功', currentDestinationId: 'kb-other', currentDestinationPath: '其他库' },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    move.replaceSelection(['file-a'])
    await nextTick()

    const analysis = move.analyzeMove('kb-dup')
    expect(analysis.softHints).toHaveLength(1)
    expect(analysis.softHints[0]).toMatchObject({
      sourceDocumentId: 'doc-dup',
      documentName: '方案.pdf',
      taskName: '归档任务',
      otherCopyCount: 1,
    })
    expect(analysis.softHints[0]!.path).toContain('乙')
    expect(analysis.softHints[0]!.path).toContain('方案备份.pdf')
    expect(analysis.softHints[0]!.path).not.toContain('其他库')
  })

  it('clears the soft hint when same-source copies are selected together and excludes cross-knowledge-base copies', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-dup',
        name: '副本库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'file-a', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
          { id: 'file-b', name: '方案备份.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
        ],
      },
      {
        id: 'kb-other',
        name: '其他库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'file-c', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-dup' },
        ],
      },
    ])
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-main',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'kb-dup',
        destinationPath: '副本库',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-a', status: '成功' },
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-b', status: '成功' },
          { sourceDocumentId: 'doc-dup', sourceName: '方案', localFileId: 'file-c', status: '成功' },
        ],
      },
    ])
    const move = moveFor(items, importTasks)

    move.replaceSelection(['file-a', 'file-b'])
    await nextTick()
    expect(move.analyzeMove('kb-dup').softHints).toHaveLength(0)

    move.replaceSelection(['file-a'])
    await nextTick()
    const hints = move.analyzeMove('kb-dup').softHints
    expect(hints).toHaveLength(1)
    expect(hints[0]!.path).toContain('方案备份.pdf')
    expect(hints[0]!.path).not.toContain('其他库')
  })

  // D7：同步副本同名一律硬阻断，不得自动加「（2）」后缀（历史实现会加后缀）。
  it('blocks a sync copy from moving onto a same-name copy without auto-renaming', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-sync',
        name: '同步库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          {
            id: 'folder-a',
            name: '甲',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'file-a', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-a' },
            ],
          },
          {
            id: 'folder-b',
            name: '乙',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'file-b', name: '方案.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-b' },
            ],
          },
        ],
      },
    ])
    const move = moveFor(items)
    move.replaceSelection(['file-a'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-b', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result.status).toBe('failed')
    expect(result.reason).toContain('同名')
    const kb = items.value[0]!
    expect(kb.nodes![0]!.children!.map(node => node.id)).toEqual(['file-a'])
    expect(kb.nodes![1]!.children!.map(node => node.id)).toEqual(['file-b'])
    expect(move.selectedIds.value.has('file-a')).toBe(true)
  })

  // DEC-SYNC-009：移动带停止标记的副本只更新当前落点，不清除停止标记与解除原因。
  it('keeps the stop marker and reason when moving a stopped sync copy', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-stop',
        name: '停止库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          {
            id: 'folder-a',
            name: '甲',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'file-stop', name: '已停止.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'doc-stop' },
            ],
          },
          {
            id: 'folder-b',
            name: '乙',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [],
          },
        ],
      },
    ])
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-stop',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-a',
        destinationPath: '停止库 / 甲',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          {
            sourceDocumentId: 'doc-stop',
            sourceName: '已停止',
            localFileId: 'file-stop',
            status: '成功',
            currentDestinationId: 'folder-a',
            currentDestinationPath: '停止库 / 甲',
            syncStoppedAt: '2026-11-20T00:00:00.000Z',
            unboundReason: 'local_deleted',
          },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    move.replaceSelection(['file-stop'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-b', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'success', syncDestinationUpdated: true })
    const mapping = importTasks.value[0]!.documentMappings[0]!
    expect(mapping.currentDestinationId).toBe('folder-b')
    expect(mapping.currentDestinationPath).toBe('停止库 / 乙')
    expect(mapping.syncStoppedAt).toBe('2026-11-20T00:00:00.000Z')
    expect(mapping.unboundReason).toBe('local_deleted')
  })

  // F1：被阻断的文件夹→文件夹移动不得回写任何映射落点（造二层链路从源头断开）。
  it('leaves mapping destinations untouched when a folder move into a folder is blocked', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-1',
        taskId: '1',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-one-level',
        destinationPath: '来源知识库 / 一层文件夹',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          {
            sourceDocumentId: 'doc-1',
            sourceName: '来源 / 复盘',
            localFileId: 'file-source',
            status: '成功',
            currentDestinationId: 'folder-one-level',
            currentDestinationPath: '来源知识库 / 一层文件夹',
          },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-one-level', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result.status).toBe('failed')
    expect(result).not.toHaveProperty('syncDestinationUpdated')
    const mapping = importTasks.value[0]!.documentMappings[0]!
    expect(mapping.currentDestinationId).toBe('folder-one-level')
    expect(mapping.currentDestinationPath).toBe('来源知识库 / 一层文件夹')
  })

  it('never rewrites mapping destinations when a legacy folder move is rejected', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-legacy',
        name: '历史库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          {
            id: 'holder',
            name: '承载夹',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              {
                id: 'pkg',
                name: '资料包',
                kind: 'folder',
                owner: '测试用户',
                updatedAt: '2026-11-15',
                children: [
                  { id: 'direct-file', name: '直接文档.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'src-direct' },
                  {
                    id: 'inner',
                    name: '子文件夹',
                    kind: 'folder',
                    owner: '测试用户',
                    updatedAt: '2026-11-15',
                    children: [
                      { id: 'nested-file', name: '嵌套文档.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15', sourceDocumentId: 'src-nested' },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ])
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-legacy',
        taskId: '9',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'kb-legacy',
        destinationPath: '历史库',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          { sourceDocumentId: 'src-direct', sourceName: '直接文档', localFileId: 'direct-file', status: '成功', currentDestinationId: 'holder', currentDestinationPath: '历史库 / 承载夹' },
          { sourceDocumentId: 'src-nested', sourceName: '嵌套文档', localFileId: 'nested-file', status: '成功', currentDestinationId: 'holder', currentDestinationPath: '历史库 / 承载夹' },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    move.replaceSelection(['pkg'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'kb-legacy', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'failed' })
    expect(result?.reason).toContain('仅支持文件移动')
    const [direct, nested] = importTasks.value[0]!.documentMappings
    expect(direct!.currentDestinationId).toBe('holder')
    expect(direct!.currentDestinationPath).toBe('历史库 / 承载夹')
    expect(nested!.currentDestinationId).toBe('holder')
    expect(nested!.currentDestinationPath).toBe('历史库 / 承载夹')
  })

  it('blocks the whole mixed batch when a folder is selected with files', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-mix',
        name: '混合库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          {
            id: 'fa',
            name: '文件夹A',
            kind: 'folder',
            owner: '测试用户',
            updatedAt: '2026-11-15',
            children: [
              { id: 'fs', name: '文档.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15' },
            ],
          },
          { id: 'fb', name: '文件夹B', kind: 'folder', owner: '测试用户', updatedAt: '2026-11-15', children: [] },
        ],
      },
    ])
    const move = moveFor(items)
    move.replaceSelection(['fs', 'fa'])
    await nextTick()

    expect(move.moveTargets.value).toEqual([])
    const results = move.executeMove({ targetId: 'fb', policy: 'follow', duplicatePolicy: 'rename' })
    expect(results.map(result => result.status)).toEqual(['failed', 'failed'])
    expect(results.every(result => result.reason?.includes('仅支持文件移动'))).toBe(true)
    const fb = items.value[0]!.nodes!.find(node => node.id === 'fb')!
    expect(fb.children?.map(node => node.id)).not.toContain('fs')
    expect(items.value[0]!.nodes!.map(node => node.id)).toContain('fa')
    expect(move.selectedIds.value).toEqual(new Set(['fs', 'fa']))
  })

  it('keeps skipped items selected and clears successful ones for a later retry', async () => {
    const items = ref<SourceKnowledgeBase[]>([
      {
        id: 'kb-retry',
        name: '重试库',
        owner: '测试用户',
        createdAt: '2026-11-15',
        space: 'public',
        nodes: [
          { id: 'folder-a', name: '甲', kind: 'folder', owner: '测试用户', updatedAt: '2026-11-15', children: [{ id: 'file-move', name: '待移动.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15' }] },
          { id: 'folder-b', name: '乙', kind: 'folder', owner: '测试用户', updatedAt: '2026-11-15', children: [{ id: 'file-stay', name: '已在此.pdf', kind: 'file', owner: '测试用户', updatedAt: '2026-11-15' }] },
        ],
      },
    ])
    const move = moveFor(items)
    move.replaceSelection(['file-move', 'file-stay'])
    await nextTick()

    const results = move.executeMove({ targetId: 'folder-b', policy: 'follow', duplicatePolicy: 'skip' })

    expect(results.map(result => result.status)).toEqual(['success', 'skipped'])
    expect(results[1]!.reason).toBeTruthy()
    expect(items.value[0]!.nodes!.find(node => node.id === 'folder-b')!.children!.map(node => node.id)).toEqual(['file-stay', 'file-move'])
    expect(move.selectedIds.value).toEqual(new Set(['file-stay']))
  })

  // D3/D4：单删与批删收敛为同一路径（REQ-SYNC-009）——命中副本写停止标记、任务保留、
  // 落点被删只记录失败不删任务。
  it('writes a stop marker to hit mappings and keeps the task when deleting a sync copy', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-1',
        taskId: '1',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-one-level',
        destinationPath: '来源知识库 / 一层文件夹',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          {
            sourceDocumentId: 'doc-1',
            sourceName: '来源 / 复盘',
            localFileId: 'file-source',
            status: '成功',
            currentDestinationId: 'folder-one-level',
            currentDestinationPath: '来源知识库 / 一层文件夹',
          },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    const { stopped } = move.applyDeleteToMappings(new Set(['file-source']))
    expect(stopped).toBe(1)
    const mapping = importTasks.value[0]!.documentMappings[0]!
    expect(mapping.syncStoppedAt).toBeDefined()
    expect(mapping.unboundReason).toBe('local_deleted')
    expect(importTasks.value).toHaveLength(1) // 任务保留
  })

  // D4：删除落点文件夹不删任务，仅记录失败。
  it('records a failure but keeps the task when the destination folder is deleted', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([
      {
        importTaskId: 'task-1',
        taskId: '1',
        platformUserId: 'u1',
        userAlias: '测试',
        destinationId: 'folder-deep',
        destinationPath: '来源知识库 / 深层文件夹',
        latestSyncAt: '2026-11-15',
        status: '同步成功',
        documentMappings: [
          {
            sourceDocumentId: 'doc-1',
            sourceName: '来源 / 复盘',
            localFileId: 'file-source',
            status: '成功',
            currentDestinationId: 'folder-deep',
            currentDestinationPath: '来源知识库 / 深层文件夹',
          },
        ],
      },
    ])
    const move = moveFor(items, importTasks)
    const { destinationMissing } = move.applyDeleteToMappings(new Set(['folder-deep']))
    expect(destinationMissing).toBe(1)
    expect(importTasks.value[0]!.failureReason).toContain('落点已被删除')
    expect(importTasks.value).toHaveLength(1) // 任务保留
  })

  it('records a failure when a moved document current destination is deleted while the task default remains', async () => {
    const items = ref(buildItems())
    const importTasks = ref<DingTalkImportTask[]>([{
      importTaskId: 'task-moved',
      taskId: 'moved',
      platformUserId: 'u1',
      userAlias: '测试',
      destinationId: 'folder-one-level',
      destinationPath: '来源知识库 / 一层文件夹',
      latestSyncAt: '2026-11-15',
      status: '同步成功',
      documentMappings: [{
        sourceDocumentId: 'doc-moved',
        sourceName: '已移动.pdf',
        localFileId: 'file-source',
        status: '成功',
        currentDestinationId: 'folder-deep',
        currentDestinationPath: '来源知识库 / 深层文件夹',
      }],
    }])
    const move = moveFor(items, importTasks)

    const { destinationMissing } = move.applyDeleteToMappings(new Set(['folder-deep']))

    expect(destinationMissing).toBe(1)
    expect(importTasks.value[0]!.failureReason).toContain('落点已被删除')
    expect(importTasks.value).toHaveLength(1)
    expect(importTasks.value[0]!.destinationId).toBe('folder-one-level')
  })

  it('rejects folder self-target moves with the file-only rule', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    expect(move.forbiddenIds.value).toEqual(new Set(['folder-deep', 'folder-deep-2']))
    const [result] = move.executeMove({ targetId: 'folder-deep', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'failed' })
    expect(result?.reason).toContain('仅支持文件移动')
  })

  // Fix #4: 跨库阻断文案含具体数量（N 项、M 个知识库）
  it('includes specific counts in the cross-kb blocking reason', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source', 'file-target'])
    await nextTick()

    const analysis = move.analyzeMove('folder-one-level')
    expect(analysis.blockedCrossKb).toBe(true)
    expect(analysis.blockedCrossKbReason).toContain('2 项')
    expect(analysis.blockedCrossKbReason).toContain('2 个知识库')
  })
})
