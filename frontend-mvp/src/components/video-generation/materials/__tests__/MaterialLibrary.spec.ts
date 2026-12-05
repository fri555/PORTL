import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import MaterialLibrary from '../MaterialLibrary.vue'

let observerCallback: IntersectionObserverCallback
const wrappers: VueWrapper[] = []

class MockIntersectionObserver {
  observe = vi.fn()
  disconnect = vi.fn()
  unobserve = vi.fn()
  takeRecords = vi.fn(() => [])
  root = null
  rootMargin = ''
  thresholds = [0]
  constructor(callback: IntersectionObserverCallback) {
    observerCallback = callback
  }
}

async function settle() {
  await vi.advanceTimersByTimeAsync(600)
  await flushPromises()
  await vi.advanceTimersByTimeAsync(600)
  await flushPromises()
}
async function render(query = '') {
  window.history.replaceState({}, '', `/video-gen/material-library${query}`)
  const wrapper = mount(MaterialLibrary, { attachTo: document.body })
  wrappers.push(wrapper)
  await settle()
  return wrapper
}
async function tab(wrapper: VueWrapper, type: 'PRODUCT' | 'MODEL' | 'SCENE' | 'BGM') {
  await wrapper.get(`[data-testid="material-tab-${type}"]`).trigger('click')
  await settle()
}
function cards(wrapper: VueWrapper) {
  return wrapper.findAll('.mat-card')
}
function docTest(id: string) {
  return document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
}
function setNativeValue(field: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input'))
}
async function triggerIntersection() {
  observerCallback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
  await settle()
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:local-material') })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('MaterialLibrary', () => {
  it.each([
    ['', 'PRODUCT'], ['?tab=model', 'MODEL'], ['?tab=scene', 'SCENE'], ['?tab=bgm', 'BGM'], ['?tab=unknown', 'PRODUCT'],
  ])('maps initial route tab %s without changing the URL', async (query, expected) => {
    const wrapper = await render(query)
    expect(wrapper.get(`[data-testid="material-tab-${expected}"]`).attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[data-testid="material-breadcrumb"]').text()).toBe('素材库')
    expect(window.location.search).toBe(query)
  })

  it('shows five skeletons then rich type-specific cards and actions', async () => {
    window.history.replaceState({}, '', '/video-gen/material-library')
    const wrapper = mount(MaterialLibrary, { attachTo: document.body })
    wrappers.push(wrapper)
    expect(wrapper.findAll('[data-testid="material-loading"] .mat-lib__skeleton')).toHaveLength(5)
    await settle()
    expect(cards(wrapper)).toHaveLength(20)
    expect(cards(wrapper)[0]!.text()).toContain('货号')
    expect(cards(wrapper)[0]!.text()).toContain('品类')
    expect(wrapper.find('[data-testid="material-upload-btn"]').exists()).toBe(false)

    await tab(wrapper, 'MODEL')
    expect(cards(wrapper)).toHaveLength(20)
    expect(cards(wrapper)[0]!.text()).toContain('真人校验')
    expect(cards(wrapper)[0]!.text()).toContain('归属店铺')
    expect(wrapper.find('[data-testid="material-store-manage"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="material-upload-btn"]').text()).toContain('上传模特')
    expect(wrapper.get('[data-testid="material-search"]').attributes('placeholder')).toBe('搜索模特名称')

    await tab(wrapper, 'SCENE')
    expect(cards(wrapper)[0]!.text()).toContain('人工上传')
    expect(cards(wrapper)[1]!.text()).toContain('1200*1600')
    expect(wrapper.find('[data-testid="material-store-manage"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="material-upload-btn"]').text()).toContain('上传模板')
    expect(window.location.search).toBe('')
  })

  it('trims all whitespace on query while clearing only input on search-clear', async () => {
    const wrapper = await render()
    const input = wrapper.get('[data-testid="material-search"]')
    await input.setValue('  E G 4 9 5 8  ')
    await wrapper.get('[data-testid="material-clear-search"]').trigger('click')
    await settle()
    expect(cards(wrapper)).toHaveLength(20)
    expect((input.element as HTMLInputElement).value).toBe('')

    await input.setValue('  E G 4 9 5 8  ')
    await input.trigger('keydown', { key: 'Enter' })
    await settle()
    expect(cards(wrapper).length).toBeGreaterThan(0)
    expect(cards(wrapper).every((card) => card.text().includes('EG4958'))).toBe(true)
    await wrapper.get('[data-testid="material-clear-search"]').trigger('click')
    expect(cards(wrapper)).toHaveLength(4)
    await wrapper.get('[data-testid="material-clear"]').trigger('click')
    await settle()
    expect(cards(wrapper)).toHaveLength(20)
  })

  it('filters authorization and shows empty copy for unmatched searches', async () => {
    const wrapper = await render()
    await wrapper.get('[data-testid="material-auth-filter"]').setValue('EXPIRED')
    await settle()
    expect(cards(wrapper).every((card) => card.text().includes('授权已过期'))).toBe(true)
    await wrapper.get('[data-testid="material-search"]').setValue('不存在的素材XYZ')
    await wrapper.get('[data-testid="material-query"]').trigger('click')
    await settle()
    expect(wrapper.get('[data-testid="material-empty"]').text()).toContain('未找到相关素材')
    await wrapper.get('[data-testid="material-clear"]').trigger('click')
    await settle()
    expect(cards(wrapper)).toHaveLength(20)
  })

  it('opens product detail and image viewer with keyboard navigation', async () => {
    const wrapper = await render()
    await cards(wrapper)[0]!.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(docTest('material-detail-drawer')).not.toBeNull()
    expect(docTest('material-detail-basic')?.textContent).toContain('基础信息')
    expect(docTest('material-detail-attr')?.textContent).toContain('关联商品')
    expect(docTest('material-detail-auth')).not.toBeNull()
    expect(docTest('material-detail-download')).not.toBeNull()
    docTest('material-detail-preview')?.click()
    await flushPromises()
    expect(docTest('material-image-viewer')).not.toBeNull()
    expect(docTest('material-viewer-counter')?.textContent).toBe('1 / 1')
    docTest('material-viewer-zoom-in')?.click()
    await flushPromises()
    expect(document.querySelector<HTMLImageElement>('.mat-viewer__image')?.style.transform).toContain('1.25')
    docTest('material-viewer-rotate-right')?.click()
    await flushPromises()
    expect(document.querySelector<HTMLImageElement>('.mat-viewer__image')?.style.transform).toContain('90deg')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(docTest('material-image-viewer')).toBeNull()
    docTest('material-detail-close')?.click()
    await flushPromises()
    expect(docTest('material-detail-drawer')).toBeNull()
  })

  it('opens model detail fields, certifies, enables and edits locally', async () => {
    const wrapper = await render('?tab=model')
    await cards(wrapper)[0]!.trigger('click')
    await flushPromises()
    expect(docTest('material-detail-tags')?.textContent).toContain('本期未开放')
    expect(docTest('material-detail-attr')?.textContent).toContain('模特类型')
    expect(docTest('material-detail-certify')).not.toBeNull()
    docTest('material-detail-enabled-switch')?.click()
    await flushPromises()
    docTest('material-detail-certify')?.click()
    await settle()
    expect(docTest('material-detail-certify')?.textContent).toContain('真人校验')
    expect(docTest('material-detail-attr')?.textContent).toContain('校验通过')
    docTest('material-detail-edit')?.click()
    await flushPromises()
    expect(docTest('material-edit-drawer')).not.toBeNull()
    expect(docTest('material-edit-auth')?.textContent).toContain('授权状态')
    expect(document.querySelector<HTMLSelectElement>('[data-testid="material-edit-auth"] select[aria-label="授权状态"]')?.disabled).toBe(true)
    const input = document.querySelector<HTMLInputElement>('[data-testid="material-edit-drawer"] input[aria-label="模特名"]')!
    setNativeValue(input, '本地更新模特')
    const expiry = document.querySelector<HTMLInputElement>('[data-testid="material-edit-auth"] input[type="date"]')
    if (expiry) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(expiry, '2027-06-30')
      expiry.dispatchEvent(new Event('input'))
    }
    await flushPromises()
    docTest('material-edit-submit')?.click()
    await flushPromises()
    expect(docTest('material-detail-drawer')?.textContent).toContain('本地更新模特')
  })

  it('validates model upload image, name, portrait date and limits', async () => {
    const wrapper = await render('?tab=model')
    await wrapper.get('[data-testid="material-upload-btn"]').trigger('click')
    expect(docTest('material-upload-dialog')).not.toBeNull()
    expect(document.querySelector<HTMLSelectElement>('[data-testid="material-model-tags"]')?.disabled).toBe(true)
    docTest('material-upload-submit')?.click()
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('请上传模特图片')
    expect(docTest('material-upload-dialog')?.textContent).toContain('请输入模特名')

    const input = document.querySelector<HTMLInputElement>('[data-testid="material-upload-file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'bad.gif', { type: 'image/gif' })] })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('图片格式不支持')
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'model.png', { type: 'image/png' })] })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    const name = document.querySelector<HTMLInputElement>('[data-testid="material-model-name"]')!
    setNativeValue(name, '林夏')
    await flushPromises()
    docTest('material-upload-submit')?.click()
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('请选择肖像授权到期日')
    expect((name as HTMLInputElement).maxLength).toBe(20)
    const date = document.querySelector<HTMLInputElement>('[aria-label="肖像授权到期日"]')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(date, '2027-01-01')
    date.dispatchEvent(new Event('input'))
    await flushPromises()
    docTest('material-upload-submit')?.click()
    await flushPromises()
    await settle()
    expect(docTest('material-upload-dialog')).toBeNull()
    expect(cards(wrapper)[0]!.text()).toContain('林夏')
  })

  it('supports scene and compatible local product upload forms', async () => {
    const wrapper = await render('?tab=scene')
    await wrapper.get('[data-testid="material-upload-btn"]').trigger('click')
    expect(docTest('material-upload-dialog')?.textContent).toContain('可见保护期')
    expect(docTest('material-scene-name')).not.toBeNull()
    docTest('material-upload-submit')?.click()
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('请输入素材名')
    await tab(wrapper, 'PRODUCT')
    await wrapper.get('[data-testid="material-product-upload-btn"]').trigger('click')
    expect(docTest('material-product-goods-no')).not.toBeNull()
    const input = document.querySelector<HTMLInputElement>('[data-testid="material-upload-file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'product.jpg', { type: 'image/jpeg' })] })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    for (const [id, value] of [['material-product-name', '本地新品'], ['material-product-goods-no', 'LOCAL001']]) {
      const field = document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!
      setNativeValue(field, value)
    }
    await flushPromises()
    docTest('material-upload-submit')?.click()
    await settle()
    expect(docTest('material-upload-dialog')).toBeNull()
    expect(cards(wrapper)[0]!.text()).toContain('LOCAL001 · 本地新品')
  })

  it('renders BGM cards, plays audio without opening detail, and exposes an audio detail player', async () => {
    const wrapper = await render('?tab=bgm')
    expect(cards(wrapper)).toHaveLength(20)
    expect(cards(wrapper)[0]!.find('img').exists()).toBe(false)
    expect(cards(wrapper)[0]!.text()).toContain('BPM')
    expect(wrapper.get('[data-testid="material-upload-btn"]').text()).toContain('上传 BGM')
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    await wrapper.get('[data-testid^="material-bgm-play-"]').trigger('click')
    expect(play).toHaveBeenCalledOnce()
    expect(docTest('material-detail-drawer')).toBeNull()
    await cards(wrapper)[0]!.trigger('click')
    await flushPromises()
    expect(docTest('material-detail-audio')?.querySelector('audio')?.getAttribute('src')).toContain('demo.mp3')
    expect(docTest('material-detail-attr')?.textContent).toContain('BGM 属性')
    expect(docTest('material-detail-preview')).toBeNull()
  })

  it('validates BGM uploads and restores locally uploaded music after remount', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ blob: async () => new File(['audio-data'], 'test.mp3', { type: 'audio/mpeg' }) }))
    const wrapper = await render('?tab=bgm')
    await wrapper.get('[data-testid="material-upload-btn"]').trigger('click')
    docTest('material-upload-submit')?.click()
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('请上传音频')
    expect(docTest('material-upload-dialog')?.textContent).toContain('请输入音乐名称')
    const input = document.querySelector<HTMLInputElement>('[data-testid="material-upload-file"]')!
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(docTest('material-upload-dialog')?.textContent).toContain('音频格式不支持')
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['audio-data'], 'test.mp3', { type: 'audio/mpeg' })] })
    input.dispatchEvent(new Event('change'))
    await flushPromises()
    setNativeValue(document.querySelector<HTMLInputElement>('[data-testid="material-bgm-name"]')!, '本地测试音乐')
    await flushPromises()
    docTest('material-upload-submit')?.click()
    await settle()
    expect(docTest('material-upload-dialog')).toBeNull()
    expect(cards(wrapper)[0]!.text()).toContain('本地测试音乐')
    expect(localStorage.getItem('tianma-material-library-bgm-uploads-v1')).toContain('本地测试音乐')
    wrapper.unmount()
    wrappers.splice(0, 1)
    const restored = await render('?tab=bgm')
    expect(cards(restored)[0]!.text()).toContain('本地测试音乐')
    expect(cards(restored)[0]!.find('audio').attributes('src')).toMatch(/^data:audio\/mpeg;base64,/)
  })

  it('loads the next page and recovers from a demonstrated load-more error', async () => {
    const wrapper = await render('?demoState=error')
    expect(cards(wrapper)).toHaveLength(20)
    expect(docTest('material-load-more')).not.toBeNull()
    await triggerIntersection()
    expect(docTest('material-load-more-retry')?.textContent).toContain('加载失败，点击重试')
    docTest('material-load-more-retry')?.click()
    await settle()
    expect(cards(wrapper)).toHaveLength(40)
    expect(wrapper.find('[data-testid="material-load-more"]').exists()).toBe(true)
  })
})
