import { nextTick, ref, type Ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { useKnowledgeMove } from '../useKnowledgeMove'
import type { SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

function buildItems(): SourceKnowledgeBase[] {
  const file: SourceKnowledgeNode = {
    id: 'file-source',
    name: '复盘.pdf',
    kind: 'file',
    owner: '测试用户',
    updatedAt: '2026-11-15',
  }
  const nestedFile: SourceKnowledgeNode = {
    id: 'nested-file',
    name: '说明.docx',
    kind: 'file',
    owner: '测试用户',
    updatedAt: '2026-11-15',
  }
  return [
    {
      id: 'kb-source',
      name: '来源知识库',
      owner: '测试用户',
      createdAt: '2026-11-15',
      space: 'public',
      nodes: [
        { id: 'folder-source', name: '来源文件夹', kind: 'folder', owner: '测试用户', updatedAt: '2026-11-15', children: [file] },
      ],
    },
    {
      id: 'kb-target',
      name: '目标知识库',
      owner: '测试用户',
      createdAt: '2026-11-15',
      space: 'public',
      nodes: [
        { id: 'folder-target', name: '目标文件夹', kind: 'folder', owner: '测试用户', updatedAt: '2026-11-15', children: [nestedFile] },
      ],
    },
  ]
}

function moveFor(items: Ref<SourceKnowledgeBase[]>) {
  return useKnowledgeMove({ items, roleOf: () => 'MANAGER' })
}

describe('useKnowledgeMove', () => {
  it('moves a folder into another knowledge base and reports success', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-source'])
    await nextTick()

    const [result] = move.executeMove({ targetId: 'kb-target', policy: 'follow', duplicatePolicy: 'rename' })

    expect(result).toMatchObject({ id: 'folder-source', name: '来源文件夹', status: 'success' })
    expect(items.value[0].nodes).toEqual([])
    expect(items.value[1].nodes?.map(node => node.id)).toEqual(['folder-target', 'folder-source'])
  })

  it.each(['kb-target', 'folder-target'])('moves a file into %s', async targetId => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source'])
    await nextTick()

    const results = move.executeMove({ targetId, policy: 'follow', duplicatePolicy: 'rename' })

    expect(results[0]).toMatchObject({ id: 'file-source', status: 'success' })
    const targetFolder = targetId === 'folder-target'
      ? items.value[1].nodes![0]
      : items.value[1]
    expect(JSON.stringify(targetFolder)).toContain('file-source')
  })

  it('forbids a folder from moving into itself or a descendant', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['folder-source'])
    await nextTick()

    expect(move.forbiddenIds.value).toEqual(new Set(['folder-source', 'file-source']))
    const [result] = move.executeMove({ targetId: 'folder-source', policy: 'follow', duplicatePolicy: 'rename' })
    expect(result).toMatchObject({ status: 'failed', reason: '不能移入自身或其子文件夹' })
  })

  it('keeps failed and skipped items selected for a later retry', async () => {
    const items = ref(buildItems())
    const move = moveFor(items)
    move.replaceSelection(['file-source', 'nested-file'])
    await nextTick()

    const results = move.executeMove({ targetId: 'folder-target', policy: 'follow', duplicatePolicy: 'skip' })

    expect(results.map(result => result.status)).toEqual(['success', 'skipped'])
    expect(move.selectedIds.value).toEqual(new Set(['nested-file']))
  })
})
