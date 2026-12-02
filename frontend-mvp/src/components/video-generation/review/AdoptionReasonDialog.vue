<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { ADOPTION_COMMENT_LIMIT, OTHER_REASON_OPTION, REJECT_REASON_OPTIONS } from '@/types/adoption-review'

const props = withDefaults(defineProps<{
  open: boolean
  options?: readonly { code: string; label: string; description?: string }[]
  initialReasonCodes?: string[]
  initialCustomReason?: string
}>(), { options: () => REJECT_REASON_OPTIONS })
const emit = defineEmits<{
  submit: [payload: { reasonCodes: string[]; customReason: string }]
  cancel: []
}>()

const reasonCodes = ref<string[]>([])
const otherText = ref('')
const dialog = ref<HTMLElement | null>(null)
const tip = ref<{ text: string; left: number; top: number; below: boolean } | null>(null)
const allOptions = computed(() => {
  const options = [...props.options]
  if (!options.some(option => option.code === OTHER_REASON_OPTION.code)) options.push(OTHER_REASON_OPTION)
  return options
})

watch(() => props.open, async open => {
  tip.value = null
  if (!open) return
  reasonCodes.value = [...(props.initialReasonCodes ?? [])]
  otherText.value = props.initialCustomReason ?? ''
  await nextTick()
  dialog.value?.focus()
}, { immediate: true })

function toggle(code: string) {
  reasonCodes.value = reasonCodes.value.includes(code) ? [] : [code]
}
function showTip(option: { description?: string }, event: Event) {
  if (!option.description) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const dialogTop = dialog.value?.getBoundingClientRect().top ?? 0
  const below = rect.top - dialogTop < 96
  tip.value = {
    text: option.description,
    left: Math.min(Math.max(rect.left + rect.width / 2, 160), window.innerWidth - 160),
    top: below ? rect.bottom + 8 : rect.top - 8,
    below,
  }
}
function hideTip() { tip.value = null }
function submit() {
  emit('submit', { reasonCodes: reasonCodes.value, customReason: otherText.value.trim() })
}
function close() { emit('cancel') }
</script>

<template>
  <div v-if="open" class="reason-mask" data-testid="adoption-reason-mask" @click.self="close">
    <section
      ref="dialog"
      class="reason-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="具体原因"
      tabindex="-1"
      data-testid="adoption-reason-dialog"
      @keydown.esc="close"
    >
      <header class="reason-dialog__head">
        <div>
          <h3>具体原因</h3>
        </div>
        <button type="button" class="reason-dialog__close" aria-label="关闭原因弹窗" data-testid="adoption-reason-close" @click="close">
          <X :size="16" />
        </button>
      </header>

      <div class="reason-dialog__chips" role="group" aria-label="具体原因">
        <button
          v-for="option in allOptions"
          :key="option.code"
          type="button"
          :aria-pressed="reasonCodes.includes(option.code)"
          data-testid="adoption-reason-option"
          :class="['reason-pill', { 'reason-pill--active': reasonCodes.includes(option.code) }]"
          @click="toggle(option.code)"
          @mouseenter="showTip(option, $event)"
          @mouseleave="hideTip"
          @focus="showTip(option, $event)"
          @blur="hideTip"
        >
          {{ option.label }}
        </button>
      </div>

      <div
        v-if="tip"
        class="reason-tooltip"
        role="tooltip"
        data-testid="adoption-reason-tooltip"
        :style="{
          left: `${tip.left}px`,
          top: `${tip.top}px`,
          transform: tip.below ? 'translateX(-50%)' : 'translate(-50%, -100%)',
        }"
      >
        {{ tip.text }}
      </div>

      <label class="reason-dialog__comment">
        <span>补充说明</span>
        <textarea
          v-model="otherText"
          data-testid="adoption-comment"
          :maxlength="ADOPTION_COMMENT_LIMIT"
          rows="4"
          placeholder="可补充说明具体问题（选填）"
          @focus="hideTip"
        />
      </label>

      <footer class="reason-dialog__foot">
        <div class="reason-dialog__buttons">
          <button type="button" class="reason-button reason-button--ghost" data-testid="adoption-reason-cancel" @click="close">取消</button>
          <button type="button" class="reason-button" data-testid="adoption-reason-submit" @click="submit">
            提交
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.reason-mask {
  position: fixed;
  inset: 0;
  z-index: 1900;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(15 23 42 / 32%);
}
.reason-dialog {
  width: min(540px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 22px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 24px 64px rgb(15 23 42 / 22%);
  outline: none;
}
.reason-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.reason-dialog__head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #0f172a;
}
.reason-dialog__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 8px;
  color: #64748b;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
}
.reason-dialog__close:hover { background: #f1f5f9; color: #0f172a; }
.reason-dialog__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}
.reason-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid #e2e8f0;
  border-radius: 999px;
  background: #fff;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.reason-pill:hover { border-color: #94a3b8; color: #0f172a; }
.reason-pill::before { content: '+'; color: #94a3b8; font-size: 13px; line-height: 1; }
.reason-pill--active { border-color: #0f172a; background: #0f172a; color: #fff; }
.reason-pill--active::before { color: #cbd5e1; }
.reason-tooltip {
  position: fixed;
  z-index: 2000;
  width: max-content;
  max-width: 280px;
  padding: 7px 10px;
  border-radius: 8px;
  background: rgb(15 23 42 / 92%);
  font-size: 12px;
  line-height: 1.5;
  color: #f8fafc;
  pointer-events: none;
}
.reason-dialog__comment {
  display: block;
  margin-top: 18px;
  font-size: 12px;
  font-weight: 600;
  color: #0f172a;
}
.reason-dialog__comment textarea {
  display: block;
  width: 100%;
  margin-top: 8px;
  padding: 10px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  font-size: 12px;
  line-height: 1.6;
  color: #0f172a;
  resize: vertical;
  min-height: 92px;
}
.reason-dialog__comment textarea:focus { outline: none; border-color: #94a3b8; }
.reason-dialog__foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 18px;
}
.reason-dialog__buttons { display: flex; gap: 8px; }
.reason-button {
  height: 34px;
  padding: 0 16px;
  border: 1px solid #0f172a;
  border-radius: 9px;
  background: #0f172a;
  font-size: 13px;
  font-weight: 500;
  color: #fff;
  cursor: pointer;
}
.reason-button:disabled { border-color: #e2e8f0; background: #e2e8f0; color: #94a3b8; cursor: not-allowed; }
.reason-button--ghost { border-color: #e2e8f0; background: #fff; color: #475569; }
.reason-button--ghost:hover { background: #f8fafc; }
</style>
