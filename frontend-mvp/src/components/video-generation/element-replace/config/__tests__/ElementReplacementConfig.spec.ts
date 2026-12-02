import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ElementReplacementInput } from '@/types/element-replacement'
import { listReplacementMedia } from '@/composables/useElementReplacement'
import ElementReplacementConfig from '../ElementReplacementConfig.vue'
import { releaseLocalVideo } from '@/components/video-generation/storyboard/local-preview'

const wrappers: VueWrapper[] = []
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
function input(): ElementReplacementInput {
  return {
    replacementType: 'person',
    sourceVideo: { id: 'source', kind: 'video', source: 'url', name: 'runway.mp4', url: 'https://example.com/runway.mp4' },
    groups: [{ id: 'group-1', description: '左侧黑衣模特', references: [{ id: 'reference-1', kind: 'image', source: 'upload', name: 'reference.png', url: image }], reference: { id: 'reference-1', kind: 'image', source: 'upload', name: 'reference.png', url: image } }],
    preservePrompt: '保持原视频的动作、镜头和背景',
    settings: { model: 'seedance-2.0', resolution: '720p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: true, priority: 0, executionExpiresAfter: 172800 },
    audioUrls: [],
    prototypeDemo: true,
  }
}
function mountConfig(initialData?: Record<string, any>, props: Record<string, any> = {}) {
  const wrapper = mount(ElementReplacementConfig, { props: { initialData, ...props }, attachTo: document.body })
  wrappers.push(wrapper)
  return wrapper
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('元素替换配置', () => {
  it('marks edit retry with a new-version notice and keeps the reused configuration on submit', async () => {
    const plain = mountConfig(input())
    expect(plain.find('[data-testid="retry-banner"]').exists()).toBe(false)
    expect(plain.get('[data-testid="generate-replacement"]').text()).toBe('开始替换')
    const retry = mountConfig(input(), { initialName: '模特替换', retryVersion: 2 })
    expect(retry.get('[data-testid="retry-banner"]').text()).toContain('已带入上一版本配置，调整后将重新生成。重新生成的视频将保存为V2 版本')
    expect(retry.get('[data-testid="retry-banner"]').text()).toContain('原版本及其结果保持不变')
    expect(retry.get('[data-testid="generate-replacement"]').text()).toBe('生成新版本')
    await retry.get('[data-testid="generate-replacement"]').trigger('click')
    const emitted = retry.emitted('submit')?.[0] as [ElementReplacementInput, string] | undefined
    expect(emitted?.[1]).toBe('模特替换')
    expect(emitted?.[0].groups).toHaveLength(1)
    expect(emitted?.[0].preservePrompt).toBe('保持原视频的动作、镜头和背景')
  })
  it('automatically applies the multi-person retry recommendation and allows undoing it', async () => {
    const initial = input()
    initial.settings.ratio = '16:9'
    initial.settings.duration = 6
    initial.groups.push({ id: 'group-2', description: '右侧人物', references: [{ id: 'reference-2', kind: 'image', source: 'url', name: '人物二.png', url: 'https://example.com/person-2.png' }], reference: { id: 'reference-2', kind: 'image', source: 'url', name: '人物二.png', url: 'https://example.com/person-2.png' } })
    const wrapper = mountConfig(initial, { initialName: '多人替换', retryVersion: 2 })
    const banner = wrapper.get('[data-testid="retry-adjustment-banner"]')
    expect(banner.text()).toContain('已自动调整')
    expect(banner.text()).toContain('Seedance 2.0 → Seedance 2.5')
    expect(banner.text()).toContain('多人物场景')
    await wrapper.get('[data-testid="advanced-settings"]').trigger('click')
    expect(wrapper.get('[aria-label="视频模型"]').element).toHaveProperty('value', 'seedance-2.5')
    expect(wrapper.get('[aria-label="画面比例"]').element).toHaveProperty('value', 'adaptive')
    expect(wrapper.get('[aria-label="画面比例"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="undo-retry-adjustment"]').trigger('click')
    expect(banner.text()).toContain('已撤销自动调整')
    expect(wrapper.get('[aria-label="视频模型"]').element).toHaveProperty('value', 'seedance-2.0')
    expect(wrapper.get('[aria-label="画面比例"]').element).toHaveProperty('value', '16:9')
    expect(wrapper.get('[aria-label="画面比例"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('form').trigger('submit')
    const submitted = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(submitted.settings).toMatchObject({ model: 'seedance-2.0', resolution: '720p', ratio: '16:9', generateAudio: false })
  })

  it('applies failure-specific retry repairs but leaves new tasks and unrelated failures unchanged', async () => {
    const initial = input()
    const fresh = mountConfig(initial)
    expect(fresh.find('[data-testid="retry-adjustment-banner"]').exists()).toBe(false)
    expect(fresh.get('[aria-label="视频模型"]').element).toHaveProperty('value', 'seedance-2.0')

    const invalid = mountConfig(initial, { retryVersion: 2, retryErrorCode: 'Parameter.Invalid' })
    await invalid.get('[data-testid="advanced-settings"]').trigger('click')
    expect(invalid.get('[aria-label="输出分辨率"]').element).toHaveProperty('value', '480p')
    expect(invalid.get('[data-testid="retry-adjustment-banner"]').text()).toContain('参数组合')

    const unrelated = mountConfig(initial, { retryVersion: 2, retryErrorCode: 'Generation.Failed' })
    expect(unrelated.find('[data-testid="retry-adjustment-banner"]').exists()).toBe(false)
  })

  it('applies rejection-reason retries to scope, person selection and structure with a manual-edit state', async () => {
    const initial = input()
    const wrapper = mountConfig(initial, { initialName: '换错对象重试', retryVersion: 2, retryReasonCodes: 'wrong_target' })
    const banner = wrapper.get('[data-testid="retry-adjustment-banner"]')
    expect(wrapper.get('[data-testid="retry-adjustment-title"]').text()).toBe('已自动调整')
    expect(banner.text()).toContain('原因：换错或多换对象')
    expect(banner.text()).toContain('作用范围：全画面处理 → 只处理人物区域')
    expect(banner.text()).toContain('人物选择：所有人物 → 指定人物')
    expect(wrapper.get('[data-testid="retry-adjustment-check"]').text()).toContain('指定人物模式下侧面、背面可能漏处理')
    expect(wrapper.get('[data-testid="retry-adjustment-unified"]').text()).toBe('已根据您选择的具体原因，调整对应任务参数，调整后将重新生成。重新生成的视频将保存为 V2 版本。')
    expect(wrapper.get('[data-testid="recommend-strategy"]').text()).toContain('自定义')
    expect(wrapper.find('[data-testid="undo-retry-adjustment"]').exists()).toBe(true)
    await wrapper.get('[data-testid="scope-select"]').trigger('click')
    await wrapper.findAll('[role="option"]')[0]!.trigger('click')
    expect(wrapper.get('[data-testid="retry-adjustment-title"]').text()).toBe('已手动调整')
    expect(wrapper.find('[data-testid="undo-retry-adjustment"]').exists()).toBe(false)
  })

  it('derives the read-only single-shot frame limit from source duration and submits it', async () => {
    const initial = input()
    initial.sourceVideo!.duration = 8
    const wrapper = mountConfig(initial)
    expect(wrapper.get('[data-testid="single-shot-subtext"]').text()).toBe('上传视频是否为单人单镜头，不切换镜头')
    expect(wrapper.get('[data-testid="single-shot-select"]').findAll('option').map(option => option.text())).toEqual(['否', '是'])
    expect(wrapper.find('[data-testid="single-shot-hint"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="single-shot-frame-limit"]').exists()).toBe(false)
    await wrapper.get('[data-testid="single-shot-select"]').setValue('yes')
    expect(wrapper.get('[data-testid="single-shot-frame-limit"]').text()).toContain('单镜头帧上限')
    expect(wrapper.get('[data-testid="single-shot-frame-limit"]').text()).toContain('2')
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const submitted = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(submitted.settings.singleShotFrameLimit).toBe(2)
    expect(submitted.singleShotOptimization).toBe(true)

    initial.sourceVideo!.duration = 12
    const longer = mountConfig(initial)
    await longer.get('[data-testid="single-shot-select"]').setValue('yes')
    expect(longer.get('[data-testid="single-shot-frame-limit"]').text()).toContain('3')
  })

  it('shows the three-view reference hint, total count and multi-person hint', async () => {
    const wrapper = mountConfig(input())
    expect(wrapper.get('[data-testid="reference-limit-hint"]').text()).toBe('模特/商品/场景合计最多上传 5 张参考图，单个替换组可上传多张，推荐上传元素对应的三视图。')
    expect(wrapper.get('[data-testid="reference-total"]').text()).toContain('1/5')
    expect(wrapper.find('[data-testid="multi-person-hint"]').exists()).toBe(false)
    await wrapper.get('[data-testid="add-group"]').trigger('click')
    expect(wrapper.get('[data-testid="multi-person-hint"]').text()).toContain('每个重要人物分别上传参考图')
  })

  it('starts with one empty group, renumbers after deletion and keeps at least one group', async () => {
    const wrapper = mountConfig()
    expect(wrapper.findAll('[data-testid="replacement-group"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="remove-group"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="add-group"]').trigger('click')
    await wrapper.get('[data-testid="add-group"]').trigger('click')
    await wrapper.get('[aria-label="替换 3 原元素说明"]').setValue('第三组描述')
    await wrapper.findAll('[data-testid="remove-group"]')[1]!.trigger('click')
    expect(wrapper.findAll('[data-testid="group-title"]').map((node) => node.text())).toEqual(['替换 1', '替换 2'])
    expect(wrapper.get('[aria-label="替换 2 原元素说明"]').element).toHaveProperty('value', '第三组描述')
    await wrapper.findAll('[data-testid="remove-group"]')[0]!.trigger('click')
    expect(wrapper.findAll('[data-testid="replacement-group"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="remove-group"]').attributes('disabled')).toBeDefined()
  })

  it('disables every add-image entry at five references', () => {
    const initial = input() as any
    initial.groups = [
      { id: 'group-1', description: '人物一', references: Array.from({ length: 3 }, (_, index) => ({ id: `a-${index}`, kind: 'image', source: 'url', name: `A${index}`, url: `https://example.com/a-${index}.png` })) },
      { id: 'group-2', description: '人物二', references: Array.from({ length: 2 }, (_, index) => ({ id: `b-${index}`, kind: 'image', source: 'url', name: `B${index}`, url: `https://example.com/b-${index}.png` })) },
    ]
    const wrapper = mountConfig(initial)

    expect(wrapper.get('[data-testid="reference-total"]').text()).toContain('5/5')
    expect(wrapper.findAll('[data-testid="add-reference"]').length).toBeGreaterThan(0)
    expect(wrapper.findAll('[data-testid="add-reference"]').every(button => button.attributes('disabled') !== undefined)).toBe(true)
    expect(wrapper.find('.thumb-add').exists()).toBe(false)
  })

  it('shows validation and does not submit an empty configuration', async () => {
    const wrapper = mountConfig()
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toMatch(/视频/)
  })

  it('accepts only http or https video links and keeps the mapping when a bad link is rejected', async () => {
    const wrapper = mountConfig(input())
    const urlInput = wrapper.get('[data-testid="video-url-input"]')
    await urlInput.setValue('javascript:alert(1)')
    await urlInput.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('请输入有效的 HTTP 或 HTTPS 视频链接')
    expect(wrapper.emitted('submit')).toBeUndefined()
    await urlInput.setValue('https://example.com/new-video.mp4')
    await urlInput.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('submit')).toBeUndefined()
    // 参考图入口已收敛为素材库 / 本地上传两项
    expect(wrapper.find('[aria-label="替换 1 参考图链接"]').exists()).toBe(false)
    expect(wrapper.findAll('.reference-actions button').map(node => node.text())).toEqual(['素材库', '本地上传'])
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.sourceVideo?.url).toBe('https://example.com/new-video.mp4')
    expect(payload.groups[0]?.reference?.url).toBe(image)
    expect(payload.groups[0]?.references).toHaveLength(1)
  })

  it('selects existing video and image materials through the media dialogs', async () => {
    const wrapper = mountConfig()
    await wrapper.get('[data-testid="video-materials"]').trigger('click')
    expect(wrapper.get('[role="dialog"]').attributes('aria-label')).toBe('素材库')
    await wrapper.findAll('[data-testid="material-choice"]')[0]!.trigger('click')
    await wrapper.get('[data-testid="confirm-material"]').trigger('click')
    expect(wrapper.find('video').exists()).toBe(true)
    await wrapper.get('[aria-label="替换 1 选择素材库"]').trigger('click')
    await wrapper.findAll('[data-testid="material-choice"]')[0]!.trigger('click')
    await wrapper.get('[data-testid="confirm-material"]').trigger('click')
    expect(wrapper.get('[data-testid="reference-preview"]').attributes('src')).toBeTruthy()
    await wrapper.get('[aria-label="替换 1 原元素说明"]').setValue('左侧原模特')
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.sourceVideo?.source).toMatch(/material|demo/)
    expect(payload.groups[0]?.reference?.kind).toBe('image')
  })

  it('preserves mappings while switching among the four allowed models at low resolution', async () => {
    const wrapper = mountConfig(input())
    await wrapper.get('[data-testid="advanced-settings"]').trigger('click')
    await wrapper.get('[aria-label="输出分辨率"]').setValue('480p')
    await wrapper.get('[aria-label="画面比例"]').setValue('9:16')
    await wrapper.get('[aria-label="生成同步音频"]').setValue('true')
    await wrapper.get('[data-type="product"]').trigger('click')
    expect(wrapper.get('[aria-label="替换 1 原元素说明"]').element).toHaveProperty('value', '左侧黑衣模特')
    expect(wrapper.get('[aria-label="输出分辨率"]').element).toHaveProperty('value', '480p')
    expect(wrapper.get('[aria-label="视频模型"]').findAll('option').map(option => option.attributes('value'))).toEqual(['seedance-2.0', 'seedance-2.0-fast', 'seedance-2.0-mini', 'seedance-2.5'])
    await wrapper.get('[aria-label="视频模型"]').setValue('seedance-2.0-fast')
    expect(wrapper.get('[aria-label="输出分辨率"]').findAll('option').map(option => option.attributes('value'))).toEqual(['480p', '720p'])
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.replacementType).toBe('product')
    expect(payload.settings).toMatchObject({ model: 'seedance-2.0-fast', resolution: '480p', ratio: '9:16', generateAudio: true })
    expect(payload.groups[0]?.reference?.url).toBe(image)
    expect(payload.prototypeDemo).toBe(false)
  })

  it('validates the task name in the configuration and submits a trimmed name separately from operator input', async () => {
    const wrapper = mountConfig(input())
    const name = wrapper.get('[aria-label="任务名称"]')
    await name.setValue('   ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('任务名称')
    await name.setValue('x'.repeat(51))
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    await name.setValue('  商品视频替换  ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[1]).toBe('商品视频替换')
    expect(wrapper.emitted('submit')?.[0]?.[0]).not.toHaveProperty('taskName')
  })

  it('exposes the production strategy dropdown, direct video link and advanced scope controls', async () => {
    const wrapper = mountConfig(input())
    const trigger = wrapper.get('[data-testid="recommend-strategy"]')
    expect(trigger.text()).toContain('默认')
    expect(wrapper.find('[data-testid="strategy-hint"]').exists()).toBe(false)
    await trigger.trigger('click')
    const options = wrapper.findAll('[role="option"]')
    expect(options.map(option => option.text())).toEqual([
      '默认适用：默认首选，处理场景最多最广，大多数常规替换局限：人物特写、人物相似、人物遮挡方面效果一般',
      '优先背景适用：替换背景时可选，替换物体时不推荐局限：存在表情丢失的情况',
      '优先人物适用：人脸比较相似，或前面模板替换后看上去有人脸融合时尝试；只在人物替换下推荐使用局限：存在表情丢失的情况',
    ])
    await options[1]!.trigger('click')
    expect(wrapper.find('[role="listbox"]').exists()).toBe(false)
    expect(trigger.text()).toContain('优先背景')
    expect(wrapper.find('[data-testid="strategy-hint"]').exists()).toBe(false)
    await wrapper.get('[data-testid="video-url-input"]').setValue('https://example.com/direct.mp4')
    await wrapper.get('[data-testid="video-url-input"]').trigger('keydown', { key: 'Enter' })
    await wrapper.get('[data-testid="advanced-settings"]').trigger('click')
    await wrapper.get('[data-testid="scope-select"]').trigger('click')
    expect(wrapper.findAll('[data-testid="scope-select-option"]').map(option => option.text())).toEqual([
      '全画面处理适用：整帧重绘，稳定性更高局限：其他人物或画面细节可能跟着变化',
      '只处理人物区域适用：背景保留原视频局限：人物被遮挡、动作复杂时稳定性略低',
    ])
    await wrapper.findAll('[data-testid="scope-select-option"]')[1]!.trigger('click')
    await wrapper.get('[data-testid="person-selection-select"]').trigger('click')
    expect(wrapper.findAll('[data-testid="person-selection-select-option"]').map(option => option.text())).toEqual([
      '所有人物适用：处理画面中所有人物，稳定性更高局限：镜头切换频繁时非目标人物可能变动',
      '指定人物适用：只处理与参考图绑定的人物，其余不动局限：侧面、背面角度可能识别失败而漏处理',
    ])
    await wrapper.findAll('[data-testid="person-selection-select-option"]')[1]!.trigger('click')
    await wrapper.get('[data-testid="structure-select"]').trigger('click')
    expect(wrapper.findAll('[data-testid="structure-select-option"]').map(option => option.text())).toEqual([
      '表面优先适用：口型保持更好局限：原人物与目标人脸接近时可能出现融合',
      '空间优先适用：保留人物身前的特效和遮挡局限：表情细节可能丢失',
      '动作优先适用：优先保证动作连贯局限：人脸表情可能有所损失',
    ])
    await wrapper.findAll('[data-testid="structure-select-option"]')[1]!.trigger('click')
    await wrapper.get('form').trigger('submit')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.sourceVideo?.url).toBe('https://example.com/direct.mp4')
    expect(payload).toMatchObject({ strategy: 'other', scope: 'persons', personSelection: 'reference', structure: 'spatial' })
  })

  it('removes manual duration, reference audio, watermark and last-frame controls and derives duration from the source on submit', async () => {
    const initial = input()
    delete (initial.settings as Partial<ElementReplacementInput['settings']>).returnLastFrame
    initial.sourceVideo!.duration = 6.6
    initial.settings.duration = -1
    initial.audioUrls = ['https://example.com/old-audio.mp3']
    const wrapper = mountConfig(initial)
    await wrapper.get('[data-testid="advanced-settings"]').trigger('click')
    expect(wrapper.find('[aria-label="输出时长（秒）"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="参考音频链接"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="显示AI生成水印"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="返回视频尾帧"]').exists()).toBe(false)
    expect(wrapper.get('[aria-label="生成同步音频"]').element).toHaveProperty('tagName', 'SELECT')
    expect(wrapper.get('[aria-label="生成同步音频"]').findAll('option').map(option => option.text())).toEqual(['生成', '不生成'])
    await wrapper.get('form').trigger('submit')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.audioUrls).toEqual([])
    expect(payload.settings).toMatchObject({ duration: 7, watermark: false, returnLastFrame: true })
    expect(payload.prototypeDemo).toBe(false)
  })

  it('loads demo media only on request and keeps navigation in the breadcrumb', async () => {
    const wrapper = mountConfig()
    expect(wrapper.find('video').exists()).toBe(false)
    await wrapper.get('[data-testid="use-demo-media"]').trigger('click')
    expect(wrapper.find('video').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="reference-preview"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="replacement-back"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('素材将上传并提交真实生成任务')
    expect(wrapper.emitted('submit')).toBeUndefined()
  })

  it('releases an unsaved local video when the configuration is closed', async () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:replacement-unsaved')
      static revokeObjectURL = revoke
    })
    const wrapper = mountConfig()
    const fileInput = wrapper.get('[data-testid="replacement-video-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['video'], 'clip.mp4', { type: 'video/mp4' })] })
    await fileInput.trigger('change')
    expect(wrapper.get('video').attributes('src')).toBe('blob:replacement-unsaved')
    wrapper.unmount()
    expect(revoke).toHaveBeenCalledWith('blob:replacement-unsaved')
  })

  it('keeps a local video preview once a saved task references its source identifier', async () => {
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = vi.fn(() => 'blob:replacement-saved')
      static revokeObjectURL = revoke
    })
    const wrapper = mountConfig(input())
    const fileInput = wrapper.get('[data-testid="replacement-video-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['video'], 'clip.mp4', { type: 'video/mp4' })] })
    await fileInput.trigger('change')
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.sourceVideo?.url).toMatch(/^local-video:/)
    localStorage.setItem('tianma-video-prototype-v1', JSON.stringify([{ id: 'saved-task', operator: 'storyboard', name: '已保存任务', status: 'completed', createdAt: new Date().toISOString(), input: payload }]))
    wrapper.unmount()
    expect(revoke).not.toHaveBeenCalled()
    releaseLocalVideo(payload.sourceVideo!.url)
  })

  it('stores uploaded reference images as data URLs for the submitted configuration', async () => {
    const wrapper = mountConfig(input())
    await wrapper.get('[aria-label="替换 1 上传参考图"]').trigger('click')
    const fileInput = wrapper.get('[data-testid="replacement-reference-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['image'], 'person.png', { type: 'image/png' })] })
    await fileInput.trigger('change')
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="reference-preview"]').at(-1)?.attributes('alt')).toBe('person.png'))
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.groups[0]?.references.at(-1)).toMatchObject({ name: 'person.png', source: 'upload', kind: 'image' })
    expect(payload.groups[0]?.references.at(-1)?.url).toMatch(/^data:image\/png;base64,/)
  })

  it('shows upload constraints and keeps the selected video when a replacement exceeds 100 MiB', async () => {
    const createObjectURL = vi.fn(() => 'blob:should-not-exist')
    vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn() })
    const wrapper = mountConfig(input())
    expect(wrapper.text()).toContain('MP4、MOV')
    expect(wrapper.text()).toContain('100 MiB')
    await wrapper.get('[data-testid="video-upload"]').trigger('click')
    const file = new File(['small'], 'oversized.mp4', { type: 'video/mp4' })
    Object.defineProperty(file, 'size', { value: 100 * 1024 * 1024 + 1 })
    const fileInput = wrapper.get('[data-testid="replacement-video-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [file] })
    await fileInput.trigger('change')
    expect(wrapper.text()).toContain('视频不能超过 100 MiB')
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="video-url-input"]').element).toHaveProperty('value', 'https://example.com/runway.mp4')
    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput).sourceVideo?.url).toBe('https://example.com/runway.mp4')
  })

  it('requires matching supported image extension and MIME without replacing the selected reference', async () => {
    const reader = vi.fn()
    vi.stubGlobal('FileReader', class { readAsDataURL = reader })
    const wrapper = mountConfig(input())
    expect(wrapper.find('[aria-label="文件上传支持JPG、JPEG、PNG、WEBP、GIF、BMP，最多5张；单张不超过 10 MiB"]').exists()).toBe(true)
    await wrapper.get('[aria-label="替换 1 上传参考图"]').trigger('click')
    const fileInput = wrapper.get('[data-testid="replacement-reference-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['image'], 'portrait.png', { type: 'image/jpeg' })] })
    await fileInput.trigger('change')
    expect(wrapper.text()).toContain('扩展名与实际类型一致')
    expect(reader).not.toHaveBeenCalled()
    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput).groups[0]?.reference?.url).toBe(image)
  })

  it('rejects TIFF outside the production image whitelist and keeps the selected reference', async () => {
    const reader = vi.fn()
    vi.stubGlobal('FileReader', class { readAsDataURL = reader })
    const wrapper = mountConfig(input())
    const fileInput = wrapper.get('[data-testid="replacement-reference-file"]')
    expect(fileInput.attributes('accept')).toBe('.jpg,.jpeg,.png,.webp,.gif,.bmp,image/jpeg,image/png,image/webp,image/gif,image/bmp')
    await wrapper.get('[aria-label="替换 1 上传参考图"]').trigger('click')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['image'], 'portrait.tiff', { type: 'image/tiff' })] })
    await fileInput.trigger('change')
    expect(wrapper.text()).toContain('仅支持 JPG、JPEG、PNG、WEBP、GIF、BMP')
    expect(reader).not.toHaveBeenCalled()
    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput).groups[0]?.reference?.url).toBe(image)
  })

  it('shows 保存修改 for a queued task and still blocks repeat submission while submitting', async () => {
    const wrapper = mountConfig(input(), { queued: true })
    expect(wrapper.get('[data-testid="generate-replacement"]').text()).toBe('保存修改')
    await wrapper.setProps({ submitting: true, submissionStage: '正在保存' })
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[data-testid="generate-replacement"]').text()).toBe('正在保存')
  })

  it('rejects credential-bearing video links consistently with shared media validation', async () => {
    const wrapper = mountConfig()
    const urlInput = wrapper.get('[data-testid="video-url-input"]')
    await urlInput.setValue('https://user:password@example.com/video.mp4')
    await urlInput.trigger('keydown', { key: 'Enter' })
    expect(wrapper.find('video').exists()).toBe(false)
    expect(wrapper.text()).toContain('请输入有效的 HTTP 或 HTTPS 视频链接')
  })

  it('supports keyboard navigation of the replacement type radio group', async () => {
    const wrapper = mountConfig()
    await wrapper.get('[data-type="person"]').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.get('[data-type="product"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.get('[data-type="product"]').attributes('tabindex')).toBe('0')
    expect(wrapper.get('[data-type="person"]').attributes('tabindex')).toBe('-1')
  })

  it('shows actionable media failure states without replacing a failed reference image with invented artwork', async () => {
    const wrapper = mountConfig(input())
    await wrapper.get('[data-testid="reference-preview"]').trigger('error')
    expect(wrapper.text()).toContain('参考图暂时无法加载，请检查链接或重新选择')
    await wrapper.get('video').trigger('error')
    expect(wrapper.text()).toContain('当前视频暂时无法播放，可更换视频或检查链接')
  })

  it('updates system preservation defaults for background replacement and keeps custom instructions', async () => {
    const wrapper = mountConfig(input())
    await wrapper.get('[data-type="background"]').trigger('click')
    expect(wrapper.get('[aria-label="补充要求"]').element).toHaveProperty('value', '保持原视频的人物、动作和镜头')
    await wrapper.get('[data-type="person"]').trigger('click')
    expect(wrapper.get('[aria-label="补充要求"]').element).toHaveProperty('value', '保持原视频的动作、镜头和背景')
    await wrapper.get('[aria-label="补充要求"]').setValue('保持运动轨迹和画面字幕')
    await wrapper.get('[data-type="background"]').trigger('click')
    expect(wrapper.get('[aria-label="补充要求"]').element).toHaveProperty('value', '保持运动轨迹和画面字幕')
  })

  it('prioritizes the material library and requires explicit media selection', async () => {
    const wrapper = mountConfig()
    expect(wrapper.findAll('.video-sources button').map(node => node.text())).toEqual(['本地上传', '素材库'])
    expect(wrapper.get('[data-testid="video-materials"]').classes()).toContain('active')
    expect(wrapper.findAll('[role="radio"]').map(node => node.text())).toEqual(['模特', '商品', '场景'])
    expect(wrapper.findAll('.reference-actions button').map(node => node.text())).toEqual(['素材库', '本地上传'])
    await wrapper.get('[data-testid="video-materials"]').trigger('click')
    expect(wrapper.get('[data-testid="confirm-material"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('[data-testid="material-choice"]').every(node => node.attributes('aria-selected') === 'false')).toBe(true)
    await wrapper.get('[data-testid="confirm-material"]').trigger('click')
    expect(wrapper.find('video').exists()).toBe(false)
  })

  it('shows a read-only full prompt that follows the description and replacement type', async () => {
    const wrapper = mountConfig(input())
    const description = wrapper.get('[aria-label="替换 1 原元素说明"]')
    const prompt = wrapper.get('[data-testid="final-prompt-readonly"]')
    expect(description.attributes('placeholder')).toContain('描述原视频中需要替换的人物')
    expect(prompt.text()).toContain('将@视频1中的左侧黑衣模特完整替换为@图片1中的人物')
    expect(prompt.text()).toContain('保持原视频时长和时间线')
    await description.setValue('左侧黑衣模特')
    await wrapper.get('[aria-label="补充要求"]').setValue('保留品牌 Logo')
    expect(wrapper.get('[aria-label="替换 1 原元素说明"]').attributes('placeholder')).toBe(description.attributes('placeholder'))
    expect(wrapper.get('[data-testid="final-prompt-readonly"]').text()).toContain('保留品牌 Logo')
    await wrapper.get('[data-type="background"]').trigger('click')
    expect(wrapper.get('[aria-label="替换 1 原元素说明"]').attributes('placeholder')).toContain('描述原视频中需要替换的背景')
    expect(wrapper.get('[data-testid="final-prompt-readonly"]').text()).toContain('中的背景')
    expect(wrapper.findAll('[data-testid="replacement-group"]')).toHaveLength(1)
    await wrapper.get('[data-testid="add-group"]').trigger('click')
    expect(wrapper.findAll('[data-testid="replacement-group"]')).toHaveLength(2)
  })

  it('appends the selected person and scene instruction presets without dropping custom text', async () => {
    const wrapper = mountConfig(input())
    const field = wrapper.get('[aria-label="补充要求"]')
    await field.setValue('保留品牌 Logo，不添加字幕')
    const personPreset = wrapper.get('[aria-label="人物推荐指令"]')
    const scenePreset = wrapper.get('[aria-label="画面推荐指令"]')
    expect((personPreset.element as HTMLSelectElement).value).toBe('')
    await personPreset.setValue('保持人物面部特征一致')
    expect(field.element).toHaveProperty('value', '保留品牌 Logo，不添加字幕；保持人物面部特征一致')
    expect((personPreset.element as HTMLSelectElement).value).toBe('')
    await scenePreset.setValue('保持原视频镜头运动')
    expect(field.element).toHaveProperty('value', '保留品牌 Logo，不添加字幕；保持人物面部特征一致；保持原视频镜头运动')
    expect(wrapper.find('[data-testid="final-prompt-preview"]').exists()).toBe(false)
  })

  it('updates the system preservation default for scene replacement without changing custom text', async () => {
    const wrapper = mountConfig(input())
    await wrapper.get('[aria-label="补充要求"]').setValue('保持原视频的动作、镜头和背景； 保留品牌 Logo ')
    await wrapper.get('[data-type="background"]').trigger('click')
    expect(wrapper.get('[aria-label="补充要求"]').element).toHaveProperty('value', '保持原视频的人物、动作和镜头； 保留品牌 Logo ')
    expect(wrapper.get('[aria-label="人物推荐指令"]').findAll('option')).toHaveLength(4)
    expect(wrapper.get('[aria-label="画面推荐指令"]').findAll('option')).toHaveLength(4)
  })

  it('does not submit again while uploading or submitting and shows the current stage', async () => {
    const wrapper = mountConfig(input())
    await wrapper.setProps({ submitting: true, submissionStage: '正在上传视频' })
    expect(wrapper.get('[data-testid="generate-replacement"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="generate-replacement"]').text()).toBe('正在上传视频')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    await wrapper.setProps({ submitting: false })
    await wrapper.get('form').trigger('submit')
    expect((wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput).settings.duration).toBeNull()
    expect(wrapper.text()).not.toContain('原型演示 · 生成结果仅供交互体验')
  })

  it('keeps a newly selected reference when an earlier upload finishes reading later', async () => {
    let finishRead: (() => void) | undefined
    vi.stubGlobal('FileReader', class {
      result = 'data:image/png;base64,b2xkLXVwbG9hZA=='
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      onabort: (() => void) | null = null
      readAsDataURL() { finishRead = () => this.onload?.() }
      abort() { this.onabort?.() }
    })
    const wrapper = mountConfig(input())
    await wrapper.get('[aria-label="替换 1 上传参考图"]').trigger('click')
    const fileInput = wrapper.get('[data-testid="replacement-reference-file"]')
    Object.defineProperty(fileInput.element, 'files', { configurable: true, value: [new File(['image'], 'older-upload.png', { type: 'image/png' })] })
    await fileInput.trigger('change')
    const newer = listReplacementMedia('image', 'person')[0]!
    await wrapper.get('[aria-label="替换 1 选择素材库"]').trigger('click')
    await wrapper.findAll('[data-testid="material-choice"]')[0]!.trigger('click')
    await wrapper.get('[data-testid="confirm-material"]').trigger('click')
    finishRead?.()
    await flushPromises()
    await wrapper.get('[data-testid="generate-replacement"]').trigger('click')
    const payload = wrapper.emitted('submit')?.[0]?.[0] as ElementReplacementInput
    expect(payload.groups[0]?.references.map(reference => reference.url)).toContain(newer.url)
    expect(payload.groups[0]?.references.map(reference => reference.url)).not.toContain('[image omitted]')
  })
})
