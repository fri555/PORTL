import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import VideoTaskList from '../VideoTaskList.vue'
import { listAdoptionBehaviors } from '@/composables/useAdoptionReview'
import type { VideoTask } from '@/types/video-generation'
const meta = { operator: 'storyboard' as const, title: '视频分镜', description: '', namePrefix: '视频分镜', processingLabel: '拆解中' }
const tasks: VideoTask[] = [
  { id: '1', operator: 'storyboard', name: '运动鞋展示', status: 'completed', createdAt: '2026-10-21T10:00:00Z', input: {} },
  { id: '2', operator: 'storyboard', name: '外套展示', status: 'processing', createdAt: '2026-10-21T11:00:00Z', input: {} },
]
describe('video capability task list', () => {
  it.each(['failed', 'timeout'] as const)('opens failure details for a real element replacement task in %s state', async (status) => {
    const task: VideoTask = {
      id: 'replacement-failed', operator: 'element-replace', name: '真实替换失败', status: 'failed', createdAt: '2026-10-26T03:00:00Z', input: { prototypeDemo: false },
      remoteJob: { id: 'request-failed', providerTaskId: 'provider-failed', status, createdAt: '2026-10-26T03:00:00Z', updatedAt: '2026-10-26T03:01:00Z', error: { code: 'Generation.Failed', message: '视频服务返回失败原因' } },
    }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换' }, tasks: [task] } })
    const view = wrapper.get('button[aria-label="查看真实替换失败"]')
    expect(view.attributes('disabled')).toBeUndefined()
    await view.trigger('click')
    expect(wrapper.emitted('view')).toEqual([['replacement-failed']])
    wrapper.unmount()
  })
  it.each([
    { operator: 'storyboard' as const, remoteJob: true, unavailable: false },
    { operator: 'element-replace' as const, remoteJob: true, unavailable: true },
  ])('keeps failed task viewing disabled outside the real replacement exception: %o', async ({ operator, remoteJob, unavailable }) => {
    const task: VideoTask = {
      id: 'failed-other', operator, name: '失败记录', status: 'failed', createdAt: '2026-10-26T03:00:00Z', input: {},
      ...(remoteJob ? { remoteJob: { id: 'request-failed', status: 'failed' as const, createdAt: '2026-10-26T03:00:00Z', updatedAt: '2026-10-26T03:01:00Z' } } : {}),
    }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator }, tasks: [task], unavailable } })
    const view = wrapper.get('button[aria-label="查看失败记录"]')
    expect(view.attributes('disabled')).toBeDefined()
    await view.trigger('click')
    expect(wrapper.emitted('view')).toBeUndefined()
    wrapper.unmount()
  })
  it('opens element replacement configuration directly without a naming dialog', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换', namePrefix: '元素替换' }, tasks: [] } })
    await wrapper.get('[data-testid="new-task"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.emitted('create')?.[0]?.[0]).toMatch(/^元素替换-/)
    wrapper.unmount()
  })
  it('collapses versions of one task into a count chip and deletes the whole version group', async () => {
    const versioned: VideoTask[] = [
      { ...tasks[0]!, operator: 'element-replace', id: 'v2', name: '模特替换', status: 'completed', versionGroup: 'v1', version: 2 },
      { ...tasks[1]!, operator: 'element-replace', id: 'other', name: '外套展示' },
      { ...tasks[0]!, operator: 'element-replace', id: 'v1', name: '模特替换', versionGroup: 'v1', version: 1 },
    ]
    const meta = { operator: 'element-replace' as const, title: '元素替换', description: '', namePrefix: '元素替换', processingLabel: '处理中' }
    const wrapper = mount(VideoTaskList, { props: { meta, tasks: versioned }, attachTo: document.body })
    const cards = () => wrapper.findAll('[data-testid="task-card"]')
    expect(cards()).toHaveLength(2)
    expect(cards().map(card => card.find('[data-testid="task-version-count"]').exists() ? card.get('[data-testid="task-version-count"]').text() : '')).toEqual(['2 个版本', ''])
    expect(wrapper.findAll('.task-card__info strong').map(node => node.text())).toEqual(['模特替换 V2', '外套展示 V1'])
    await cards()[0]!.get('[data-testid="element-replace-card-more"]').trigger('click')
    await cards()[0]!.get('[data-testid="element-replace-card-remove"]').trigger('click')
    expect(wrapper.get('[role="alertdialog"]').text()).toContain('确定删除该任务吗？删除后无法恢复，其 2 个版本将一并删除。')
    await wrapper.get('[data-testid="confirm-delete"]').trigger('click')
    expect(wrapper.emitted('removeGroup')).toEqual([[['v2', 'v1']]])
    await wrapper.setProps({ tasks: [{ ...versioned[2]!, id: 'v1', version: 1 }, versioned[1]!] })
    expect(wrapper.find('[data-testid="task-version-count"]').exists()).toBe(false)
    await cards()[0]!.get('[data-testid="element-replace-card-more"]').trigger('click')
    await cards()[0]!.get('[data-testid="element-replace-card-remove"]').trigger('click')
    expect(wrapper.get('[role="alertdialog"]').text()).toContain('确定删除该任务吗？删除后无法恢复。')
    wrapper.unmount()
  })
  it.each(['queued', 'processing'] as const)('disables whole-group deletion when a version is %s', async (status) => {
    const versioned: VideoTask[] = [
      { ...tasks[0]!, operator: 'element-replace', id: 'v2', name: '模特替换', status, versionGroup: 'v1', version: 2 },
      { ...tasks[0]!, operator: 'element-replace', id: 'v1', name: '模特替换', status: 'completed', versionGroup: 'v1', version: 1 },
    ]
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace' }, tasks: versioned } })
    await wrapper.get('[data-testid="element-replace-card-more"]').trigger('click')
    expect(wrapper.get('[data-testid="element-replace-card-remove"]').attributes('disabled')).toBeDefined()
    wrapper.unmount()
  })
  it('downloads the latest version video from the element replacement card menu', async () => {
    localStorage.clear()
    const v1: VideoTask = { ...tasks[0]!, operator: 'element-replace', id: 'v1', name: '模特替换', status: 'completed', versionGroup: 'v1', version: 1,
      input: { prototypeDemo: true, resultVideo: { id: 'r1', name: 'v1.mp4', kind: 'video', source: 'url', url: 'https://example.com/v1.mp4' } } }
    const v2: VideoTask = { ...v1, id: 'v2', version: 2,
      input: { prototypeDemo: true, resultVideo: { id: 'r2', name: 'v2.mp4', kind: 'video', source: 'url', url: 'https://example.com/v2.mp4' } } }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换' }, tasks: [v2, v1] } })
    await wrapper.get('[data-testid="element-replace-card-more"]').trigger('click')
    const download = wrapper.get('[data-testid="element-replace-card-download"]')
    expect(download.attributes('href')).toBe('https://example.com/v2.mp4')
    expect(download.attributes('download')).toBe('模特替换-V2.mp4')
    await download.trigger('click')
    expect(listAdoptionBehaviors().find(item => item.actionType === 'download')).toMatchObject({ taskId: 'v1', versionId: 'v2', versionLabel: 'V2', entry: '任务列表' })
    expect(wrapper.find('[data-testid="element-replace-card-download"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it('hides the card download while the latest version has no video', async () => {
    const v1: VideoTask = { ...tasks[0]!, operator: 'element-replace', id: 'v1', name: '模特替换', status: 'completed', versionGroup: 'v1', version: 1,
      input: { prototypeDemo: true, resultVideo: { id: 'r1', name: 'v1.mp4', kind: 'video', source: 'url', url: 'https://example.com/v1.mp4' } } }
    const v2: VideoTask = { ...v1, id: 'v2', version: 2, status: 'processing', input: { prototypeDemo: true } }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换' }, tasks: [v2, v1] } })
    await wrapper.get('[data-testid="element-replace-card-more"]').trigger('click')
    expect(wrapper.find('[data-testid="element-replace-card-download"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="element-replace-card-copy"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it('combines name search and task status filtering', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta, tasks } })
    await wrapper.get('input[aria-label="搜索任务"]').setValue('运动鞋')
    expect(wrapper.findAll('[data-testid="task-card"]')).toHaveLength(1)
    await wrapper.get('[data-status="processing"]').trigger('click')
    expect(wrapper.findAll('[data-testid="task-card"]')).toHaveLength(0)
    await wrapper.get('input[aria-label="搜索任务"]').setValue('')
    expect(wrapper.text()).toContain('外套展示')
    expect(wrapper.text()).not.toContain('运动鞋展示')
    wrapper.unmount()
  })
  it('copies a prompt task instead of editing it in place', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'prompt-generate', title: '视频 Prompt 生成' }, tasks: [{ ...tasks[0]!, operator: 'prompt-generate', status: 'processing' }] } })
    const copy = wrapper.get('button[aria-label="复制运动鞋展示"]')
    expect(copy.attributes('title')).toBe('复制')
    expect(copy.attributes('disabled')).toBeUndefined()
    await copy.trigger('click')
    expect(wrapper.emitted('copy')).toEqual([['1']])
    expect(wrapper.find('button[aria-label="编辑运动鞋展示"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each(['queued', 'processing', 'completed', 'failed', 'timeout'] as const)(
    'keeps copy enabled for a task in %s state',
    async (status) => {
      const task: VideoTask = { ...tasks[0]!, status }
      const wrapper = mount(VideoTaskList, { props: { meta, tasks: [task] } })
      const copy = wrapper.get('button[aria-label="复制运动鞋展示"]')
      expect(copy.attributes('disabled')).toBeUndefined()
      await copy.trigger('click')
      expect(wrapper.emitted('copy')).toEqual([['1']])
      wrapper.unmount()
    },
  )

  it('shows the failure reason in red on the task card with a fallback', () => {
    const wrapper = mount(VideoTaskList, {
      props: {
        meta,
        tasks: [
          { ...tasks[0]!, status: 'failed', input: { failureReason: '模型服务不可用' } },
          { ...tasks[1]!, status: 'failed', input: {} },
        ],
      },
    })
    const reasons = wrapper.findAll('[data-testid="task-failure-reason"]')
    expect(reasons.map((item) => item.text())).toEqual([
      '模型服务不可用',
      '未返回具体失败原因',
    ])
    expect(reasons.every((item) => item.classes().includes('task-card__failure'))).toBe(true)
  })
  it('shows the parent task status set as 全部、排队中、处理中、已结束', () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换' }, tasks: [{ ...tasks[0]!, operator: 'element-replace' }] } })
    expect(wrapper.findAll('[role="tab"]').map(node => node.text().replace(/\d+$/, ''))).toEqual(['全部', '排队中', '处理中', '已结束'])
    expect(wrapper.text()).not.toContain('已取消')
    expect(wrapper.text()).not.toContain('替换中')
    wrapper.unmount()
  })
  it('filters element tasks by parent status and labels the latest child status', async () => {
    const versioned: VideoTask[] = [
      { ...tasks[0]!, operator: 'element-replace', id: 'p2', name: '模特替换', status: 'processing', versionGroup: 'g', version: 2 },
      { ...tasks[0]!, operator: 'element-replace', id: 'p1', name: '模特替换', status: 'completed', versionGroup: 'g', version: 1 },
    ]
    const ended: VideoTask = { ...tasks[0]!, operator: 'element-replace', id: 'ended', name: '外套展示', status: 'failed' }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace', title: '元素替换' }, tasks: [...versioned, ended] } })
    expect(wrapper.get('[data-testid="element-replace-card-status"]').text()).toBe('处理中')
    expect(wrapper.get('[data-testid="tab-processing"]').text()).toContain('1')
    expect(wrapper.get('[data-testid="tab-ended"]').text()).toContain('1')
    await wrapper.get('[data-status="ended"]').trigger('click')
    expect(wrapper.findAll('[data-testid="task-card"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('外套展示')
    wrapper.unmount()
  })
  it('shows the speech status set including the platform queue', () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'speech-synthesis', title: '语音合成', processingLabel: '合成中' }, tasks: [{ ...tasks[0]!, operator: 'speech-synthesis' }] } })
    expect(wrapper.findAll('[role="tab"]').map(node => node.text().replace(/\d+$/, ''))).toEqual(['全部', '排队中', '合成中', '已完成', '失败'])
    expect(wrapper.text()).not.toContain('超时')
    wrapper.unmount()
  })
  it('shows the complete audio video merge status set', () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'audio-video-merge', title: '音视频合成', processingLabel: '合成中' }, tasks: [{ ...tasks[0]!, operator: 'audio-video-merge' }] } })
    expect(wrapper.findAll('[role="tab"]').map(node => node.text().replace(/\d+$/, ''))).toEqual([
      '全部', '排队中', '处理中', '已完成', '失败', '超时', '已取消',
    ])
    wrapper.unmount()
  })
  it('keeps new tasks in the name dialog until a nonblank name is confirmed', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta, tasks: [] }, attachTo: document.body })
    await wrapper.get('[data-testid="new-task"]').trigger('click')
    await wrapper.get('input[aria-label="任务名称"]').setValue('   ')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('create')).toBeUndefined()
    await wrapper.get('input[aria-label="任务名称"]').setValue('鞋款分镜')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('create')?.[0]).toEqual(['鞋款分镜'])
    wrapper.unmount()
  })
  it('shows execution time instead of creation time and leaves queued tasks editable', async () => {
    const queued: VideoTask = { ...tasks[0]!, operator: 'speech-synthesis', status: 'queued', startedAt: null }
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'speech-synthesis' }, tasks: [queued] } })
    expect(wrapper.text()).toContain('尚未开始')
    expect(wrapper.text()).not.toContain('2026-10-21')
    const view = wrapper.get('button[aria-label="查看运动鞋展示"]')
    expect(view.attributes('title')).toBe('查看并修改配置')
    await view.trigger('click'); expect(wrapper.emitted('view')).toEqual([['1']])
    await wrapper.setProps({ tasks: [{ ...queued, status: 'completed', startedAt: '2026-10-28T02:00:00Z' }] })
    expect(wrapper.text()).toContain('开始执行：2026-10-28 10:00:00')
    wrapper.unmount()
  })
  it('requires confirmation before removing an existing task', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta, tasks }, attachTo: document.body })
    await wrapper.get('button[aria-label="删除运动鞋展示"]').trigger('click')
    expect(wrapper.emitted('remove')).toBeUndefined()
    await wrapper.get('[data-testid="confirm-delete"]').trigger('click')
    expect(wrapper.emitted('remove')?.[0]).toEqual(['1'])
    wrapper.unmount()
  })
  it('opens the online video creator configuration directly', async () => {
    const wrapper = mount(VideoTaskList, { props: { meta: { ...meta, operator: 'video-generate', title: '视频生成', namePrefix: '视频生成' }, tasks: [] } })
    await wrapper.get('[data-testid="new-task"]').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.emitted('create')?.[0]?.[0]).toMatch(/^视频生成-/)
    wrapper.unmount()
  })
})
