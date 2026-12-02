// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createAdoptionReviewStore, type AdoptionReviewStore } from './adoption-reviews'

const now = '2026-11-29T10:00:00.000Z'
const review = {
  id: 'review-1', capability: 'element-replace', taskId: 'group-1', versionId: 'version-1', versionLabel: 'V1',
  rating: 'reject', reasonCode: 'other', reasonLabel: '其他', customReason: '手指边缘闪烁', comment: '',
  videoUrl: 'https://example.com/result.mp4', source: 'download_gate', reviewerId: 'u_001', reviewerName: '朝暮',
  department: '天马集团', firstSubmittedAt: now, updatedAt: now, editCount: 0, configSnapshot: { model: 'seedance-2.0' },
}
const behavior = {
  id: 'behavior-1', capability: 'element-replace', taskId: 'group-1', versionId: 'version-1', versionLabel: 'V1',
  actionType: 'download', entry: '播放器', count: 1, firstAt: now, lastAt: now,
  reviewerId: 'u_001', reviewerName: '朝暮', department: '天马集团',
}

let directory: string
let store: AdoptionReviewStore
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'adoption-reviews-'))
  store = createAdoptionReviewStore(directory)
})
afterEach(async () => {
  store.close()
  await rm(directory, { recursive: true, force: true })
})

describe('adoption review SQLite store', () => {
  it('persists reviews and behaviors after reopening the database', () => {
    store.saveReview(review)
    store.saveBehavior(behavior)
    store.close()
    store = createAdoptionReviewStore(directory)
    const data = store.list()
    expect(data.reviews).toHaveLength(1)
    expect(data.reviews[0]).toMatchObject({ id: 'review-1', reasonCodes: [], customReason: '手指边缘闪烁', configSnapshot: { model: 'seedance-2.0' } })
    expect(data.behaviors).toHaveLength(1)
    expect(data.behaviors[0]).toMatchObject({ actionType: 'download', count: 1 })
  })

  it('updates one version in place while preserving the first submission and source', () => {
    store.saveReview(review)
    const updated = store.saveReview({ ...review, id: 'review-2', rating: 'adopt', reasonCode: '', reasonLabel: '', customReason: '', source: 'voluntary', updatedAt: '2026-11-29T11:00:00.000Z', editCount: 1 })
    expect(store.list().reviews).toHaveLength(1)
    expect(updated).toMatchObject({ id: 'review-1', rating: 'adopt', source: 'download_gate', firstSubmittedAt: now, updatedAt: '2026-11-29T11:00:00.000Z', editCount: 1 })
  })

  it('keeps versions and shots isolated', () => {
    store.saveReview(review)
    store.saveReview({ ...review, id: 'review-2', versionId: 'version-2' })
    store.saveReview({ ...review, id: 'review-3', capability: 'viral-replicate', taskId: 'viral-1', shotId: 'shot-1', shotNo: 1, versionId: 'shot-1-v1' })
    expect(store.list().reviews).toHaveLength(3)
  })

  it('accepts a rejection without reasons and clears both tables', () => {
    store.saveReview({ ...review, reasonCode: '', reasonLabel: '', customReason: '', source: 'voluntary' })
    expect(store.list().reviews[0]).toMatchObject({ rating: 'reject', reasonCodes: [], reasonLabel: '', customReason: '' })
    store.saveBehavior(behavior)
    store.clear()
    expect(store.list()).toEqual({ reviews: [], behaviors: [] })
  })
})
