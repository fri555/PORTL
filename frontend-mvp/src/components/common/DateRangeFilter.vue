<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { EMPTY_CUSTOM_RANGE, rangeSummary, validateRange, type CustomRange, type QuickRange } from '@/utils/dateRange'

const props = withDefaults(defineProps<{ modelValue: QuickRange; range: CustomRange; label?: string }>(), { label: '时间' })
const emit = defineEmits<{ 'update:modelValue': [value: QuickRange]; 'update:range': [value: CustomRange] }>()
const selection = ref<QuickRange>(props.modelValue)
const draft = ref({ ...props.range })
watch(() => props.modelValue, value => { selection.value = value })
watch(() => props.range, value => { draft.value = { ...value }; selection.value = props.modelValue }, { deep: true })
const check = computed(() => validateRange(draft.value))
const applied = computed(() => rangeSummary(props.modelValue, props.range))
function choose(event: Event) {
  selection.value = (event.target as HTMLSelectElement).value as QuickRange
  if (selection.value !== 'custom') emit('update:modelValue', selection.value)
}
function apply() {
  if (!check.value.ok) return
  emit('update:range', { ...draft.value })
  emit('update:modelValue', 'custom')
}
function clear() {
  selection.value = 'all'
  draft.value = { ...EMPTY_CUSTOM_RANGE }
  emit('update:range', { ...EMPTY_CUSTOM_RANGE })
  emit('update:modelValue', 'all')
}
</script>

<template>
  <div class="date-filter" :aria-label="label + '筛选'">
    <label class="date-filter__quick"><span>{{ label }}</span><select :value="selection" aria-label="日期范围" @change="choose"><option value="all">全部时间</option><option value="today">今日</option><option value="yesterday">昨日</option><option value="week">近一周</option><option value="month">近一月</option><option value="earlier">更早</option><option value="custom">自定义日期</option></select></label>
    <template v-if="selection === 'custom'">
      <div class="date-filter__custom"><input v-model="draft.start" type="date" aria-label="筛选开始日期" /><span>至</span><input v-model="draft.end" type="date" aria-label="筛选结束日期" /><button type="button" aria-label="应用日期筛选" :disabled="!check.ok" @click="apply">应用</button></div>
      <small class="date-filter__hint" role="status"><template v-if="!check.ok">{{ check.reason }}；</template>当前已应用：{{ applied }}</small>
    </template>
    <button v-if="selection !== 'all'" type="button" class="date-filter__clear" aria-label="清空日期筛选" @click="clear">清空日期</button>
  </div>
</template>

<style scoped>
.date-filter{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;color:#707c8e}.date-filter__quick,.date-filter__custom{display:flex;align-items:center;gap:7px}.date-filter select,.date-filter input{height:32px;box-sizing:border-box;border:1px solid #dce2ea;border-radius:6px;background:#fff;color:#303846;font:inherit;padding:4px 8px;min-width:0}.date-filter select{width:118px}.date-filter input{width:134px}.date-filter button{height:30px;border:0;border-radius:5px;padding:0 10px;background:#eef4ff;color:#1677ff;font:inherit;cursor:pointer}.date-filter button:disabled{opacity:.45;cursor:not-allowed}.date-filter .date-filter__clear{background:transparent;padding:0 2px}.date-filter__hint{flex-basis:100%;font-size:11px;color:#9c702a;line-height:1.6}.date-filter :is(select,input,button):focus-visible{outline:2px solid #85b4f6;outline-offset:2px}@media(max-width:600px){.date-filter__custom{flex-wrap:wrap}.date-filter input{width:125px}}
</style>
