import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { mockUser } from '@/mock/user'
import {
  ADOPTION_COMMENT_LIMIT,
  ELEMENT_REJECT_REASON_OPTIONS,
  OTHER_REASON_OPTION,
  REJECT_REASON_OPTIONS,
  type AdoptionBehaviorRecord,
  type AdoptionBehaviorType,
  type AdoptionCapability,
  type AdoptionReviewInput,
  type AdoptionReviewRecord,
  type AdoptionTarget,
} from '@/types/adoption-review'

const REVIEWS_KEY = 'tianma-video-adoption-reviews-v1'
const BEHAVIORS_KEY = 'tianma-video-adoption-behaviors-v1'
const API_URL = `${import.meta.env.BASE_URL}api/video/adoption-reviews`
export const ADOPTION_REVIEWS_CHANGED = 'tianma:adoption-reviews-changed'
export const ADOPTION_BEHAVIORS_CHANGED = 'tianma:adoption-behaviors-changed'
export const adoptionSyncStatus = ref<'idle' | 'saving' | 'saved' | 'error'>('idle')
let pendingWrites = 0
let pendingWriteError = false
let initialSync: Promise<void> | null = null
export { ADOPTION_COMMENT_LIMIT, REJECT_REASON_OPTIONS }
export type { AdoptionBehaviorRecord, AdoptionBehaviorType, AdoptionRating, AdoptionReviewInput, AdoptionReviewRecord, AdoptionTarget } from '@/types/adoption-review'

const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value)
const reviewer = { id: mockUser.id, name: mockUser.displayName, department: mockUser.department }
const uniqueId = () => `review-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`
const behaviorTypes: AdoptionBehaviorType[] = ['download', 'copy_url', 'save_material', 'regenerate', 'delete_version', 'play', 'complete_play']

export function adoptionTargetKey(target: AdoptionTarget): string {
  return [target.capability, target.taskId, target.shotId ?? '', target.versionId ?? ''].join('|')
}
export function rejectReasonLabel(code: string, capability?: AdoptionCapability): string {
  if (code === OTHER_REASON_OPTION.code) return OTHER_REASON_OPTION.label
  const options = capability === 'element-replace'
    ? [...ELEMENT_REJECT_REASON_OPTIONS, ...REJECT_REASON_OPTIONS]
    : [...REJECT_REASON_OPTIONS, ...ELEMENT_REJECT_REASON_OPTIONS]
  return (options as { code: string; label: string }[]).find(option => option.code === code)?.label ?? ''
}
function normalizeReview(item: AdoptionReviewRecord): AdoptionReviewRecord {
  const legacyCode = (item as AdoptionReviewRecord & { reasonCode?: unknown }).reasonCode
  const codes = Array.isArray(item.reasonCodes)
    ? item.reasonCodes
    : typeof legacyCode === 'string' && legacyCode ? legacyCode.split(',') : []
  return {
    ...item,
    reasonCodes: codes.filter(code => typeof code === 'string' && !!code),
    reasonLabel: typeof item.reasonLabel === 'string' ? item.reasonLabel : '',
    customReason: typeof item.customReason === 'string' ? item.customReason : '',
    comment: typeof item.comment === 'string' ? item.comment : '',
  }
}
function validTarget(value: Record<string, any>): boolean {
  return (value.capability === 'viral-replicate' || value.capability === 'element-replace') && typeof value.taskId === 'string' && !!value.taskId
}
export function listAdoptionReviews(): AdoptionReviewRecord[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(REVIEWS_KEY) ?? '[]')
    return Array.isArray(value)
      ? value.filter(item => record(item) && validTarget(item) && typeof item.id === 'string' && (item.rating === 'adopt' || item.rating === 'reject'))
        .map(item => normalizeReview(item as AdoptionReviewRecord))
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      : []
  } catch { return [] }
}
export function listAdoptionBehaviors(): AdoptionBehaviorRecord[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(BEHAVIORS_KEY) ?? '[]')
    return Array.isArray(value)
      ? value.filter(item => record(item) && validTarget(item) && typeof item.id === 'string' && behaviorTypes.includes(item.actionType))
        .sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt))) as AdoptionBehaviorRecord[]
      : []
  } catch { return [] }
}
function writeToServer(path: string, value: unknown): void {
  if (typeof fetch !== 'function') {
    adoptionSyncStatus.value = 'error'
    return
  }
  if (pendingWrites === 0) pendingWriteError = false
  pendingWrites += 1
  adoptionSyncStatus.value = 'saving'
  void fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  }).then(response => {
    if (!response.ok) throw new Error(`保存失败：${response.status}`)
  }).catch(() => {
    pendingWriteError = true
  }).finally(() => {
    pendingWrites -= 1
    if (pendingWrites === 0) adoptionSyncStatus.value = pendingWriteError ? 'error' : 'saved'
  })
}
function reviewKey(item: AdoptionReviewRecord): string {
  return `${adoptionTargetKey(item)}|${item.reviewerId}`
}
function behaviorKey(item: AdoptionBehaviorRecord): string {
  return `${adoptionTargetKey(item)}|${item.reviewerId}|${item.actionType}`
}
export function syncAdoptionData(force = false): Promise<void> {
  if (!force && initialSync) return initialSync
  initialSync = (async () => {
    if (typeof fetch !== 'function') return
    try {
      const response = await fetch(API_URL, { headers: { Accept: 'application/json' } })
      if (!response.ok) throw new Error(`读取失败：${response.status}`)
      const data = await response.json() as { reviews?: unknown; behaviors?: unknown }
      const localReviews = listAdoptionReviews()
      const localBehaviors = listAdoptionBehaviors()
      const remoteReviews = (Array.isArray(data.reviews) ? data.reviews : [])
        .filter((item): item is AdoptionReviewRecord => record(item) && validTarget(item) && typeof item.id === 'string' && (item.rating === 'adopt' || item.rating === 'reject'))
        .map(normalizeReview)
      const remoteBehaviors = (Array.isArray(data.behaviors) ? data.behaviors : [])
        .filter((item): item is AdoptionBehaviorRecord => record(item) && validTarget(item) && typeof item.id === 'string' && behaviorTypes.includes(item.actionType))
      const reviews = new Map(remoteReviews.map(item => [reviewKey(item), item]))
      for (const item of localReviews) {
        const key = reviewKey(item)
        const remote = reviews.get(key)
        if (!remote || String(item.updatedAt).localeCompare(String(remote.updatedAt)) > 0) reviews.set(key, item)
      }
      const behaviors = new Map(remoteBehaviors.map(item => [behaviorKey(item), item]))
      for (const item of localBehaviors) {
        const key = behaviorKey(item)
        const remote = behaviors.get(key)
        if (!remote || item.count > remote.count) behaviors.set(key, item)
      }
      const mergedReviews = [...reviews.values()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      const mergedBehaviors = [...behaviors.values()].sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)))
      localStorage.setItem(REVIEWS_KEY, JSON.stringify(mergedReviews))
      localStorage.setItem(BEHAVIORS_KEY, JSON.stringify(mergedBehaviors))
      window.dispatchEvent(new Event(ADOPTION_REVIEWS_CHANGED))
      window.dispatchEvent(new Event(ADOPTION_BEHAVIORS_CHANGED))
      for (const item of localReviews) {
        const remote = remoteReviews.find(candidate => reviewKey(candidate) === reviewKey(item))
        if (!remote || String(item.updatedAt).localeCompare(String(remote.updatedAt)) > 0) writeToServer('', { review: item })
      }
      for (const item of localBehaviors) {
        const remote = remoteBehaviors.find(candidate => behaviorKey(candidate) === behaviorKey(item))
        if (!remote || item.count > remote.count) writeToServer('/behaviors', { behavior: item })
      }
      if (mergedReviews.length > 0 || mergedBehaviors.length > 0) adoptionSyncStatus.value = 'saved'
    } catch {
      adoptionSyncStatus.value = 'error'
    }
  })()
  return initialSync
}
export function getMyAdoptionReview(target: AdoptionTarget): AdoptionReviewRecord | null {
  const key = adoptionTargetKey(target)
  return listAdoptionReviews().find(item => item.reviewerId === reviewer.id && adoptionTargetKey(item) === key) ?? null
}
export function saveAdoptionReview(input: AdoptionReviewInput): AdoptionReviewRecord {
  const rejected = input.rating === 'reject'
  const reasonCodes = rejected
    ? [...new Set(Array.isArray(input.reasonCodes) ? input.reasonCodes : [])].filter(code => code === OTHER_REASON_OPTION.code || !!rejectReasonLabel(code, input.target.capability))
    : []
  const customReason = rejected && typeof input.customReason === 'string'
    ? input.customReason.trim().slice(0, ADOPTION_COMMENT_LIMIT) : ''
  const reasonLabel = reasonCodes.map(code => rejectReasonLabel(code, input.target.capability)).join('、')
  const comment = typeof input.comment === 'string' ? input.comment.trim().slice(0, ADOPTION_COMMENT_LIMIT) : ''
  const now = new Date().toISOString()
  const records = listAdoptionReviews()
  const key = adoptionTargetKey(input.target)
  const existing = records.find(item => item.reviewerId === reviewer.id && adoptionTargetKey(item) === key)
  const saved: AdoptionReviewRecord = existing
    ? {
      ...existing, ...input.target, rating: input.rating, reasonCodes, reasonLabel, customReason, comment,
      videoUrl: input.videoUrl, updatedAt: now, editCount: (existing.editCount ?? 0) + 1,
      configSnapshot: input.configSnapshot ?? existing.configSnapshot,
    }
    : {
      ...input.target, id: uniqueId(), rating: input.rating, reasonCodes, reasonLabel, customReason, comment,
      videoUrl: input.videoUrl, source: input.source, reviewerId: reviewer.id, reviewerName: reviewer.name,
      department: reviewer.department, firstSubmittedAt: now, updatedAt: now, editCount: 0,
      configSnapshot: input.configSnapshot ?? {},
    }
  localStorage.setItem(REVIEWS_KEY, JSON.stringify([saved, ...records.filter(item => item.id !== saved.id)]))
  window.dispatchEvent(new Event(ADOPTION_REVIEWS_CHANGED))
  writeToServer('', { review: saved })
  return saved
}
export function recordAdoptionBehavior(input: { target: AdoptionTarget; actionType: AdoptionBehaviorType; entry: string }): void {
  const behaviors = listAdoptionBehaviors()
  const now = new Date().toISOString()
  const key = adoptionTargetKey(input.target)
  const existing = behaviors.find(item => item.reviewerId === reviewer.id && item.actionType === input.actionType && adoptionTargetKey(item) === key)
  const saved: AdoptionBehaviorRecord = existing
    ? { ...existing, ...input.target, count: existing.count + 1, lastAt: now }
    : {
      ...input.target, id: uniqueId(), actionType: input.actionType, entry: input.entry, count: 1,
      firstAt: now, lastAt: now, reviewerId: reviewer.id, reviewerName: reviewer.name, department: reviewer.department,
    }
  localStorage.setItem(BEHAVIORS_KEY, JSON.stringify([saved, ...behaviors.filter(item => item.id !== saved.id)]))
  window.dispatchEvent(new Event(ADOPTION_BEHAVIORS_CHANGED))
  writeToServer('/behaviors', { behavior: saved })
}
export function clearAdoptionData(): void {
  localStorage.removeItem(REVIEWS_KEY)
  localStorage.removeItem(BEHAVIORS_KEY)
  initialSync = null
  window.dispatchEvent(new Event(ADOPTION_REVIEWS_CHANGED))
  window.dispatchEvent(new Event(ADOPTION_BEHAVIORS_CHANGED))
  if (typeof fetch === 'function') {
    void fetch(API_URL, { method: 'DELETE' }).then(response => {
      if (!response.ok) throw new Error(`清空失败：${response.status}`)
    }).catch(() => {
      adoptionSyncStatus.value = 'error'
    })
  }
}
export function useAdoptionReview(target: () => AdoptionTarget) {
  void syncAdoptionData()
  const review = ref<AdoptionReviewRecord | null>(null)
  const refresh = () => { review.value = getMyAdoptionReview(target()) }
  refresh()
  window.addEventListener(ADOPTION_REVIEWS_CHANGED, refresh)
  window.addEventListener('storage', refresh)
  if (getCurrentScope()) onScopeDispose(() => {
    window.removeEventListener(ADOPTION_REVIEWS_CHANGED, refresh)
    window.removeEventListener('storage', refresh)
  })
  return { review, refresh }
}
