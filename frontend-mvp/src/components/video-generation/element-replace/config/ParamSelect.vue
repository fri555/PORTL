<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'

const props = defineProps<{
  label: string
  modelValue: string
  options: readonly { value: string; label: string; use?: string; limit?: string }[]
  testid?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const current = computed(() => props.options.find(option => option.value === props.modelValue) ?? props.options[0])

function pick(value: string) {
  open.value = false
  if (value !== props.modelValue) emit('update:modelValue', value)
}
function onPointer(event: PointerEvent) {
  if (open.value && root.value && !root.value.contains(event.target as Node)) open.value = false
}
onMounted(() => document.addEventListener('pointerdown', onPointer))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointer))
</script>

<template>
  <div class="param-field">
    <span class="field-label">{{ label }}</span>
    <div ref="root" class="param-select">
      <button
        type="button"
        class="param-select__trigger"
        :data-testid="testid"
        :aria-label="label"
        aria-haspopup="listbox"
        :aria-expanded="open"
        @click="open = !open"
      >
        <span>{{ current?.label }}</span>
        <ChevronDown :size="15" :class="{ expanded: open }" />
      </button>
      <div v-if="open" class="param-select__menu" role="listbox" :aria-label="label">
        <button
          v-for="option in options"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="option.value === modelValue"
          :data-testid="testid ? `${testid}-option` : undefined"
          :class="{ selected: option.value === modelValue }"
          @click="pick(option.value)"
        >
          <span class="param-select__text">
            <strong>{{ option.label }}</strong>
            <small v-if="option.use">适用：{{ option.use }}</small>
            <small v-if="option.limit">局限：{{ option.limit }}</small>
          </span>
          <Check v-if="option.value === modelValue" :size="15" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.param-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.field-label { color: #111; font-size: 14px; line-height: 22px; }
.param-select { position: relative; width: 100%; }
.param-select__trigger { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; height: 32px; padding: 4px 10px; border: 1px solid #dfe2e6; border-radius: 8px; background: #fff; color: #111; font: inherit; font-size: 13px; cursor: pointer; box-sizing: border-box; }
.param-select__trigger:hover { border-color: #c9ccd1; }
.param-select__trigger svg { flex-shrink: 0; color: #999; transition: transform .16s ease; }
.param-select__trigger svg.expanded { transform: rotate(180deg); }
.param-select__menu { position: absolute; top: 38px; left: 0; right: 0; z-index: 20; display: flex; flex-direction: column; gap: 2px; min-width: 280px; padding: 4px; border: 1px solid #eaeaea; border-radius: 10px; background: #fff; box-shadow: 0 8px 24px #0000001a; }
.param-select__menu button { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; border: 0; border-radius: 6px; background: transparent; color: #111; text-align: left; cursor: pointer; }
.param-select__menu button:hover { background: #f7f7f9; }
.param-select__menu button.selected { background: #f7f7f9; }
.param-select__text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.param-select__text strong { font-size: 13px; font-weight: 500; line-height: 20px; }
.param-select__text small { color: #999; font-size: 11px; line-height: 17px; }
.param-select__menu svg { flex-shrink: 0; color: #111; }
</style>
