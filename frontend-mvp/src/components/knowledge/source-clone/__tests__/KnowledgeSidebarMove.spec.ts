import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import KnowledgeBaseView from '@/views/KnowledgeBaseView.vue'
import KnowledgeSidebar from '@/components/knowledge/source-clone/KnowledgeSidebar.vue'
import MoveFilesDialog from '@/components/knowledge/source-clone/MoveFilesDialog.vue'
import { createPinia, setActivePinia } from 'pinia'
import { useAppStore } from '@/stores/app'
import { mockUser } from '@/mock/user'
import type { SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAppStore().login({ ...mockUser, role: 'admin' })
  return mount(KnowledgeBaseView, {
    attachTo: document.body,
    global: {
      plugins: [pinia],
      stubs: {
        Teleport: true,
        ElSelect: true,
        ElOption: true,
      },
    },
  })
}

describe('Knowledge sidebar move entry', () => {
  it.each([
    { kind: 'folder', id: 'policy-hr', name: '人事制度' },
    { kind: 'file', id: 'policy-handbook', name: '员工手册2026版.docx' },
  ])('opens a move dialog containing only the clicked $kind', async ({ kind, id, name }) => {
    const wrapper = mountPage()
    try {
      const sidebar = wrapper.getComponent(KnowledgeSidebar)
      const items = sidebar.props('items') as SourceKnowledgeBase[]
      const base = items.find(item => item.id === 'kb-public-1')!
      const folder = base.nodes!.find(node => node.id === 'policy-hr')!
      const target = id === 'policy-hr'
        ? folder
        : folder.children!.find(node => node.id === id)!

      sidebar.vm.$emit('node-action', { kind: 'move', target, kbId: base.id })
      await wrapper.vm.$nextTick()

      const dialog = wrapper.getComponent(MoveFilesDialog)
      expect(dialog.props('selections')).toEqual([
        expect.objectContaining({ id, name, kind, locationPath: expect.any(String) }),
      ])
    } finally {
      wrapper.unmount()
    }
  })
})
