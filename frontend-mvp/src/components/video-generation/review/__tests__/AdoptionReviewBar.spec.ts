import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdoptionReviewBar from '../AdoptionReviewBar.vue'
import { getMyAdoptionReview } from '@/composables/useAdoptionReview'

const props = {
  capability: 'viral-replicate' as const,
  taskId: 'task-1', shotId: 'shot-1', shotNo: 1, versionId: 'shot-1-v2', versionLabel: 'V2',
  videoUrl: 'https://example.com/shot.mp4',
}
const target = { capability: 'viral-replicate' as const, taskId: 'task-1', shotId: 'shot-1', versionId: 'shot-1-v2' }

describe('adoption review bar', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ reviews: [], behaviors: [] }) }))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('adopts in one click and reflects the saved state', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    expect(wrapper.get('[data-testid="adoption-review-bar"]').text()).toContain('结果评价')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('评价结果会用于优化生成效果')
    await wrapper.get('[data-testid="adoption-adopt"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('已采纳')
    expect(wrapper.get('[data-testid="adoption-adopt"]').attributes('aria-pressed')).toBe('true')
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'adopt', source: 'voluntary', videoUrl: 'https://example.com/shot.mp4' })
    wrapper.unmount()
  })

  it('opens the reason dialog directly on 不采纳 and submits the chosen reason', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    expect(wrapper.find('[data-testid="adoption-reason-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="adoption-rating-adopt"]').exists()).toBe(false)
    await wrapper.findAll('[data-testid="adoption-reason-option"]')[2]!.trigger('click')
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    const status = wrapper.get('[data-testid="adoption-review-status"]').text()
    expect(status).toContain('不采纳：动作表情异常')
    expect(wrapper.find('[data-testid="adoption-reason-dialog"]').exists()).toBe(false)
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'reject', reasonCodes: ['motion_issue'], customReason: '' })
    wrapper.unmount()
  })

  it('shows the reason description on hover and hides it on leave', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    const first = wrapper.findAll('[data-testid="adoption-reason-option"]')[0]!
    expect(wrapper.find('[data-testid="adoption-reason-tooltip"]').exists()).toBe(false)
    await first.trigger('mouseenter')
    expect(wrapper.get('[data-testid="adoption-reason-tooltip"]').text()).toBe('人物、商品、场景不像参考，或与待复刻原片不一致')
    await first.trigger('mouseleave')
    expect(wrapper.find('[data-testid="adoption-reason-tooltip"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('keeps the selected reason and saves the supplement text', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    await wrapper.findAll('[data-testid="adoption-reason-option"]')[2]!.trigger('click')
    await wrapper.get('[data-testid="adoption-comment"]').setValue('口型对不上')
    const pressed = wrapper.findAll('[data-testid="adoption-reason-option"]').filter(option => option.attributes('aria-pressed') === 'true')
    expect(pressed.map(option => option.text())).toEqual(['动作表情异常'])
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('不采纳：动作表情异常；补充说明：口型对不上')
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'reject', reasonCodes: ['motion_issue'], customReason: '口型对不上' })
    wrapper.unmount()
  })

  it('offers 其他 as a selectable reason', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    const options = wrapper.findAll('[data-testid="adoption-reason-option"]')
    expect(options.map(option => option.text()).at(-1)).toBe('其他')
    await options.at(-1)!.trigger('click')
    await wrapper.get('[data-testid="adoption-comment"]').setValue('服装颜色偏色')
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(getMyAdoptionReview(target)).toMatchObject({
      rating: 'reject', reasonCodes: ['other'], reasonLabel: '其他', customReason: '服装颜色偏色',
    })
    wrapper.unmount()
  })

  it('submits a rejection without any reason', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-reason-submit"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('不采纳：未填写原因')
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'reject', reasonCodes: [], customReason: '' })
    wrapper.unmount()
  })

  it('keeps only the latest reason in one rejection', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    await wrapper.findAll('[data-testid="adoption-reason-option"]')[1]!.trigger('click')
    await wrapper.findAll('[data-testid="adoption-reason-option"]')[4]!.trigger('click')
    const pressed = wrapper.findAll('[data-testid="adoption-reason-option"]').filter(option => option.attributes('aria-pressed') === 'true')
    expect(pressed).toHaveLength(1)
    expect(pressed[0]!.text()).toContain('AI感重')
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(getMyAdoptionReview(target)).toMatchObject({ reasonCodes: ['ai_look'], reasonLabel: 'AI感重' })
    wrapper.unmount()
  })

  it('clears the reason when clicking the selected option again', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    const option = wrapper.findAll('[data-testid="adoption-reason-option"]')[1]!
    await option.trigger('click')
    expect(option.attributes('aria-pressed')).toBe('true')
    await option.trigger('click')
    expect(option.attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('accepts other text as the only rejection reason', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    await wrapper.get('[data-testid="adoption-comment"]').setValue('手指边缘闪烁')
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(getMyAdoptionReview(target)).toMatchObject({ reasonCodes: [], customReason: '手指边缘闪烁' })
    wrapper.unmount()
  })

  it('reopens a rejection with the saved reasons and allows switching to adoption', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    await wrapper.findAll('[data-testid="adoption-reason-option"]')[1]!.trigger('click')
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    const selected = wrapper.findAll('[data-testid="adoption-reason-option"]').filter(option => option.attributes('aria-pressed') === 'true')
    expect(selected.map(option => option.text())).toEqual(['画面变形穿模'])
    await wrapper.get('[data-testid="adoption-reason-cancel"]').trigger('click')
    await wrapper.get('[data-testid="adoption-adopt"]').trigger('click')
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'adopt', reasonCodes: [], editCount: 1 })
    wrapper.unmount()
  })

  it('switches the evaluated target when the version changes', async () => {
    const wrapper = mount(AdoptionReviewBar, { props })
    await wrapper.get('[data-testid="adoption-adopt"]').trigger('click')
    await wrapper.setProps({ versionId: 'shot-1-v1', versionLabel: 'V1' })
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('评价结果会用于优化生成效果')
    await wrapper.get('[data-testid="adoption-adopt"]').trigger('click')
    expect(getMyAdoptionReview({ ...target, versionId: 'shot-1-v1' })?.rating).toBe('adopt')
    wrapper.unmount()
  })
})
