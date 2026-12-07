import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ImportDialog from '@/components/knowledge/source-clone/DingTalkDocumentImport.vue'
import { boundDingTalkIdentity } from '@/components/knowledge/source-clone/dingtalkPrototype'
import * as prototype from '@/components/knowledge/source-clone/dingtalkPrototype'
const wrappers: ReturnType<typeof mount>[] = []
const stubs = {
  ElDialog: { props: ['modelValue'], template: '<section v-if="modelValue"><slot/><slot name="footer"/></section>' },
  ElSelect: { props: ['modelValue'], template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot/></select>' },
  ElOption: { props: ['value', 'label'], template: '<option :value="value">{{ label }}</option>' },
}
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); vi.useRealTimers() })
function dialog(id = 'u_001') {
  const w = mount(ImportDialog, { props: { identity: boundDingTalkIdentity({ id, displayName: '测试用户' }), destinations: [{ id: 'kb-personal-1', name: '我的知识库' }] }, global: { stubs } })
  wrappers.push(w); return w
}
async function button(w: ReturnType<typeof mount>, text: string) {
  const target = w.findAll('button').find(b => b.text() === text)
  expect(target, text).toBeTruthy(); await target!.trigger('click'); await flushPromises()
}
async function openPicker(w: ReturnType<typeof mount>) {
  await w.get('[data-testid="choose-dingtalk-documents"]').trigger('click'); await flushPromises()
}
async function confirmPicker(w: ReturnType<typeof mount>) {
  await w.get('[data-testid="confirm-document-picker"]').trigger('click'); await flushPromises()
}
async function pickPersonalDestination(w: ReturnType<typeof mount>) {
  await w.get('[aria-label="默认导入至"]').trigger('click'); await w.get('[aria-label="存放至我的知识库"]').trigger('click')
}
async function submitImport(w: ReturnType<typeof mount>) {
  await button(w, '确定')
  const confirmPublic = w.findAll('button').find(item => item.text() === '确认')
  if (confirmPublic) { await confirmPublic.trigger('click'); await flushPromises() }
}
const tree = (w: ReturnType<typeof mount>) => w.get('[aria-label="钉钉文档目录"]')
const checked = (w: ReturnType<typeof mount>, label: string) => (w.get(`input[aria-label="${label}"]`).element as HTMLInputElement).checked
const mixed = (w: ReturnType<typeof mount>, label: string) => (w.get(`input[aria-label="${label}"]`).element as HTMLInputElement).indeterminate
describe('DingTalk checkbox tree picker', () => {
  it('opens a single tree rooted at My Docs then knowledge bases', async () => {
    const w = dialog(); await pickPersonalDestination(w); await openPicker(w)
    expect(w.findAll('[role="treeitem"][aria-level="1"]').map(row => row.text())).toEqual(['我的文档', '知识库'])
    expect(w.find('[aria-label="进入知识库"]').exists()).toBe(false)
    expect(w.find('[aria-label="进入我的文档"]').exists()).toBe(false)
    expect(tree(w).text()).toContain('项目资料')
    expect(tree(w).text()).toContain('集团制度知识库')
    expect(tree(w).text()).not.toContain('新员工入职指南')
    expect(w.get('input[aria-label="搜索钉钉文档"]').attributes('placeholder')).toBe('搜索文件或文件夹名称...')
  })
  it('keeps selections from both roots when confirming the picker', async () => {
    vi.useFakeTimers(); const w = dialog()
    await pickPersonalDestination(w); await openPicker(w)
    await w.get('[aria-label="展开项目资料"]').trigger('click')
    await w.get('input[aria-label="选择项目周会纪要"]').setValue(true)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click')
    await w.get('input[aria-label="选择费用报销规范"]').setValue(true)
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(0)
    await confirmPicker(w)
    expect(w.get('.selected-head').text()).toContain('导入文件（2）')
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(2)
    await submitImport(w); await vi.advanceTimersByTimeAsync(500)
    const record = w.emitted('complete')![0]![0] as { documents: { id: string; sourcePath?: string }[] }
    expect(record.documents).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'mydoc-u001-weekly', sourcePath: '我的文档 / 项目资料' }),
      expect.objectContaining({ id: 'expense' }),
    ]))
  })
  it('shows only documents belonging to the bound user in My Docs', async () => {
    const w = dialog('u-personal-demo'); await openPicker(w)
    const mine = w.findAll('[role="treeitem"]').find(row => row.text().includes('个人工作笔记'))!
    expect(mine.attributes('aria-level')).toBe('2')
    expect(tree(w).text()).not.toContain('项目周会纪要')
    expect(tree(w).text()).not.toContain('项目资料')
  })
  it('expands nested folders and imports only their concrete documents', async () => {
    vi.useFakeTimers(); const w = dialog()
    await pickPersonalDestination(w); await openPicker(w)
    expect(w.find('[aria-label="展开集团制度知识库"]').exists()).toBe(true)
    expect(tree(w).text()).not.toContain('新员工入职指南')
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click'); await w.get('[aria-label="展开人事制度"]').trigger('click')
    await w.get('input[aria-label="选择人事制度"]').setValue(true)
    expect(mixed(w, '选择集团制度知识库')).toBe(true)
    await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(2)
    await submitImport(w); await vi.advanceTimersByTimeAsync(500)
    const record = w.emitted('complete')![0]![0] as { documents: { id: string }[] }
    expect(record.documents.map(d => d.id)).toEqual(['onboarding', 'attendance'])
  })
  it('shows a half-selected folder after one child is unchecked', async () => {
    const w = dialog(); await openPicker(w)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click'); await w.get('[aria-label="展开人事制度"]').trigger('click')
    await w.get('input[aria-label="选择人事制度"]').setValue(true)
    await w.get('input[aria-label="选择考勤与休假制度"]').setValue(false)
    expect(mixed(w, '选择人事制度')).toBe(true)
    await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').text()).toContain('新员工入职指南')
    expect(w.get('[aria-label="已选钉钉文档"]').text()).not.toContain('考勤与休假制度')
  })
  it('selects every readable document through the root-level select-all control', async () => {
    const w = dialog(); await openPicker(w)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click')
    await w.get('input[aria-label="选择费用报销规范"]').setValue(true)
    expect(mixed(w, '全选钉钉文档')).toBe(true)
    expect(mixed(w, '选择知识库')).toBe(true)
    await w.get('input[aria-label="全选钉钉文档"]').setValue(true)
    expect(checked(w, '全选钉钉文档')).toBe(true)
    expect(checked(w, '选择知识库')).toBe(true)
    await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(8)
    await openPicker(w)
    expect(checked(w, '全选钉钉文档')).toBe(true)
    await w.get('input[aria-label="全选钉钉文档"]').setValue(false)
    expect(w.get('[data-testid="confirm-document-picker"]').attributes('disabled')).toBeDefined()
    await w.get('[data-testid="cancel-document-picker"]').trigger('click')
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(8)
    await w.get('[data-testid="clear-selected-documents"]').trigger('click')
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(0)
  })
  it('auto-expands search results, highlights the keyword and restores the tree after clearing', async () => {
    const w = dialog(); await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('入职')
    expect(w.findAll('[role="treeitem"]').map(row => row.text())).toEqual([expect.stringContaining('知识库'), expect.stringContaining('集团制度知识库'), expect.stringContaining('人事制度'), expect.stringContaining('新员工入职指南')])
    expect(w.findAll('.tree-hit').map(hit => hit.text())).toEqual(['入职'])
    expect(w.find('[aria-label="收起集团制度知识库"]').exists()).toBe(true)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('报销')
    expect(w.findAll('[role="treeitem"]').map(row => row.text())).toEqual([expect.stringContaining('知识库'), expect.stringContaining('集团制度知识库'), expect.stringContaining('费用报销规范')])
    expect(w.findAll('.tree-hit').map(hit => hit.text())).toEqual(['报销'])
    await w.get('[aria-label="清空搜索"]').trigger('click')
    expect((w.get('input[aria-label="搜索钉钉文档"]').element as HTMLInputElement).value).toBe('')
    expect(w.find('.tree-hit').exists()).toBe(false)
    expect(w.findAll('[role="treeitem"][aria-level="1"]').map(row => row.text())).toEqual(['我的文档', '知识库'])
  })
  it('excludes inaccessible documents outside the bound user scope', async () => {
    const w = dialog('u-personal-demo'); await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('报销')
    expect(w.findAll('[role="treeitem"]')).toHaveLength(0)
  })
  it('discards draft selections on cancellation', async () => {
    const w = dialog(); await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('入职'); await w.get('input[aria-label="选择新员工入职指南"]').setValue(true)
    await w.get('[data-testid="cancel-document-picker"]').trigger('click')
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(0)
    await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('入职')
    expect(checked(w, '选择新员工入职指南')).toBe(false)
  })
  it('clears every selected document from the import list', async () => {
    const w = dialog(); await openPicker(w)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click')
    await w.get('input[aria-label="选择费用报销规范"]').setValue(true)
    await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(1)
    await w.get('[data-testid="clear-selected-documents"]').trigger('click')
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(0)
    expect(w.text()).toContain('暂无钉钉文件')
  })
  it('marks unsupported selections and blocks import', async () => {
    const w = dialog(); await pickPersonalDestination(w); await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('多维表')
    await w.get('input[aria-label="选择商品运营多维表"]').setValue(true); await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').text()).toContain('暂不支持')
    expect(w.get('[data-testid="submit-import"]').attributes('disabled')).toBeDefined()
  })
  it('keeps the first 100 selections when a later branch would exceed the limit', async () => {
    const w = dialog(); await openPicker(w)
    const picker = w.vm as unknown as { pickerSelectedIds: string[] }
    picker.pickerSelectedIds = Array.from({ length: 99 }, (_, index) => `already-${index}`)
    await w.get('[aria-label="展开项目资料"]').trigger('click')
    await w.get('input[aria-label="选择项目周会纪要"]').setValue(true)
    expect(picker.pickerSelectedIds).toHaveLength(100)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click')
    await w.get('input[aria-label="选择费用报销规范"]').setValue(true)
    expect(picker.pickerSelectedIds).toHaveLength(100)
    expect(picker.pickerSelectedIds).toContain('mydoc-u001-weekly')
    expect(picker.pickerSelectedIds).not.toContain('expense')
    expect(w.get('[role="alert"]').text()).toContain('最多选择 100 篇')
  })
  it('rejects a folder selection atomically when it would exceed 100', async () => {
    const w = dialog(); await openPicker(w)
    const picker = w.vm as unknown as { pickerSelectedIds: string[] }
    picker.pickerSelectedIds = Array.from({ length: 99 }, (_, index) => `already-${index}`)
    await w.get('[aria-label="展开集团制度知识库"]').trigger('click')
    await w.get('[aria-label="展开人事制度"]').trigger('click')
    await w.get('input[aria-label="选择人事制度"]').setValue(true)
    expect(picker.pickerSelectedIds).toHaveLength(99)
    expect(picker.pickerSelectedIds).not.toContain('onboarding')
    expect(picker.pickerSelectedIds).not.toContain('attendance')
    expect(checked(w, '选择人事制度')).toBe(false)
    expect(w.get('[role="alert"]').text()).toContain('最多选择 100 篇')
  })
  it('allows 100 selected source documents but blocks a stale draft of 101 at submission', async () => {
    const documents = Array.from({ length: 101 }, (_, index) => ({
      id: `source-${index}`, name: `文档 ${index}`, format: 'DOCX', updatedAt: '2026-10-30', exportable: true, sourceRole: 'DOWNLOADER' as const,
    }))
    vi.spyOn(prototype, 'personalDingTalkDocuments').mockReturnValue(documents)
    const w = dialog()
    await pickPersonalDestination(w)
    const form = w.vm as unknown as { selectedIds: string[] }
    form.selectedIds = documents.slice(0, 100).map(document => document.id)
    await flushPromises()
    const submit = w.get('[data-testid="submit-import"]')
    expect(submit.attributes('disabled')).toBeUndefined()
    form.selectedIds = documents.map(document => document.id)
    await flushPromises()
    expect(submit.attributes('disabled')).toBeDefined()
    await submit.trigger('click')
    expect(w.emitted('complete')).toBeUndefined()
  })
})
