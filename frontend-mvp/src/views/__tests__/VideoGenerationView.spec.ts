import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
// 以原始文本引入组件源码，用于校验 jsdom 无法求值的样式声明（vite/client 已声明 *?raw）。
import assetLibrarySource from '@/components/video-generation/assets/AssetLibrary.vue?raw'
import { createMemoryHistory, createRouter } from 'vue-router'
import VideoGenerationView from '../VideoGenerationView.vue'
import { advancePrototypeVideoQueue, listVideoTasks } from '@/composables/useVideoPrototype'
import type { VideoTask } from '@/types/video-generation'
import { getDemoElementReplacementInput } from '@/composables/useElementReplacement'
import { ElMessage } from 'element-plus'

// 用例断言失败时也卸载组件，避免残留的真实队列 interval 污染后续假计时器用例。
enableAutoUnmount(afterEach)

// Mock useFontLibrary：测试环境下用 initialFontAssets 作为静态数据源，避免真实 fetch/IndexedDB。
vi.mock('@/composables/useFontLibrary', async () => {
  const { ref } = await import('vue')
  const { initialFontAssets: mockData } = await import('@/mock/content-assets')
  const fontsRef = ref(mockData.map((f: any) => ({ ...f })))
  const loadingRef = ref(false)
  const errorRef = ref('')
  return {
    useFontLibrary: () => ({
      fonts: fontsRef,
      loading: loadingRef,
      error: errorRef,
      loadManifest: vi.fn(async () => {}),
      loadFont: vi.fn(async (font: any) => font.name),
      extractFontMeta: vi.fn(async () => ({ family: 'Test', weight: 'Regular', style: 'Normal', derived: false })),
      downloadFont: vi.fn(async () => {}),
      saveUploadedFont: vi.fn(async () => fontsRef.value[0]!),
      deleteUploadedFont: vi.fn(async () => {}),
      getVariants: vi.fn(() => []),
      // AssetLibrary 从同一模块取 variantPath 定位主文件路径，mock 必须一并补齐该导出
      variantPath: (variant: any) => variant?.relativePath ?? variant?.fileName ?? '',
      topCategories: ['中文字体', '英文字体'],
      subCategories: (top: string) => top === '中文字体' ? ['黑体 / 创意体', '宋体 / 楷体 / 行书 / 手写体'] : [],
    })
  }
})

async function open(path = '/video-gen/capability-square', options: { legacyAsset?: boolean } = {}) {
  const legacyAsset = options.legacyAsset ?? true
  const target = legacyAsset && path === '/video-gen/asset-library' ? `${path}?legacy=1` : path
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/video-gen/:capability', component: VideoGenerationView }] })
  await router.push(target); await router.isReady()
  const wrapper = mount(VideoGenerationView, { global: { plugins: [router] } })
  await flushPromises()
  if (legacyAsset && target === '/video-gen/asset-library?legacy=1') {
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="asset-card"]').length).toBeGreaterThan(0))
  }
  return { wrapper, router }
}
type PrototypeWrapper = Awaited<ReturnType<typeof open>>['wrapper']
async function waitForAssetCards(wrapper: PrototypeWrapper) {
  await vi.waitFor(() => expect(wrapper.findAll('[data-testid="asset-card"]').length).toBeGreaterThan(0))
}
async function openAssetCard(wrapper: PrototypeWrapper, index = 0) {
  await wrapper.findAll('[data-testid="asset-card"]')[index]!.trigger('click')
  await vi.waitFor(() => expect(wrapper.findAll('[data-testid="detail-section-title"]').length).toBeGreaterThan(0))
}

/** 资产库上传弹窗填满必填项并提交一次，返回弹窗容器（供名称推导类用例复用） */
async function uploadAssetFile(wrapper: PrototypeWrapper, fileName: string) {
  await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
  const dialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
  const input = dialog.get('[data-testid="asset-upload-file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['video'], fileName, { type: 'video/mp4' })] })
  await input.trigger('change')
  await dialog.get('[data-testid="open-directory-picker"]').trigger('click')
  const directory = wrapper.get('[role="dialog"][aria-label="选择上传目录"]')
  await directory.findAll('[role="treeitem"]').find(item => item.text().includes('冲锋衣系列'))!.trigger('click')
  await directory.get('[data-testid="confirm-directory"]').trigger('click')
  await dialog.get('[data-testid="open-tag-picker"]').trigger('click')
  const tags = wrapper.get('[role="dialog"][aria-label="添加标签"]')
  await tags.findAll('[data-testid="tag-option"]').find(item => item.text() === '可复用素材')!.trigger('click')
  await tags.get('[data-testid="confirm-tags"]').trigger('click')
  await dialog.get('[data-testid="asset-item-code-field"] input').setValue('PL-JF-2026-1103')
  await dialog.get('[data-testid="asset-description-field"] textarea').setValue('防水面料细节展示')
  await dialog.get('[data-testid="submit-asset-upload"]').trigger('click')
  await flushPromises()
  return dialog
}

describe('video prototype complete flow', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  it('aligns the complete grouped content-center navigation with production', async () => {
    const { wrapper } = await open('/video-gen/douyin-hot-video')
    const navigation = wrapper.get('[aria-label="视频生成菜单"]')
    expect(navigation.findAll('.video-sidebar__label').map(label => label.text())).toEqual([
      '首页', '内容素材库', '素材库', '资产库', '任务管理', '短视频任务',
      '平台数据', '内容数据',
      '爆款发现', '竞品监控',
      '爆款复刻', '元素替换', '智能混剪', '智能画布', '能力广场',
      '极速主图', '多角度主图', '商品替换', '商品详情页', '搭配套装',
    ])
    expect(navigation.findAll('.video-sidebar__group-title').map(title => title.text())).toEqual(['数据中心', '创意中心', '视频生成', '图片生成'])
    expect(wrapper.get('[data-testid="video-nav-douyin-hot-video"]').classes()).toContain('active')
    expect(wrapper.get('[data-testid="video-nav-douyin-hot-video"] .video-sidebar__badge').text()).toBe('开放内测')
    expect(wrapper.get('.list-header h1').text()).toBe('爆款发现')
    wrapper.unmount()
  })
  it('keeps unimplemented production menu entries reachable and supports sidebar collapse', async () => {
    const { wrapper, router } = await open('/video-gen/smart-create')
    expect(wrapper.get('[data-testid="video-placeholder-smart-create"] h1').text()).toBe('智能画布')
    expect(wrapper.get('[data-testid="video-nav-smart-create"]').classes()).toContain('active')
    await wrapper.get('[aria-label="收起侧边栏"]').trigger('click')
    expect(wrapper.get('.video-layout').classes()).toContain('video-layout--collapsed')
    await wrapper.get('[aria-label="展开侧边栏"]').trigger('click')
    await wrapper.get('[data-testid="video-nav-capability-square"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/video-gen/capability-square')
    wrapper.unmount()
  })
  it('keeps production capability copy and order while retaining local prototype entries', async () => {
    const { wrapper } = await open()
    const cards = wrapper.findAll('.capability-card')
    expect(cards.map(card => card.get('strong').text())).toEqual([
      '视频分镜',
      '视频提示词反推',
      '图片素材',
      '视频提示词生成',
      '视频生成',
      '视频超分',
      '视频转存',
      '语音合成',
      '元素替换',
      '音视频合成',
    ])
    expect(cards.slice(0, 8).every(card => card.get('.capability-card__tag').text() === '在线体验')).toBe(true)
    expect(cards[8]!.get('.capability-card__tag').text()).toBe('原型演示')
    expect(cards[9]!.get('.capability-card__tag').text()).toBe('原型演示')
    wrapper.unmount()
  })
  it('creates and completes a local video transfer task from its dedicated URL form', async () => {
    const { wrapper } = await open('/video-gen/video-transfer?view=config')
    const config = wrapper.get('[aria-label="视频转存配置"]')
    await config.get('input[type="url"]').setValue('https://www.douyin.com/video/123456789')
    await config.get('form').trigger('submit')
    await flushPromises()
    expect(listVideoTasks()[0]).toMatchObject({ operator: 'video-transfer', input: { sourceUrl: 'https://www.douyin.com/video/123456789', prototypeDemo: true } })
    await wrapper.get('.video-processing button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[aria-label="视频工具处理结果"]').text()).toContain('视频已转存')
    wrapper.unmount()
  })
  it('keeps the selected resolution in a local super-resolution task', async () => {
    const { wrapper } = await open('/video-gen/video-super-resolution?view=config')
    const config = wrapper.get('[aria-label="视频超分配置"]')
    await config.get('input[type="url"]').setValue('https://example.com/demo.mp4')
    await config.get('select').setValue('4K')
    await config.get('form').trigger('submit')
    await flushPromises()
    expect(listVideoTasks()[0]).toMatchObject({ operator: 'video-super-resolution', input: { sourceUrl: 'https://example.com/demo.mp4', targetResolution: '4K' } })
    await wrapper.get('.video-processing button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[aria-label="视频工具处理结果"]').text()).toContain('视频超分完成')
    expect(wrapper.get('[aria-label="视频工具处理结果"]').text()).toContain('4K')
    wrapper.unmount()
  })
  it('opens the 爆款复刻 prototype with a per-version evaluation entry', async () => {
    const { wrapper } = await open('/video-gen/viral-replicate')
    expect(wrapper.get('[data-testid="video-nav-viral-replicate"]').classes()).toContain('active')
    expect(wrapper.findAll('[data-testid="vr-shot-item"]')).toHaveLength(3)
    expect(wrapper.findAll('[data-testid="vr-version-item"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="adoption-review-bar"]').text()).toContain('结果评价')
    wrapper.unmount()
  })
  it('opens the standalone production material library and its query-selected tab', async () => {
    const { wrapper, router } = await open('/video-gen/material-library?tab=model')
    expect(wrapper.get('[data-testid="video-nav-material-library"]').classes()).toContain('active')
    expect(wrapper.find('[data-testid="asset-library"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('模特库')
    expect(wrapper.findAll('[role="tab"]').some(tab => tab.text() === '模特库' && tab.attributes('aria-selected') === 'true')).toBe(true)
    expect(router.currentRoute.value.fullPath).toBe('/video-gen/material-library?tab=model')
    wrapper.unmount()
  })
  it('shows 资产库 title when entering via ?only=shot', async () => {
    const { wrapper } = await open('/video-gen/asset-library?only=shot')
    expect(wrapper.get('[data-testid="asset-library-title"]').text()).toBe('镜头库')
    expect(wrapper.get('.asset-header h1').text()).toBe('镜头库')
    wrapper.unmount()
  })
  it('matches the production default shot library without legacy tabs', async () => {
    const { wrapper } = await open('/video-gen/asset-library', { legacyAsset: false })
    expect(wrapper.get('[data-testid="asset-library-title"]').text()).toBe('镜头库')
    expect(wrapper.get('[data-testid="video-nav-asset-library"]').classes()).toContain('active')
    expect(wrapper.find('[role="tab"]').exists()).toBe(false)
    expect(wrapper.find('.asset-grid').exists()).toBe(true)
    wrapper.unmount()
  })
  it('keeps the asset library focused on a single grid view without secondary header and toolbar controls', async () => {
    const { wrapper, router } = await open('/video-gen/asset-library')
    expect(router.currentRoute.value.query.legacy).toBe('1')
    expect(wrapper.find('[data-testid="asset-library"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="asset-library-title"]').text()).toBe('素材库')
    expect(wrapper.get('.asset-header h1').text()).toBe('素材库')
    expect(wrapper.get('[role="tab"][aria-selected="true"]').text()).toContain('镜头库')
    expect(wrapper.find('.asset-grid').exists()).toBe(true)
    expect(wrapper.find('[data-testid="asset-list"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="asset-card"]').length).toBeGreaterThan(4)
    const firstCard = wrapper.get('[data-testid="asset-card"]')
    expect(firstCard.get('.asset-card__body>strong').text()).toBe('防水测试特写.MP4')
    expect(firstCard.find('.format-badge').exists()).toBe(false)
    expect(firstCard.find('.asset-card__tags').exists()).toBe(false)
    expect(firstCard.text()).not.toContain('AI 视频理解')
    expect(firstCard.find('.asset-card__preview .authorization-badge').exists()).toBe(true)
    expect(firstCard.get('.authorization-badge').text()).toBe('无需授权')
    const cardMeta = firstCard.findAll('.asset-card__meta .meta-item')
    expect(cardMeta.map(item => item.get('.meta-label').text())).toEqual(['货号', '时长'])
    expect(cardMeta.map(item => item.get('.meta-value').text())).toEqual(['PL-JF-2026-1103', '3.4s'])
    expect(firstCard.findAll('.asset-card__meta .meta-divider')).toHaveLength(1)
    // 宽度契约：只允许首项（货号，值可能很长）收缩并走省略号，时长这类短值必须完整可读，两项的 flex 修饰类不得互换。
    expect(cardMeta.map(item => item.classes().filter(name => name.startsWith('meta-item--')))).toEqual([['meta-item--lead'], ['meta-item--fixed']])
    // 状态标记不得回到元数据行（同行争位会把两个 value 压成不可读宽度，并把 meta 行高抬到 22px 造成卡片高度不齐）。
    expect(firstCard.find('.asset-card__meta .status-chip').exists()).toBe(false)
    // 基线 8 张 mock 卡全是「已通过」，卡片上不应出现任何状态胶囊（与参考图一致）。
    expect(firstCard.find('.status-chip').exists()).toBe(false)
    expect(firstCard.text()).not.toContain('12 MB')
    expect(firstCard.text()).not.toContain('SH-4101')
    expect(wrapper.find('.asset-card__summary').exists()).toBe(false)
    expect(wrapper.get('[data-testid="asset-card"]').text()).not.toContain('水流冲在冲锋衣表面')
    expect(wrapper.get('select[aria-label="授权状态"]').text()).toContain('授权：全部')
    expect(wrapper.find('select[aria-label="标签筛选"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="视图切换"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('uses a tree directory picker and categorized multi-select tags in the upload flow', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
    expect(dialog.text()).toContain('MP4、AVI、MOV、WMV、FLV')
    expect(dialog.get('[data-testid="asset-upload-file"]').attributes('accept')).toContain('.avi')
    expect(dialog.text()).toContain('关联货号')
    expect(dialog.find('[data-testid="asset-name-input"]').exists()).toBe(false)
    expect(dialog.text()).not.toContain('素材名称')
    expect(dialog.text()).not.toContain('关联商品')
    const itemCodeField = dialog.get('[data-testid="asset-item-code-field"]')
    expect(itemCodeField.text()).toContain('*')
    expect(itemCodeField.get('input').attributes('placeholder')).toBe('输入货号，多个货号；间隔')
    const authorizationDuration = dialog.get('[data-testid="asset-authorization-duration-field"]')
    expect(authorizationDuration.text()).toContain('授权时长')
    expect((authorizationDuration.get('select').element as HTMLSelectElement).value).toBe('永久有效')
    expect(dialog.find('[data-testid="asset-reference-field"]').exists()).toBe(false)
    const visibility = dialog.get('[data-testid="asset-visibility-field"]')
    expect((visibility.get('select').element as HTMLSelectElement).value).toBe('永久可见')
    expect(dialog.get('[data-testid="asset-description-field"]').text()).not.toContain('选填')
    const gridFields = dialog.findAll('.form-grid > .form-field')
    expect(gridFields).toHaveLength(7)
    // 两列网格（grid-template-columns:1fr 1fr）逐行摆放：跨列字段（.form-field--full → grid-column:1/-1）必须整行，
    // 半格字段必须成对，任何一行都不允许只剩半格空洞。
    let usedColumns = 0
    for (const [index, field] of gridFields.entries()) {
      const span = field.classes().includes('form-field--full') ? 2 : 1
      if (span === 2) expect(usedColumns, `第 ${index + 1} 个字段前残留半格空洞`).toBe(0)
      usedColumns = (usedColumns + span) % 2
    }
    expect(usedColumns, '最后一行残留半格空洞').toBe(0)

    await authorizationDuration.get('select').setValue('限时有效')
    await visibility.get('select').setValue('7 天')
    await dialog.get('button[aria-label="关闭上传弹窗"]').trigger('click')
    await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
    const resetDialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
    expect((resetDialog.get('[data-testid="asset-authorization-duration-field"] select').element as HTMLSelectElement).value).toBe('永久有效')
    expect((resetDialog.get('[data-testid="asset-visibility-field"] select').element as HTMLSelectElement).value).toBe('永久可见')
    await resetDialog.get('[data-testid="open-directory-picker"]').trigger('click')
    const directory = wrapper.get('[role="dialog"][aria-label="选择上传目录"]')
    expect(directory.findAll('[role="treeitem"]').map(item => item.text())).toContain('冲锋衣系列')
    await directory.findAll('[role="treeitem"]').find(item => item.text().includes('冲锋衣系列'))!.trigger('click')
    await directory.get('[data-testid="confirm-directory"]').trigger('click')
    await resetDialog.get('[data-testid="open-tag-picker"]').trigger('click')
    const tags = wrapper.get('[role="dialog"][aria-label="添加标签"]')
    expect(tags.findAll('[data-testid="tag-group-title"]').map(item => item.text())).toEqual(['用途', '业务', '场景', '品类', '平台'])
    await tags.findAll('[data-testid="tag-option"]').find(item => item.text() === '户外')!.trigger('click')
    await tags.get('[data-testid="show-custom-tag"]').trigger('click')
    await tags.get('[data-testid="custom-tag-input"]').setValue('冰水实测')
    await tags.get('[data-testid="add-custom-tag"]').trigger('click')
    await tags.get('[data-testid="confirm-tags"]').trigger('click')
    expect(resetDialog.get('[data-testid="selected-tags"]').text()).toContain('户外')
    expect(resetDialog.get('[data-testid="selected-tags"]').text()).toContain('冰水实测')
    wrapper.unmount()
  })
  it('submits a supported video into the inherited review queue without exposing review actions', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
    const input = dialog.get('[data-testid="asset-upload-file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['video'], 'waterproof.avi', { type: 'video/x-msvideo' })] })
    await input.trigger('change')
    await dialog.get('[data-testid="open-directory-picker"]').trigger('click')
    const directory = wrapper.get('[role="dialog"][aria-label="选择上传目录"]')
    await directory.findAll('[role="treeitem"]').find(item => item.text().includes('冲锋衣系列'))!.trigger('click')
    await directory.get('[data-testid="confirm-directory"]').trigger('click')
    await dialog.get('[data-testid="open-tag-picker"]').trigger('click')
    const tags = wrapper.get('[role="dialog"][aria-label="添加标签"]')
    await tags.findAll('[data-testid="tag-option"]').find(item => item.text() === '可复用素材')!.trigger('click')
    await tags.get('[data-testid="confirm-tags"]').trigger('click')
    await dialog.get('[data-testid="asset-description-field"] textarea').setValue('防水面料细节展示')
    await dialog.get('[data-testid="submit-asset-upload"]').trigger('click')
    expect(dialog.get('.form-error').text()).toContain('关联货号')
    await dialog.get('[data-testid="asset-item-code-field"] input').setValue('PL-JF-2026-1103；PL-JF-2026-1104')
    await dialog.get('[data-testid="submit-asset-upload"]').trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="asset-upload"]').exists()).toBe(false))
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="asset-card"]')[0]?.get('.asset-card__body>strong').text()).toBe('waterproof.AVI'))
    const card = wrapper.findAll('[data-testid="asset-card"]')[0]!
    expect(card.get('.asset-card__body>strong').text()).toBe('waterproof.AVI')
    expect(card.findAll('.asset-card__meta .meta-value').map(item => item.text())).toEqual(['PL-JF-2026-1103；PL-JF-2026-1104', '待识别'])
    expect(card.text()).toContain('审核中')
    expect(card.find('.asset-card__meta .status-chip').exists()).toBe(false)
    expect(card.get('.asset-card__preview .status-chip').text()).toBe('审核中')
    expect(wrapper.find('[data-testid="review-asset"]').exists()).toBe(false)
    // 提交后会重新拉取分页；按文件名定位新卡片，避免误开排序后的预置镜头。
    const uploadedIndex = wrapper.findAll('[data-testid="asset-card"]')
      .findIndex(item => item.get('.asset-card__body>strong').text() === 'waterproof.AVI')
    expect(uploadedIndex).toBeGreaterThanOrEqual(0)
    await openAssetCard(wrapper, uploadedIndex)
    const drawer = wrapper.get('[role="dialog"][aria-label="镜头详情"]')
    expect(drawer.get('h2').text()).toBe('waterproof.AVI')
    expect(drawer.get('h2').attributes('title')).toBe('waterproof.AVI')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '基础信息',
      '镜头库属性',
    ])
    expect(drawer.get('[data-testid="relation-field"]').text()).toContain('关联货号')
    expect(drawer.get('[data-testid="relation-field"]').text()).toContain('PL-JF-2026-1103；PL-JF-2026-1104')
    const localInfo = drawer.get('details')
    expect(localInfo.text()).toContain('基础信息')
    expect(localInfo.text()).toContain('镜头库属性')
    expect(localInfo.text()).toContain('授权状态')
    expect(localInfo.text()).toContain('镜号')
    expect(localInfo.text()).toContain('待识别')
    expect(localInfo.text()).toContain('授权时长')
    expect(localInfo.text()).toContain('永久有效')
    expect(localInfo.text()).toContain('可见保护期')
    expect(localInfo.text()).toContain('永久可见')
    wrapper.unmount()
  })
  it('derives the asset name from a multi-dot file name without the trailing extension', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await uploadAssetFile(wrapper, 'a.b.c.mp4')
    await vi.waitFor(() => expect(wrapper.get('[data-testid="asset-card"] .asset-card__body>strong').text()).toBe('a.b.c.MP4'))
    wrapper.unmount()
  })
  it('derives the asset name from Chinese characters and inner spaces and truncates it to 50 code points', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await uploadAssetFile(wrapper, '跑鞋 特写 01.MP4')
    await vi.waitFor(() => expect(wrapper.get('[data-testid="asset-card"] .asset-card__body>strong').text()).toBe('跑鞋 特写 01.MP4'))
    await uploadAssetFile(wrapper, `${'镜'.repeat(60)}.mp4`)
    await vi.waitFor(() => expect(wrapper.get('[data-testid="asset-card"] .asset-card__body>strong').text()).toBe(`${'镜'.repeat(50)}.MP4`))
    wrapper.unmount()
  })
  it('truncates the derived name by Unicode code point so surrogate pairs stay intact', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await uploadAssetFile(wrapper, `${'a'.repeat(49)}😀.mp4`)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="asset-card"] .asset-card__body>strong')[0]?.text()).toBe(`${'a'.repeat(49)}😀.MP4`))
    const name = wrapper.get('[data-testid="asset-card"] .asset-card__body>strong').text().replace(/\.MP4$/, '')
    expect(name).toBe(`${'a'.repeat(49)}😀`)
    expect(Array.from(name)).toHaveLength(50)
    wrapper.unmount()
  })
  it('falls back to the placeholder name instead of the extension when a dotted file name has no stem', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await uploadAssetFile(wrapper, '..mp4')
    await vi.waitFor(() => expect(wrapper.get('[data-testid="asset-card"] .asset-card__body>strong').text()).toBe('未命名素材.MP4'))
    expect(wrapper.html()).not.toContain('.mp4.MP4')
    wrapper.unmount()
  })
  it('blocks the upload with a rename prompt when the file name is only the extension', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    const cardsBefore = wrapper.findAll('[data-testid="asset-card"]').length
    const dialog = await uploadAssetFile(wrapper, '.mp4')
    expect(dialog.get('.form-error').text()).toBe('.mp4：文件名无法生成素材名称，请重命名后上传')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="asset-card"]').length).toBe(cardsBefore)
    expect(wrapper.html()).not.toContain('.mp4.MP4')
    wrapper.unmount()
  })
  it('keeps image cards readable when dimensions are unavailable', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('图片库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    const card = wrapper.get('[data-testid="asset-card"]')
    expect(card.findAll('.asset-card__meta .meta-item')).toHaveLength(1)
    expect(card.get('.asset-card__meta .meta-label').text()).toBe('货号')
    expect(card.get('.asset-card__meta .meta-item').classes()).toContain('meta-item--lead')
    expect(card.findAll('.asset-card__meta .meta-divider')).toHaveLength(1)
    expect(card.get('.meta-resolution').text()).toMatch(/^\d+×\d+|—$/)
    expect(card.text()).not.toContain('时长')
    expect(card.text()).not.toContain('3.6 MB')
    wrapper.unmount()
  })
  it('keeps the card and drawer style contract that jsdom cannot measure', () => {
    // vitest 不注入 SFC 的 <style scoped>，getComputedStyle 拿不到真实声明，因此这里直接校验组件源码里的关键声明。
    // 局限：只能证明「声明存在/不存在」，无法证明实际渲染宽度、换行与像素对齐，仍需浏览器像素级复验。
    const source = assetLibrarySource
    const marker = source.indexOf('/* Restore the established content-center asset library layout. */')
    expect(marker, '卡片样式覆盖块标记丢失，下方声明断言将失去意义').toBeGreaterThan(-1)
    const style = source.slice(marker)
    const rule = (pattern: RegExp) => style.match(pattern)?.[0] ?? ''

    // P1-4 授权角标：元素本体仍是纯文字（无底色/圆角/内边距/毛玻璃/投影），靠 1px 硬描边 + 贴角局部白保证对比
    const badge = rule(/\.authorization-badge\{[^}]*\}/)
    expect(badge).toContain('top:10px;left:10px')
    expect(badge).toContain('font-size:11px')
    expect(badge).toContain('font-weight:600')
    expect(badge).not.toMatch(/background|border-radius|padding|backdrop-filter|box-shadow/)
    // 阴影必须是 1px 硬描边（四向偏移 alpha .95）；上一轮那种只靠 7px 柔光的写法建模后仍达不到 4.5。
    expect(badge).toContain('1px 0 0 rgba(255,255,255,.95)')
    expect(badge).toContain('-1px 0 0 rgba(255,255,255,.95)')

    // 贴角白是「最小必要补偿」：只允许左上角一小片椭圆（76×40 锚在 34,18），必须 pointer-events:none（卡片仍可点击），不得变成线性整幅雾或回到 ::after 灰雾
    const veil = rule(/\.asset-card__preview::before\{[^}]*\}/)
    expect(veil).toContain('inset:0')
    expect(veil).toContain('z-index:1')
    expect(veil).toContain('pointer-events:none')
    expect(veil).toMatch(/radial-gradient\(76px 40px at 34px 18px/)
    expect(veil).toContain('rgba(255,255,255,.46)')
    expect(veil).toContain('rgba(255,255,255,.41) 60%')
    // 可见度预算：峰值 alpha 不得回到 .5 以上（.62/.58 那版复验判定肉眼可见：ΔL+0.249~+0.386、α>.05 覆盖预览区 31.1%），且不出现 blur
    expect(veil).not.toMatch(/rgba\(255,255,255,\.[5-9]/)
    expect(veil).not.toMatch(/linear-gradient|backdrop-filter|blur\(/)

    // 五种授权状态：压暗后仍需彼此可区分，并在「最坏采样底 + 文字盒内最小 alpha」上守住 WCAG AA 4.5（阈值不许降）
    const channel = (value: number) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)
    const luminance = (hex: string) => 0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16))
    const contrast = (a: string, b: string) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05)
    /** source-over 把白以给定 alpha 合成到采样底上，得到角标文字真正压着的那块颜色 */
    const wash = (background: [number, number, number], alpha: number) => `#${background.map(value => Math.round(value + (255 - value) * alpha).toString(16).padStart(2, '0')).join('')}`
    // 复验给的最坏采样底是暗图 rgb(147,132,118)；角标文字盒（含 3px 柔光）全部落在高原区内，能吃到的最小 alpha 为 .41
    const washedBackground = wash([147, 132, 118], 0.41)
    const statusColors = [...style.matchAll(/\.authorization-(授权生效中|永久授权|即将到期|授权已过期|无需授权)\{color:(#[0-9a-f]{6})!important\}/g)]
    expect(statusColors.map(item => item[1])).toEqual(['授权生效中', '永久授权', '即将到期', '授权已过期', '无需授权'])
    const statusHexes = statusColors.map(item => item[2]!)
    expect(new Set(statusHexes).size).toBe(5)
    statusHexes.forEach(hex => expect(contrast(hex, washedBackground), `${hex} 对 ${washedBackground}（暗采样底 + α.41 贴角白）的对比度`).toBeGreaterThanOrEqual(4.5))
    // 文字亮度 ≤.065 是「白雾可以只到 α.41」的前提：压不住文字就得把白雾调回去
    statusHexes.forEach(hex => expect(luminance(hex), `${hex} 的相对亮度`).toBeLessThanOrEqual(0.065))
    // 近黑像素带不由白雾兜底：1px .95 不透明白描边在任意底色上的合成色，字形边缘对比仍需 ≥4.5
    const halo = wash([10, 10, 10], 0.95)
    statusHexes.forEach(hex => expect(contrast(hex, halo), `${hex} 对近黑底上 1px 白描边 ${halo} 的对比度`).toBeGreaterThanOrEqual(4.5))

    // P1-5 预览区底部暗色渐变必须移除，播放按钮自带半透明圆底保持清晰
    expect(source).not.toMatch(/\.asset-card__preview::after/)
    expect(rule(/\.play-button\{[^}]*\}/)).toMatch(/background:rgba\(0,0,0,\.55\)/)

    // P0-1 元数据宽度预算：body 左右 10px、分隔符两侧 5px、字段名与值间 3px
    expect(rule(/\.asset-card__body\{[^}]*\}/)).toContain('padding:10px 10px 12px')
    expect(rule(/\.asset-card__meta\{[^}]*\}/)).toContain('gap:5px')
    // 分隔符是无内容的空 span，行容器必须用 center 对齐（用 baseline 时空元素基线取底边，竖线会偏移）。
    expect(rule(/\.asset-card__meta\{[^}]*\}/)).toContain('align-items:center')
    expect(rule(/\.meta-item\{[^}]*\}/)).toContain('gap:3px')
    expect(rule(/\.meta-item--fixed\{[^}]*\}/)).toContain('flex:0 0 auto')
    expect(rule(/\.meta-item--lead\{[^}]*\}/)).toContain('flex:0 1 auto')
    expect(rule(/\.meta-label\{[^}]*\}/)).toContain('flex:0 0 auto')

    // P2-6 名称 14px / 元数据 11px，主次拉开且不改 meta 字号
    expect(rule(/\.asset-card__body>strong\{[^}]*\}/)).toContain('font-size:14px')
    expect(rule(/\.asset-card__meta\{[^}]*\}/)).toContain('font-size:11px')

    // P0-2 状态胶囊改挂预览区右上角（左上已被授权角标占用），且不得残留元数据行内的定位规则
    expect(source).not.toMatch(/\.asset-card__meta \.status-chip/)
    expect(rule(/\.asset-card__preview \.status-chip\{[^}]*\}/)).toContain('right:10px')

    // P2-8 抽屉标题：50 字上限名称实测两行只容约 38 字，clamp 提到 4 行，并禁止头部被 flex 压缩
    const drawerTitle = rule(/\.detail-drawer>header h2\{[^}]*\}/)
    expect(drawerTitle).toContain('-webkit-line-clamp:4')
    expect(drawerTitle).toContain('line-height:1.4')
    expect(drawerTitle).not.toContain('white-space:nowrap')
    expect(rule(/\.detail-drawer>header\{[^}]*\}/)).toContain('flex:0 0 auto')
  })
  it('appends 字体库 as a read-only font tab without borrowing the shot-card upload and meta contract', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    expect(wrapper.findAll('[role="tab"]').map(tab => tab.text().replace(/\d+$/, ''))).toEqual([
      '视频库',
      '脚本库',
      '镜头库',
      '直播切片库',
      '图片库',
      '字体库',
    ])
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('字体库'))!.trigger('click')
    expect(wrapper.find('[data-testid="font-grid"]').exists()).toBe(true)
    expect(wrapper.find('.asset-grid').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="asset-card"]')).toHaveLength(0)
    // 字体由原内容中心维护，本页只读：既没有上传入口，也不得复用镜头卡的 .meta-label 结构
    expect(wrapper.find('[data-testid="open-asset-upload"]').exists()).toBe(false)
    expect(wrapper.findAll('.meta-label')).toHaveLength(0)
    expect(wrapper.findAll('[data-testid="font-card"]')).toHaveLength(6)
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('镜头库'))!.trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="asset-card"]').length).toBeGreaterThan(0))
    expect(wrapper.get('[data-testid="asset-card"] .asset-card__meta .meta-label').text()).toBe('货号')
    wrapper.unmount()
  })
  it('wires the hang import entry into the material drawer of both flows', async () => {
    const { wrapper, router } = await open('/video-gen/video-generate?view=config')
    // 入口归位：三颗按钮共位于「视频描述」标题同一行右侧，顺序固定、带计数徽标
    expect(wrapper.findAll('[data-testid="asset-drawer-open"]')).toHaveLength(1)
    expect(wrapper.findAll('.vg-cfg__entry-btn').map((btn) => btn.text())).toEqual([
      '素材管理 (0)',
      '从提示词任务导入',
      '从素材库导入',
    ])
    // 入口迁移：素材动作收敛到右侧抽屉，页面默认不渲染抽屉
    expect(wrapper.find('[data-testid="material-drawer"]').exists()).toBe(false)
    await wrapper.get('[data-testid="asset-drawer-open"]').trigger('click')
    const drawer = wrapper.get('[data-testid="material-drawer"]')
    expect(drawer.findAll('[role="tab"]').map(tab => tab.text().replace(/\d+$/, ''))).toEqual([
      '人物', '场景', '物品', '视频', '音频',
    ])
    expect(drawer.find('[data-testid="local-upload-btn"]').exists()).toBe(true)
    expect(drawer.find('[data-testid="hang-import-dialog"]').exists()).toBe(false)
    // 图片类 tab 第 3 颗动作按钮：从货号导入（线上无此功能，本次新增）
    await drawer.findAll('[role="tab"]').find(tab => tab.text().includes('物品'))!.trigger('click')
    expect(drawer.findAll('[data-testid="hang-import-btn"]').length).toBe(1)
    await drawer.get('[data-testid="hang-import-btn"]').trigger('click')
    expect(wrapper.get('[data-testid="hang-import-dialog"]').attributes('aria-label')).toBe('从货号导入')
    await wrapper.get('[data-testid="hang-import-dialog"] .dlg-header button[aria-label="关闭"]').trigger('click')
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(false)

    await router.push('/video-gen/prompt-generate?view=config'); await flushPromises()
    expect(wrapper.findComponent({ name: 'PromptConfig' }).exists()).toBe(true)
    // 提示词生成页用同一套入口行：创作需求标题右侧三颗，顺序与视频生成页一致
    expect(wrapper.findAll('[data-testid="asset-drawer-open"]')).toHaveLength(1)
    expect(wrapper.findAll('.pcfg__entry-btn').map((btn) => btn.text())).toEqual([
      '素材管理 (0)',
      '从提示词任务导入',
      '从素材库导入',
    ])
    await wrapper.get('[data-testid="asset-drawer-open"]').trigger('click')
    const promptDrawer = wrapper.get('[data-testid="material-drawer"]')
    // 提示词生成只要人物/场景/物品 3 tab
    expect(promptDrawer.findAll('[role="tab"]').map(tab => tab.text().replace(/\d+$/, ''))).toEqual([
      '人物', '场景', '物品',
    ])
    await promptDrawer.get('[data-testid="hang-import-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="hang-import-dialog"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it('keeps video detail fields aligned with the latest asset prototype and labels every information source', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('视频库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    await openAssetCard(wrapper)
    const drawer = wrapper.get('[role="dialog"][aria-label="视频详情"]')
    expect(drawer.find('[data-testid="detail-preview"]').exists()).toBe(true)
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '关联内容',
      '基础信息',
      '视频库属性',
      '标签',
      '授权状态',
    ])
    const relationLabels = drawer.findAll('[data-testid="relation-field"]').map(item => item.get('[data-testid="field-label"]').text())
    expect(relationLabels).toEqual(['关联脚本', '镜头组成', '引用素材', '出镜人物', '母带'])
    const propertyLabels = drawer.findAll('[data-testid="detail-field"]').map(item => item.get('[data-testid="field-label"]').text())
    expect(propertyLabels).toEqual([
      '内容类型', '归属库', '归属文件夹', '审核状态', '格式 / 大小', '时长', '比例', '关联货号', '适用平台', '创建人',
      '视频类型', '制作方式', '时长', '分辨率 / 比例', '视频用途', '视频封面', '字幕 / 工程文件', '帧率',
      '人物来源', '配音来源', '命名编号', '台词内容（分段时间轴）', '画面关键帧（按镜头）',
      '画面文字（字幕·卖点·价格）', '生成提示词', '负向提示词', '生成参数', '提示词来源',
      '是否可商用', '素材描述', '可见保护期', '开放日期', '状态', '授权来源', '说明',
    ])
    expect(new Set(drawer.findAll('[data-testid="field-source"]').map(item => item.text()))).toEqual(new Set(['（上传填写）', '（系统识别）', '（AI识别）', '（关联引用）']))
    expect(drawer.findAll('[data-testid="detail-field"],[data-testid="relation-field"]').every(item => item.find('[data-testid="field-source"]').exists())).toBe(true)
    expect(drawer.findAll('.relation-list [data-testid="field-source"]').every(item => item.text() === '（关联引用）')).toBe(true)
    expect(drawer.text()).not.toContain('关联商品 / SPU')
    wrapper.unmount()
  })
  it('shows the complete reference detail structure and fields for a mirror asset', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await openAssetCard(wrapper)
    const drawer = wrapper.get('[role="dialog"][aria-label="镜头详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '基础信息',
      '镜头库属性',
    ])
    expect(drawer.get('[data-testid="asset-lens-attrs"]').text()).toContain('景别')
    expect(drawer.get('[data-testid="asset-lens-attrs"]').text()).toContain('画面描述')
    expect(drawer.get('details summary').text()).toBe('更多本地信息')
    expect(drawer.get('details').text()).toContain('授权状态')
    wrapper.unmount()
  })
  it('uses the shared complete detail structure for scripts and live clips', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('脚本库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    await openAssetCard(wrapper)
    let drawer = wrapper.get('[role="dialog"][aria-label="脚本详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '关联内容', '基础信息', '脚本库属性', '标签', '授权状态',
    ])
    expect(drawer.text()).toContain('脚本族')
    expect(drawer.text()).toContain('是否当前版本')
    expect(drawer.text()).toContain('结构分段')
    expect(drawer.text()).toContain('脚本正文')
    expect(drawer.text()).toContain('镜头清单')
    expect(drawer.text()).toContain('产出视频')

    await drawer.get('button[aria-label="关闭详情"]').trigger('click')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('直播切片库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    await openAssetCard(wrapper)
    drawer = wrapper.get('[role="dialog"][aria-label="直播切片详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '关联内容', '基础信息', '直播切片库属性', '标签', '授权状态',
    ])
    expect(drawer.text()).toContain('母带时间码')
    expect(drawer.text()).toContain('关联段落号')
    expect(drawer.text()).toContain('口播文案（说话人·分段时间轴）')
    expect(drawer.text()).toContain('转写脚本')
    wrapper.unmount()
  })
  it('shows AIGC provenance and complete image fields for image details', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('图片库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    await openAssetCard(wrapper)
    const drawer = wrapper.get('[role="dialog"][aria-label="图片详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '生成来源', '关联内容', '基础信息', '图片库属性', '标签', '授权状态',
    ])
    expect(drawer.text()).toContain('T-88231')
    expect(drawer.text()).toContain('DreamEngine v3')
    expect(drawer.text()).toContain('负向提示词')
    expect(drawer.text()).toContain('模特来源')
    expect(drawer.text()).toContain('OCR 文本')
    expect(drawer.text()).toContain('开放日期')
    wrapper.unmount()
  })
  it('shows the generation source section only for an AIGC video', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('视频库'))!.trigger('click')
    await waitForAssetCards(wrapper)
    await openAssetCard(wrapper, 3)
    const drawer = wrapper.get('[role="dialog"][aria-label="视频详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())[0]).toBe('生成来源')
    const generationField = drawer.find('[data-testid="generation-field"]')
    expect(generationField.get('[data-testid="field-label"]').text()).toBe('生成任务')
    expect(generationField.get('[data-testid="field-source"]').text()).toBe('（系统识别）')
    expect(generationField.text()).toContain('T-88510')
    expect(generationField.text()).toContain('MotionCraft v2')
    const details = drawer.findAll('[data-testid="detail-field"]')
    const detailValue = (label: string) => details.find(item => item.get('[data-testid="field-label"]').text() === label)!.get('dd').text()
    expect(detailValue('格式 / 大小')).toBe('AVI · 32 MB')
    expect(detailValue('时长')).toBe('00:15')
    expect(detailValue('比例')).toBe('1:1')
    expect(drawer.text()).toContain('M-1001 · 连帽卫衣男款-正面白底视图')
    expect(drawer.text()).not.toContain('V-3001 · 冲锋衣开箱-母带-3min')
    wrapper.unmount()
  })
  it('creates a storyboard task, completes the demo and restores the task in its list', async () => {
    const { wrapper, router } = await open()
    await wrapper.get('[data-testid="capability-storyboard"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.path).toBe('/video-gen/storyboard')
    await wrapper.get('[data-testid="new-task"]').trigger('click')
    await wrapper.get('input[aria-label="任务名称"]').setValue('运动鞋镜头')
    await wrapper.get('form').trigger('submit'); await flushPromises()
    await wrapper.get('[data-testid="video-url-input"]').setValue('https://example.com/shoe.mp4')
    await wrapper.get('form').trigger('submit'); await flushPromises()
    expect(listVideoTasks()[0]?.status).toBe('processing')
    const complete = wrapper.findAll('button').find(button => button.text() === '查看演示结果')!
    await complete.trigger('click'); await flushPromises()
    expect(listVideoTasks()[0]?.status).toBe('completed')
    expect(wrapper.text()).toContain('原型演示')
    await router.push('/video-gen/storyboard'); await flushPromises()
    expect(wrapper.get('[data-testid="task-card"]').text()).toContain('运动鞋镜头')
    wrapper.unmount()
  })
  it('handles stale task links and opens the production-aligned video creator', async () => {
    const { wrapper, router } = await open('/video-gen/prompt-generate?view=result&id=deleted')
    expect(wrapper.text()).toContain('任务不存在或已删除')
    await router.push('/video-gen/video-generate?view=config'); await flushPromises()
    expect(wrapper.findComponent({ name: 'VideoGenerateConfig' }).exists()).toBe(true)
    expect((wrapper.get('input[aria-label="生成同步音频"]').element as HTMLInputElement).checked).toBe(true)
    wrapper.unmount()
  })
  it('creates an audio video merge task with ordered source media and a reviewable result', async () => {
    const { wrapper, router } = await open()
    const capability = wrapper.get('[data-testid="capability-audio-video-merge"]')
    expect(capability.text()).toContain('音视频合成')
    await capability.trigger('click'); await flushPromises()
    expect(router.currentRoute.value.path).toBe('/video-gen/audio-video-merge')
    await wrapper.get('[data-testid="new-task"]').trigger('click'); await flushPromises()
    expect(wrapper.findComponent({ name: 'AudioVideoMergeConfig' }).exists()).toBe(true)
    expect(wrapper.get('form.merge-config footer').findAll('button').map(button => button.text())).toEqual(['开始合成'])
    expect(wrapper.text()).toContain('MP4、MOV、MKV、AVI、WEBM、M4V')
    expect(wrapper.text()).toContain('MP3、WAV、AAC、M4A、FLAC、OGG')
    expect(wrapper.text()).not.toContain('从资产库选择')
    expect(wrapper.get('[data-testid="fill-merge-mock"]').text()).toContain('填充 Mock 数据')
    expect((wrapper.get('input[aria-label="最大倍速"]').element as HTMLInputElement).value).toBe('1.25')
    expect(wrapper.get('[role="radiogroup"][aria-label="时长调整对象"] [aria-pressed="true"]').text()).toBe('调整音频')

    await wrapper.get('form.merge-config').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('请至少添加 1 个视频素材')
    await wrapper.get('[data-testid="fill-merge-mock"]').trigger('click')
    expect((wrapper.get('input[aria-label="任务名称"]').element as HTMLInputElement).value).toBe('音视频合成演示')
    expect(wrapper.get('[data-testid="merge-video-list"]').findAll('li')).toHaveLength(3)
    expect(wrapper.get('[data-testid="merge-audio-list"]').findAll('li')).toHaveLength(1)
    expect(wrapper.get('[data-testid="merge-video-list"]').text()).toContain('城市运动开场.mp4')
    expect(wrapper.get('[data-testid="merge-audio-list"]').text()).toContain('活力旁白.mp3')
    await wrapper.get('input[aria-label="最大倍速"]').setValue('3.05')
    await wrapper.get('form.merge-config').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('最大倍速需在 1.00～3.00 之间')
    await wrapper.get('input[aria-label="最大倍速"]').setValue('1.25')

    await wrapper.get('form.merge-config').trigger('submit'); await flushPromises()
    expect(listVideoTasks()[0]).toMatchObject({ operator: 'audio-video-merge', status: 'processing' })
    await wrapper.findAll('button').find(button => button.text() === '查看演示结果')!.trigger('click'); await flushPromises()
    expect(wrapper.findComponent({ name: 'AudioVideoMergeResult' }).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('返回任务列表')
    expect(wrapper.get('[data-testid="merge-result-parameters"]').attributes('open')).toBeUndefined()
    expect(wrapper.get('[data-testid="merge-result-parameters"] summary').text()).toContain('生成参数')
    expect(wrapper.text()).toContain('城市运动开场.mp4')
    expect(wrapper.text()).toContain('活力旁白.mp3')
    wrapper.unmount()
  })
  it('copies a prompt result into a numbered new editable task', async () => {
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([
      { id: 'prompt-1', operator: 'prompt-generate', name: '羽绒服 Prompt', status: 'completed', createdAt: '2026-10-26T00:00:00Z', input: { requirements: '雪景展示', references: [{ id: 'ref-1', name: 'coat.png', kind: 'image', uri: 'blob:coat' }], parameters: { normalizedPrompt: '雪景展示羽绒服' }, generatedPrompt: '使用 @coat 展示羽绒服' } },
    ]))
    const { wrapper, router } = await open('/video-gen/prompt-generate?view=result&id=prompt-1')
    await wrapper.get('[data-testid="recreate-prompt-btn"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query.view).toBe('config')
    expect(router.currentRoute.value.query.copyFrom).toBe('prompt-1')
    expect(wrapper.get('input[aria-label="任务名称"]').element).toMatchObject({ value: '羽绒服 Prompt（2）' })
    expect(wrapper.findComponent({ name: 'PromptConfig' }).props('initialData').references).toHaveLength(1)
    wrapper.unmount()
  })
  it('uses the shared breadcrumb to leave completed element replacement results', async () => {
    const input = getDemoElementReplacementInput()
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([
      { id: 'element-complete', operator: 'element-replace', name: '城市模特替换', status: 'completed', createdAt: '2026-10-26T00:00:00Z', input },
      { id: 'story-complete', operator: 'storyboard', name: '原有分镜页面', status: 'completed', createdAt: '2026-10-26T00:00:00Z', input: { videoUrl: 'https://example.com/video.mp4', segments: [] } },
    ]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=element-complete')
    expect(wrapper.get('.video-breadcrumb').text()).toContain('城市模特替换')
    expect(wrapper.get('.video-breadcrumb .video-status').text()).toBe('已完成')
    expect(wrapper.get('.video-breadcrumb').text()).not.toContain('能力广场')
    expect(wrapper.find('[data-testid="element-result-header"]').exists()).toBe(false)
    const elementCrumb = wrapper.findAll('.video-breadcrumb button').find(button => button.text() === '元素替换')!
    await elementCrumb.trigger('click'); await flushPromises()
    expect(router.currentRoute.value.path).toBe('/video-gen/element-replace')
    expect(router.currentRoute.value.query.view).toBeUndefined()
    expect(wrapper.find('[data-testid="element-result-header"]').exists()).toBe(false)
    await router.push('/video-gen/storyboard?view=result&id=story-complete'); await flushPromises()
    expect(wrapper.find('[data-testid="element-result-header"]').exists()).toBe(false)
    expect(wrapper.get('.video-breadcrumb').text()).toContain('原有分镜页面')
    wrapper.unmount()
  })
  it('creates a local element replacement prototype and completes it after three seconds', async () => {
    vi.useFakeTimers()
    const errors = vi.spyOn(ElMessage, 'error').mockReturnValue({ close: vi.fn() })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { wrapper, router } = await open()
    await wrapper.get('[data-testid="capability-element-replace"]').trigger('click'); await flushPromises()
    await wrapper.get('[data-testid="new-task"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query.view).toBe('config')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(listVideoTasks()).toHaveLength(0)
    await wrapper.get('input[aria-label="任务名称"]').setValue('模特替换')
    const config = wrapper.findComponent({ name: 'ElementReplacementConfig' })
    config.vm.$emit('submit', getDemoElementReplacementInput(), '模特替换'); await flushPromises()
    expect(errors.mock.calls).toEqual([])
    expect(listVideoTasks()[0]?.operator).toBe('element-replace')
    expect(listVideoTasks()[0]?.name).toBe('模特替换')
    expect(listVideoTasks()[0]?.remoteJob).toBeUndefined()
    expect(listVideoTasks()[0]?.input.prototypeDemo).toBe(true)
    expect(wrapper.text()).toContain('视频生成中')
    expect(wrapper.text()).not.toContain('查看演示结果')
    expect(wrapper.text()).not.toContain('重新查询')
    expect(fetchMock).not.toHaveBeenCalled()
    // 队列按真实 startedAt + 3000ms 结算，提交瞬间到首个定时 tick 之间仍有微小时差。
    await vi.advanceTimersByTimeAsync(3100); await flushPromises()
    const task = listVideoTasks()[0]!
    expect(task.status).toBe('completed')
    expect(task.input.resultUsesOriginal).toBe(true)
    expect(task.input.resultVideo.url).toBe(task.input.sourceVideo.url)
    expect(task.input.prototypeDemo).toBe(true)
    const elementCrumb = wrapper.findAll('.video-breadcrumb button').find(button => button.text() === '元素替换')!
    await elementCrumb.trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ from: 'capability-square', mode: 'single' })
    await wrapper.get('button[aria-label="复制模特替换"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query.view).toBe('config')
    expect(router.currentRoute.value.query.copyFrom).toBe(task.id)
    expect(wrapper.findComponent({ name: 'ElementReplacementConfig' }).props('initialData').groups).toHaveLength(2)
    wrapper.unmount()
    vi.useRealTimers()
  })
  it('re-edits a finished element replacement as a new version and keeps the original', async () => {
    vi.useFakeTimers()
    const demo = getDemoElementReplacementInput()
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'v1', operator: 'element-replace', name: '模特替换', status: 'completed', createdAt: '2026-10-21T10:00:00.000Z', startedAt: '2026-10-21T10:00:00.000Z', input: { ...demo, prototypeDemo: true, resultUsesOriginal: true } }]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=v1')
    expect(wrapper.get('[data-testid="replacement-version-count"]').text()).toBe('1/1')
    expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V1')
    expect(wrapper.get('.video-breadcrumb strong').text()).toBe('模特替换 V1')
    await wrapper.get('[data-testid="replacement-result-retry"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'config', retryFrom: 'v1' })
    expect(router.currentRoute.value.query.copyFrom).toBeUndefined()
    expect(wrapper.find('[data-testid="retry-version-tag"]').exists()).toBe(false)
    expect(wrapper.get('.video-breadcrumb strong').text()).toBe('模特替换 V2')
    expect(wrapper.findComponent({ name: 'ElementReplacementConfig' }).props('initialData').groups).toHaveLength(2)
    expect((wrapper.get('input[aria-label="任务名称"]').element as HTMLInputElement).value).toBe('模特替换')
    expect(wrapper.find('[data-testid="retry-banner"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="generate-replacement"]').text()).toBe('生成新版本')
    wrapper.findComponent({ name: 'ElementReplacementConfig' }).vm.$emit('submit', { ...demo, preservePrompt: '调整后的保持要求' }, '模特替换'); await flushPromises()
    const stored = listVideoTasks()
    const created = stored.find(item => item.version === 2)!
    expect(created).toMatchObject({ name: '模特替换', versionGroup: 'v1' })
    expect(['queued', 'processing']).toContain(created.status)
    expect(created.input.preservePrompt).toBe('调整后的保持要求')
    expect(stored).toHaveLength(2)
    const original = stored.find(item => item.id === 'v1')!
    expect(original).toMatchObject({ status: 'completed' })
    expect(original.versionGroup).toBeUndefined()
    expect(original.version).toBeUndefined()
    expect(original.input.preservePrompt).toBe(demo.preservePrompt)
    await vi.advanceTimersByTimeAsync(3100); await flushPromises()
    expect(wrapper.get('[data-testid="replacement-version-count"]').text()).toBe('1/2')
    expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V2')
    await wrapper.get('[data-version="V1"] .replacement-version__main').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'result', id: 'v1' })
    expect(router.currentRoute.value.query.retryFrom).toBeUndefined()
    expect(wrapper.get('[data-testid="replacement-version-count"]').text()).toBe('2/2')
    expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V1')
    await router.push('/video-gen/element-replace'); await flushPromises()
    expect(wrapper.findAll('[data-testid="task-version-count"]').map(node => node.text())).toEqual(['2 个版本'])
    expect(wrapper.findAll('[data-testid="element-replace-card-name"] strong').map(node => node.text())).toEqual(['模特替换 V2'])
    vi.useRealTimers()
  })
  it('opens the remaining version after deleting the currently previewed retry version', async () => {
    const demo = getDemoElementReplacementInput()
    const v1: VideoTask = { id: 'v1', operator: 'element-replace', name: '模特替换', status: 'completed', createdAt: '2026-10-21T10:00:00Z', input: { ...demo, prototypeDemo: true, resultUsesOriginal: true } }
    const v2: VideoTask = { ...v1, id: 'v2', versionGroup: 'v1', version: 2 }
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([v1, v2]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=v2')
    await wrapper.get('[data-version="V2"] [data-testid="replacement-version-more"]').trigger('click')
    await wrapper.get('[data-version="V2"] [data-testid="replacement-version-menu"] .danger').trigger('click')
    await wrapper.get('[data-version="V2"] [data-testid="replacement-version-confirm-delete"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'result', id: 'v1' })
    expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V1')
    expect(wrapper.get('[data-testid="replacement-version-count"]').text()).toBe('1/1')
    expect(listVideoTasks().map(item => item.id)).toEqual(['v1'])
    wrapper.unmount()
  })
  it('automatically opens a queued retry version after the earlier queue task completes', async () => {
    vi.useFakeTimers()
    const demo = getDemoElementReplacementInput()
    const now = new Date().toISOString()
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([
      { id: 'busy', operator: 'element-replace', name: '先行任务', status: 'processing', createdAt: now, startedAt: now, input: { ...demo, prototypeDemo: true }, prototypeQueue: { order: 1, queuedAt: now, durationMs: 10000 } },
      { id: 'v1', operator: 'element-replace', name: '模特替换', status: 'completed', createdAt: now, startedAt: now, input: { ...demo, prototypeDemo: true, resultUsesOriginal: true } },
    ]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=v1')
    await wrapper.get('[data-testid="replacement-result-retry"]').trigger('click'); await flushPromises()
    wrapper.findComponent({ name: 'ElementReplacementConfig' }).vm.$emit('submit', { ...demo }, '模特替换'); await flushPromises()
    const created = listVideoTasks().find(item => item.version === 2)!
    expect(created.status).toBe('queued')
    expect(router.currentRoute.value.query).toMatchObject({ view: 'processing', id: created.id })
    advancePrototypeVideoQueue(Date.now() + 13000); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'result', id: created.id })
    expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V2')
    wrapper.unmount()
  })
  it('does not pull a retry result open after the user returns to the task list', async () => {
    vi.useFakeTimers()
    const demo = getDemoElementReplacementInput()
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'v1', operator: 'element-replace', name: '模特替换', status: 'completed', createdAt: '2026-10-21T10:00:00Z', input: { ...demo, prototypeDemo: true, resultUsesOriginal: true } }]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=v1')
    await wrapper.get('[data-testid="replacement-result-retry"]').trigger('click'); await flushPromises()
    wrapper.findComponent({ name: 'ElementReplacementConfig' }).vm.$emit('submit', { ...demo }, '模特替换'); await flushPromises()
    const created = listVideoTasks().find(item => item.version === 2)!
    await router.push('/video-gen/element-replace'); await flushPromises()
    advancePrototypeVideoQueue(Date.now() + 3000); await flushPromises()
    expect(router.currentRoute.value.query.view).toBeUndefined()
    expect(router.currentRoute.value.query.id).toBeUndefined()
    expect(listVideoTasks().find(item => item.id === created.id)?.status).toBe('completed')
    wrapper.unmount()
  })
  it('shows the failure state when a retry version fails instead of opening a result', async () => {
    vi.useFakeTimers()
    const demo = getDemoElementReplacementInput()
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'v1', operator: 'element-replace', name: '模特替换', status: 'completed', createdAt: '2026-10-21T10:00:00Z', input: { ...demo, prototypeDemo: true, resultUsesOriginal: true } }]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=v1')
    await wrapper.get('[data-testid="replacement-result-retry"]').trigger('click'); await flushPromises()
    wrapper.findComponent({ name: 'ElementReplacementConfig' }).vm.$emit('submit', { ...demo }, '模特替换'); await flushPromises()
    const created = listVideoTasks().find(item => item.version === 2)!
    const failed = { ...created, status: 'failed', remoteJob: { id: 'request-failed', status: 'failed', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), error: { code: 'Generation.Failed', message: '视频服务返回失败原因' } } }
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([failed, ...listVideoTasks().filter(item => item.id !== created.id)]))
    window.dispatchEvent(new Event('tianma:video-tasks-changed')); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'status', id: created.id })
    expect(wrapper.text()).toContain('视频服务返回失败原因')
    wrapper.unmount()
  })
  it('offers edit retry on a failed element replacement without inventing a result', async () => {
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'failed-real', operator: 'element-replace', name: '真实失败任务', status: 'failed', createdAt: '2026-10-26T00:00:00Z', input: { ...getDemoElementReplacementInput(), prototypeDemo: false }, remoteJob: { id: 'request-failed-real', status: 'failed', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z', error: { code: 'Content.Invalid', message: '参考素材不可读取' } } }]))
    const { wrapper, router } = await open('/video-gen/element-replace?view=result&id=failed-real')
    expect(wrapper.findComponent({ name: 'ElementReplacementResult' }).exists()).toBe(false)
    const retry = wrapper.get('[data-testid="replacement-retry"]')
    expect(retry.text()).toContain('编辑重试')
    await retry.trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query).toMatchObject({ view: 'config', retryFrom: 'failed-real' })
    expect(wrapper.findComponent({ name: 'ElementReplacementConfig' }).props('retryErrorCode')).toBe('Content.Invalid')
    expect((wrapper.get('input[aria-label="任务名称"]').element as HTMLInputElement).value).toBe('真实失败任务')
    wrapper.unmount()
  })
  it('keeps a historical provider failure without inventing a result', async () => {
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'failed-real', operator: 'element-replace', name: '真实失败任务', status: 'failed', createdAt: '2026-10-26T00:00:00Z', input: { ...getDemoElementReplacementInput(), prototypeDemo: false }, remoteJob: { id: 'request-failed-real', status: 'failed', providerTaskId: 'task-failed-real', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z', error: { code: 'Content.Invalid', message: '参考素材不可读取' } } }]))
    const { wrapper } = await open('/video-gen/element-replace?view=result&id=failed-real')
    expect(wrapper.text()).toContain('失败')
    expect(wrapper.text()).toContain('参考素材不可读取')
    expect(wrapper.find('video[aria-label="替换结果播放器"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'ElementReplacementResult' }).exists()).toBe(false)
    expect(wrapper.text()).not.toContain('查看演示结果')
    wrapper.unmount()
  })
})
