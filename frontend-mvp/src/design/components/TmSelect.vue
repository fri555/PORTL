<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { TmSelectOption } from '../types'

const props = withDefaults(defineProps<{
  modelValue?: string | number | null
  options?: TmSelectOption[]
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
}>(), {
  modelValue: null,
  options: () => [],
  placeholder: '请选择',
  disabled: false,
  invalid: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const open = ref(false)
const activeIndex = ref(-1)

const selected = computed(() => props.options.find(option => option.value === props.modelValue))
const currentLabel = computed(() => selected.value?.label ?? props.placeholder)

function toggle() {
  if (props.disabled) return
  open.value ? close() : openPanel()
}

function openPanel() {
  if (props.disabled) return
  open.value = true
  const index = props.options.findIndex(option => option.value === props.modelValue)
  activeIndex.value = index >= 0 ? index : firstEnabledIndex()
  nextTick(() => root.value?.querySelector<HTMLElement>('.tm-select__panel')?.focus())
}

function close() {
  open.value = false
  trigger.value?.focus()
}

function firstEnabledIndex() {
  return props.options.findIndex(option => !option.disabled)
}

function move(step: number) {
  if (!props.options.length) return
  let index = activeIndex.value
  for (let count = 0; count < props.options.length; count += 1) {
    index = (index + step + props.options.length) % props.options.length
    if (!props.options[index]?.disabled) {
      activeIndex.value = index
      return
    }
  }
}

function choose(option: TmSelectOption) {
  if (option.disabled) return
  emit('update:modelValue', option.value)
  close()
}

function onPanelKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') { event.preventDefault(); move(1) }
  else if (event.key === 'ArrowUp') { event.preventDefault(); move(-1) }
  else if (event.key === 'Enter') {
    event.preventDefault()
    const option = props.options[activeIndex.value]
    if (option) choose(option)
  } else if (event.key === 'Escape' || event.key === 'Tab') close()
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (!open.value) openPanel()
    else move(event.key === 'ArrowDown' ? 1 : -1)
  } else if (event.key === 'Escape') {
    close()
  }
}

function onPointerDown(event: PointerEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div ref="root" class="tm-select" :class="{ 'tm-select--invalid': invalid, 'tm-select--disabled': disabled, 'is-open': open }">
    <button
      ref="trigger"
      type="button"
      class="tm-select__trigger"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <span class="tm-select__label" :class="{ 'tm-select__label--placeholder': !selected }">{{ currentLabel }}</span>
      <svg class="tm-select__chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <ul v-if="open" class="tm-select__panel" role="listbox" tabindex="-1" @keydown="onPanelKeydown">
      <li v-if="!options.length" class="tm-select__empty">暂无选项</li>
      <li
        v-for="(option, index) in options"
        :key="option.value"
        class="tm-select__option"
        :class="{
          'is-selected': option.value === modelValue,
          'is-active': index === activeIndex,
          'is-disabled': option.disabled,
        }"
        role="option"
        :aria-selected="option.value === modelValue"
        :aria-disabled="option.disabled || undefined"
        @mouseenter="!option.disabled && (activeIndex = index)"
        @click="choose(option)"
      >
        {{ option.label }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.tm-select { position: relative; display: inline-flex; width: 100%; }
.tm-select__trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--tm-space-8);
  width: 100%;
  height: var(--tm-control-md);
  padding: 0 var(--tm-space-12);
  background: var(--tm-color-surface);
  border: 1px solid var(--tm-color-border-strong);
  border-radius: var(--tm-radius-8);
  font-family: var(--tm-font-family);
  font-size: var(--tm-font-size-14);
  color: var(--tm-color-text);
  cursor: pointer;
  transition: border-color var(--tm-motion-fast), box-shadow var(--tm-motion-fast);
}
.tm-select__trigger:hover:not(:disabled) { border-color: var(--tm-color-text-3); }
.tm-select__trigger:focus-visible { outline: none; border-color: var(--tm-color-primary); box-shadow: var(--tm-focus-ring); }
.tm-select.is-open .tm-select__trigger { border-color: var(--tm-color-primary); box-shadow: var(--tm-focus-ring); }
.tm-select--invalid .tm-select__trigger { border-color: var(--tm-color-danger); }
.tm-select--disabled .tm-select__trigger { background: var(--tm-color-subtle); color: var(--tm-color-text-disabled); cursor: not-allowed; }
.tm-select__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tm-select__label--placeholder { color: var(--tm-color-text-3); }
.tm-select__chevron { flex: none; color: var(--tm-color-text-3); transition: transform var(--tm-motion-fast); }
.tm-select.is-open .tm-select__chevron { transform: rotate(180deg); }

.tm-select__panel {
  position: absolute;
  top: calc(100% + var(--tm-space-4));
  left: 0;
  right: 0;
  z-index: var(--tm-z-popover);
  margin: 0;
  padding: var(--tm-space-4);
  list-style: none;
  background: var(--tm-color-surface);
  border: 1px solid var(--tm-color-border);
  border-radius: var(--tm-radius-10);
  box-shadow: var(--tm-shadow-popover);
  max-height: 240px;
  overflow: auto;
  outline: none;
}
.tm-select__option {
  display: flex;
  align-items: center;
  height: var(--tm-control-sm);
  padding: 0 var(--tm-space-8);
  border-radius: var(--tm-radius-4);
  font-size: var(--tm-font-size-14);
  color: var(--tm-color-text);
  cursor: pointer;
}
.tm-select__option.is-active { background: var(--tm-color-hover); }
.tm-select__option.is-selected { background: var(--tm-color-primary-soft); color: var(--tm-color-primary); font-weight: var(--tm-font-weight-medium); }
.tm-select__option.is-disabled { color: var(--tm-color-text-disabled); cursor: not-allowed; background: transparent; }
.tm-select__empty { padding: var(--tm-space-8); font-size: var(--tm-font-size-12); color: var(--tm-color-text-3); text-align: center; }
</style>
