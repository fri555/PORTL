import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SourceChatDetail from '../SourceChatDetail.vue'

describe('SourceChatDetail expert todo progress', () => {
  async function mountRunningChat() {
    const wrapper = mount(SourceChatDetail, {
      attachTo: document.body,
      props: { sessionId: 'expert-plan-demo', agentId: 'biz-01', persistState: false },
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()
    return wrapper
  }

  async function sendMessage(wrapper: Awaited<ReturnType<typeof mountRunningChat>>, text: string) {
    await wrapper.get('textarea[aria-label="继续对话"]').setValue(text)
    await wrapper.get('.compact-composer > button[aria-label="发送"]').trigger('click')
    await flushPromises()
  }

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    vi.spyOn(Date, 'now').mockReturnValue(new Date('2026-11-15T12:00:00+08:00').getTime())
    window.history.replaceState({}, '', '/PORTL/chat/expert-plan-demo?planState=running&agent=biz-01')
  })
  afterEach(() => {
    document.body.innerHTML = ''
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  it('mounts the progress line immediately above the active input in an expert conversation', async () => {
    const wrapper = mount(SourceChatDetail, {
      attachTo: document.body,
      props: { sessionId: 'expert-plan-demo', agentId: 'biz-01', persistState: false },
      global: { stubs: { Teleport: true } },
    })
    await flushPromises()

    const progress = wrapper.get('[data-testid="expert-todo-progress"]')
    const inputLine = wrapper.get('[data-testid="expert-inline-input"]')
    expect(progress.text()).toContain('进度 1/3')
    expect(progress.element.parentElement).toBe(inputLine.element)
    wrapper.unmount()
  })

  it('queues running-task messages by default without marking them as interjections', async () => {
    const wrapper = await mountRunningChat()

    expect(wrapper.get('[data-testid="send-mode-queue"]').attributes('aria-pressed')).toBe('true')
    await sendMessage(wrapper, '补充排队要求')

    const queued = wrapper.get('[data-testid="queued-message-1"]')
    expect(queued.text()).toContain('补充排队要求')
    expect(queued.text()).toContain('排队中')
    expect(wrapper.find('[data-testid="interject-tag"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="sent-follow-up"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches to interject mode and sends an immediate tagged message', async () => {
    const wrapper = await mountRunningChat()

    await wrapper.get('[data-testid="send-mode-interject"]').trigger('click')
    expect(wrapper.get('[data-testid="send-mode-interject"]').attributes('aria-pressed')).toBe('true')
    await sendMessage(wrapper, '立即补充插话')

    expect(wrapper.get('[data-testid="sent-follow-up"]').text()).toContain('立即补充插话')
    expect(wrapper.get('[data-testid="interject-tag"]').text()).toBe('执行中插入')
    expect(wrapper.get('[data-testid="interject-ack-1"]').text()).toContain('当前步骤结束后处理')
    wrapper.unmount()
  })

  it('preserves queue order and supports editing and deleting pending messages', async () => {
    const wrapper = await mountRunningChat()

    await sendMessage(wrapper, '第一条')
    await sendMessage(wrapper, '第二条')

    expect(wrapper.findAll('[data-testid^="queued-message-"]:not([data-testid="queued-message-list"])')).toHaveLength(2)
    expect(wrapper.get('[data-testid="queued-message-1"]').text()).toContain('第一条')
    expect(wrapper.get('[data-testid="queued-message-2"]').text()).toContain('第二条')

    await wrapper.get('[data-testid="queued-message-2"] [aria-label="上移排队消息"]').trigger('click')
    expect(wrapper.findAll('[data-testid^="queued-message-"]:not([data-testid="queued-message-list"])')[0].text()).toContain('第二条')

    await wrapper.get('[data-testid="queued-message-1"] [aria-label="编辑排队消息"]').trigger('click')
    await wrapper.get('[data-testid="queue-edit-1"]').setValue('编辑后的第一条')
    await wrapper.get('[data-testid="queued-message-1"]').findAll('button').find(button => button.text() === '保存')!.trigger('click')
    expect(wrapper.get('[data-testid="queued-message-1"]').text()).toContain('编辑后的第一条')

    await wrapper.get('[data-testid="queued-message-1"] [aria-label="删除排队消息"]').trigger('click')
    expect(wrapper.findAll('[data-testid^="queued-message-"]:not([data-testid="queued-message-list"])')).toHaveLength(1)
    wrapper.unmount()
  })

  it('processes queued messages one by one and leaves remaining items unprocessed after termination', async () => {
    const wrapper = await mountRunningChat()

    await sendMessage(wrapper, '任务完成后再执行')
    await wrapper.get('[data-testid="send-mode-interject"]').trigger('click')
    await sendMessage(wrapper, '本轮修正插话')
    await vi.advanceTimersByTimeAsync(1800)
    await flushPromises()

    expect(wrapper.get('[data-testid="queued-message-1"]').text()).toContain('排队已开始')
    await wrapper.findAll('button').find(button => button.text() === '停止执行')!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="queue-status-1"]').text()).toBe('未处理')
    expect(wrapper.get('[data-testid="interject-ack-1"]').text()).toContain('任务已终止，本条插话未处理')
    expect(wrapper.get('textarea[aria-label="继续对话"]').attributes('disabled')).toBeDefined()
    await vi.advanceTimersByTimeAsync(1800)
    expect(wrapper.get('[data-testid="queue-status-1"]').text()).toBe('未处理')
    wrapper.unmount()
  })

  it('removes a queued message after it is processed and exits the pending list', async () => {
    const wrapper = await mountRunningChat()

    await sendMessage(wrapper, '完成这一轮')
    await vi.advanceTimersByTimeAsync(1800)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1800)
    await flushPromises()

    expect(wrapper.find('[data-testid="queued-message-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="queued-message-list"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
