import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, ref, type Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HangImportDialog from '../HangImportDialog.vue'
import type { useHangImport } from '@/composables/useHangImport'

/**
 * 契约范围：HangImportDialog 的开关/搜索/多选/上限/提交/无障碍关闭。
 * 业务模型 = 商品提取：已拼接的货号（已完成任务，checkbox 多选）与原始图片
 * （白底/细节，checkbox 多选）两组互不排斥，允许同时勾选；footer 两颗常驻按钮：
 * - 直接导入（hang-direct-import-btn）：(已拼接 + 原始)>0 时可点，把已勾选条目原样入库；
 * - 拼接导入（hang-submit-btn）：仅已勾选原始图>0 时可点，对已勾选原始图新建商品提取·图片拼接任务。
 * 9 上限（人物+场景+物品合计）统一下放到提交时校验；选择阶段不做置灰。
 * useHangImport 用真实实现（透传并抓取 submitting / API 引用），mock 数据走 src/mock/hang-import.ts 原样。
 */
const STORAGE_KEY = 'tianma-video-materials-v1'

const harness = vi.hoisted(() => ({
  submitting: null as { value: boolean } | null,
  api: null as ReturnType<typeof useHangImport> | null,
}))

vi.mock('@/composables/useHangImport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/composables/useHangImport')>()
  return {
    ...actual,
    useHangImport: (options: Parameters<typeof actual.useHangImport>[0]) => {
      const api = actual.useHangImport(options)
      harness.submitting = api.submitting
      harness.api = api
      return api
    },
  }
})

const wrappers: VueWrapper[] = []
/** 可变素材占用数：用于构造「勾选通过、提交时超限」的校验路径 */
let currentCountRef: Ref<number>

function mountDialog(currentCount = 0) {
  currentCountRef = ref(currentCount)
  const wrapper = mount(HangImportDialog, {
    props: { open: true, currentCount: () => currentCountRef.value },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  return wrapper
}

type DialogWrapper = ReturnType<typeof mountDialog>

/** 输入货号并检索；mock 接口固定延迟 600ms，用假时钟推进到结果落地 */
async function searchBy(wrapper: DialogWrapper, code: string) {
  await wrapper.get('[data-testid="hang-code-input"]').setValue(code)
  await wrapper.get('[data-testid="hang-search-btn"]').trigger('click')
  await vi.advanceTimersByTimeAsync(650)
  await nextTick()
}

const rawInputs = (wrapper: DialogWrapper) => wrapper.findAll('[data-testid="hang-raw-image-item"] input')
const rawCards = (wrapper: DialogWrapper) => wrapper.findAll('[data-testid="hang-raw-image-item"]')
const existingInputs = (wrapper: DialogWrapper) => wrapper.findAll('[data-testid="hang-existing-item"] input')
const existingCards = (wrapper: DialogWrapper) => wrapper.findAll('[data-testid="hang-existing-item"]')
const checkedRawIndexes = (wrapper: DialogWrapper) =>
  rawInputs(wrapper).reduce<number[]>((acc, input, index) => {
    if ((input.element as HTMLInputElement).checked) acc.push(index)
    return acc
  }, [])
const disabledRawIndexes = (wrapper: DialogWrapper) =>
  rawInputs(wrapper).reduce<number[]>((acc, input, index) => {
    if ((input.element as HTMLInputElement).disabled) acc.push(index)
    return acc
  }, [])
const checkedExistingIndexes = (wrapper: DialogWrapper) =>
  existingInputs(wrapper).reduce<number[]>((acc, input, index) => {
    if ((input.element as HTMLInputElement).checked) acc.push(index)
    return acc
  }, [])

beforeEach(() => {
  localStorage.clear()
  harness.submitting = null
  harness.api = null
  vi.useFakeTimers()
})

afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('HangImportDialog 从货号导入弹窗', () => {
  it('renders the dialog only while open, and re-opens through the open prop', async () => {
    const wrapper = mount(HangImportDialog, {
      props: { open: false, currentCount: () => 0 },
      attachTo: document.body,
    })
    wrappers.push(wrapper)
    expect(wrapper.find('.hang-import-mask').exists()).toBe(false)
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(false)

    await wrapper.setProps({ open: true })
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)
    const dialog = wrapper.get('[data-testid="hang-import-dialog"]')
    expect(dialog.attributes('role')).toBe('dialog')
    expect(dialog.attributes('aria-modal')).toBe('true')
    expect(dialog.attributes('aria-label')).toBe('从货号导入')
    expect(dialog.attributes('tabindex')).toBe('-1')

    await wrapper.setProps({ open: false })
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(false)
  })

  it('exposes the hooks the parent flows depend on: dialog, input, search and submit testids', () => {
    const wrapper = mountDialog()
    for (const testId of ['hang-import-dialog', 'hang-code-input', 'hang-search-btn', 'hang-submit-btn', 'hang-direct-import-btn']) {
      expect(wrapper.find(`[data-testid="${testId}"]`).exists(), `${testId} 缺失`).toBe(true)
    }
    // 首次进入是「未检索」引导态，不能提前出现结果分组或提交按钮的可用态
    expect(wrapper.find('.state-idle').exists()).toBe(true)
    expect(wrapper.find('[data-testid="hang-existing-item"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="hang-raw-image-item"]').exists()).toBe(false)
  })

  it('keeps the search button disabled until a non-blank hang code is entered', async () => {
    const wrapper = mountDialog()
    const button = wrapper.get('[data-testid="hang-search-btn"]')
    expect(button.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="hang-code-input"]').setValue('   ')
    expect(wrapper.get('[data-testid="hang-search-btn"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="hang-code-input"]').setValue('JH6206')
    expect(wrapper.get('[data-testid="hang-search-btn"]').attributes('disabled')).toBeUndefined()
  })

  it('shows the skeleton while searching then renders the existing group and one merged raw group', async () => {
    const wrapper = mountDialog()
    await wrapper.get('[data-testid="hang-code-input"]').setValue('JH6206')
    await wrapper.get('[data-testid="hang-search-btn"]').trigger('click')
    await nextTick()
    expect(wrapper.find('.state-skeleton').exists()).toBe(true)
    expect(wrapper.get('[data-testid="hang-search-btn"]').text()).toBe('搜索中')

    await vi.advanceTimersByTimeAsync(650)
    await nextTick()
    expect(wrapper.find('.state-skeleton').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="hang-existing-item"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="hang-raw-image-item"]')).toHaveLength(5)
    expect(wrapper.findAll('.section-head h4').map((head) => head.text())).toEqual([
      '已拼接的货号',
      '原始图片',
    ])
    // 两处分组小注已按需求移除（不再展示 section-note）
    expect(wrapper.findAll('.section-note')).toHaveLength(0)
    // 白底图与细节图并到一个计数下：1 个已拼接 + 5 张原始图
    expect(wrapper.findAll('.count-badge').map((badge) => badge.text())).toEqual(['1', '5'])
    expect(wrapper.text()).toContain('JH6206-白底正面.png')
    // 已拼接条目：展示任务ID（原「来源/货号」文案已移除）
    expect(wrapper.get('[data-testid="hang-existing-task-id"]').text()).toContain('exist-jh6206-001')
    expect(wrapper.text()).not.toContain('11月冲锋衣主图拼接任务')
    // 生成方式徽章保留（图片拼接）
    expect(wrapper.get('.method-badge').text()).toBe('图片拼接')
    expect(wrapper.get('.selection-summary').text()).toBe('尚未选择任何素材')
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()
  })

  it('offers the existing product-extraction tasks as checkboxes with generation-method badges', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')

    // 多选语义：checkbox 而非 radio，且不带互斥的 name 分组
    const inputs = existingInputs(wrapper)
    expect(inputs).toHaveLength(2)
    for (const input of inputs) {
      expect(input.attributes('type')).toBe('checkbox')
      expect(input.attributes('name')).toBeUndefined()
    }
    // 生成方式徽章：2026 批次 = AI提取，2025 批次 = 图片拼接
    expect(wrapper.findAll('.method-badge').map((badge) => badge.text())).toEqual(['AI提取', '图片拼接'])
  })

  it('lets existing tasks and raw images be selected at the same time (no mutual exclusion)', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')

    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    expect(checkedRawIndexes(wrapper)).toEqual([0, 1])
    expect(rawCards(wrapper).filter((card) => card.classes().includes('selected'))).toHaveLength(2)
    expect(wrapper.get('.selection-summary').text()).toBe('已选 原始图 2 张')

    // 勾选已拼接任务不再清空原始图片：两组允许同时勾选
    await existingInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    expect((existingInputs(wrapper)[0]!.element as HTMLInputElement).checked).toBe(true)
    expect(existingCards(wrapper)[0]!.classes()).toContain('selected')
    expect(checkedRawIndexes(wrapper)).toEqual([0, 1])
    expect(wrapper.get('.selection-summary').text()).toBe('已选 已拼接 1 个 · 原始图 2 张')
    // 两颗常驻按钮同时可用：直接导入 + 拼接导入
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').text()).toBe('直接导入')
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').text()).toBe('拼接导入')
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeUndefined()

    // 取消全部原始图片：已拼接任务保持勾选，拼接导入回落为置灰，直接导入仍可用
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    expect(checkedRawIndexes(wrapper)).toEqual([])
    expect(checkedExistingIndexes(wrapper)).toEqual([0])
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeUndefined()
  })

  it('multi-selects existing tasks and grows the selection summary', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')

    await existingInputs(wrapper)[0]!.trigger('change')
    await existingInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    expect(checkedExistingIndexes(wrapper)).toEqual([0, 1])
    expect(wrapper.get('.selection-summary').text()).toBe('已选 已拼接 2 个')
    // 已拼接结果只能直接导入（无法再拼接）：直接导入可点，拼接导入置灰
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()

    // 取消其中一条：计数回落
    await existingInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    expect(checkedExistingIndexes(wrapper)).toEqual([1])
    expect(wrapper.get('.selection-summary').text()).toBe('已选 已拼接 1 个')
  })

  it('blocks every selection and reports the cap when nine images are already occupied', async () => {
    const wrapper = mountDialog(9)
    await searchBy(wrapper, 'JH6206')
    expect(wrapper.get('.cap-hint').text()).toContain('已达 9 张上限，请先移除其他素材')
    expect(disabledRawIndexes(wrapper)).toEqual([0, 1, 2, 3, 4])
    for (const input of existingInputs(wrapper)) {
      expect((input.element as HTMLInputElement).disabled).toBe(true)
    }
    expect(rawCards(wrapper).filter((card) => card.classes().includes('selected'))).toHaveLength(0)
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()
  })

  it('does not grey out raw images during selection even when only one slot remains', async () => {
    const wrapper = mountDialog(8)
    await searchBy(wrapper, 'JH6206')
    expect(wrapper.find('.cap-hint').exists()).toBe(false)
    expect(disabledRawIndexes(wrapper)).toEqual([])

    await rawInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    expect(checkedRawIndexes(wrapper)).toEqual([0])
    // 选择阶段不做置灰：9 上限判定下放到提交时（直接导入/拼接导入）
    expect(disabledRawIndexes(wrapper)).toEqual([])
    expect(rawCards(wrapper)[0]!.classes()).toContain('selected')
  })

  it('does not cap raw selection at pick time but rejects stitching more than nine images at submit', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')
    expect(rawInputs(wrapper)).toHaveLength(13)
    expect(disabledRawIndexes(wrapper)).toEqual([])

    // 选择阶段不限流也不置灰：13 张原始图可全部勾选
    for (let i = 0; i < 13; i++) await rawInputs(wrapper)[i]!.trigger('change')
    await nextTick()
    expect(checkedRawIndexes(wrapper)).toHaveLength(13)
    expect(disabledRawIndexes(wrapper)).toEqual([])
    expect(wrapper.get('.selection-summary').text()).toBe('已选 原始图 13 张')

    // 一个商品提取（图片拼接）任务最多承载 9 张原图：提交拼接时被拦截（防御式守卫，非 DOM 直调）
    const ok = await harness.api!.submitStitch()
    await nextTick()
    expect(ok).toBe(false)
    expect(wrapper.get('.warn-hint').text()).toContain('一个拼接任务最多 9 张原图')
    expect(wrapper.emitted('complete')).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('validates the 9-material cap at direct-import time and blocks the submit', async () => {
    // 已有 8 个素材：已拼接多选不设选择期置灰，但直接导入时 8+2>9 必须被拦截
    const wrapper = mountDialog(8)
    await searchBy(wrapper, 'KB2466')
    await existingInputs(wrapper)[0]!.trigger('change')
    await existingInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    expect(checkedExistingIndexes(wrapper)).toEqual([0, 1])

    await wrapper.get('[data-testid="hang-direct-import-btn"]').trigger('click')
    await nextTick()

    expect(wrapper.emitted('complete')).toBeUndefined()
    expect(wrapper.get('.warn-hint').text()).toContain('素材管理最多 9 个素材')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    // 提交被阻止后弹窗保持打开，可取消勾选后重试
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)
  })

  it('validates the 9-material cap at stitch time and blocks the submit', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[1]!.trigger('change')
    await nextTick()

    // 勾选后素材被别处占满 9 个：开始拼接（新建任务，产物占 1 槽）在提交时被校验拦截（防御式守卫）
    currentCountRef.value = 9
    const ok = await harness.api!.submitStitch()
    await nextTick()

    expect(ok).toBe(false)
    expect(wrapper.emitted('complete')).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('directly imports the checked raw images without creating a stitch task', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'EG4958')
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[6]!.trigger('change')
    await nextTick()

    // 原始图片模式下「直接导入」与「拼接导入」并列（同一批勾选二选一）
    const directBtn = wrapper.get('[data-testid="hang-direct-import-btn"]')
    expect(directBtn.text()).toBe('直接导入')
    expect(directBtn.attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').text()).toBe('拼接导入')

    await directBtn.trigger('click')
    await nextTick()

    const events = wrapper.emitted('complete')
    expect(events).toHaveLength(1)
    const payload = events![0]![0] as { type: string; images: Array<{ name: string; url: string }> }
    expect(payload.type).toBe('direct')
    // 所选原始图原样入库（非拼接产物），名称携带货号可回溯
    expect(payload.images.map((image) => image.url)).toEqual([
      '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg',
      '/PORTL/hang-import/EG4958/detail/EG4958(C1).jpg',
    ])
    expect(payload.images[0]!.name).toBe('EG4958-原始图直导')
    // 直接导入不新建任务、不写 localStorage
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('keeps 直接导入 always visible and blocks it over the 9-material cap', async () => {
    // 已拼接模式：直接导入常驻且可用，拼接导入常驻但置灰（已拼接无法再拼接）
    const existingWrapper = mountDialog()
    await searchBy(existingWrapper, 'EG4958')
    await existingInputs(existingWrapper)[0]!.trigger('change')
    await nextTick()
    const directBtn = existingWrapper.get('[data-testid="hang-direct-import-btn"]')
    expect(directBtn.attributes('disabled')).toBeUndefined()
    expect(existingWrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()

    // 原始图模式：勾选后素材被占满，直导每张占 1 槽 → 8+2>9 被拦截（防御式守卫）
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    currentCountRef.value = 8
    const ok = await harness.api!.submitDirectImport()
    await nextTick()

    expect(ok).toBe(false)
    expect(wrapper.emitted('complete')).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('disables both footer actions and labels the primary button 处理中 while submitting', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    await rawInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeUndefined()

    expect(harness.submitting, 'useHangImport 未把 submitting 暴露给组件模板').toBeTruthy()
    harness.submitting!.value = true
    await nextTick()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').text()).toBe('处理中')
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.dlg-footer .btn-cancel').attributes('disabled')).toBeDefined()

    harness.submitting!.value = false
    await nextTick()
    expect(wrapper.get('[data-testid="hang-submit-btn"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="hang-direct-import-btn"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('.dlg-footer .btn-cancel').attributes('disabled')).toBeUndefined()
  })

  it('imports every selected existing task in one direct-import payload and closes', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')
    await existingInputs(wrapper)[0]!.trigger('change')
    await existingInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    await wrapper.get('[data-testid="hang-direct-import-btn"]').trigger('click')
    await nextTick()

    const events = wrapper.emitted('complete')
    expect(events).toHaveLength(1)
    // 多选结果整批交付：两条已拼接任务 → 两个物品素材（直接导入）
    expect(events![0]![0]).toMatchObject({
      type: 'direct',
      images: [
        { id: 'exist-kb2466-001', name: 'KB2466-已拼接' },
        { id: 'exist-kb2466-002', name: 'KB2466-已拼接' },
      ],
    })
    expect(wrapper.emitted('close')).toBeTruthy()
    // R4 / CON-01 变更：direct/existing/raw-direct 与 stitch 均不落 localStorage，
    // 拼接占位行完全交由 MaterialDrawer 响应式 items 数组管理
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('emits a stitch payload without touching localStorage (CON-01: drawer owns placeholder rows)', async () => {
    // 预置一条与本实例无关的历史条目，验证 CON-01 变更：stitch 通路不向 localStorage 读写，预置条目保持原样
    localStorage.setItem(STORAGE_KEY, JSON.stringify([{ id: 'unrelated-task', status: 'completed' }]))
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    await wrapper.get('[data-testid="hang-submit-btn"]').trigger('click')
    await nextTick()

    const events = wrapper.emitted('complete')
    expect(events).toHaveLength(1)
    const payload = events![0]![0] as { type: string; images: unknown[]; taskId?: string; taskName?: string }
    expect(payload.type).toBe('stitch')
    expect(payload.images).toHaveLength(2)
    expect(payload.taskId).toMatch(/^stitch-/)
    // 拼接任务默认名 = 商品提取-图片拼接-{货号}-{yyyyMMddHHmmss}
    expect(payload.taskName).toMatch(/^商品提取-图片拼接-JH6206-\d{14}$/)

    // CON-01 变更：拼接占位行交由 MaterialDrawer 响应式 items 管理，composable 不再写 localStorage；
    // 旧断言“写入一条 status=processing 任务行 + 卸载后仅本实例行被回收”已失建，改写为验证 localStorage 保持基线不变
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Array<{ id: string }>
    expect(stored.map((entry) => entry.id)).toEqual(['unrelated-task'])

    // 卸载同样不改动 localStorage（无临时行需回收）
    wrapper.unmount()
    const afterUnmount = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as Array<{ id: string }>
    expect(afterUnmount.map((entry) => entry.id)).toEqual(['unrelated-task'])
  })

  it('closes on Escape and on the overlay, but not on clicks inside the panel', async () => {
    const wrapper = mountDialog()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)

    await wrapper.get('.hang-import-mask').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)

    await wrapper.get('[data-testid="hang-import-dialog"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)

    await wrapper.get('.dlg-header button[aria-label="关闭"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(3)

    // 关闭后监听器必须摘除，否则后台按键会持续误触 emit
    await wrapper.setProps({ open: false })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(3)
  })
})

describe('HangImportDialog 真实货号素材（EG4958 / KB2466）', () => {
  it('guides the user to type a hang code without offering preset chips', async () => {
    const wrapper = mountDialog()
    expect(wrapper.find('.state-idle').exists()).toBe(true)
    expect(wrapper.get('.state-idle-sub').text()).toBe('勾选原始图片直接导入或新建拼接任务')
    // 「可用货号」chips 已整块移除，只能从输入框发起检索
    expect(wrapper.find('.state-idle-codes').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="hang-preset-code"]')).toHaveLength(0)

    await searchBy(wrapper, 'EG4958')
    expect(wrapper.find('.state-idle').exists()).toBe(false)
    expect(wrapper.get('[data-testid="hang-code-input"]').element).toHaveProperty('value', 'EG4958')
    expect(wrapper.findAll('[data-testid="hang-existing-item"]')).toHaveLength(1)
  })

  it('serves the real product photos of EG4958: one stitched result plus 8 raw images in a single group', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'EG4958')

    expect(wrapper.findAll('.section-head h4').map((head) => head.text())).toEqual([
      '已拼接的货号',
      '原始图片',
    ])
    // 白底 6 + 细节 2 合并为一组，计数落在同一个 badge 上
    expect(wrapper.findAll('.count-badge').map((badge) => badge.text())).toEqual(['1', '8'])
    expect(wrapper.findAll('[data-testid="hang-existing-item"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="hang-raw-image-item"]')).toHaveLength(8)

    // 每一张图都指向 public/hang-import 下已落地的真实商品图
    expect(wrapper.get('[data-testid="hang-existing-item"] img').attributes('src')).toBe(
      '/PORTL/hang-import/EG4958/stitched.jpg',
    )
    expect(wrapper.get('[data-testid="hang-raw-image-item"] img').attributes('src')).toBe(
      '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg',
    )
    expect(wrapper.text()).toContain('EG4958(C2).jpg')
    // 已拼接条目改展任务ID；原「来源/来源任务名」文案已移除
    expect(wrapper.get('[data-testid="hang-existing-task-id"]').text()).toContain('exist-eg4958-001')
    expect(wrapper.text()).not.toContain('商品提取 · 图片拼接（白底6+细节2）')
    expect(wrapper.get('.method-badge').text()).toBe('图片拼接')
    expect(wrapper.text()).toContain('2026-07-15 11:24:38')
    // 悬浮提示携带云存储中心来源目录
    expect(wrapper.get('.img-name').attributes('title')).toContain('天马图片云存储中心/2026/2026-07/15-0/EG4958')
  })

  it('serves KB2466 with two stitched batches and the merged raw images', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')

    expect(wrapper.findAll('[data-testid="hang-existing-item"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="hang-raw-image-item"]')).toHaveLength(13)
    expect(wrapper.findAll('[data-testid="hang-existing-item"] img').map((img) => img.attributes('src'))).toEqual([
      '/PORTL/hang-import/KB2466/stitched-2026.jpg',
      '/PORTL/hang-import/KB2466/stitched-2025.jpg',
    ])
    expect(wrapper.text()).toContain('KB2466(C5)_副本.jpg')
  })

  it('stitches the raw images picked from a real hang code', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'EG4958')
    // 合并后白底图在前、细节图紧随其后：index 0 = EG4958(B1)，index 6 = EG4958(C1)
    await rawInputs(wrapper)[0]!.trigger('change')
    await rawInputs(wrapper)[6]!.trigger('change')
    await nextTick()
    expect(wrapper.get('.selection-summary').text()).toBe('已选 原始图 2 张')
    expect(wrapper.get('[data-testid="hang-submit-btn"]').text()).toBe('拼接导入')

    await wrapper.get('[data-testid="hang-submit-btn"]').trigger('click')
    await nextTick()
    const payload = wrapper.emitted('complete')![0]![0] as {
      type: string
      images: Array<{ name: string; url: string }>
    }
    expect(payload.type).toBe('stitch')
    expect(payload.images.map((image) => image.url)).toEqual([
      '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg',
      '/PORTL/hang-import/EG4958/detail/EG4958(C1).jpg',
    ])
  })

  it('imports a stitched real-hang result via direct import without writing the stitch row', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'KB2466')
    await existingInputs(wrapper)[1]!.trigger('change')
    await nextTick()
    await wrapper.get('[data-testid="hang-direct-import-btn"]').trigger('click')
    await nextTick()

    expect(wrapper.emitted('complete')![0]![0]).toMatchObject({
      type: 'direct',
      images: [{ id: 'exist-kb2466-002', name: 'KB2466-已拼接' }],
    })
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('HangImportDialog 交互改造（预览/归类/任务名）', () => {
  it('labels each raw image as 商品白底图 or 细节图 instead of its file size', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    // 2 白底 + 3 细节，按分组顺序平铺
    expect(wrapper.findAll('.img-kind').map((k) => k.text())).toEqual([
      '商品白底图',
      '商品白底图',
      '细节图',
      '细节图',
      '细节图',
    ])
    // 文件大小标注已移除
    expect(wrapper.findAll('.img-size')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('1.8 MB')
  })

  it('previews an enlarged copy when a thumbnail is clicked and closes it before the dialog', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')

    // 已拼接缩略图点击预览
    await wrapper.get('[data-testid="hang-existing-thumb"]').trigger('click')
    await nextTick()
    const preview = wrapper.get('[data-testid="hang-image-preview"]')
    expect(preview.find('img').attributes('src')).toBe(
      'https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=400&q=80',
    )
    // 预览不影响勾选，也不关闭弹窗
    expect(checkedExistingIndexes(wrapper)).toEqual([])
    expect(wrapper.emitted('close')).toBeUndefined()

    // Esc 先关预览，不连带关闭整个弹窗
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await nextTick()
    expect(wrapper.find('[data-testid="hang-image-preview"]').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)

    // 原始图缩略图同样可预览，关闭按钮只关预览
    await wrapper.get('[data-testid="hang-raw-thumb"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="hang-image-preview"]').exists()).toBe(true)
    await wrapper.get('[data-testid="hang-image-preview-close"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="hang-image-preview"]').exists()).toBe(false)
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('shows an editable default stitch task name once a raw image is picked and reuses it as the record name', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    // 未勾选原始图：拼接配置区不出现
    expect(wrapper.find('[data-testid="hang-stitch-name-input"]').exists()).toBe(false)

    await rawInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    const nameInput = wrapper.get('[data-testid="hang-stitch-name-input"]')
    // 默认名 = 商品提取-图片拼接-{货号}-{yyyyMMddHHmmss}
    expect((nameInput.element as HTMLInputElement).value).toMatch(/^商品提取-图片拼接-JH6206-\d{14}$/)
    expect(wrapper.get('.stitch-hint').text()).toContain('已拼接结果请使用直接导入')

    // 可编辑：改写后作为任务名提交，入库任务名沿用该值
    await nameInput.setValue('我的拼接任务')
    await wrapper.get('[data-testid="hang-submit-btn"]').trigger('click')
    await nextTick()

    const payload = wrapper.emitted('complete')![0]![0] as { type: string; taskName?: string }
    expect(payload.type).toBe('stitch')
    expect(payload.taskName).toBe('我的拼接任务')
    // R4 / CON-01 变更：stitch 通路不再写 localStorage，任务名沿用以 payload.taskName 为准；
    // 旧断言“回读 localStorage 中 stored[0].materialName”已失建，且与本文件开头 CON-01 专例重复，此处不再保留
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('HangImportDialog 可见复选框与拼接提示', () => {
  it('renders a visible checkbox with data-testid on each raw image card', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    const checkboxes = wrapper.findAll('[data-testid="hang-raw-checkbox"]')
    expect(checkboxes).toHaveLength(5)
    for (const cb of checkboxes) {
      expect(cb.attributes('type')).toBe('checkbox')
      expect(cb.classes()).toContain('img-checkbox')
    }
  })

  it('checkbox toggles selection state without triggering preview', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    // 与既有测试一致，用 change 触发选中
    await rawInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    expect(checkedRawIndexes(wrapper)).toEqual([0])
    // 预览不应被触发
    expect(wrapper.find('[data-testid="hang-image-preview"]').exists()).toBe(false)
  })

  it('exposes stitch help icon with tooltip text in the footer', () => {
    const wrapper = mountDialog()
    const helpIcon = wrapper.find('[data-testid="hang-stitch-help-icon"]')
    expect(helpIcon.exists()).toBe(true)
    const tooltipText = wrapper.get('[data-testid="hang-stitch-tooltip-text"]')
    expect(tooltipText.text()).toBe('拼接导入只带入原始图片进行拼接，支持2-9张图片')
    expect(tooltipText.attributes('role')).toBe('tooltip')
  })

  it('help icon does not trigger submit when clicked', async () => {
    const wrapper = mountDialog()
    await searchBy(wrapper, 'JH6206')
    await rawInputs(wrapper)[0]!.trigger('change')
    await nextTick()
    await wrapper.get('[data-testid="hang-stitch-help-icon"]').trigger('click')
    await nextTick()
    expect(wrapper.emitted('complete')).toBeUndefined()
  })

  // 回归：选中态在 hover 下不得被白底刷掉（Hunk 实测发现 .image-check hover 特异性高于 :checked）。
  // 断言性质：源码层规则断言（jsdom 无法可靠触发 :hover 伪类与 ::after content），
  // 校验「hover 白底仅作用于未选中项」且「存在 :checked:hover 保持主题色」，并拒绝导致刷白的裸 :hover 组合。
  it('keeps the checked accent background under hover (regression: hover must not wash out the checkmark)', async () => {
    const css = (await import('../HangImportDialog.vue?raw')).default
    // 1) hover 白底反馈收窄为仅未选中项
    const narrowedHover = /input\[type='checkbox'\]:not\(:checked\):hover[^{]*\{[^}]*background:\s*#fff/i.test(css)
    // 2) 显式 :checked:hover 覆盖，保持主题色 background
    const checkedHover = /input\[type='checkbox'\]:checked:hover[^{]*\{[^}]*background:\s*var\(--hi-accent\)/i.test(css)
    expect(narrowedHover || checkedHover).toBe(true)
    // 3) 不得存在裸 :hover:not(:disabled) 把 background 刷成 #fff 且不排斥 :checked（根因组合）
    const bareHoverWashout = /input\[type='checkbox'\]:hover:not\(:disabled\)[^{]*\{[^}]*background:\s*#fff/i.test(css)
    expect(bareHoverWashout).toBe(false)
  })
})
