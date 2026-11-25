import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { initialFontAssets } from '@/mock/content-assets'

// Mock useFontLibrary composable：测试环境下用 initialFontAssets 作为静态数据源，避免真实 fetch/IndexedDB。
// mock 模块级只创建一次实例（稳定 spy + 共享 fonts ref），并额外导出 __fontLibraryTestApi 供用例 seeding / 重置 / 断言调用。
vi.mock('@/composables/useFontLibrary', async () => {
  const { ref } = await import('vue')
  const { initialFontAssets: mockData } = await import('@/mock/content-assets')
  const seed = () => mockData.map((f: any) => ({ ...f }))
  const fontsRef = ref(seed())
  const loadingRef = ref(false)
  const errorRef = ref('')
  const deleteUploadedFontMock = vi.fn(async (id: string) => {
    fontsRef.value = fontsRef.value.filter((f: any) => f.id !== id)
  })
  const api = {
    fonts: fontsRef,
    loading: loadingRef,
    error: errorRef,
    loadManifest: vi.fn(async () => {}),
    loadFont: vi.fn(async (font: any) => font.name),
    extractFontMeta: vi.fn(async () => ({ family: 'Test', weight: 'Regular', style: 'Normal', derived: false })),
    downloadFont: vi.fn(async () => {}),
    saveUploadedFont: vi.fn(async () => fontsRef.value[0]!),
    deleteUploadedFont: deleteUploadedFontMock,
    getVariants: vi.fn(() => []),
    // AssetLibrary 从同一模块取 variantPath 定位主文件路径，mock 必须一并补齐该导出
    variantPath: (variant: any) => variant?.relativePath ?? variant?.fileName ?? '',
    topCategories: ['中文字体', '英文字体'],
    subCategories: (top: string) => top === '中文字体' ? ['黑体 / 创意体', '宋体 / 楷体 / 行书 / 手写体'] : [],
  }
  return { useFontLibrary: () => api, variantPath: api.variantPath, __fontLibraryTestApi: { fonts: fontsRef, deleteUploadedFont: deleteUploadedFontMock, reset: () => { fontsRef.value = seed() } } }
})

import AssetLibrary from '../AssetLibrary.vue'
import FontUploadDialog from '../FontUploadDialog.vue'

/** 取回 mock 实例的测试接口（真实模块无此导出，仅供测试 seeding/断言）。 */
async function fontLibraryTestApi() {
  const mod = await import('@/composables/useFontLibrary') as unknown as {
    __fontLibraryTestApi: { fonts: { value: any[] }; deleteUploadedFont: ReturnType<typeof vi.fn>; reset: () => void }
  }
  return mod.__fontLibraryTestApi
}

/**
 * 契约范围：资产库「字体库」页签的只读展示分支。
 * 隐藏不变量：字体由原内容中心维护，本页走独立的筛选/卡片/详情/下载路径，
 * 因此不得复用视频类上传入口（open-asset-upload）与镜头卡的 .meta-label 结构，否则会击穿 VideoGenerationView.spec.ts 的既有断言。
 */
const wrappers: VueWrapper[] = []

function makeRouter() {
  return createRouter({ history: createMemoryHistory(), routes: [{ path: '/video-gen/:capability', component: AssetLibrary }] })
}

function mountLibrary() {
  const router = makeRouter()
  const wrapper = mount(AssetLibrary, { global: { plugins: [router] } })
  wrappers.push(wrapper)
  return wrapper
}

type LibraryWrapper = ReturnType<typeof mountLibrary>

/** 向弹窗的文件夹输入框注入一批带包内层级的字体文件（jsdom 不实现 webkitRelativePath，需手动定义）。 */
async function pickFontFolder(wrapper: LibraryWrapper, paths: string[]) {
  const input = wrapper.get('[data-testid="font-upload-folder"]')
  const files = paths.map((path) => {
    const file = new File(['font-bytes'], path.split('/').pop()!, { type: 'font/ttf' })
    Object.defineProperty(file, 'webkitRelativePath', { configurable: true, value: path })
    return file
  })
  Object.defineProperty(input.element, 'files', { configurable: true, value: files })
  await input.trigger('change')
  await flushPromises()
}

async function mountFontTab() {
  const wrapper = mountLibrary()
  await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('字体库'))!.trigger('click')
  return wrapper
}

const fontCards = (wrapper: LibraryWrapper) => wrapper.findAll('[data-testid="font-card"]')
type CardWrapper = ReturnType<typeof fontCards>[number]
const cardName = (card: CardWrapper) => card.get('.font-card-title strong').text()
const findCard = (wrapper: LibraryWrapper, name: string) => fontCards(wrapper).find((card) => cardName(card) === name)

/**
 * 级联选择器交互助手：仅服务工具栏网格筛选（font-category-cascader）。
 * cascaderOpen 幂等——仅在面板未展开时点 trigger，避免 toggle 把已展开面板误关。
 */
async function cascaderOpen(wrapper: LibraryWrapper, testId: string) {
  if (!wrapper.find(`[data-testid="${testId}-panel"]`).exists()) {
    await wrapper.get(`[data-testid="${testId}-trigger"]`).trigger('click')
    await wrapper.vm.$nextTick()
  }
}
async function cascaderPick(wrapper: LibraryWrapper, testId: string, top: string, sub?: string) {
  await cascaderOpen(wrapper, testId)
  const topBtn = wrapper.findAll(`[data-testid="${testId}-top"]`).find((b) => b.text().includes(top))!
  await topBtn.trigger('click')
  await wrapper.vm.$nextTick()
  if (sub) {
    const subBtn = wrapper.findAll(`[data-testid="${testId}-sub"]`).find((b) => b.text().includes(sub))!
    await subBtn.trigger('click')
    await wrapper.vm.$nextTick()
  }
}
async function cascaderReset(wrapper: LibraryWrapper, testId: string) {
  await cascaderOpen(wrapper, testId)
  await wrapper.get(`[data-testid="${testId}-all"]`).trigger('click')
  await wrapper.vm.$nextTick()
}

beforeEach(async () => { localStorage.clear(); await (await fontLibraryTestApi()).reset() })
afterEach(() => wrappers.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('资产库字体库页签', () => {
  it('adds 字体库 as a sixth asset tab and switches to a dedicated font grid', async () => {
    const wrapper = mountLibrary()
    expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text().replace(/\d+$/, ''))).toEqual([
      '视频库',
      '脚本库',
      '镜头库',
      '直播切片库',
      '图片库',
      '字体库',
    ])
    expect(wrapper.find('[data-testid="asset-grid"]').exists()).toBe(true)

    await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('字体库'))!.trigger('click')
    expect(wrapper.get('[role="tab"][aria-selected="true"]').text()).toContain('字体库')
    expect(wrapper.find('[data-testid="font-grid"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="asset-grid"]').exists()).toBe(false)
    expect(fontCards(wrapper).length).toBeGreaterThan(0)
  })

  it('renders one card per seeded font with preview, category, size and authorization chip', async () => {
    const wrapper = await mountFontTab()
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length)
    expect(initialFontAssets).toHaveLength(6)
    expect(fontCards(wrapper).map(cardName)).toEqual(initialFontAssets.map((font) => font.name))
    expect(wrapper.get('.result-bar').text()).toBe(`共 ${initialFontAssets.length} 项 · 字体库`)

    const first = fontCards(wrapper)[0]!
    expect(first.get('.font-sample').text()).toBe('思源黑体 CN')
    expect(first.get('.font-card-meta').text()).toContain('黑体 / 创意体')
    expect(first.get('.font-size').text()).toBe('12.8 MB')
    expect(first.get('.chip').text()).toBe('永久授权')
    expect(first.get('.font-sample').attributes('style')).toContain('font-family')
  })

  it('filters the grid by font sub-category via the cascader', async () => {
    const wrapper = await mountFontTab()
    // 选第一类（黑体 / 创意体）：命中思源黑体＋站酷庆科黄油体＋方正兰亭黑
    await cascaderPick(wrapper, 'font-category-cascader', '中文字体', '黑体 / 创意体')
    expect(fontCards(wrapper).map(cardName)).toEqual(['思源黑体 CN', '站酷庆科黄油体', '方正兰亭黑'])
    expect(fontCards(wrapper).every((card) => card.get('.font-category').text() === '黑体 / 创意体')).toBe(true)
    expect(wrapper.get('.result-bar').text()).toBe('共 3 项 · 字体库')

    // 选第二类（宋体 / 楷体 / 行书 / 手写体）：命中霞鹜文楷＋Adobe 宋体
    await cascaderPick(wrapper, 'font-category-cascader', '中文字体', '宋体 / 楷体 / 行书 / 手写体')
    expect(fontCards(wrapper).map(cardName)).toEqual(['霞鹜文楷', 'Adobe 宋体'])
    expect(wrapper.get('.result-bar').text()).toBe('共 2 项 · 字体库')

    await cascaderReset(wrapper, 'font-category-cascader')
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length)
  })

  it('searches by font name and falls back to the package file name', async () => {
    const wrapper = await mountFontTab()
    await wrapper.get('input[aria-label="搜索字体名称"]').setValue('思源')
    expect(fontCards(wrapper).map(cardName)).toEqual(['思源黑体 CN'])

    // 关键词命中字体包文件名，避免用户只能记中文名才能找到素材
    await wrapper.get('input[aria-label="搜索字体名称"]').setValue('LXGWWenKai')
    expect(fontCards(wrapper).map(cardName)).toEqual(['霞鹜文楷'])

    await wrapper.get('input[aria-label="搜索字体名称"]').setValue('不存在的字体')
    expect(fontCards(wrapper)).toHaveLength(0)
    expect(wrapper.get('.asset-empty').text()).toBe('未找到符合条件的字体')

    await wrapper.get('input[aria-label="搜索字体名称"]').setValue('')
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length)
  })

  it('keeps category filter and keyword combined, and resets both when switching tabs', async () => {
    const wrapper = await mountFontTab()
    await cascaderPick(wrapper, 'font-category-cascader', '中文字体', '黑体 / 创意体')
    await wrapper.get('input[aria-label="搜索字体名称"]').setValue('方正')
    expect(fontCards(wrapper).map(cardName)).toEqual(['方正兰亭黑'])

    // 回到镜头库再切回来：字体筛选条件不得残留成"空列表"
    await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('镜头库'))!.trigger('click')
    await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('字体库'))!.trigger('click')
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length)
  })

  it('download is only available in the drawer; expired fonts stay disabled there', async () => {
    const wrapper = await mountFontTab()
    // 卡片上不再有下载按钮
    const expired = findCard(wrapper, '方正兰亭黑')!
    expect(expired.get('.chip').text()).toBe('授权已过期')
    expect(expired.find('.btn-download').exists()).toBe(false)

    const alive = findCard(wrapper, '思源黑体 CN')!
    expect(alive.find('.btn-download').exists()).toBe(false)

    // 通过 drawer 下载有效字体
    await alive.trigger('click')
    const aliveDrawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect((aliveDrawer.get('.btn-download').element as HTMLButtonElement).disabled).toBe(false)
    await aliveDrawer.get('.btn-download').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('SourceHanSansCN')
    expect(wrapper.get('[role="status"]').text()).toContain('开始下载')
    await aliveDrawer.get('button[aria-label="关闭详情"]').trigger('click')

    // 过期字体从详情抽屉进入时下载按钮仍然禁用
    await expired.trigger('click')
    const drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect((drawer.get('.btn-download').element as HTMLButtonElement).disabled).toBe(true)
  })

  it('opens the font detail drawer with the full authorization field set', async () => {
    const wrapper = await mountFontTab()
    expect(wrapper.find('[role="dialog"][aria-label="字体详情"]').exists()).toBe(false)

    await findCard(wrapper, '霞鹜文楷')!.trigger('click')
    const drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect(drawer.attributes('aria-modal')).toBe('true')
    expect(drawer.get('h2').text()).toBe('霞鹜文楷')
    expect(drawer.get('header span').text()).toBe('font-003')
    expect(drawer.get('[data-testid="font-detail-group-basic"]').text()).toBe('基础信息')
    const entries = drawer.findAll('.detail-kv > div')
    expect(entries.map((entry) => entry.get('dt').text())).toEqual([
      '字体名称',
      '分类',
      '文件大小',
    ])
    expect(entries.map((entry) => entry.get('dd').text())).toEqual([
      '霞鹜文楷',
      '宋体 / 楷体 / 行书 / 手写体',
      '8.5 MB',
    ])
    // 授权期限已移至 font-extra-meta
    const extraEntries = drawer.findAll('[data-testid="font-extra-meta"] > div')
    expect(extraEntries.map((e) => e.get('dt').text())).toEqual([
      '是否可商用',
      '授权时长',
      '授权期限',
    ])
    expect(extraEntries[2]!.get('dd').text()).toBe('2025-01-01 ~ 2027-12-31')

    await drawer.get('button[aria-label="关闭详情"]').trigger('click')
    expect(wrapper.find('[role="dialog"][aria-label="字体详情"]').exists()).toBe(false)
  })

  it('shows a dash instead of an empty range for fonts without an authorization period', async () => {
    const wrapper = await mountFontTab()
    await findCard(wrapper, 'Helvetica Neue')!.trigger('click')
    const drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    const extraEntries = drawer.findAll('[data-testid="font-extra-meta"] > div')
    expect(extraEntries.find((e) => e.get('dt').text() === '授权期限')!.get('dd').text()).toBe('—')
    // B5：授权证明字段已从抽屉删除
    expect(extraEntries.some((e) => e.get('dt').text() === '授权证明')).toBe(false)
  })

  it('keeps the font tab free of the video upload entry and the shot-card meta contract', async () => {
    const wrapper = await mountFontTab()
    expect(wrapper.find('[data-testid="open-asset-upload"]').exists()).toBe(false)
    // 字体库有独立的上传按钮
    expect(wrapper.find('[data-testid="font-upload-btn"]').exists()).toBe(true)
    // 无清除按钮
    expect(wrapper.find('.asset-toolbar .plain-button').exists()).toBe(false)
    expect(wrapper.find('[data-testid="asset-card"]').exists()).toBe(false)
    expect(wrapper.findAll('.meta-label')).toHaveLength(0)
    expect(wrapper.find('select[aria-label="授权状态"]').exists()).toBe(false)
    // 切回镜头库时上传入口必须回来，字体库分支不能把工具栏整体吞掉
    await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('镜头库'))!.trigger('click')
    expect(wrapper.find('[data-testid="open-asset-upload"]').exists()).toBe(true)
  })

  it('shows the delete entry only for uploaded fonts and removes the font after confirmation', async () => {
    const api = await fontLibraryTestApi()
    api.fonts.value = [...api.fonts.value, {
      id: 'FONT-UPLOAD-1700000000000',
      name: '我的上传字体',
      fontFile: 'my-font.ttf',
      category: '黑体 / 创意体',
      categoryTop: '中文字体',
      categorySub: '黑体 / 创意体',
      size: '2.1 MB',
      authorizationStatus: '永久授权',
      commercialUse: '是',
      authorizationDoc: '未关联',
      variants: [
        { format: 'ttf', fileName: 'my-font.ttf', relativePath: 'my-upload-font/my-font.ttf', url: '' },
        { format: 'woff2', fileName: 'my-font.woff2', relativePath: 'my-upload-font/web/my-font.woff2', url: '' },
      ],
      fontPackage: 'my-upload-font',
      folder: 'my-upload-font',
      authType: '永久授权',
      visibilityDuration: '永久可见',
      description: '用户上传的黑体整包',
    }]
    const wrapper = await mountFontTab()

    // 固定排序：用户上传字体排在全部预置 manifest 字体之后（网格末位）
    const cards = fontCards(wrapper)
    expect(cards).toHaveLength(initialFontAssets.length + 1)
    expect(cardName(cards[cards.length - 1]!)).toBe('我的上传字体')

    // 预置字体抽屉：只有下载，没有删除入口
    await findCard(wrapper, '思源黑体 CN')!.trigger('click')
    let drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect(drawer.find('[data-testid="font-delete-btn"]').exists()).toBe(false)
    expect(drawer.find('.btn-download').exists()).toBe(true)
    await drawer.get('button[aria-label="关闭详情"]').trigger('click')

    // 上传字体抽屉：删除入口在位，点击先弹二次确认
    await cards[cards.length - 1]!.trigger('click')
    drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect(drawer.find('[data-testid="font-delete-btn"]').exists()).toBe(true)
    await drawer.get('[data-testid="font-delete-btn"]').trigger('click')
    const confirm = wrapper.get('[role="alertdialog"][aria-label="删除字体确认"]')
    expect(confirm.text()).toContain('不可撤销')

    // 取消：不删数据、卡片保留、抽屉不关
    await confirm.get('.plain-button').trigger('click')
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false)
    expect(api.deleteUploadedFont).not.toHaveBeenCalled()
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length + 1)

    // 确认删除：调 deleteUploadedFont（透传原始 id），卡片移除，抽屉随之关闭并给出反馈
    await drawer.get('[data-testid="font-delete-btn"]').trigger('click')
    await wrapper.get('[data-testid="font-delete-confirm"]').trigger('click')
    await flushPromises()
    expect(api.deleteUploadedFont).toHaveBeenCalledWith('FONT-UPLOAD-1700000000000')
    expect(fontCards(wrapper).map(cardName)).toEqual(initialFontAssets.map((font) => font.name))
    expect(wrapper.find('[role="dialog"][aria-label="字体详情"]').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toContain('我的上传字体 已删除')
  })

  it('appends a submitted font to the end of the grid, matching the reload order', async () => {
    const wrapper = await mountFontTab()
    await wrapper.get('[data-testid="font-upload-btn"]').trigger('click')
    // 直接触发上传弹窗的 submit 载荷，验证父级网格合并策略：新卡追加到末尾而非前置
    wrapper.findComponent(FontUploadDialog).vm.$emit('submit', {
      id: 'FONT-UPLOAD-1700000001111',
      name: '即时上传字体',
      category: '黑体 / 创意体',
      categoryTop: '中文字体',
      categorySub: '黑体 / 创意体',
      folder: 'instant-font',
      fileName: 'instant.ttf',
      fileSize: '1.2 MB',
      commercialUse: '是',
      authType: '永久授权',
      description: '即时上传的黑体整包',
      variants: [{ format: 'ttf', fileName: 'instant.ttf', relativePath: 'instant-font/instant.ttf', size: '1.2 MB', url: '' }],
      fontPackage: 'instant-font',
    })
    await wrapper.vm.$nextTick()
    const names = fontCards(wrapper).map(cardName)
    expect(names).toEqual([...initialFontAssets.map((font) => font.name), '即时上传字体'])
    expect(wrapper.get('.result-bar').text()).toBe(`共 ${initialFontAssets.length + 1} 项 · 字体库`)

    // payload 的新字段必须落进网格数据：抽屉展示分类、单选字段与描述（B4 已删字体包行、B6 已删可见时长行）
    await findCard(wrapper, '即时上传字体')!.trigger('click')
    const drawer = wrapper.get('[role="dialog"][aria-label="字体详情"]')
    expect(drawer.findAll('.detail-kv > div').find((entry) => entry.get('dt').text() === '分类')!.get('dd').text()).toBe('黑体 / 创意体')
    expect(drawer.get('[data-testid="font-extra-meta"]').text()).toContain('可商用')
    expect(drawer.get('[data-testid="font-extra-meta"]').text()).toContain('永久授权')
    expect(drawer.get('[data-testid="font-extra-meta"]').text()).not.toContain('7天可见')
    expect(drawer.get('[data-testid="font-desc-block"]').text()).toBe('素材描述即时上传的黑体整包')
  })

  it('drives top+sub filtering through a single cascader (英文字体 has no sub column)', async () => {
    const wrapper = await mountFontTab()
    // 级联打开时默认展开首个大类（中文字体），右列即其两个子分类（捆绑标签）
    await cascaderOpen(wrapper, 'font-category-cascader')
    expect(wrapper.findAll('[data-testid="font-category-cascader-sub"]').map((o) => o.text())).toEqual(['黑体 / 创意体', '宋体 / 楷体 / 行书 / 手写体'])

    // 选英文字体大类：无子分类，点击即选中并收起面板，筛出该大类全部；工具栏不得泄回视频类授权筛选
    await cascaderPick(wrapper, 'font-category-cascader', '英文字体')
    expect(wrapper.find('[data-testid="font-category-cascader-panel"]').exists()).toBe(false)
    expect(wrapper.find('select[aria-label="授权状态"]').exists()).toBe(false)
    expect(fontCards(wrapper).map(cardName)).toEqual(['Helvetica Neue'])

    // 只选大类（中文字体）= 筛该大类全部
    await cascaderPick(wrapper, 'font-category-cascader', '中文字体')
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length - 1)

    // 全部大类 = 重置
    await cascaderReset(wrapper, 'font-category-cascader')
    expect(fontCards(wrapper)).toHaveLength(initialFontAssets.length)
  })
})

describe('字体上传弹窗（文件夹上传 + 单选字段）', () => {
  const dialogWrappers: VueWrapper[] = []

  async function mountDialog() {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/video-gen/:capability', component: AssetLibrary }] })
    const wrapper = mount(AssetLibrary, { global: { plugins: [router] } })
    dialogWrappers.push(wrapper)
    await wrapper.findAll('[role="tab"]').find((tab) => tab.text().includes('字体库'))!.trigger('click')
    await wrapper.get('[data-testid="font-upload-btn"]').trigger('click')
    return wrapper
  }

  afterEach(() => dialogWrappers.splice(0).forEach((wrapper) => wrapper.unmount()))

  it('uploads a folder instead of a zip, keeping the hierarchy in the file list', async () => {
    const wrapper = await mountDialog()
    const input = wrapper.get('[data-testid="font-upload-folder"]')
    // 取消 zip：上传入口必须是文件夹选择器
    expect((input.element as HTMLInputElement).hasAttribute('webkitdirectory')).toBe(true)
    expect((input.element as HTMLInputElement).hasAttribute('multiple')).toBe(true)
    expect(input.attributes('accept') ?? '').not.toContain('.zip')

    await pickFontFolder(wrapper, [
      'MyFont/ttf/MyFont-Regular.ttf',
      'MyFont/otf/MyFont-Regular.otf',
      'MyFont/web/MyFont-Regular.woff2',
      'MyFont/LICENSE.txt',
    ])

    // 预览区回显文件夹名与字体文件个数，非字体文件只计数不阻断
    const preview = wrapper.get('[data-testid="font-upload-preview"]').text()
    expect(preview).toContain('MyFont')
    expect(preview).toContain('3 个字体文件')
    expect(preview).toContain('已忽略 1 个非字体文件')

    // 清单 + 下方面包屑：顶层文件夹为包根，其下三个子目录
    const block = wrapper.get('[data-testid="font-package-files"]')
    expect(block.findAll('[data-testid="font-package-dir"]')).toHaveLength(3)
    expect(block.findAll('[data-testid="font-package-crumb"]')).toHaveLength(1)
    expect(block.get('[data-testid="font-package-crumb"]').text()).toBe('MyFont')

    // 主文件优先级 ttf>otf>woff>woff2：进入 ttf 子目录才能看到「主文件」标注
    await block.findAll('[data-testid="font-package-dir"]')[0]!.trigger('click')
    expect(block.get('[data-testid="font-package-primary"]').text()).toBe('主文件')
    expect(block.get('.fp-row--file').text()).toContain('TTF')
  })

  it('defaults the two radio fields to their first option and only shows the date range for 限时授权', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')

    // 两个单选字段均必填、默认选中第一项
    const checked = (testid: string) => dialog.findAll(`[data-testid="${testid}"] input[type="radio"]`).filter((item) => (item.element as HTMLInputElement).checked).map((item) => item.attributes('value'))
    expect(checked('font-upload-commercial')).toEqual(['是'])
    expect(checked('font-upload-auth-type')).toEqual(['永久授权'])
    // 本期不做标签；字体上传目录改为弹窗内的原生 select（见下条用例），不复用视频类上传的 open-directory-picker 按钮
    expect(dialog.find('[data-testid="open-tag-picker"]').exists()).toBe(false)
    expect(dialog.find('[data-testid="open-directory-picker"]').exists()).toBe(false)
    expect(dialog.find('[data-testid="font-upload-dir"]').exists()).toBe(true)

    // 永久授权不出现日期选择器
    expect(dialog.find('[data-testid="font-upload-auth-range"]').exists()).toBe(false)
    await dialog.get('[data-testid="font-upload-auth-type"] input[value="限时授权"]').setValue(true)
    expect(dialog.find('[data-testid="font-upload-auth-range"]').exists()).toBe(true)
    await dialog.get('[data-testid="font-upload-auth-type"] input[value="永久授权"]').setValue(true)
    expect(dialog.find('[data-testid="font-upload-auth-range"]').exists()).toBe(false)
  })

  it('replaces the upload category cascader with an upload-directory picker whose options derive from the categories', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    // 上传弹窗内不再有字体分类级联（工具栏筛选级联保留，见上方用例）
    expect(dialog.find('[data-testid="font-upload-category-trigger"]').exists()).toBe(false)
    // 上传目录 select：选项来自分类口径，层级用「›」分隔；英文字体无子层故不带「›」
    const options = dialog.get('[data-testid="font-upload-dir"]').findAll('option').map((o) => o.text())
    expect(options).toEqual([
      '请选择上传目录',
      '中文字体 › 黑体 / 创意体',
      '中文字体 › 宋体 / 楷体 / 行书 / 手写体',
      '英文字体',
    ])
  })

  it('blocks submission until an upload directory is chosen, then derives the category from it', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    await pickFontFolder(wrapper, ['MyFont/ttf/MyFont-Regular.ttf', 'MyFont/web/MyFont-Regular.woff2'])
    await dialog.get('[data-testid="font-upload-description"]').setValue('黑体整包，适合详情页标题')

    // 未选上传目录：拦截提交并提示，不抛 payload
    await dialog.get('[data-testid="font-upload-submit"]').trigger('click')
    await flushPromises()
    expect(dialog.get('[role="alert"]').text()).toContain('请选择上传目录')
    expect(wrapper.findComponent(FontUploadDialog).emitted('submit')).toBeUndefined()

    // 选中「中文字体 › 黑体 / 创意体」→ 分类自动派生为中文子类，提交放行
    await dialog.get('[data-testid="font-upload-dir"]').setValue('中文字体 › 黑体 / 创意体')
    await dialog.get('[data-testid="font-upload-submit"]').trigger('click')
    await flushPromises()
    const [[payload]] = wrapper.findComponent(FontUploadDialog).emitted('submit') as unknown as Array<[any]>
    expect(payload).toMatchObject({
      // 字体名称取自文件夹名（不再来自 opentype 解析的 'Test'）
      name: 'MyFont',
      // 分类从所选上传目录派生：与 FONT_SUB_CATEGORIES_MAP 口径一致，可被工具栏级联命中
      category: '黑体 / 创意体',
      categoryTop: '中文字体',
      categorySub: '黑体 / 创意体',
      uploadDir: '中文字体 › 黑体 / 创意体',
      folder: 'MyFont',
      fileName: 'MyFont-Regular.ttf',
      commercialUse: '是',
      authType: '永久授权',
      description: '黑体整包，适合详情页标题',
      fontPackage: 'MyFont',
    })
    // 包内层级随 variants 上报，供父级与整包下载保留结构
    expect(payload.variants.map((item: any) => item.relativePath)).toEqual([
      'MyFont/ttf/MyFont-Regular.ttf',
      'MyFont/web/MyFont-Regular.woff2',
    ])
    expect(payload.authorizationStart).toBeUndefined()
    expect(payload.authorizationEnd).toBeUndefined()

    // 提交后并入网格，并被工具栏级联（中文字体 › 黑体 / 创意体）正确筛出，证明派生分类与筛选口径一致
    expect(fontCards(wrapper).map(cardName)).toContain('MyFont')
    await cascaderPick(wrapper, 'font-category-cascader', '中文字体', '黑体 / 创意体')
    expect(fontCards(wrapper).map(cardName)).toContain('MyFont')
  })

  it('derives an English top category with no sub-category from the 英文字体 directory', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    await pickFontFolder(wrapper, ['Noto/Regular.ttf'])
    await dialog.get('[data-testid="font-upload-dir"]').setValue('英文字体')
    await dialog.get('[data-testid="font-upload-description"]').setValue('英文字体整包')
    await dialog.get('[data-testid="font-upload-submit"]').trigger('click')
    await flushPromises()
    const [[payload]] = wrapper.findComponent(FontUploadDialog).emitted('submit') as unknown as Array<[any]>
    // 英文字体目录无子层：category 取大类本身，categorySub 为空
    expect(payload).toMatchObject({ category: '英文字体', categoryTop: '英文字体', uploadDir: '英文字体' })
    expect(payload.categorySub).toBeUndefined()
  })

  it('takes the font name from the folder and shows it read-only (no manual input)', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    // 裁决：删除手填的字体名称输入框
    expect(dialog.find('[data-testid="font-upload-name"]').exists()).toBe(false)
    // 未选文件夹时不展示只读名称
    expect(dialog.find('[data-testid="font-upload-name-display"]').exists()).toBe(false)

    await pickFontFolder(wrapper, ['思源黑体 CN/SourceHanSansCN-Regular.ttf', '思源黑体 CN/otf/SourceHanSansCN-Bold.otf'])
    // 选中文件夹后，只读展示区自动回填文件夹名
    const display = dialog.get('[data-testid="font-upload-name-display"]')
    expect(display.text()).toContain('字体名称（来自文件夹）')
    expect(display.get('.fu-readonly-name').text()).toBe('思源黑体 CN')
    // 只读区不是输入框，用户无法手改
    expect(display.find('input').exists()).toBe(false)
  })

  it('rejects a loose font file that is not wrapped in a folder', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    // 单个散落文件（webkitRelativePath 无层级）→ 拦截提示，不入网格
    await pickFontFolder(wrapper, ['standalone.ttf'])
    expect(dialog.get('[role="alert"]').text()).toContain('请上传字体文件夹（文件夹内含字体文件）')
    expect(dialog.find('[data-testid="font-upload-name-display"]').exists()).toBe(false)
    // 提交被拦，不发 payload
    await dialog.get('[data-testid="font-upload-submit"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(FontUploadDialog).emitted('submit')).toBeUndefined()
  })

  it('groups multiple weight files in one folder into a single named entry', async () => {
    const wrapper = await mountDialog()
    const dialog = wrapper.get('[data-testid="font-upload-dialog"]')
    await pickFontFolder(wrapper, ['Noto Sans/Regular.ttf', 'Noto Sans/Bold.otf'])
    // 一个文件夹内多个字重文件归为同一预览区（一个条目）
    expect(dialog.get('[data-testid="font-upload-preview"]').text()).toContain('2 个字体文件')
    expect(dialog.get('[data-testid="font-upload-name-display"]').get('.fu-readonly-name').text()).toBe('Noto Sans')

    await dialog.get('[data-testid="font-upload-dir"]').setValue('英文字体')
    await dialog.get('[data-testid="font-upload-description"]').setValue('一个文件夹产出单个字体条目')
    await dialog.get('[data-testid="font-upload-submit"]').trigger('click')
    await flushPromises()
    const [[payload]] = wrapper.findComponent(FontUploadDialog).emitted('submit') as unknown as Array<[any]>
    // 名称与文件夹名同源，包内两个文件同属一个条目
    expect(payload.name).toBe('Noto Sans')
    expect(payload.folder).toBe('Noto Sans')
    expect(payload.variants).toHaveLength(2)
  })
})
