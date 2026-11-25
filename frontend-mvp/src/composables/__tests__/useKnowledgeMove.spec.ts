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
          children: [],
        },
      ],
    },
  ]
}

function moveFor(items: Ref<SourceKnowledgeBase[]>, importTasks?: Ref<DingTalkImportTask[]>) {
  return useKnowledgeMove({ items, roleOf: () => 'MANAGER', importTasks })
}

describe('useKnowledgeMove', () => {
  // F1（本轮按用户裁决「层级只支持空间、知识库、一层文件夹」纠正历史断言）：
  // 原用例 `moves a folder into a one-level folder of the same knowledge base`
  // 期望一层文件夹移入另一层文件夹成功，而该操作必然造出二层容器（其内同步副本
  // 会掉出 documentsOf 枚举与同名阻断集，引用被误判失效），按新口径改为期望失败。
  // 影响的用户可见行为：原先能移、现在会被拒绝。
  it('refuses to move a folder into a one-level folder of the same knowledge base', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'folder-one-level', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ id: 'folder-deep', name: '深层文件夹', status: 'failed' })
    expect(result.reason).toBeTruthy()
    // 树未被改动：folder-deep 仍在库根，folder-one-level 内仍只有 file-source
    const kbSource = items.value.find(item => item.id === 'kb-source')!
    expect(kbSource.nodes?.map(node => node.id)).toEqual(['folder-one-level', 'folder-deep'])
    const oneLevel = kbSource.nodes!.find(node => node.id === 'folder-one-level')!
    expect(oneLevel.children?.map(node => node.id)).toEqual(['file-source'])
    // 失败项保留勾选，可重新发起
    expect(move.selectedIds.value.has('folder-deep')).toBe(true)
  })

  // F1：展示层置灰与执行层阻断同源——纯文件夹批里一层文件夹目标不可选，
  // 且执行失败原因与置灰原因逐字一致；库根目标不受影响。
  it('greys folder targets for folder-only batches and blocks them with the same reason', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    const oneLevelTarget = move.moveTargets.value.find(target => target.id === 'folder-one-level')!
    expect(oneLevelTarget.selectable).toBe(false)
    expect(oneLevelTarget.unavailableReason).toBeTruthy()
    const [result] = move.executeMove({ targetId: 'folder-one-level', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result.status).toBe('failed')
    expect(result.reason).toBe(oneLevelTarget.unavailableReason)
    expect(move.moveTargets.value.find(target => target.id === 'kb-source')?.selectable).toBe(true)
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
  it('blocks a batch selection that spans multiple knowledge bases', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source', 'folder-target'])
    await nextTick()

    const analysis = move.analyzeMove('folder-one-level')
    expect(analysis.blockedCrossKb).toBe(true)
    expect(analysis.blockedCrossKbReason).toContain('本期移动不支持跨库')
    expect(analysis.sameKnowledgeBase).toBe(false)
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

  // F1 落点契约：历史二层文件夹回到库根时，只有直接子文件拿到合法的一层落点；
  // 子文件夹内的文件落点不可得——保持原值，绝不写 depth>1 容器 id 或三段路径。
  it('rewrites only legal one-level destinations when a legacy nested folder returns to the root', async () => {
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
    expect(result).toMatchObject({ status: 'success', syncDestinationUpdated: true })
    const [direct, nested] = importTasks.value[0]!.documentMappings
    // 合法路径：pkg 成为一层容器，直接子文件落点 = pkg，两段路径
    expect(direct!.currentDestinationId).toBe('pkg')
    expect(direct!.currentDestinationPath).toBe('历史库 / 资料包')
    // 子文件夹内文件：不伪造 '历史库 / 资料包 / 子文件夹' 三段路径，保持原值
    expect(nested!.currentDestinationId).toBe('holder')
    expect(nested!.currentDestinationPath).toBe('历史库 / 承载夹')
  })

  // F1：混合批（文件+文件夹）里文件夹目标对文件项仍可用，文件夹项逐项同源阻断。
  it('blocks folder items per item while file items still move in a mixed batch', async () => {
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

    // 批内含有文件项时，一层文件夹目标不置灰（置灰只覆盖纯文件夹批）
    expect(move.moveTargets.value.find(target => target.id === 'fb')?.selectable).toBe(true)
    const results = move.executeMove({ targetId: 'fb', policy: 'follow', duplicatePolicy: 'rename' })
    expect(results.find(result => result.id === 'fs')?.status).toBe('success')
    const folderResult = results.find(result => result.id === 'fa')!
    expect(folderResult.status).toBe('failed')
    expect(folderResult.reason).toBeTruthy()
    // 文件真实落位；文件夹留在原地且保留勾选可重试
    const fb = items.value[0]!.nodes!.find(node => node.id === 'fb')!
    expect(fb.children?.map(node => node.id)).toContain('fs')
    expect(items.value[0]!.nodes!.map(node => node.id)).toContain('fa')
    expect(move.selectedIds.value.has('fa')).toBe(true)
    expect(move.selectedIds.value.has('fs')).toBe(false)
  })

  // F4（任务 #60）：恢复 HEAD `keeps failed and skipped items selected for a later retry` 的既有保证。
  // 原用例靠「跨库多选 + skip」产生 skipped，而跨库选中已被 C-06/DEC-SYNC-003 整体阻断，入口不再存在；
  // 这里用同库等价场景恢复：已在目标位的项产出 skipped，executeMove 只对 success 清勾选，
  // skipped/failed 保留勾选可重试（failed 保留已由上方混合批与执行层阻断用例覆盖）。
  it('keeps skipped items selected and clears successful ones for a later retry', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source', 'folder-deep'])
    await nextTick()

    const results = move.executeMove({ targetId: 'kb-source', policy: 'follow', duplicatePolicy: 'skip' })

    // file-source 从一层文件夹移入库根 = success；folder-deep 本就在库根 = skipped（无需移动）
    expect(results.map(result => result.status)).toEqual(['success', 'skipped'])
    expect(results[1]!.reason).toBeTruthy()
    expect(items.value[0]!.nodes!.map(node => node.id)).toEqual(['folder-one-level', 'folder-deep', 'file-source'])
    // 重试选择态：成功项清除勾选，skipped 项保留勾选可直接重新发起
    expect(move.selectedIds.value).toEqual(new Set(['folder-deep']))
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

  // 防环：选中的文件夹自身及其后代禁止作为移动目标。
  it('forbids a folder from moving into itself or a descendant', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-deep'])
    await nextTick()

    expect(move.forbiddenIds.value).toEqual(new Set(['folder-deep', 'folder-deep-2']))
    const [result] = move.executeMove({ targetId: 'folder-deep', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'failed', reason: '不能移入自身或其子文件夹' })
  })

  // Fix #4: 跨库阻断文案含具体数量（N 项、M 个知识库）
  it('includes specific counts in the cross-kb blocking reason', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source', 'folder-target'])
    await nextTick()

    const analysis = move.analyzeMove('folder-one-level')
    expect(analysis.blockedCrossKb).toBe(true)
    expect(analysis.blockedCrossKbReason).toContain('2 项')
    expect(analysis.blockedCrossKbReason).toContain('2 个知识库')
  })
})
