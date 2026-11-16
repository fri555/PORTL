import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import VideoGenerationView from '../VideoGenerationView.vue'
import { listVideoTasks } from '@/composables/useVideoPrototype'
import { getDemoElementReplacementInput } from '@/composables/useElementReplacement'
import { ElMessage } from 'element-plus'

async function open(path = '/video-gen/capability-square') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/video-gen/:capability', component: VideoGenerationView }] })
  await router.push(path); await router.isReady()
  const wrapper = mount(VideoGenerationView, { global: { plugins: [router] } })
  await flushPromises()
  return { wrapper, router }
}
describe('video prototype complete flow', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })
  it('aligns the content sidebar around 爆款发现、能力广场、素材库 and 资产库', async () => {
    const { wrapper } = await open('/video-gen/douyin-hot-video')
    const navigation = wrapper.get('[aria-label="视频生成菜单"]')
    expect(navigation.findAll('button').map(button => button.text())).toEqual([
      '爆款发现',
      '能力广场',
      '素材库',
      '资产库',
    ])
    expect(navigation.findAll('button')[0]?.classes()).toContain('active')
    expect(wrapper.get('.list-header h1').text()).toBe('爆款发现')
    wrapper.unmount()
  })
  it('opens the integrated asset library in the current PORTL frame with a complete list mode', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    expect(wrapper.find('[data-testid="asset-library"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="asset-library-title"]').text()).toBe('资产库')
    expect(wrapper.get('[role="tab"][aria-selected="true"]').text()).toContain('镜头库')
    expect(wrapper.find('[data-testid="asset-list"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="asset-list-heading"]').map(item => item.text())).toEqual([
      '名称',
      '类型',
      '素材星级',
      '大小',
      '品牌',
      '分类',
      '审核状态',
      'AI 状态',
      '创建人',
      '创建时间',
      '更新时间',
    ])
    expect(wrapper.findAll('[data-testid="asset-row"]').length).toBeGreaterThan(4)
    wrapper.unmount()
  })
  it('uses a tree directory picker and categorized multi-select tags in the upload flow', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
    expect(dialog.text()).toContain('MP4、AVI、MOV、WMV、FLV')
    expect(dialog.get('[data-testid="asset-upload-file"]').attributes('accept')).toContain('.avi')
    expect(dialog.text()).toContain('关联货号')
    expect(dialog.text()).not.toContain('关联商品')
    expect(dialog.get('[data-testid="asset-reference-field"]').text()).toContain('选填')
    expect(dialog.get('[data-testid="asset-description-field"]').text()).toContain('选填')
    await dialog.get('[data-testid="open-directory-picker"]').trigger('click')
    const directory = wrapper.get('[role="dialog"][aria-label="选择上传目录"]')
    expect(directory.findAll('[role="treeitem"]').map(item => item.text())).toContain('冲锋衣系列')
    await directory.findAll('[role="treeitem"]').find(item => item.text().includes('冲锋衣系列'))!.trigger('click')
    await directory.get('[data-testid="confirm-directory"]').trigger('click')
    await dialog.get('[data-testid="open-tag-picker"]').trigger('click')
    const tags = wrapper.get('[role="dialog"][aria-label="添加标签"]')
    expect(tags.findAll('[data-testid="tag-group-title"]').map(item => item.text())).toEqual(['用途', '业务', '场景', '品类', '平台'])
    await tags.findAll('[data-testid="tag-option"]').find(item => item.text() === '户外')!.trigger('click')
    await tags.get('[data-testid="show-custom-tag"]').trigger('click')
    await tags.get('[data-testid="custom-tag-input"]').setValue('冰水实测')
    await tags.get('[data-testid="add-custom-tag"]').trigger('click')
    await tags.get('[data-testid="confirm-tags"]').trigger('click')
    expect(dialog.get('[data-testid="selected-tags"]').text()).toContain('户外')
    expect(dialog.get('[data-testid="selected-tags"]').text()).toContain('冰水实测')
    wrapper.unmount()
  })
  it('submits a supported video into the inherited review queue without exposing review actions', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.get('[data-testid="open-asset-upload"]').trigger('click')
    const dialog = wrapper.get('[role="dialog"][aria-label="上传镜头"]')
    const input = dialog.get('[data-testid="asset-upload-file"]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['video'], 'waterproof.avi', { type: 'video/x-msvideo' })] })
    await input.trigger('change')
    await dialog.get('[data-testid="asset-name-input"]').setValue('冰水防水实测')
    await dialog.get('[data-testid="open-directory-picker"]').trigger('click')
    const directory = wrapper.get('[role="dialog"][aria-label="选择上传目录"]')
    await directory.findAll('[role="treeitem"]').find(item => item.text().includes('冲锋衣系列'))!.trigger('click')
    await directory.get('[data-testid="confirm-directory"]').trigger('click')
    await dialog.get('[data-testid="open-tag-picker"]').trigger('click')
    const tags = wrapper.get('[role="dialog"][aria-label="添加标签"]')
    await tags.findAll('[data-testid="tag-option"]').find(item => item.text() === '可复用素材')!.trigger('click')
    await tags.get('[data-testid="confirm-tags"]').trigger('click')
    await dialog.get('[data-testid="submit-asset-upload"]').trigger('click')
    expect(wrapper.get('[role="status"]').text()).toContain('已进入审核队列')
    const row = wrapper.findAll('[data-testid="asset-row"]').find(item => item.text().includes('冰水防水实测'))!
    expect(row.text()).toContain('审核中')
    expect(wrapper.find('[data-testid="review-asset"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('keeps video detail fields aligned with the original asset prototype and labels every information source', async () => {
    const { wrapper } = await open('/video-gen/asset-library')
    await wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('视频库'))!.trigger('click')
    await wrapper.findAll('[data-testid="asset-row"]')[0]!.trigger('click')
    const drawer = wrapper.get('[role="dialog"][aria-label="视频详情"]')
    expect(drawer.findAll('[data-testid="detail-section-title"]').map(item => item.text())).toEqual([
      '关联内容',
      '基础信息',
      '视频库属性',
      'AI 识别内容',
      '标签',
      '授权状态',
    ])
    const requiredFields = [
      '视频类型', '关联脚本（含版本）', '镜头组成', '引用素材', '制作方式', '母带关系', '时长',
      '分辨率 / 比例', '视频用途', '视频封面', '字幕 / 工程文件', '形状', '比例', '帧率',
      '人物来源', '出镜人物', '配音来源', '命名编号', '台词内容', '画面关键帧', '画面文字',
      '生成提示词', '负向提示词', '生成参数', '提示词来源', '生成任务号', '是否可商用', '素材描述',
      '可见保护期', '开放日期', '内容类型', '归属库', '归属文件夹', '审核状态', '格式 / 大小',
      '关联货号', '适用平台', '创建人 / 创建时间', '授权来源',
    ]
    requiredFields.forEach(label => expect(drawer.text()).toContain(label))
    const relationLabels = drawer.findAll('[data-testid="relation-field"]').map(item => item.get('[data-testid="field-label"]').text())
    expect(relationLabels).toEqual(['关联脚本（含版本）', '镜头组成', '引用素材', '母带关系', '出镜人物'])
    const propertyLabels = drawer.findAll('[data-testid="detail-field"]').map(item => item.get('[data-testid="field-label"]').text())
    relationLabels.forEach(label => expect(propertyLabels).not.toContain(label))
    expect(new Set(drawer.findAll('[data-testid="field-source"]').map(item => item.text()))).toEqual(new Set(['（上传填写）', '（系统识别）', '（AI识别）', '（关联引用）']))
    expect(drawer.findAll('[data-testid="detail-field"],[data-testid="relation-field"]').every(item => item.find('[data-testid="field-source"]').exists())).toBe(true)
    expect(drawer.text()).not.toContain('关联商品 / SPU')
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
    expect(wrapper.text()).toContain('MP4、MOV、MKV、AVI、WEBM、M4V')
    expect(wrapper.text()).toContain('MP3、WAV、AAC、M4A、FLAC、OGG')
    expect((wrapper.get('input[aria-label="最大倍速"]').element as HTMLInputElement).value).toBe('1.25')
    expect(wrapper.get('[role="radiogroup"][aria-label="时长调整对象"] [aria-pressed="true"]').text()).toBe('调整音频')

    await wrapper.get('form.merge-config').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('请至少添加 1 个视频素材')
    await wrapper.get('[data-testid="add-demo-video"]').trigger('click')
    await wrapper.get('[data-testid="add-demo-audio"]').trigger('click')
    await wrapper.get('input[aria-label="最大倍速"]').setValue('3.05')
    await wrapper.get('form.merge-config').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toContain('最大倍速需在 1.00～3.00 之间')
    await wrapper.get('input[aria-label="最大倍速"]').setValue('1.25')
    expect(wrapper.get('[data-testid="merge-video-list"]').text()).toContain('城市运动镜头.mp4')
    expect(wrapper.get('[data-testid="merge-audio-list"]').text()).toContain('活力旁白.mp3')

    await wrapper.get('form.merge-config').trigger('submit'); await flushPromises()
    expect(listVideoTasks()[0]).toMatchObject({ operator: 'audio-video-merge', status: 'processing' })
    await wrapper.findAll('button').find(button => button.text() === '查看演示结果')!.trigger('click'); await flushPromises()
    expect(wrapper.findComponent({ name: 'AudioVideoMergeResult' }).exists()).toBe(true)
    expect(wrapper.text()).toContain('城市运动镜头.mp4')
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
    await vi.advanceTimersByTimeAsync(3000); await flushPromises()
    const task = listVideoTasks()[0]!
    expect(task.status).toBe('completed')
    expect(task.input.resultUsesOriginal).toBe(true)
    expect(task.input.resultVideo.url).toBe(task.input.sourceVideo.url)
    expect(task.input.prototypeDemo).toBe(true)
    const elementCrumb = wrapper.findAll('.video-breadcrumb button').find(button => button.text() === '元素替换')!
    await elementCrumb.trigger('click'); await flushPromises()
    await wrapper.get('button[aria-label="复制模特替换"]').trigger('click'); await flushPromises()
    expect(router.currentRoute.value.query.view).toBe('config')
    expect(router.currentRoute.value.query.copyFrom).toBe(task.id)
    expect(wrapper.findComponent({ name: 'ElementReplacementConfig' }).props('initialData').groups).toHaveLength(2)
    wrapper.unmount()
    vi.useRealTimers()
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
