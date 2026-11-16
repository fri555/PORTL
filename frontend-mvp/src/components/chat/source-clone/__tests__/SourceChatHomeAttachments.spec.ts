import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import SourceChatHome from '../SourceChatHome.vue'

const wrappers: ReturnType<typeof mount>[] = []

beforeEach(() => localStorage.clear())
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.unstubAllGlobals()
})

describe('首页图片发送前操作', () => {
  it('上传图片后可预览、下载和移除', async () => {
    vi.stubGlobal('FileReader', class {
      result = 'blob:mock-image'
      onload: ((event: ProgressEvent<FileReader>) => void) | null = null
      onerror: ((event: ProgressEvent<FileReader>) => void) | null = null
      readAsDataURL() { this.onload?.({} as ProgressEvent<FileReader>) }
    })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: SourceChatHome }, { path: '/agent-square', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()
    const wrapper = mount(SourceChatHome, { global: { plugins: [router], stubs: { QuickPromptPanel: true } } })
    wrappers.push(wrapper)

    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['image'], '经营截图.png', { type: 'image/png' })] })
    await input.trigger('change')
    await flushPromises()

    await wrapper.get('[data-testid="home-image-thumb"]').trigger('click')
    const download = wrapper.get('[data-testid="home-image-download"]')
    expect(download.attributes('download')).toBe('经营截图.png')
    expect(download.attributes('href')).toContain('blob:mock-image')

    await wrapper.get('[aria-label="关闭图片预览"]').trigger('click')
    await wrapper.get('[data-testid="home-attachment-remove"]').trigger('click')
    expect(wrapper.find('[data-testid="home-attachment-list"]').exists()).toBe(false)
  })
})
