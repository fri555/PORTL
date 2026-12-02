import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { reactive } from 'vue'
import MaterialDrawer from '../MaterialDrawer.vue'
import HangImportDialog from '../../import/HangImportDialog.vue'
import type { DrawerMaterial } from '../material-types'

/**
 * 素材管理抽屉契约测试（对齐线上实测截图）：
 * - tab 行带分类计数；图片 tab 两颗动作按钮（添加X图片 / 从货号导入）+ 限额文案 + 橙色提示条
 * - 图片卡片为横向行形态：左方形缩略图 + 右序号输入框（N/32）+ 状态标签 + 右上垃圾桶
 * - 视频/音频 tab 仍走方形网格，且不出现橙色提示条
 * - 所有增删改名直接回写父级透传的响应式 items 数组（禁止深拷贝）
 */

/** 跟踪已挂载组件，afterEach 统一卸载，清理拼接模拟定时器 */
const mountedWrappers: VueWrapper[] = []

function mountDrawer(
  initialItems: DrawerMaterial[] = [],
  options: { mode?: 'video-generate' | 'prompt'; strictImages?: boolean; limit?: number } = {},
) {
  // 共享 fixture 会被抽屉原地改名，浅拷贝避免用例互相污染
  const items = reactive<DrawerMaterial[]>(initialItems.map((item) => ({ ...item })))
  const wrapper = mount(MaterialDrawer, {
    props: {
      open: true,
      mode: options.mode ?? 'video-generate',
      items,
      limit: options.limit ?? 9,
      strictImages: options.strictImages ?? false,
      // R3：与生产同源——VideoGenerateConfig 传 `() => materials.length`、PromptConfig 传 `() => references.length`，
      // 拼接占位行实际占用一个 9 槽位，因此 currentCount 不能排除 stitching
      currentCount: () => items.length,
    },
  })
  mountedWrappers.push(wrapper)
  return { wrapper, items }
}

function selectTab(wrapper: ReturnType<typeof mount>, label: string) {
  const tab = wrapper.findAll('[role="tab"]').find((node) => node.text().startsWith(label))
  return tab!
}

const person: DrawerMaterial = {
  name: '1',
  uri: 'data:image/png;base64,JA=',
  type: 'image',
  category: '人物',
  source: 'local',
  origin: 'person-a.png',
  verified: true,
}
const person2: DrawerMaterial = { ...person, name: '2', origin: 'person-b.png' }
const scene: DrawerMaterial = {
  name: '1',
  uri: 'data:image/png;base64,SC=',
  type: 'image',
  category: '场景',
  source: 'task',
  origin: '雪景氛围 · 图片生成任务',
}
const goods: DrawerMaterial = {
  name: '1',
  uri: 'data:image/png;base64,GO=',
  type: 'image',
  category: '物品',
  source: 'hang',
  origin: 'EG4958-已拼接',
}
const clip: DrawerMaterial = {
  name: '主片头',
  uri: '',
  type: 'video/mp4',
  category: '视频',
  source: 'local',
}

const IMAGE_TASK_LEGACY_MATERIAL: DrawerMaterial = {
  name: '雪景氛围',
  uri: 'data:image/png;base64,TASK=',
  type: 'image',
  category: '场景',
  source: 'task',
  origin: '雪景氛围 · 图片生成任务',
}

async function addFiles(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.get('[data-testid="material-drawer"] input[type="file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: files })
  await input.trigger('change')
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
}

describe('MaterialDrawer 素材管理抽屉', () => {
  beforeEach(() => localStorage.clear())

  afterEach(() => {
    // 卸载触发 onBeforeUnmount，清理尚未触发的拼接模拟定时器
    for (const w of mountedWrappers.splice(0)) w.unmount()
  })

  it('按截图呈现 tab 计数、两颗动作按钮、限额文案与橙色提示条', () => {
    const { wrapper } = mountDrawer([person, person2, scene, goods])

    expect(
      wrapper.findAll('[role="tab"]').map((tab) => tab.text()),
    ).toEqual(['人物2', '场景1', '物品1', '视频0', '音频0'])
    expect(wrapper.get('[data-testid="local-upload-btn"]').text()).toBe('添加人物图片')
    // 「从图片生成任务导入」已按浏览器批注下线：图片 tab 动作行只留两颗
    expect(wrapper.find('[data-testid="image-task-import-btn"]').exists()).toBe(false)
    expect(
      wrapper.findAll('.vg-asset__actions-row button').map((btn) => btn.text()),
    ).toEqual(['添加人物图片', '从货号导入'])
    expect(wrapper.get('[data-testid="hang-import-btn"]').text()).toBe('从货号导入')
    expect(wrapper.get('.vg-asset__limit').text()).toContain(
      '人物/场景/物品合计最多9张，单张≤10MB，支持JPG/PNG',
    )
    // 橙色提示条：常态展示，但不带 role="alert"（错误提示独占 alert 语义）
    expect(wrapper.get('.vg-asset__warn').text()).toBe(
      '如果是通过历史任务导入的素材，在素材被替换后再删除原素材',
    )
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('图片 tab 用行卡片：序号输入框 + N/32 计数 + 按来源区分的状态标签', async () => {
    const { wrapper, items } = mountDrawer([person, person2, scene, goods])

    const rows = wrapper.findAll('.vg-asset__row')
    expect(rows).toHaveLength(2)
    const nameInput = rows[0]!.get('input.vg-asset__name')
    expect((nameInput.element as HTMLInputElement).value).toBe('1')
    expect(nameInput.attributes('maxlength')).toBe('32')
    expect(nameInput.attributes('aria-label')).toBe('人物素材名称 1')
    // 悬浮显示来源本名，便于回溯历史素材
    expect(nameInput.attributes('title')).toBe('person-a.png')
    expect(rows[0]!.get('.vg-asset__counter').text()).toBe('1/32')
    expect(rows[0]!.get('.vg-asset__tag.is-link').text()).toBe('已添加')
    expect(rows[0]!.get('.vg-asset__tag.is-success').text()).toBe('真人认证通过')
    // 缩略图为方形图，alt 取来源本名
    expect(rows[0]!.get('.vg-asset__row-thumb img').attributes('src')).toContain('base64,JA=')

    // 非人物分类：任务/货号导入统一显示「已导入」，且不出现认证标签
    await selectTab(wrapper, '场景').trigger('click')
    expect(wrapper.get('.vg-asset__row .vg-asset__tag.is-link').text()).toBe('已导入')
    expect(wrapper.find('.vg-asset__tag.is-success').exists()).toBe(false)
    await selectTab(wrapper, '物品').trigger('click')
    expect(wrapper.get('.vg-asset__row .vg-asset__tag.is-link').text()).toBe('已导入')

    // 改名直接回写父级数组，计数字随之更新
    await selectTab(wrapper, '场景').trigger('click')
    const sceneInput = wrapper.get('.vg-asset__row input.vg-asset__name')
    await sceneInput.setValue('雪景氛围')
    expect(items[2]!.name).toBe('雪景氛围')
    expect(wrapper.get('.vg-asset__row .vg-asset__counter').text()).toBe('4/32')
  })

  it('行卡片右上垃圾桶直接删除父级数组里的对应素材', async () => {
    const { wrapper, items } = mountDrawer([person, person2, scene, goods])

    expect(wrapper.findAll('[data-testid="drawer-material-remove"]')).toHaveLength(2)
    await wrapper.findAll('[data-testid="drawer-material-remove"]')[0]!.trigger('click')

    expect(items).toHaveLength(3)
    expect(items.map((item) => item.name)).toEqual(['2', '1', '1'])
    expect(wrapper.findAll('.vg-asset__row')).toHaveLength(1)
    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual([
      '人物1', '场景1', '物品1', '视频0', '音频0',
    ])
  })

  it('本地添加写入 source/origin，人物图默认视为真人认证通过', async () => {
    const { wrapper, items } = mountDrawer()

    await addFiles(wrapper, [new File(['a'], 'person-a.png', { type: 'image/png' })])

    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      name: '1',
      category: '人物',
      source: 'local',
      origin: 'person-a.png',
      verified: true,
    })
    expect(wrapper.get('.vg-asset__row .vg-asset__tag.is-link').text()).toBe('已添加')
    expect(wrapper.get('.vg-asset__row .vg-asset__tag.is-success').text()).toBe('真人认证通过')
  })

  it('「从图片生成任务导入」入口已下线：历史 task 素材仍回显「已导入」，且不再弹出任务面板', async () => {
    // 旧入口会写入 source='task' 的素材；入口下线后历史数据仍要正确回显
    const { wrapper, items } = mountDrawer([IMAGE_TASK_LEGACY_MATERIAL])
    await selectTab(wrapper, '场景').trigger('click')

    expect(wrapper.find('[data-testid="image-task-import-btn"]').exists()).toBe(false)
    expect(wrapper.find('.vg-asset__import-tip').exists()).toBe(false)
    expect(wrapper.get('.vg-asset__row .vg-asset__tag.is-link').text()).toBe('已导入')
    expect(wrapper.get('.vg-asset__row input.vg-asset__name').attributes('title')).toBe(
      '雪景氛围 · 图片生成任务',
    )

    // 动作行只剩「从货号导入」一颗 import-btn，点击只打开货号弹窗
    expect(wrapper.findAll('.vg-asset__import-btn')).toHaveLength(1)
    await wrapper.get('[data-testid="hang-import-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="image-task-item"]').exists()).toBe(false)
    expect(items).toHaveLength(1)
  })

  it('货号导入已拼接结果落到物品 tab，并切回物品页签展示「已导入」', async () => {
    const { wrapper, items } = mountDrawer([person])

    await wrapper.get('[data-testid="hang-import-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'existing',
      images: [
        { id: 'exist-eg4958-001', name: 'EG4958-已拼接', url: '/PORTL/hang-import/EG4958/stitched.jpg' },
      ],
    })
    await flushPromises()

    expect(items).toHaveLength(2)
    expect(items[1]).toMatchObject({ name: '1', category: '物品', source: 'hang', origin: 'EG4958-已拼接' })
    expect(selectTab(wrapper, '物品').attributes('aria-selected')).toBe('true')
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(false)
    const row = wrapper.get('.vg-asset__row')
    expect(row.get('input.vg-asset__name').attributes('title')).toBe('EG4958-已拼接')
    expect(row.get('img').attributes('src')).toBe('/PORTL/hang-import/EG4958/stitched.jpg')
    expect(row.get('.vg-asset__tag.is-link').text()).toBe('已导入')
  })

  it('货号导入「原始图直接导入」逐张落到物品 tab，来源可回溯货号', async () => {
    const { wrapper, items } = mountDrawer([person])

    await wrapper.get('[data-testid="hang-import-btn"]').trigger('click')
    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'raw-direct',
      images: [
        { id: 'raw-eg4958-w1', name: 'EG4958-原始图直导', url: '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg' },
        { id: 'raw-eg4958-d1', name: 'EG4958-原始图直导', url: '/PORTL/hang-import/EG4958/detail/EG4958(C1).jpg' },
      ],
    })
    await flushPromises()

    // 每张原始图各自入库（区别于拼接产物的单一「拼接中」占位）
    expect(items).toHaveLength(3)
    expect(items[1]).toMatchObject({ category: '物品', source: 'hang', origin: 'EG4958-原始图直导' })
    expect(items[1]).not.toHaveProperty('stitching')
    expect(items[2]).toMatchObject({ category: '物品', source: 'hang' })

    await selectTab(wrapper, '物品').trigger('click')
    const rows = wrapper.findAll('.vg-asset__row')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.get('img').attributes('src')).toBe('/PORTL/hang-import/EG4958/white/EG4958(B1).jpg')
    expect(rows[0]!.get('.vg-asset__tag.is-link').text()).toBe('已导入')
  })

  it('拼接中的临时项不给删除入口，状态标签显示拼接中', async () => {
    const { wrapper, items } = mountDrawer([person])

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'stitch',
      images: [],
      taskId: 'stitch-9f2c',
    })
    await flushPromises()

    expect(items).toHaveLength(2)
    expect(items[1]).toMatchObject({ category: '物品', stitching: true, source: 'hang' })
    expect(items[1]!.origin).toBe('拼接任务 stitch-9f2c')
    // 无 taskName 的旧载荷回退：卡片名称仍用序号，不因主修而丢失向后兼容
    expect(items[1]!.name).toBe('1')
    await selectTab(wrapper, '物品').trigger('click')
    const row = wrapper.get('.vg-asset__row')
    expect(row.classes()).toContain('is-stitching')
    expect(row.get('.vg-asset__tag.is-link').text()).toBe('拼接中')
    expect(row.find('.vg-asset__loading-dot').exists()).toBe(true)
    expect(row.find('[data-testid="drawer-material-remove"]').exists()).toBe(false)
  })

  it('直接导入（direct）payload 逐张入库为已导入物品素材', async () => {
    const { wrapper, items } = mountDrawer([person])

    await wrapper.get('[data-testid="hang-import-btn"]').trigger('click')
    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'direct',
      images: [
        { id: 'exist-eg4958-001', name: 'EG4958-已拼接', url: '/PORTL/hang-import/EG4958/stitched.jpg' },
        { id: 'raw-eg4958-w1', name: 'EG4958-原始图直导', url: '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg' },
      ],
    })
    await flushPromises()

    expect(items).toHaveLength(3)
    expect(items[1]).toMatchObject({ category: '物品', source: 'hang', origin: 'EG4958-已拼接' })
    expect(items[1]).not.toHaveProperty('stitching')
    expect(items[2]).toMatchObject({ category: '物品', source: 'hang', origin: 'EG4958-原始图直导' })
  })

  it('拼接入库卡片名称框默认显示拼接任务名（payload.taskName），并非序号', async () => {
    const { wrapper, items } = mountDrawer([person])
    const taskName = '商品提取-图片拼接-JH6206-20260715112438'

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'stitch',
      images: [],
      taskId: 'stitch-abcd1234',
      taskName,
    })
    await flushPromises()

    expect(items[1]).toMatchObject({ category: '物品', stitching: true, source: 'hang' })
    // 数据字段：名称=任务名（不再是序号），溯源 origin 同值
    expect(items[1]!.name).toBe(taskName)
    expect(items[1]!.origin).toBe(taskName)
    // 渲染落点：物品 tab 卡片可见名称输入框的 value 直接呈现任务名，而非序号
    await selectTab(wrapper, '物品').trigger('click')
    const nameInput = wrapper.get('.vg-asset__row').get('input.vg-asset__name')
    expect((nameInput.element as HTMLInputElement).value).toBe(taskName)
    expect(nameInput.attributes('title')).toBe(taskName)
  })

  it('视频 / 音频 tab 保持方形网格形态且不出现橙色提示条', async () => {
    const { wrapper } = mountDrawer([clip])

    await selectTab(wrapper, '视频').trigger('click')
    expect(wrapper.find('.vg-asset__warn').exists()).toBe(false)
    expect(wrapper.find('.vg-asset__rows').exists()).toBe(false)
    expect(wrapper.findAll('.vg-asset__grid .vg-asset__item')).toHaveLength(1)
    expect(wrapper.get('[data-testid="local-upload-btn"]').text()).toBe('添加视频')
    expect(wrapper.find('[data-testid="hang-import-btn"]').exists()).toBe(false)
    expect(wrapper.get('.vg-asset__limit').text()).toContain('素材合计最多 9 个')
  })

  it('空态按分类给引导文案，保存与关闭都只 emit close', async () => {
    const { wrapper } = mountDrawer()

    expect(wrapper.get('.vg-asset__empty').text()).toContain('暂无人物素材，点击上方按钮添加或导入')
    await wrapper.get('[data-testid="material-drawer-save"]').trigger('click')
    await wrapper.get('[data-testid="material-drawer-close"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(2)
  })

  it('点击抽屉外的空白遮罩关闭，点击抽屉内部不关闭', async () => {
    const { wrapper } = mountDrawer([person])

    await wrapper.get('[data-testid="material-drawer"]').trigger('click')
    await wrapper.get('[data-testid="local-upload-btn"]').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()

    await wrapper.get('.vg-asset-mask__overlay').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('prompt 模式只保留 3 个图片分类，并按序号避让已有名称', async () => {
    const { wrapper, items } = mountDrawer(
      [
        { name: '1', uri: 'data:image/png;base64,RA=', type: 'image', category: '人物' },
        { name: '2', uri: 'data:image/png;base64,RB=', type: 'image', category: '场景' },
      ],
      { mode: 'prompt', strictImages: true },
    )

    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual(['人物1', '场景1', '物品0'])
    expect(wrapper.findAll('[role="tab"]')).toHaveLength(3)

    await addFiles(wrapper, [new File(['c'], 'coat.png', { type: 'image/png' })])
    expect(items[2]!.name).toBe('3')
  })

  // ── 决策1：拼接模拟闭环 ─────────────────────────────────────────────────

  it('拼接占位行 3s 后模拟异步完成：stitching 转 false，uri 填入代表图，状态文案「拼接中」→「已导入」', async () => {
    vi.useFakeTimers()
    try {
      const { wrapper, items } = mountDrawer([person])
      const taskName = '商品提取-图片拼接-JH6206-20260715112438'
      const representativeUrl = '/PORTL/hang-import/JH6206/white/JH6206-W1.jpg'

      wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
        type: 'stitch',
        images: [{ id: 'raw-w1', name: 'JH6206-W1.jpg', url: representativeUrl }],
        taskId: 'stitch-loop-001',
        taskName,
      })
      await flushPromises()

      // 占位态：stitching=true、uri 空、状态文案「拼接中」
      expect(items[1]).toMatchObject({ stitching: true, uri: '', name: taskName })
      await selectTab(wrapper, '物品').trigger('click')
      expect(wrapper.get('.vg-asset__tag.is-link').text()).toBe('拼接中')
      expect(wrapper.find('.vg-asset__loading-dot').exists()).toBe(true)
      // 拼接中时无删除入口
      expect(wrapper.find('[data-testid="drawer-material-remove"]').exists()).toBe(false)

      // 推进 3s：定时器触发，占位转完成
      await vi.advanceTimersByTimeAsync(3000)
      await flushPromises()

      // 完成态：stitching=false、uri=代表图、名称沿用 taskName
      expect(items[1]).toMatchObject({ stitching: false, uri: representativeUrl, name: taskName })
      // 状态文案变为「已导入」
      await selectTab(wrapper, '人物').trigger('click')
      await selectTab(wrapper, '物品').trigger('click')
      expect(wrapper.get('.vg-asset__tag.is-link').text()).toBe('已导入')
      expect(wrapper.find('.vg-asset__loading-dot').exists()).toBe(false)
      // 完成后删除入口出现
      expect(wrapper.find('[data-testid="drawer-material-remove"]').exists()).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  // ── 决策2：判重跳过 ─────────────────────────────────────────────────────

  it('直接导入按 URL 判重：命中已有素材则跳过并提示已跳过 N 项重复导入', async () => {
    const duplicateUrl = '/PORTL/hang-import/EG4958/stitched.jpg'
    const newUrl = '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg'
    // 预置一条已有物品素材，其 uri 与即将导入的第一张完全相同
    const existing: DrawerMaterial = {
      name: '1', uri: duplicateUrl, type: 'image', category: '物品',
      source: 'hang', origin: 'EG4958-已拼接',
    }
    const { wrapper, items } = mountDrawer([person, existing])

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'direct',
      images: [
        { id: 'dup-1', name: 'EG4958-已拼接', url: duplicateUrl }, // 重复
        { id: 'new-1', name: 'EG4958-原始图直导', url: newUrl },    // 新素材
      ],
    })
    await flushPromises()

    // 重复项跳过：items 仅增加到 3（person + existing + new-1）
    expect(items).toHaveLength(3)
    expect(items[2]!.uri).toBe(newUrl)
    // 提示已跳过 1 项
    expect(wrapper.get('.vg-asset__notice').text()).toBe('已跳过 1 项重复导入')
  })

  it('拼接导入相同任务名时跳过并提示已跳过 1 项重复导入', async () => {
    const taskName = '商品提取-图片拼接-EG4958-20260715112438'
    // 预置一条同名拼接中的条目
    const existingStitch: DrawerMaterial = {
      name: taskName, uri: '', type: 'image', stitching: true,
      category: '物品', source: 'hang', origin: taskName,
    }
    const { wrapper, items } = mountDrawer([person, existingStitch])

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'stitch',
      images: [{ id: 'raw-x', name: 'x.jpg', url: '/x.jpg' }],
      taskId: 'stitch-dup-002',
      taskName,
    })
    await flushPromises()

    // 不新增条目（仍为 2）
    expect(items).toHaveLength(2)
    expect(wrapper.get('.vg-asset__notice').text()).toBe('已跳过 1 项重复导入')
  })

  // ── R3：占位行计入 9 上限 → 满额后 direct/stitch 通路均拒绝再导入 ──────────

  it('满 9 时（含拼接占位行）direct 通路拒绝再导入，并提示剩余未导入项', async () => {
    // 8 张已入库物品 + 1 个拼接占位行 = 9，占位行确实占用一个 9 槽位
    const filled: DrawerMaterial[] = Array.from({ length: 8 }, (_, i) => ({
      name: String(i + 1),
      uri: `data:image/png;base64,FILL${i}`,
      type: 'image',
      category: '物品',
      source: 'hang',
      origin: `FILL-${i}`,
    }))
    filled.push({
      name: 'stitch-occupying',
      uri: '',
      type: 'image',
      stitching: true,
      category: '物品',
      source: 'hang',
      origin: 'stitch-occupying',
    })
    const { wrapper, items } = mountDrawer(filled)

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'direct',
      images: [
        { id: 'x1', name: 'NEW-1', url: '/PORTL/new1.jpg' },
        { id: 'x2', name: 'NEW-2', url: '/PORTL/new2.jpg' },
      ],
    })
    await flushPromises()

    // items 仍为 9（一项也未入库），提示文案包含“剩余 2 项未导入”
    expect(items).toHaveLength(9)
    expect(wrapper.get('.vg-asset__notice').text()).toContain('剩余 2 项未导入')
    expect(wrapper.get('.vg-asset__notice').text()).toContain('素材管理最多 9 张')
  })

  it('满 9 时（含拼接占位行）stitch 通路拒绝新建占位行，并提示无法再新建拼接任务', async () => {
    // 8 张物品 + 1 个拼接占位行 = 9（占位行计入上限）
    const filled: DrawerMaterial[] = Array.from({ length: 8 }, (_, i) => ({
      name: String(i + 1),
      uri: `data:image/png;base64,FILL${i}`,
      type: 'image',
      category: '物品',
      source: 'hang',
      origin: `FILL-${i}`,
    }))
    filled.push({
      name: 'stitch-occupying',
      uri: '',
      type: 'image',
      stitching: true,
      category: '物品',
      source: 'hang',
      origin: 'stitch-occupying',
    })
    const { wrapper, items } = mountDrawer(filled)

    wrapper.findComponent(HangImportDialog).vm.$emit('complete', {
      type: 'stitch',
      images: [{ id: 'raw-x', name: 'x.jpg', url: '/x.jpg' }],
      taskId: 'stitch-over-flow',
      taskName: '商品提取-图片拼接-OVERFLOW-20260715112438',
    })
    await flushPromises()

    // 新占位行未入库，提示与 useHangImport.submitStitch 同口径
    expect(items).toHaveLength(9)
    expect(items.some((item) => item.origin === '商品提取-图片拼接-OVERFLOW-20260715112438')).toBe(false)
    expect(wrapper.get('.vg-asset__notice').text()).toBe(
      '素材管理最多 9 个素材，无法再新建拼接任务，请先移除部分素材',
    )
  })
})
