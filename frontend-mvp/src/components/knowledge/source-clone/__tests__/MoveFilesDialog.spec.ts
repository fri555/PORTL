import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MoveFilesDialog from '@/components/knowledge/source-clone/MoveFilesDialog.vue'
import type { MoveAnalysis, MoveSelection, MoveTargetOption } from '@/composables/useKnowledgeMove'

const target: MoveTargetOption = {
  id: 'folder-target',
  name: '目标文件夹',
  path: '目标知识库 / 目标文件夹',
  space: 'public',
  kind: 'folder',
  depth: 1,
  writable: true,
  kbId: 'kb-1',
  selectable: true,
}

const selection: MoveSelection = {
  id: 'file-a',
  name: '方案.pdf',
  kind: 'file',
  space: 'public',
  kbId: 'kb-1',
  kbName: '目标知识库',
  locationPath: '目标知识库',
  independentPermission: false,
}

function buildAnalysis(hasSoftHint: boolean): MoveAnalysis {
  return {
    count: 1,
    target,
    crossSpace: false,
    independentCount: 0,
    duplicateNames: [],
    visibilityChange: '可见范围保持在「公共空间」，默认跟随目标位置',
    sameKnowledgeBase: true,
    blockedCrossKb: false,
    blockedCrossKbReason: '',
    syncCopyCount: 1,
    softHints: hasSoftHint
      ? [{
          sourceDocumentId: 'doc-1',
          documentName: '方案.pdf',
          taskName: '归档任务',
          path: '目标知识库 / 乙 / 方案备份.pdf',
          otherCopyCount: 1,
        }]
      : [],
  }
}

function mountDialog(hasSoftHint: boolean) {
  return mount(MoveFilesDialog, {
    props: {
      targets: [target],
      selections: [selection],
      forbiddenIds: new Set<string>(),
      analyze: () => buildAnalysis(hasSoftHint),
    },
    global: { stubs: { Teleport: true } },
    attachTo: document.body,
  })
}

async function openConfirmStep(wrapper: ReturnType<typeof mountDialog>) {
  await wrapper.get('[data-testid="move-target-folder-target"]').trigger('click')
  const next = wrapper.findAll('button').find(button => button.text() === '下一步')
  expect(next).toBeDefined()
  await next!.trigger('click')
}

describe('MoveFilesDialog soft hint', () => {
  it('uses file-only movement copy', () => {
    const wrapper = mountDialog(false)
    try {
      expect(wrapper.get('.dialog-header h2').text()).toBe('移动文件')
      expect(wrapper.get('.move-hint').text()).toContain('本期仅支持文件移动')
      expect(wrapper.get('.move-hint').text()).toContain('知识库与文件夹不支持移动')
      expect(wrapper.text()).not.toContain('文件夹不能被移入文件夹')
    } finally {
      wrapper.unmount()
    }
  })

  it('requires acknowledging the same-source hint before submitting', async () => {
    const wrapper = mountDialog(true)
    try {
      await openConfirmStep(wrapper)
      expect(wrapper.get('[data-testid="move-soft-hint"]').text()).toContain('归档任务')

      const submit = wrapper.findAll('button').find(button => button.text() === '确认移动')!
      expect((submit.element as HTMLButtonElement).disabled).toBe(true)

      await wrapper.get('[data-testid="move-soft-hint-ack"]').setValue(true)
      const enabledSubmit = wrapper.findAll('button').find(button => button.text() === '确认移动')!
      expect((enabledSubmit.element as HTMLButtonElement).disabled).toBe(false)

      await enabledSubmit.trigger('click')
      expect(wrapper.emitted('confirm')?.[0]?.[0]).toEqual({
        targetId: 'folder-target',
        policy: 'follow',
        duplicatePolicy: 'rename',
      })
    } finally {
      wrapper.unmount()
    }
  })

  it('submits without the soft acknowledgement when there is no same-source hint', async () => {
    const wrapper = mountDialog(false)
    try {
      await openConfirmStep(wrapper)
      expect(wrapper.find('[data-testid="move-soft-hint"]').exists()).toBe(false)

      const submit = wrapper.findAll('button').find(button => button.text() === '确认移动')!
      expect((submit.element as HTMLButtonElement).disabled).toBe(false)
      await submit.trigger('click')
      expect(wrapper.emitted('confirm')).toHaveLength(1)
    } finally {
      wrapper.unmount()
    }
  })
})
