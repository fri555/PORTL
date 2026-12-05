<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  loading?: boolean
  block?: boolean
}>(), {
  variant: 'primary',
  size: 'md',
  disabled: false,
  loading: false,
  block: false,
})

defineEmits<{ click: [event: MouseEvent] }>()
</script>

<template>
  <button
    type="button"
    class="tm-btn"
    :class="[`tm-btn--${variant}`, `tm-btn--${size}`, { 'tm-btn--block': block }]"
    :disabled="disabled || loading"
    @click="$emit('click', $event)"
  >
    <span v-if="loading" class="tm-btn__spinner" aria-hidden="true" />
    <span v-if="$slots.icon && !loading" class="tm-btn__icon"><slot name="icon" /></span>
    <span class="tm-btn__label"><slot /></span>
  </button>
</template>

<style scoped>
.tm-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--tm-space-8);
  border: 1px solid transparent;
  border-radius: var(--tm-radius-8);
  font-family: var(--tm-font-family);
  font-size: var(--tm-font-size-14);
  font-weight: var(--tm-font-weight-medium);
  line-height: var(--tm-line-height-20);
  padding: 0 var(--tm-space-16);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color var(--tm-motion-fast), border-color var(--tm-motion-fast), color var(--tm-motion-fast);
}
.tm-btn:focus-visible {
  outline: none;
  box-shadow: var(--tm-focus-ring);
}
.tm-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.tm-btn--sm { height: var(--tm-control-sm); padding: 0 var(--tm-space-12); }
.tm-btn--md { height: var(--tm-control-md); }
.tm-btn--lg { height: var(--tm-control-lg); padding: 0 var(--tm-space-24); }
.tm-btn--block { display: flex; width: 100%; }

.tm-btn--primary { background: var(--tm-color-primary); color: var(--tm-color-text-inverse); }
.tm-btn--primary:hover:not(:disabled) { background: var(--tm-color-primary-hover); }
.tm-btn--primary:active:not(:disabled) { background: var(--tm-color-primary-active); }

.tm-btn--secondary {
  background: var(--tm-color-surface);
  border-color: var(--tm-color-border-strong);
  color: var(--tm-color-text);
}
.tm-btn--secondary:hover:not(:disabled) { background: var(--tm-color-hover); }
.tm-btn--secondary:active:not(:disabled) { background: var(--tm-color-active); }

.tm-btn--ghost { background: transparent; color: var(--tm-color-text-2); }
.tm-btn--ghost:hover:not(:disabled) { background: var(--tm-color-hover); color: var(--tm-color-text); }

.tm-btn--danger { background: var(--tm-color-danger); color: var(--tm-color-text-inverse); }
.tm-btn--danger:hover:not(:disabled) { background: var(--tm-color-danger-hover); }

.tm-btn__spinner {
  width: var(--tm-font-size-14);
  height: var(--tm-font-size-14);
  border: 2px solid currentColor;
  border-top-color: transparent;
  border-radius: var(--tm-radius-pill);
  animation: tm-spin 800ms linear infinite;
}
.tm-btn__icon { display: inline-flex; }
@keyframes tm-spin { to { transform: rotate(360deg); } }
</style>
