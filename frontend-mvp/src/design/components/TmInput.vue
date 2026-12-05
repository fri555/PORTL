<script setup lang="ts">
withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  clearable?: boolean
}>(), {
  modelValue: '',
  placeholder: '',
  disabled: false,
  invalid: false,
  clearable: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>

<template>
  <div class="tm-input" :class="{ 'tm-input--invalid': invalid, 'tm-input--disabled': disabled }">
    <span v-if="$slots.prefix" class="tm-input__prefix"><slot name="prefix" /></span>
    <input
      class="tm-input__control"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :aria-invalid="invalid || undefined"
      @input="onInput"
    >
    <button
      v-if="clearable && modelValue && !disabled"
      type="button"
      class="tm-input__clear"
      aria-label="清空"
      @click="emit('update:modelValue', '')"
    >
      ×
    </button>
    <span v-if="$slots.suffix" class="tm-input__suffix"><slot name="suffix" /></span>
  </div>
</template>

<style scoped>
.tm-input {
  display: inline-flex;
  align-items: center;
  gap: var(--tm-space-8);
  height: var(--tm-control-md);
  padding: 0 var(--tm-space-12);
  background: var(--tm-color-surface);
  border: 1px solid var(--tm-color-border-strong);
  border-radius: var(--tm-radius-8);
  transition: border-color var(--tm-motion-fast), box-shadow var(--tm-motion-fast);
}
.tm-input:hover { border-color: var(--tm-color-text-3); }
.tm-input:focus-within { border-color: var(--tm-color-primary); box-shadow: var(--tm-focus-ring); }
.tm-input--invalid { border-color: var(--tm-color-danger); }
.tm-input--invalid:focus-within { box-shadow: 0 0 0 2px var(--tm-color-surface), 0 0 0 4px var(--tm-color-danger); }
.tm-input--disabled { background: var(--tm-color-subtle); cursor: not-allowed; }
.tm-input__control {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font-family: var(--tm-font-family);
  font-size: var(--tm-font-size-14);
  color: var(--tm-color-text);
}
.tm-input__control::placeholder { color: var(--tm-color-text-3); }
.tm-input__control:disabled { color: var(--tm-color-text-disabled); cursor: not-allowed; }
.tm-input__prefix,
.tm-input__suffix { display: inline-flex; color: var(--tm-color-text-3); }
.tm-input__clear {
  border: 0;
  background: transparent;
  color: var(--tm-color-text-3);
  font-size: var(--tm-font-size-16);
  line-height: var(--tm-line-height-20);
  cursor: pointer;
  padding: 0;
}
.tm-input__clear:hover { color: var(--tm-color-text-2); }
</style>
