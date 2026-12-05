<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  open: boolean
  mode?: 'modal' | 'drawer'
  title?: string
}>(), {
  mode: 'modal',
  title: '',
})

const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const panel = ref<HTMLElement | null>(null)

function requestClose() {
  emit('update:open', false)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') requestClose()
}

watch(() => props.open, (open) => {
  if (open) {
    document.addEventListener('keydown', onKeydown)
    nextTick(() => panel.value?.focus())
  } else {
    document.removeEventListener('keydown', onKeydown)
  }
}, { immediate: true })

onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="tm-dialog">
      <div v-if="open" class="tm-dialog" :class="`tm-dialog--${mode}`">
        <div class="tm-dialog__overlay" @click="requestClose" />
        <div ref="panel" class="tm-dialog__panel" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
          <header class="tm-dialog__header">
            <h2 class="tm-dialog__title">{{ title }}</h2>
            <button type="button" class="tm-dialog__close" aria-label="关闭" @click="requestClose">×</button>
          </header>
          <div class="tm-dialog__body"><slot /></div>
          <footer v-if="$slots.footer" class="tm-dialog__footer"><slot name="footer" /></footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.tm-dialog { position: fixed; inset: 0; z-index: var(--tm-z-overlay); display: flex; }
.tm-dialog--modal { align-items: center; justify-content: center; padding: var(--tm-space-24); }
.tm-dialog--drawer { justify-content: flex-end; }
.tm-dialog__overlay { position: absolute; inset: 0; background: var(--tm-color-overlay); }
.tm-dialog__panel {
  position: relative;
  display: flex;
  flex-direction: column;
  background: var(--tm-color-surface);
  box-shadow: var(--tm-shadow-popover);
  outline: none;
}
.tm-dialog--modal .tm-dialog__panel { width: 100%; max-width: 480px; max-height: 100%; border-radius: var(--tm-radius-12); }
.tm-dialog--drawer .tm-dialog__panel { width: 480px; max-width: 100%; height: 100%; border-radius: var(--tm-radius-12) 0 0 var(--tm-radius-12); }
.tm-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--tm-space-16);
  padding: var(--tm-space-16) var(--tm-space-24);
  border-bottom: 1px solid var(--tm-color-border);
}
.tm-dialog__title { margin: 0; font-size: var(--tm-font-size-16); font-weight: var(--tm-font-weight-semibold); color: var(--tm-color-text); }
.tm-dialog__close {
  width: var(--tm-control-sm);
  height: var(--tm-control-sm);
  border: 0;
  border-radius: var(--tm-radius-8);
  background: transparent;
  color: var(--tm-color-text-3);
  font-size: var(--tm-font-size-24);
  line-height: 1;
  cursor: pointer;
}
.tm-dialog__close:hover { background: var(--tm-color-hover); color: var(--tm-color-text); }
.tm-dialog__close:focus-visible { outline: none; box-shadow: var(--tm-focus-ring); }
.tm-dialog__body { flex: 1; overflow: auto; padding: var(--tm-space-24); }
.tm-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--tm-space-8);
  padding: var(--tm-space-16) var(--tm-space-24);
  border-top: 1px solid var(--tm-color-border);
}
.tm-dialog-enter-active,
.tm-dialog-leave-active { transition: opacity var(--tm-motion-fast); }
.tm-dialog-enter-from,
.tm-dialog-leave-to { opacity: 0; }
</style>
