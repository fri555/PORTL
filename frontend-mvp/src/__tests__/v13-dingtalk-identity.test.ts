import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PersonalImport from '@/components/knowledge/source-clone/DingTalkDocumentImport.vue'
import AccessPanel from '@/components/knowledge/source-clone/KnowledgeAccessPanel.vue'
import { boundDingTalkIdentity, nextScheduledSync, personalDingTalkDocuments, prototypeCanWriteKnowledge } from '@/components/knowledge/source-clone/dingtalkPrototype'
const wrappers: ReturnType<typeof mount>[] = []
const stubs = {
  ElDialog: { props: ['modelValue'], template: '<section v-if="modelValue"><slot/><slot name="footer"/></section>' },
  ElSelect: { props: ['modelValue'], template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><slot/></select>' },
  ElOption: { props: ['value', 'label'], template: '<option :value="value">{{label}}</option>' },
}
const identity = () => boundDingTalkIdentity({ id: 'u-personal-demo', displayName: '普通用户' })
const destinations = [{ id: 'kb-personal-1', name: '我的客户资料' }]
beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/') })
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.useRealTimers(); window.history.replaceState({}, '', '/') })
function dialog() { const w = mount(PersonalImport, { props: { identity: identity(), destinations }, global: { stubs } }); wrappers.push(w); return w }
async function button(w: ReturnType<typeof mount>, text: string) {
  const target = w.findAll('button').find(item => item.text() === text); expect(target, text).toBeTruthy(); await target!.trigger('click'); await flushPromises()
}
async function openPicker(w: ReturnType<typeof mount>) {
  await w.get('[data-testid="choose-dingtalk-documents"]').trigger('click'); await flushPromises()
}
async function confirmPicker(w: ReturnType<typeof mount>) {
  await w.get('[data-testid="confirm-document-picker"]').trigger('click'); await flushPromises()
}
async function submitImport(w: ReturnType<typeof mount>, confirmPublic = true) {
  await w.get('[data-testid="submit-import"]').trigger('click'); await flushPromises()
  const confirm = confirmPublic ? w.findAll('button').find(item => item.text() === '确认') : undefined
  if (confirm) { await confirm.trigger('click'); await flushPromises() }
}
async function selectFirst(w: ReturnType<typeof mount>) {
  await w.get('[aria-label="默认导入至"]').trigger('click'); await w.get('[aria-label="存放至我的客户资料"]').trigger('click')
  await openPicker(w); await w.get('input[aria-label="搜索钉钉文档"]').setValue('入职')
  await w.get('input[aria-label="选择新员工入职指南"]').setValue(true); await confirmPicker(w)
}
describe('M3 current-user permissions and import boundaries', () => {
  it('lists only source documents readable by the bound user and ignores supplied identity query values', () => {
    window.history.replaceState({}, '', '/?userId=ding-demo-chaomu')
    expect(personalDingTalkDocuments(identity()).map(item => item.id)).toEqual(['onboarding', 'attendance', 'catalog', 'native-table', 'mydoc-personal-worklog'])
    expect(personalDingTalkDocuments({ ...identity(), dingUserId: 'ding-demo-chaomu' })).toEqual([])
    expect(personalDingTalkDocuments(boundDingTalkIdentity({ id: 'unknown', displayName: '未知用户' }))).toEqual([])
    expect(prototypeCanWriteKnowledge('kb-public-1', 'user')).toBe(false)
  })
  it('keeps identity and credentials out of the ordinary-user import form', async () => {
    const w = dialog(); expect(w.text()).not.toContain('我的钉钉身份')
    expect(w.find('[aria-label="App Key"]').exists()).toBe(false)
    expect(w.find('[aria-label="User ID"]').exists()).toBe(false)
    await openPicker(w); await w.get('input[aria-label="搜索钉钉文档"]').setValue('报销')
    expect(w.get('[aria-label="钉钉文档目录"]').findAll('[role="treeitem"]')).toHaveLength(0)
  })
  it('marks an unsupported file in the tree and selected panel and requires its removal before importing', async () => {
    const w = dialog(); await selectFirst(w); await openPicker(w)
    await w.get('input[aria-label="搜索钉钉文档"]').setValue('多维表')
    await w.get('input[aria-label="选择商品运营多维表"]').setValue(true); await confirmPicker(w)
    expect(w.get('[aria-label="已选钉钉文档"]').text()).toContain('暂不支持')
    expect(w.get('[data-testid="submit-import"]').attributes('disabled')).toBeDefined()
    await w.get('[aria-label="移除商品运营多维表"]').trigger('click')
    expect(w.get('[data-testid="submit-import"]').attributes('disabled')).toBeUndefined()
  })
  it('requires a bound identity and available application connection', async () => {
    const w = dialog(); await w.setProps({ applicationAvailable: false })
    expect(w.get('[data-testid="choose-dingtalk-documents"]').attributes('disabled')).toBeDefined()
    await w.setProps({ applicationAvailable: true, identity: { ...identity(), status: 'expired' } })
    expect(w.get('[data-testid="choose-dingtalk-documents"]').attributes('disabled')).toBeDefined()
    expect(w.emitted('complete')).toBeUndefined()
  })
  it('submits one batch with target, schedule and current user for automatic background registration', async () => {
    vi.useFakeTimers(); const w = dialog(); await selectFirst(w)
    await submitImport(w); await vi.advanceTimersByTimeAsync(500)
    expect(w.emitted('complete')).toHaveLength(1)
    const payload = w.emitted('complete')![0]![0]
    expect(payload).toMatchObject({ destinationId: 'kb-personal-1', platformUserId: 'u-personal-demo', documents: [{ id: 'onboarding' }], frequency: '每天', schedule: '00:00' })
    expect(w.emitted('close')).toHaveLength(1)
  })
  it('cancels pending import and source selections if the logged identity changes', async () => {
    vi.useFakeTimers(); const w = dialog(); await selectFirst(w); await submitImport(w)
    await w.setProps({ identity: boundDingTalkIdentity({ id: 'unknown', displayName: '切换后的用户' }) }); await vi.advanceTimersByTimeAsync(500)
    expect(w.emitted('complete')).toBeUndefined()
    expect(w.get('[aria-label="已选钉钉文档"]').findAll('article')).toHaveLength(0)
  })
  it('requires confirmation before importing into a public destination', async () => {
    vi.useFakeTimers(); const w = dialog()
    await w.setProps({ destinations: [{ ...destinations[0], space: 'public' }] })
    await selectFirst(w); await submitImport(w, false)
    expect(w.text()).toContain('确认同步文档到公共空间中吗')
    await vi.advanceTimersByTimeAsync(500)
    expect(w.emitted('complete')).toBeUndefined()
    await button(w, '确认'); await vi.advanceTimersByTimeAsync(500)
    expect(w.emitted('complete')).toHaveLength(1)
  })
  it('blocks a source document already imported to the destination knowledge base', async () => {
    const w = dialog(); await selectFirst(w)
    await w.setProps({ existingSourceIds: { 'kb-personal-1': ['onboarding'] } })
    expect(w.text()).toContain('目标位置已存在同份同步文档')
    expect(w.get('[data-testid="submit-import"]').attributes('disabled')).toBeDefined()
    expect(w.emitted('complete')).toBeUndefined()
  })
  it('rechecks write permission and app availability before in-flight import completes', async () => {
    for (const changed of [{ destinations: [] }, { applicationAvailable: false }]) {
      vi.useFakeTimers(); const w = dialog(); await selectFirst(w); await submitImport(w)
      await w.setProps(changed); await vi.advanceTimersByTimeAsync(500)
      expect(w.emitted('complete')).toBeUndefined(); expect(w.text()).toContain('权限或连接已变更')
      vi.useRealTimers()
    }
  })
  it('has no admin-management interface for ordinary users', () => {
    const w = mount(AccessPanel, { props: { destinations, canManage: false } }); wrappers.push(w)
    expect(w.find('[data-testid="knowledge-access-admin"]').exists()).toBe(false)
  })
  it('computes daily schedules in Beijing time and rejects invalid hours', () => {
    const anchor = Date.parse('2026-10-09T02:37:00Z')
    expect(nextScheduledSync('每天 00:00', anchor, anchor)).toBe('2026-10-10 00:00')
    expect(nextScheduledSync('每天 25:00', anchor, anchor)).toBe('—')
  })
})
