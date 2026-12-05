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
}

const deepTarget: MoveTargetOption = {
  id: 'folder-deep',
  name: '考勤与休假',
  path: '目标知识库 / 目标文件夹 / 考勤与休假',
  space: 'public',
  kind: 'folder',
  depth: 2,
  writable: true,
  kbId: 'kb-1',
  selectable: false,
  unavailableReason: '本期不支持更深层级',
}

const kbTarget: MoveTargetOption = {
  id: 'kb-1',
  name: '目标知识库',
  path: '目标知识库',
  space: 'public',
  kind: 'kb',
  depth: 0,
  writable: true,
  kbId: 'kb-1',
  selectable: true,
}

function buildAnalysis(blockedCrossKb: boolean): MoveAnalysis {
  return {
    blockedCrossKb,
    blockedCrossKbReason: blockedCrossKb ? '已选中的 2 项分布在 2 个知识库，本期移动不支持跨库，请分开操作' : '',
  }
}

function mountDialog(blockedCrossKb = false) {
  return mount(MoveFilesDialog, {
    props: {
      targets: [target],
      selections: [selection],
      analyze: () => buildAnalysis(blockedCrossKb),
    },
    global: { stubs: { Teleport: true } },
    attachTo: document.body,
  })
}

function submitButton(wrapper: ReturnType<typeof mountDialog>) {
  return wrapper.findAll('button').find(button => button.text() === '确认移动')!
}

describe('MoveFilesDialog', () => {
  it('uses file-only movement copy in a single step', () => {
    const wrapper = mountDialog()
    try {
      expect(wrapper.get('.dialog-header h2').text()).toBe('移动文件')
      expect(wrapper.get('.move-hint').text()).toContain('本期仅支持文件移动')
      expect(wrapper.get('.move-hint').text()).toContain('知识库与文件夹不支持移动')
      expect(wrapper.get('.move-hint').text()).not.toContain('不会重新同步')
      expect(wrapper.text()).not.toContain('文件夹不能被移入文件夹')
      // 确认环节已删除：不再出现汇总、可见范围处理方式、同名处理与同源副本软提示
      expect(wrapper.find('.move-summary').exists()).toBe(false)
      expect(wrapper.text()).not.toContain('可见范围处理方式')
      expect(wrapper.text()).not.toContain('同名处理')
      expect(wrapper.find('[data-testid="move-soft-hint"]').exists()).toBe(false)
      expect(wrapper.findAll('button').some(button => button.text() === '下一步')).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('keeps the submit button disabled until a target position is chosen', async () => {
    const wrapper = mountDialog()
    try {
      expect((submitButton(wrapper).element as HTMLButtonElement).disabled).toBe(true)
      await wrapper.get('[data-testid="move-target-folder-target"]').trigger('click')
      expect((submitButton(wrapper).element as HTMLButtonElement).disabled).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })

  it('submits the chosen target in one step', async () => {
    const wrapper = mountDialog()
    try {
      await wrapper.get('[data-testid="move-target-folder-target"]').trigger('click')
      await submitButton(wrapper).trigger('click')
      expect(wrapper.emitted('confirm')?.[0]?.[0]).toEqual({ targetId: 'folder-target' })
    } finally {
      wrapper.unmount()
    }
  })

  it('renders targets as a tree with deeper levels visible but disabled', () => {
    const wrapper = mount(MoveFilesDialog, {
      props: {
        targets: [kbTarget, target, deepTarget],
        selections: [selection],
        analyze: () => buildAnalysis(false),
      },
      global: { stubs: { Teleport: true } },
      attachTo: document.body,
    })
    try {
      const rows = wrapper.findAll('[role="treeitem"]')
      expect(rows.map(row => row.attributes('aria-level'))).toEqual(['1', '2', '3'])
      expect(rows[0].attributes('aria-expanded')).toBe('true')
      expect(rows[2].attributes('aria-expanded')).toBeUndefined()
      expect((rows[2].get('.target-choice').element as HTMLButtonElement).disabled).toBe(true)
      expect(rows[2].text()).toContain('本期不支持更深层级')
    } finally {
      wrapper.unmount()
    }
  })

  it('hides descendants when a parent is collapsed', async () => {
    const wrapper = mount(MoveFilesDialog, {
      props: {
        targets: [kbTarget, target, deepTarget],
        selections: [selection],
        analyze: () => buildAnalysis(false),
      },
      global: { stubs: { Teleport: true } },
      attachTo: document.body,
    })
    try {
      await wrapper.get('.target-expand').trigger('click')
      expect(wrapper.findAll('[role="treeitem"]')).toHaveLength(1)
      await wrapper.get('.target-expand').trigger('click')
      expect(wrapper.findAll('[role="treeitem"]')).toHaveLength(3)
    } finally {
      wrapper.unmount()
    }
  })

  it('blocks the whole batch when the selection spans knowledge bases', async () => {
    const wrapper = mountDialog(true)
    try {
      expect(wrapper.get('[data-testid="move-cross-kb-block"]').text()).toContain('本期不支持跨知识库移动')
      expect((submitButton(wrapper).element as HTMLButtonElement).disabled).toBe(true)
      await submitButton(wrapper).trigger('click')
      expect(wrapper.emitted('confirm')).toBeUndefined()
    } finally {
      wrapper.unmount()
    }
  })
})
