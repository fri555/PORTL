<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'
import { categoryNameMaxLength } from '@/utils/quickPromptCategoryStore'

const props = withDefaults(defineProps<{
  modelValue: string
  options: string[]
  testid: string
  placeholder?: string
  ariaLabel?: string
}>(), { placeholder: '选择或输入分类', ariaLabel: '分类' })
const emit = defineEmits<{ 'update:modelValue': [value: string]; create: [value: string] }>()

const text = ref(props.modelValue)
const open = ref(false)
const edited = ref(false)
const root = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)
const typed = computed(() => text.value.trim())
// 未编辑时展示全量分类，编辑后才按输入过滤；否则回填值会让列表看起来只剩一项。
const filterTerm = computed(() => edited.value ? typed.value : '')
const matches = computed(() => props.options.filter(name => !filterTerm.value || name.includes(filterTerm.value)))
const creatable = computed(() => edited.value && Boolean(typed.value) && !props.options.includes(typed.value))

watch(() => props.modelValue, value => { text.value = value; edited.value = false })
function pick(name: string) { text.value = name; edited.value = false; emit('update:modelValue', name); close() }
function create() { if (!creatable.value) return; emit('create', typed.value); close() }
function close() { open.value = false }
function focusout(event: FocusEvent) {
  if (event.relatedTarget instanceof Node && root.value?.contains(event.relatedTarget)) return
  // 失焦只在输入精确命中已有分类时落值，未命中一律回退，避免误建分类。
  if (edited.value && props.options.includes(typed.value)) pick(typed.value)
  else { text.value = props.modelValue; edited.value = false }
  close()
}
function outside(event: MouseEvent) { if (open.value && event.target instanceof Node && !root.value?.contains(event.target)) close() }
onMounted(() => document.addEventListener('mousedown', outside))
onBeforeUnmount(() => document.removeEventListener('mousedown', outside))
</script>

<template>
  <div ref="root" class="relative" @keydown.escape="close">
    <input ref="field" v-model="text" type="text" autocomplete="off" :maxlength="categoryNameMaxLength" :aria-label="ariaLabel" :aria-expanded="open" :data-testid="testid" class="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-3 pr-9 text-sm outline-none focus:border-zinc-400" :placeholder="placeholder" @focus="open = true" @click="open = true" @input="open = true; edited = true" @blur="focusout" @keyup.enter="create" />
    <button type="button" tabindex="-1" class="absolute right-2 top-3 text-zinc-400" :aria-label="open ? '收起分类列表' : '展开分类列表'" @click="open ? close() : field?.focus()"><ChevronDown class="h-4 w-4 transition" :class="open ? 'rotate-180' : ''" /></button>
    <div v-if="open" class="absolute left-0 right-0 top-11 z-20 max-h-48 overflow-y-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-lg" role="listbox" :aria-label="ariaLabel + '列表'">
      <button v-if="creatable" type="button" role="option" :aria-selected="false" class="flex w-full items-center gap-1.5 px-3 py-2 text-left text-sm text-blue-600 hover:bg-blue-50" :data-testid="testid + '-create'" @mousedown.prevent @click="create">新建「{{ typed }}」</button>
      <button v-for="name in matches" :key="name" type="button" role="option" :aria-selected="name === modelValue" class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-zinc-50" :data-testid="testid + '-option'" @mousedown.prevent @click="pick(name)">{{ name }}<Check v-if="name === modelValue" class="h-3.5 w-3.5 flex-none text-blue-500" /></button>
      <p v-if="!matches.length && !creatable" class="px-3 py-3 text-center text-xs text-zinc-400">输入分类名称即可新建</p>
    </div>
  </div>
</template>
