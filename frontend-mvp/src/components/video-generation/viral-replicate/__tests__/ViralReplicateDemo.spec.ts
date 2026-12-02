import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ViralReplicateDemo from '../ViralReplicateDemo.vue'
import { getMyAdoptionReview, listAdoptionBehaviors } from '@/composables/useAdoptionReview'

const taskId = 'viral-demo-20261126'
const firstVersion = { capability: 'viral-replicate' as const, taskId, shotId: 'shot-1', versionId: 'shot-1-v2' }
const olderVersion = { ...firstVersion, versionId: 'shot-1-v1' }

describe('viral replicate prototype result', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ reviews: [], behaviors: [] }) }))
  })
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

  it('renders three shots and their versions with a per-version evaluation entry', () => {
    const wrapper = mount(ViralReplicateDemo)
    expect(wrapper.findAll('[data-testid="vr-shot-item"]')).toHaveLength(3)
    expect(wrapper.findAll('[data-testid="vr-version-item"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="vr-player-download"]').text()).toContain('下载视频')
    expect(wrapper.get('[data-testid="adoption-review-bar"]').text()).toContain('结果评价')
    expect(wrapper.text()).toContain('分镜 1')
    wrapper.unmount()
  })

  it('downloads directly and records behavior per version without a review gate', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.get('[data-testid="vr-player-download"]').trigger('click')
    expect(wrapper.find('[data-testid="adoption-dialog"]').exists()).toBe(false)
    expect(click).toHaveBeenCalledTimes(1)
    expect(getMyAdoptionReview(firstVersion)).toBeNull()
    await wrapper.get('[data-testid="vr-player-download"]').trigger('click')
    expect(click).toHaveBeenCalledTimes(2)
    expect(listAdoptionBehaviors().find(item => item.actionType === 'download' && item.versionId === 'shot-1-v2')?.count).toBe(2)
    wrapper.unmount()
  })

  it('records version downloads separately from the player', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.findAll('[data-testid="vr-version-item"]')[1]!.get('[data-testid="vr-version-download"]').trigger('click')
    expect(click).toHaveBeenCalledTimes(1)
    expect(getMyAdoptionReview(olderVersion)).toBeNull()
    expect(listAdoptionBehaviors().find(item => item.actionType === 'download' && item.versionId === 'shot-1-v1')?.entry).toBe('版本记录')
    wrapper.unmount()
  })

  it('submits a rejection without reasons from the player strip', async () => {
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.get('[data-testid="adoption-reject"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-reason-submit"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="adoption-reason-submit"]').trigger('click')
    expect(getMyAdoptionReview(firstVersion)).toMatchObject({ rating: 'reject', reasonCodes: [], customReason: '', source: 'voluntary' })
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('已不采纳：未填写原因')
    wrapper.unmount()
  })

  it('deletes a version and falls back to the remaining one', async () => {
    const wrapper = mount(ViralReplicateDemo)
    expect(wrapper.findAll('[data-testid="vr-version-item"]')[0]!.classes()).toContain('version-row--active')
    await wrapper.findAll('[data-testid="vr-version-delete"]')[0]!.trigger('click')
    expect(wrapper.findAll('[data-testid="vr-version-item"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="vr-version-item"]')[0]!.classes()).toContain('version-row--active')
    expect(listAdoptionBehaviors().find(item => item.actionType === 'delete_version')?.versionId).toBe('shot-1-v2')
    expect(wrapper.get('[data-testid="vr-player-download"]').text()).toContain('下载视频')
    wrapper.unmount()
  })

  it('keeps evaluations per shot when switching shots', async () => {
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.get('[data-testid="adoption-adopt"]').trigger('click')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('已采纳')
    await wrapper.findAll('[data-testid="vr-shot-item"]')[1]!.trigger('click')
    expect(wrapper.get('[data-testid="adoption-review-status"]').text()).toContain('评价结果会用于优化生成效果')
    expect(wrapper.text()).toContain('分镜 2')
    expect(listAdoptionBehaviors()).toHaveLength(0)
    wrapper.unmount()
  })

  it('records passive behaviors for material saving and regenerating', async () => {
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.get('[data-testid="vr-save-material"]').trigger('click')
    await wrapper.get('[data-testid="vr-regenerate-current"]').trigger('click')
    await wrapper.get('[data-testid="vr-regenerate-all"]').trigger('click')
    const behaviors = listAdoptionBehaviors()
    expect(behaviors).toHaveLength(2)
    expect(behaviors.find(item => item.actionType === 'save_material')?.entry).toBe('播放器')
    expect(behaviors.find(item => item.actionType === 'regenerate')?.count).toBe(2)
    wrapper.unmount()
  })

  it('retries directly from the top-right edit retry without a reason dialog', async () => {
    const wrapper = mount(ViralReplicateDemo)
    await wrapper.get('[data-testid="vr-retry"]').trigger('click')
    expect(wrapper.find('[data-testid="adoption-reason-dialog"]').exists()).toBe(false)
    expect(getMyAdoptionReview(firstVersion)).toBeNull()
    expect(listAdoptionBehaviors().find(item => item.actionType === 'regenerate')?.count).toBe(1)
    await wrapper.get('[data-testid="vr-retry"]').trigger('click')
    expect(listAdoptionBehaviors().find(item => item.actionType === 'regenerate')?.count).toBe(2)
    wrapper.unmount()
  })
})
