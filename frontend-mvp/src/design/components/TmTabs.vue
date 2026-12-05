<script setup lang="ts">
import type { TmTabItem } from '../types'

withDefaults(defineProps<{
  items: TmTabItem[]
  modelValue?: string
}>(), {
  modelValue: '',
})

defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div class="tm-tabs" role="tablist">
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      role="tab"
      class="tm-tabs__item"
      :class="{ 'is-active': item.value === modelValue }"
      :aria-selected="item.value === modelValue"
      :disabled="item.disabled"
      @click="$emit('update:modelValue', item.value)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<style scoped>
.tm-tabs {
  display: flex;
  align-items: center;
  gap: var(--tm-space-24);
  border-bottom: 1px solid var(--tm-color-border);
}
.tm-tabs__item {
  position: relative;
  height: var(--tm-control-lg);
  padding: 0;
  border: 0;
  background: transparent;
  font-family: var(--tm-font-family);
  font-size: var(--tm-font-size-14);
  font-weight: var(--tm-font-weight-regular);
  color: var(--tm-color-text-2);
  cursor: pointer;
  transition: color var(--tm-motion-fast);
}
.tm-tabs__item:hover:not(:disabled) { color: var(--tm-color-text); }
.tm-tabs__item.is-active { color: var(--tm-color-primary); font-weight: var(--tm-font-weight-medium); }
.tm-tabs__item.is-active::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  border-radius: var(--tm-radius-4);
  background: var(--tm-color-primary);
}
.tm-tabs__item:focus-visible { outline: none; box-shadow: var(--tm-focus-ring); border-radius: var(--tm-radius-4); }
.tm-tabs__item:disabled { color: var(--tm-color-text-disabled); cursor: not-allowed; }
</style>
