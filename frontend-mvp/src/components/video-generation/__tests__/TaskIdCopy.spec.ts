import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import TaskIdCopy from '../TaskIdCopy.vue'
import VideoTaskList from '../VideoTaskList.vue'
import type { VideoTask } from '@/types/video-generation'

const meta = { operator: 'storyboard' as const, title: '视频分镜', description: '', namePrefix: '视频分镜', processingLabel: '拆解中' }
const task = (overrides: Partial<VideoTask>): VideoTask => ({ id: 'video-0f3c9a2b', operator: 'storyboard', name: '运动鞋展示', status: 'completed', createdAt: '2026-10-21T10:00:00Z', input: {}, ...overrides })
const wrappers: VueWrapper[] = []
function render(component: any, options: Record<string, unknown>) {
  const wrapper = mount(component, { attachTo: document.body, ...options })
  wrappers.push(wrapper)
  return wrapper
}

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('任务ID快捷复制', () => {
  it('copies the id through the clipboard and confirms it above the trigger', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const wrapper = render(TaskIdCopy, { props: { id: 'video-0f3c9a2b' } })
    expect(wrapper.get('[data-testid="task-id-copy"]').attributes('title')).toBe('任务ID：video-0f3c9a2b（点击复制）')
    await wrapper.get('[data-testid="task-id-copy"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('video-0f3c9a2b')
    expect(wrapper.get('[role="status"]').text()).toBe('已复制')
  })

  it('falls back to execCommand when the clipboard API is unavailable on an insecure origin', async () => {
    const execCommand = vi.fn(() => true)
    document.execCommand = execCommand
    const wrapper = render(TaskIdCopy, { props: { id: 'video-0f3c9a2b' } })
    await wrapper.get('[data-testid="task-id-copy"]').trigger('click')
    await flushPromises()
    expect(execCommand).toHaveBeenCalledWith('copy')
    expect(wrapper.get('[role="status"]').text()).toBe('已复制')
    expect(document.querySelectorAll('textarea')).toHaveLength(0)
  })

  it('tells the user to copy manually when every copy route is blocked', async () => {
    document.execCommand = vi.fn(() => false)
    const wrapper = render(TaskIdCopy, { props: { id: 'video-0f3c9a2b' } })
    await wrapper.get('[data-testid="task-id-copy"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('复制失败，请手动复制')
  })

  it('offers the copy entry on every card of the capability task list without emitting list actions', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const wrapper = render(VideoTaskList, { props: { meta, tasks: [task({}), task({ id: 'video-7d1e4c88', name: '外套展示', status: 'failed' })] } })
    const entries = wrapper.findAll('[data-testid="task-id-copy"]')
    expect(entries.map((entry) => entry.text())).toEqual(['video-0f3c9a2b', 'video-7d1e4c88'])
    await entries[1]!.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith('video-7d1e4c88')
    expect(entries[1]!.get('[role="status"]').text()).toBe('已复制')
    expect(wrapper.emitted('view')).toBeUndefined()
    expect(wrapper.emitted('copy')).toBeUndefined()
    expect(wrapper.emitted('remove')).toBeUndefined()
  })
})

describe('任务列表失败原因中文化', () => {
  it.each([
    ['Failed to fetch', 'Submission.Unconfirmed', '网络连接失败，请检查网络后重试'],
    ['InputTextSensitiveContentDetected', 'Generation.Failed', '内容未通过安全审核，请调整素材或描述后重试'],
    ['InternalError', undefined, '视频服务暂时不可用，请稍后重试'],
    [undefined, 'Content.Invalid', '素材内容不合规或无法识别，请更换原视频或参考图后重试'],
    [undefined, 'HTTP_429', '请求过于频繁，请稍后重试'],
    ['参考图无法读取', 'Content.Invalid', '参考图无法读取'],
  ])('shows a Chinese reason for the service failure %s / %s', (message, code, expected) => {
    const remoteJob = { id: 'request-failed', status: 'failed' as const, createdAt: '2026-10-26T03:00:00Z', updatedAt: '2026-10-26T03:01:00Z', ...(code || message ? { error: { code: code ?? 'Generation.Failed', message: message ?? '' } } : {}) }
    const wrapper = render(VideoTaskList, { props: { meta: { ...meta, operator: 'element-replace' }, tasks: [task({ id: 'video-5a2b8c10', operator: 'element-replace', status: 'failed', remoteJob })] } })
    expect(wrapper.get('[data-testid="task-failure-reason"]').text()).toBe(expected)
  })

  it('still falls back when a failed task carries neither a message nor a code', () => {
    const wrapper = render(VideoTaskList, { props: { meta, tasks: [task({ status: 'failed' })] } })
    expect(wrapper.get('[data-testid="task-failure-reason"]').text()).toBe('未返回具体失败原因')
  })
})
