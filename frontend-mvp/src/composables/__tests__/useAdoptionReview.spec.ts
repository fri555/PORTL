import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  adoptionTargetKey, clearAdoptionData, getMyAdoptionReview, listAdoptionBehaviors,
  listAdoptionReviews, recordAdoptionBehavior, saveAdoptionReview,
} from '../useAdoptionReview'

const target = { capability: 'element-replace' as const, taskId: 'group-1', versionId: 'task-1', versionLabel: 'V1' }

describe('adoption review store', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ reviews: [], behaviors: [] }) }))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('stores an adoption with reviewer snapshot, source and configuration snapshot', () => {
    saveAdoptionReview({ target, rating: 'adopt', source: 'voluntary', videoUrl: 'https://example.com/result.mp4', configSnapshot: { model: 'seedance-2.0' } })
    const saved = getMyAdoptionReview(target)
    expect(saved).toMatchObject({
      capability: 'element-replace', taskId: 'group-1', versionId: 'task-1', versionLabel: 'V1',
      rating: 'adopt', reasonCodes: [], reasonLabel: '', customReason: '', source: 'voluntary',
      reviewerId: 'u_001', reviewerName: '朝暮', department: '天马集团', editCount: 0,
      videoUrl: 'https://example.com/result.mp4', configSnapshot: { model: 'seedance-2.0' },
    })
    expect(saved?.firstSubmittedAt).toBeTruthy()
    expect(listAdoptionReviews()).toHaveLength(1)
  })

  it('stores a rejection without reasons and fills labels when reasons exist', () => {
    saveAdoptionReview({ target, rating: 'reject', source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'reject', reasonCodes: [], reasonLabel: '', customReason: '', source: 'voluntary', editCount: 0 })
    saveAdoptionReview({ target, rating: 'reject', reasonCodes: ['element_reference_mismatch'], source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    expect(getMyAdoptionReview(target)).toMatchObject({ rating: 'reject', reasonCodes: ['element_reference_mismatch'], reasonLabel: '元素替换效果差', source: 'voluntary', editCount: 1 })
  })

  it('stores multiple reasons with joined labels and an optional other text', () => {
    saveAdoptionReview({ target, rating: 'reject', reasonCodes: ['element_reference_mismatch', 'product_detail_changed'], customReason: ' 手指边缘有闪烁 ', source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    expect(getMyAdoptionReview(target)).toMatchObject({
      reasonCodes: ['element_reference_mismatch', 'product_detail_changed'], reasonLabel: '元素替换效果差、商品细节改变', customReason: '手指边缘有闪烁',
    })
    const second = { ...target, versionId: 'task-2' }
    saveAdoptionReview({ target: second, rating: 'reject', customReason: '其它问题', source: 'voluntary', videoUrl: 'https://example.com/v2.mp4' })
    expect(getMyAdoptionReview(second)).toMatchObject({ reasonCodes: [], reasonLabel: '', customReason: '其它问题' })
  })

  it('updates the same record when the user changes the decision', () => {
    saveAdoptionReview({ target, rating: 'reject', reasonCodes: ['low_quality'], source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    saveAdoptionReview({ target, rating: 'adopt', source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    const records = listAdoptionReviews()
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ rating: 'adopt', reasonCodes: [], reasonLabel: '', customReason: '', source: 'voluntary', editCount: 1 })
  })

  it('keeps separate records for different versions of the same task', () => {
    const second = { ...target, versionId: 'task-2', versionLabel: 'V2' }
    expect(adoptionTargetKey(target)).not.toBe(adoptionTargetKey(second))
    saveAdoptionReview({ target, rating: 'adopt', source: 'voluntary', videoUrl: 'https://example.com/v1.mp4' })
    saveAdoptionReview({ target: second, rating: 'reject', reasonCodes: ['ai_look'], source: 'voluntary', videoUrl: 'https://example.com/v2.mp4' })
    expect(listAdoptionReviews()).toHaveLength(2)
    expect(getMyAdoptionReview(target)?.rating).toBe('adopt')
    expect(getMyAdoptionReview(second)?.rating).toBe('reject')
  })

  it('accumulates passive behaviors per action and version', () => {
    recordAdoptionBehavior({ target, actionType: 'download', entry: '播放器' })
    recordAdoptionBehavior({ target, actionType: 'download', entry: '版本记录' })
    recordAdoptionBehavior({ target: { ...target, versionId: 'task-2' }, actionType: 'download', entry: '版本记录' })
    recordAdoptionBehavior({ target, actionType: 'copy_url', entry: '输出地址行' })
    const behaviors = listAdoptionBehaviors()
    expect(behaviors).toHaveLength(3)
    expect(behaviors.find(item => item.actionType === 'download' && item.versionId === 'task-1')?.count).toBe(2)
    expect(behaviors.find(item => item.actionType === 'download' && item.versionId === 'task-2')?.count).toBe(1)
    expect(behaviors.find(item => item.actionType === 'copy_url')?.count).toBe(1)
  })

  it('clears both reviews and behaviors for the prototype reset', () => {
    saveAdoptionReview({ target, rating: 'adopt', source: 'voluntary', videoUrl: 'https://example.com/result.mp4' })
    clearAdoptionData()
    expect(listAdoptionReviews()).toEqual([])
    expect(listAdoptionBehaviors()).toEqual([])
  })
})
