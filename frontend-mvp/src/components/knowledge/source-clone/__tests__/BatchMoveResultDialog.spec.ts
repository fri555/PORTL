import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BatchMoveResultDialog from '../BatchMoveResultDialog.vue'
import type { MoveResult } from '@/composables/useKnowledgeMove'

const request = { targetId: 'target', policy: 'follow' as const, duplicatePolicy: 'rename' as const }

describe('BatchMoveResultDialog', () => {
  it('summarizes every moved item and explains the failed item', () => {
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

    const summary = wrapper.get('[data-testid="move-result-summary"]')
    expect(summary.text()).toContain('共 3 项')
    expect(summary.text()).toContain('成功 2 项')
    expect(summary.text()).toContain('失败 1 项')
    expect(wrapper.text()).toContain('目标位置：集团知识库 / 人事制度')
    expect(wrapper.text()).toContain('目标位置不可写')
  })
})
