<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ThumbsDown, ThumbsUp } from 'lucide-vue-next'
import AdoptionReasonDialog from './AdoptionReasonDialog.vue'
import { saveAdoptionReview, useAdoptionReview, type AdoptionTarget } from '@/composables/useAdoptionReview'

const props = defineProps<{
  capability: AdoptionTarget['capability']
  taskId: string
  shotId?: string
  shotNo?: number
  versionId?: string
  versionLabel?: string
  videoUrl?: string
  configSnapshot?: Record<string, unknown>
  reasonOptions?: readonly { code: string; label: string }[]
}>()

const target = (): AdoptionTarget => ({
  capability: props.capability, taskId: props.taskId, shotId: props.shotId,
  shotNo: props.shotNo, versionId: props.versionId, versionLabel: props.versionLabel,
})
const { review, refresh } = useAdoptionReview(target)
watch(() => [props.capability, props.taskId, props.shotId ?? '', props.versionId ?? ''].join('|'), refresh)
const reasonOpen = ref(false)

const statusText = computed(() => {
  if (!review.value) return '评价结果会用于优化生成效果'
  if (review.value.rating === 'adopt') return '已采纳 · 可修改'
  const detail = [review.value.reasonLabel, review.value.customReason ? `其他：${review.value.customReason}` : '']
    .filter(Boolean).join('；')
  return `已不采纳：${detail || '未填写原因'} · 可修改`
})
function adopt() {
  if (review.value?.rating === 'adopt') return
  saveAdoptionReview({
    target: target(), rating: 'adopt', source: 'voluntary',
    videoUrl: props.videoUrl ?? '', configSnapshot: props.configSnapshot,
  })
}
function openReason() { reasonOpen.value = true }
function submit(payload: { reasonCodes: string[]; customReason: string }) {
  saveAdoptionReview({
    target: target(), rating: 'reject', reasonCodes: payload.reasonCodes,
    customReason: payload.customReason,
    source: 'voluntary', videoUrl: props.videoUrl ?? '', configSnapshot: props.configSnapshot,
  })
  reasonOpen.value = false
}
</script>

<template>
  <div class="adoption-bar" data-testid="adoption-review-bar">
    <div class="adoption-bar__copy">
      <strong>结果评价</strong>
      <span data-testid="adoption-review-status">{{ statusText }}</span>
    </div>
    <div class="adoption-bar__actions">
      <button
        type="button"
        data-testid="adoption-adopt"
        :class="['adoption-chip', { 'adoption-chip--adopt': review?.rating === 'adopt' }]"
        :aria-pressed="review?.rating === 'adopt'"
        @click="adopt"
      >
        <ThumbsUp :size="14" /><span>采纳</span>
      </button>
      <button
        type="button"
        data-testid="adoption-reject"
        :class="['adoption-chip', { 'adoption-chip--reject': review?.rating === 'reject' }]"
        :aria-pressed="review?.rating === 'reject'"
        @click="openReason"
      >
        <ThumbsDown :size="14" /><span>不采纳</span>
      </button>
    </div>
  </div>
  <AdoptionReasonDialog
    :open="reasonOpen"
    :options="props.reasonOptions"
    :initial-reason-codes="review?.reasonCodes"
    :initial-custom-reason="review?.customReason"
    @submit="submit"
    @cancel="reasonOpen = false"
  />
</template>

<style scoped>
.adoption-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fafc;
}
.adoption-bar__copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.adoption-bar__copy strong { font-size: 13px; font-weight: 600; color: #0f172a; }
.adoption-bar__copy span { font-size: 12px; color: #64748b; }
.adoption-bar__actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.adoption-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #fff;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.adoption-chip:hover { border-color: #94a3b8; color: #0f172a; }
.adoption-chip--adopt { border-color: #0f172a; background: #0f172a; color: #fff; }
.adoption-chip--adopt:hover { border-color: #1e293b; color: #fff; }
.adoption-chip--reject { border-color: #dc2626; background: #fef2f2; color: #b91c1c; }
.adoption-chip--reject:hover { border-color: #dc2626; color: #b91c1c; }
</style>
