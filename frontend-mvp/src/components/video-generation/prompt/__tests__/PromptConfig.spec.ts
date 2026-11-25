import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PromptConfig from '../PromptConfig.vue'
import { saveVideoTask } from '@/composables/useVideoPrototype'

async function addFiles(wrapper: ReturnType<typeof mount>, files: File[]) {
  // 本地上传入口已收敛到素材管理抽屉：先开抽屉（幂等），再操作抽屉内的 file input
  if (!wrapper.find('[data-testid="material-drawer"]').exists()) {
    await wrapper.get('[data-testid="asset-drawer-open"]').trigger('click')
  }
  const input = wrapper.get('[data-testid="material-drawer"] input[type="file"]')
  Object.defineProperty(input.element, 'files', { configurable: true, value: files })
  await input.trigger('change')
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 20))
  await flushPromises()
}

describe('PromptConfig', () => {
  beforeEach(() => localStorage.clear())

  it('requires a nonempty creative requirement and keeps the unavailable template disabled', async () => {
    const wrapper = mount(PromptConfig)
    expect(wrapper.get('[data-testid="template-card-spoken"]').attributes()).toHaveProperty(
      'disabled',
    )
    expect(wrapper.get('[data-testid="promptgen-submit"]').attributes()).toHaveProperty('disabled')
    await wrapper.get('[data-testid="requirement-input"]').setValue('   ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    await wrapper
      .get('[data-testid="requirement-input"]')
      .setValue('  雪地中的红色羽绒服，镜头缓慢推进  ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      templateId: 'video-prompt-from-requirements',
      parameters: { locale: 'zh-CN', requirements: '雪地中的红色羽绒服，镜头缓慢推进' },
      references: [],
      convertedFrom: null,
    })
  })

  it('restores an editable task and submits renamed reference images', async () => {
    const wrapper = mount(PromptConfig, {
      props: {
        initialData: {
          parameters: { requirements: '沿海城市慢跑' },
          references: [{ name: 'sc_coast', uri: 'data:image/png;base64,YQ==' }],
          convertedFrom: { reverseTaskId: 'reverse-one', segmentId: 'one' },
        },
      },
    })
    expect(
      (wrapper.get('[data-testid="requirement-input"]').element as HTMLTextAreaElement).value,
    ).toBe('沿海城市慢跑')
    await wrapper.get('input[aria-label="参考图名称 1"]').setValue('sc_beach')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      references: [{ name: 'sc_beach', type: 'image', referenceId: 'ref-1', position: 1 }],
      convertedFrom: { reverseTaskId: 'reverse-one', segmentId: 'one' },
    })
  })

  it('prefills the normalized prompt from a result and keeps materials separate', async () => {
    const wrapper = mount(PromptConfig, {
      props: {
        initialData: {
          prompt: '使用 @sc_snow 展示羽绒服，镜头缓慢推进',
          references: [{ name: 'sc_snow', uri: 'data:image/png;base64,YQ==' }],
        },
      },
    })
    expect(
      (wrapper.get('[data-testid="normalized-prompt-input"]').element as HTMLTextAreaElement).value,
    ).toBe('使用 展示羽绒服，镜头缓慢推进')
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(1)
    expect(wrapper.text()).toContain(
      '如果是提示词逆向任务导入的素材，在素材被替换后再删除原素材。',
    )
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      parameters: { normalizedPrompt: '使用 展示羽绒服，镜头缓慢推进' },
      references: [{ name: 'sc_snow' }],
    })
  })

  it('rejects unsupported and oversized references and lets an accepted image be removed', async () => {
    const wrapper = mount(PromptConfig)
    const huge = new File(['x'], 'huge.png', { type: 'image/png' })
    Object.defineProperty(huge, 'size', { value: 10 * 1024 * 1024 + 1 })
    await addFiles(wrapper, [new File(['x'], 'brief.pdf'), huge])
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(0)
    expect(wrapper.get('[role="alert"]').text()).toContain('10MB')
    await addFiles(wrapper, [new File(['image'], 'sc_snow.png', { type: 'image/png' })])
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="reference-row"] img').attributes('src')).toMatch(/^data:image\/png/)
    await wrapper.get('button[aria-label="移除参考图 1"]').trigger('click')
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(0)
  })

  it('caps references at nine and inserts an image mention at the current caret', async () => {
    const wrapper = mount(PromptConfig, {
      props: {
        initialData: {
          references: Array.from({ length: 9 }, (_, i) => ({
            name: `sc_${i + 1}`,
            uri: 'data:image/png;base64,YQ==',
          })),
        },
      },
    })
    await addFiles(wrapper, [new File(['x'], 'overflow.png', { type: 'image/png' })])
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(9)
    const textarea = wrapper.get('[data-testid="requirement-input"]')
    await textarea.setValue('使用@sc_1 展示')
    ;(textarea.element as HTMLTextAreaElement).setSelectionRange(7, 7)
    await textarea.trigger('input')
    await wrapper.get('[data-testid="mention-item"]').trigger('click')
    expect((textarea.element as HTMLTextAreaElement).value).toBe('使用@sc_1  展示')
  })

  it('imports prompts only from completed reverse tasks and can submit the imported requirement', async () => {
    saveVideoTask({
      id: 'reverse-done',
      name: '羽绒服逆向',
      operator: 'prompt-reverse',
      status: 'completed',
      createdAt: '2026-10-21',
      input: {
        results: [
          {
            segmentId: 'segment-one',
            prompt: '原型演示：@sc_snow 雪地运镜',
            references: [{ name: 'sc_snow', uri: 'data:image/png;base64,YQ==' }],
          },
        ],
      },
    })
    saveVideoTask({
      id: 'reverse-draft',
      name: '尚未完成的逆向',
      operator: 'prompt-reverse',
      status: 'draft',
      createdAt: '2026-10-21',
      input: {},
    })
    saveVideoTask({
      id: 'storyboard-done',
      name: '已完成分镜',
      operator: 'storyboard',
      status: 'completed',
      createdAt: '2026-10-21',
      input: {},
    })
    const wrapper = mount(PromptConfig)
    await wrapper.get('[data-testid="import-reverse-btn"]').trigger('click')
    expect(wrapper.findAll('[data-testid="import-reverse-item"]')).toHaveLength(1)
    await wrapper.get('[data-testid="import-reverse-item"]').trigger('click')
    expect(wrapper.get('[data-testid="imported-prompt"]').text()).toContain('羽绒服逆向')
    expect(wrapper.get('[data-testid="imported-prompt"]').text()).toContain('@sc_snow 雪地运镜')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(1)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      parameters: { requirements: '原型演示：@sc_snow 雪地运镜' },
      convertedFrom: { reverseTaskId: 'reverse-done', segmentId: 'segment-one' },
    })
  })

  it('blocks blank or duplicate reference names before emitting a task', async () => {
    const wrapper = mount(PromptConfig, {
      props: {
        initialData: {
          parameters: { requirements: '拍摄商品' },
          references: [
            { name: 'coat', uri: 'data:image/png;base64,YQ==' },
            { name: 'cloth', uri: 'data:image/png;base64,YQ==' },
          ],
        },
      },
    })
    await wrapper.get('input[aria-label="参考图名称 1"]').setValue(' ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('参考图名称')
    await wrapper.get('input[aria-label="参考图名称 1"]').setValue('cloth')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('重复')
  })

  // 线上实测：三颗入口共位于「创作需求」标题同一行右侧，顺序与视频生成页保持一致
  it('keeps the three import entries on the requirement heading row in order', async () => {
    const wrapper = mount(PromptConfig, {
      props: {
        initialData: {
          references: [{ name: 'sc_snow', uri: 'data:image/png;base64,YQ==' }],
        },
      },
    })
    const row = wrapper.get('.label-row')
    const entries = row.findAll('.pcfg__entry-btn')

    expect(entries.map((btn) => btn.text())).toEqual([
      '素材管理 (1)',
      '从提示词任务导入',
      '从素材库导入',
    ])
    expect(entries.map((btn) => btn.attributes('data-testid'))).toEqual([
      'asset-drawer-open',
      'import-reverse-btn',
      'asset-library-import-btn',
    ])
    expect(wrapper.findAll('[data-testid="asset-drawer-open"]')).toHaveLength(1)
    expect((row.element.nextElementSibling as HTMLElement).getAttribute('data-testid')).toBe(
      'requirement-input',
    )

    // 第二颗入口仍复用逆向导入链路，弹窗标题跟按钮文案对齐
    await entries[1]!.trigger('click')
    expect(wrapper.get('[role="dialog"]').attributes('aria-label')).toBe('从提示词任务导入')
    expect(wrapper.get('[role="dialog"]').text()).toContain('暂无已完成的提示词任务')
    await wrapper.get('[aria-label="关闭导入"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('imports picked images from the asset library into the reference list', async () => {
    const wrapper = mount(PromptConfig)
    expect(wrapper.get('[data-testid="asset-drawer-open"]').text()).toBe('素材管理 (0)')

    await wrapper.get('[data-testid="asset-library-import-btn"]').trigger('click')
    const dialog = wrapper.get('[data-testid="asset-library-import-dialog"]')
    // prompt 模式只取图片素材，不展示字体库
    expect(dialog.text()).not.toContain('字体库')
    await dialog.get('input[aria-label="搜索素材库"]').setValue('冲锋衣场景图')
    const choices = dialog.findAll('[data-testid="asset-library-choice"]')
    expect(choices.length).toBeGreaterThan(0)
    await choices[0]!.trigger('click')
    await dialog.get('[data-testid="asset-library-confirm"]').trigger('click')

    expect(wrapper.find('[data-testid="asset-library-import-dialog"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="reference-row"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="asset-drawer-open"]').text()).toBe('素材管理 (1)')
    expect(wrapper.get('input[aria-label="参考图名称 1"]').element).toHaveProperty(
      'value',
      '冲锋衣场景图-雪景氛围',
    )
  })
})
