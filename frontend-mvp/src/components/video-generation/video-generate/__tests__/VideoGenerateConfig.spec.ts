import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import VideoGenerateConfig from '../VideoGenerateConfig.vue'
import { saveVideoTask } from '@/composables/useVideoPrototype'

describe('VideoGenerateConfig', () => {
  beforeEach(() => localStorage.clear())

  it('matches the production configuration hierarchy and generates audio by default', async () => {
    const wrapper = mount(VideoGenerateConfig, { props: { initialName: '视频生成-11/03 21:30:00' } })
    expect(wrapper.get('input[aria-label="任务名称"]').element).toHaveProperty(
      'value',
      '视频生成-11/03 21:30:00',
    )
    expect(wrapper.text()).toContain('模型选择')
    expect(wrapper.text()).toContain('生成模式')
    expect(wrapper.text()).toContain('视频描述')
    expect(wrapper.text()).toContain('参考素材')
    expect(wrapper.text()).toContain('输出参数')
    // 素材动作已收敛到右侧抽屉：页面只保留「素材管理」入口，默认不渲染抽屉
    expect(wrapper.find('[data-testid="asset-drawer-open"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="material-drawer"]').exists()).toBe(false)
    expect((wrapper.get('input[aria-label="生成同步音频"]').element as HTMLInputElement).checked).toBe(
      true,
    )
    await wrapper.get('textarea[aria-label="视频描述"]').setValue('模特在城市街头展示羽绒服')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      model: 'seedance-2.0-mini',
      mode: 'multimodal-reference',
      description: '模特在城市街头展示羽绒服',
      resolution: '480p',
      ratio: '9:16',
      generateAudio: true,
    })
  })

  it('restores the audio choice when a task is copied', () => {
    const wrapper = mount(VideoGenerateConfig, {
      props: {
        initialName: '视频生成（2）',
        initialData: { description: '商品展示', generateAudio: false },
      },
    })
    expect((wrapper.get('input[aria-label="生成同步音频"]').element as HTMLInputElement).checked).toBe(
      false,
    )
  })

  // 线上实测：三颗入口共位于「视频描述」标题同一行右侧，顺序固定，素材管理带计数徽标
  it('把素材管理入口归位到视频描述标题右侧的一行按钮组', () => {
    const wrapper = mount(VideoGenerateConfig, { props: { initialName: '入口行' } })
    const heading = wrapper
      .findAll('.section-heading')
      .find((node) => node.text().includes('视频描述'))!
    const entries = heading.findAll('.vg-cfg__entry-btn')

    expect(entries.map((btn) => btn.text())).toEqual([
      '素材管理 (0)',
      '从提示词任务导入',
      '从素材库导入',
    ])
    expect(entries.map((btn) => btn.attributes('data-testid'))).toEqual([
      'asset-drawer-open',
      'prompt-task-import-btn',
      'asset-library-import-btn',
    ])
    // 入口不再散落成独立行：全页仅一颗 asset-drawer-open，且就在描述输入框上方
    expect(wrapper.findAll('[data-testid="asset-drawer-open"]')).toHaveLength(1)
    expect((heading.element.nextElementSibling as HTMLElement).getAttribute('aria-label')).toBe(
      '视频描述',
    )
  })

  it('素材管理徽标随抽屉内的本地添加递增', async () => {
    const wrapper = mount(VideoGenerateConfig, { props: { initialName: '入口行' } })
    const entry = wrapper.get('[data-testid="asset-drawer-open"]')
    expect(entry.text()).toBe('素材管理 (0)')

    await entry.trigger('click')
    const input = wrapper.get('[data-testid="material-drawer"] input[type="file"]')
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [new File(['a'], 'person-a.png', { type: 'image/png' })],
    })
    await input.trigger('change')
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await flushPromises()
    await wrapper.get('[data-testid="material-drawer-close"]').trigger('click')

    expect(wrapper.find('[data-testid="material-drawer"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="asset-drawer-open"]').text()).toBe('素材管理 (1)')
    expect(wrapper.findAll('.material-grid article')).toHaveLength(1)
  })

  it('从提示词任务导入只读已完成任务，选中后写入视频描述', async () => {
    saveVideoTask({
      id: 'pg-done',
      name: '雪地羽绒服提示词',
      operator: 'prompt-generate',
      status: 'completed',
      createdAt: '2026-11-20',
      input: { prompt: '雪地中红色羽绒服，镜头缓慢推进' },
    })
    saveVideoTask({
      id: 'pg-draft',
      name: '未就绪提示词',
      operator: 'prompt-generate',
      status: 'draft',
      createdAt: '2026-11-20',
      input: { prompt: '不应出现' },
    })
    const wrapper = mount(VideoGenerateConfig, { props: { initialName: '入口行' } })

    await wrapper.get('[data-testid="prompt-task-import-btn"]').trigger('click')
    const dialog = wrapper.get('[data-testid="prompt-task-dialog"]')
    expect(dialog.text()).toContain('从提示词任务导入')
    expect(dialog.findAll('[data-testid="prompt-task-item"]')).toHaveLength(1)
    expect(dialog.text()).not.toContain('不应出现')

    await dialog.get('[data-testid="prompt-task-item"]').trigger('click')
    expect(
      (wrapper.get('textarea[aria-label="视频描述"]').element as HTMLTextAreaElement).value,
    ).toContain('雪地中红色羽绒服，镜头缓慢推进')
    expect(wrapper.find('[data-testid="prompt-task-dialog"]').exists()).toBe(false)
  })

  it('从素材库导入落到参考素材区，不反复重复加同一张', async () => {
    const wrapper = mount(VideoGenerateConfig, { props: { initialName: '入口行' } })

    await wrapper.get('[data-testid="asset-library-import-btn"]').trigger('click')
    const dialog = wrapper.get('[data-testid="asset-library-import-dialog"]')
    expect(dialog.find('input[aria-label="搜索素材库"]').exists()).toBe(true)
    // 字体库不在候选集里（由内容中心维护，本页不取）
    expect(dialog.text()).not.toContain('字体库')

    await dialog.get('input[aria-label="搜索素材库"]').setValue('冲锋衣场景图')
    const choices = dialog.findAll('[data-testid="asset-library-choice"]')
    expect(choices.length).toBeGreaterThan(0)
    expect(choices[0]!.text()).toContain('冲锋衣场景图-雪景氛围')
    expect(dialog.get('[data-testid="asset-library-confirm"]').attributes()).toHaveProperty('disabled')
    await choices[0]!.trigger('click')
    expect(dialog.get('.ali-summary').text()).toContain('已选 1 个')
    await dialog.get('[data-testid="asset-library-confirm"]').trigger('click')

    expect(wrapper.find('[data-testid="asset-library-import-dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="asset-drawer-open"]').text()).toBe('素材管理 (1)')
    expect(wrapper.findAll('.material-grid article')[0]!.text()).toContain('冲锋衣场景图-雪景氛围')

    // 再走一次相同选择 → 同名同图不重复入库
    await wrapper.get('[data-testid="asset-library-import-btn"]').trigger('click')
    await wrapper.get('input[aria-label="搜索素材库"]').setValue('冲锋衣场景图')
    await wrapper.findAll('[data-testid="asset-library-choice"]')[0]!.trigger('click')
    await wrapper.get('[data-testid="asset-library-confirm"]').trigger('click')
    expect(wrapper.get('[data-testid="asset-drawer-open"]').text()).toBe('素材管理 (1)')
  })
})
