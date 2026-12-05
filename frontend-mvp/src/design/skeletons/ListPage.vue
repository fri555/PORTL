<script setup lang="ts">
import { computed, ref } from 'vue'
import TmButton from '../components/TmButton.vue'
import TmInput from '../components/TmInput.vue'
import TmSelect from '../components/TmSelect.vue'
import TmTable from '../components/TmTable.vue'
import TmTabs from '../components/TmTabs.vue'
import TmTag from '../components/TmTag.vue'
import type { ListPageRow, TmTableColumn } from '../types'

const props = withDefaults(defineProps<{
  title?: string
  rows?: ListPageRow[]
  total?: number
}>(), {
  title: '项目列表',
  rows: () => [
    { id: '1', name: '知识中心升级', owner: '李欣', status: '进行中', updatedAt: '2026-12-04 10:20' },
    { id: '2', name: '内容中心素材库', owner: '王磊', status: '已完成', updatedAt: '2026-12-03 18:05' },
    { id: '3', name: '专家市场改版', owner: '陈晨', status: '已暂停', updatedAt: '2026-12-02 09:40' },
  ],
  total: 24,
})

defineEmits<{ create: [] }>()

const keyword = ref('')
const status = ref<string | number | null>(null)
const tab = ref('all')
const page = ref(1)

const statusOptions = [
  { label: '全部状态', value: 'all' },
  { label: '进行中', value: 'running' },
  { label: '已完成', value: 'done' },
  { label: '已暂停', value: 'paused' },
]

const tabs = [
  { label: '全部', value: 'all' },
  { label: '我负责的', value: 'mine' },
  { label: '我参与的', value: 'joined' },
]

const columns: TmTableColumn[] = [
  { key: 'name', title: '项目名称' },
  { key: 'owner', title: '负责人', width: '160px' },
  { key: 'status', title: '状态', width: '120px' },
  { key: 'updatedAt', title: '更新时间', width: '200px' },
]

const pageCount = computed(() => Math.max(1, Math.ceil(props.total / 10)))

function tone(statusValue: ListPageRow['status']) {
  if (statusValue === '已完成') return 'success'
  if (statusValue === '已暂停') return 'warning'
  return 'primary'
}
</script>

<template>
  <section class="list-page">
    <header class="list-page__header">
      <h1 class="list-page__title">{{ title }}</h1>
      <TmButton @click="$emit('create')">新建项目</TmButton>
    </header>

    <TmTabs v-model="tab" :items="tabs" class="list-page__tabs" />

    <div class="list-page__toolbar">
      <TmInput v-model="keyword" placeholder="搜索项目名称" clearable class="list-page__search" />
      <TmSelect v-model="status" :options="statusOptions" class="list-page__filter" />
    </div>

    <TmTable :columns="columns" :rows="rows" row-key="id">
      <template #cell-status="{ row }">
        <TmTag :tone="tone(row.status as ListPageRow['status'])">{{ row.status }}</TmTag>
      </template>
    </TmTable>

    <footer class="list-page__footer">
      <span class="list-page__total">共 {{ total }} 条</span>
      <div class="list-page__pager">
        <TmButton variant="ghost" size="sm" :disabled="page === 1" @click="page = Math.max(1, page - 1)">上一页</TmButton>
        <TmButton
          v-for="index in pageCount"
          :key="index"
          :variant="index === page ? 'secondary' : 'ghost'"
          size="sm"
          @click="page = index"
        >
          {{ index }}
        </TmButton>
        <TmButton variant="ghost" size="sm" :disabled="page === pageCount" @click="page = Math.min(pageCount, page + 1)">下一页</TmButton>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.list-page { display: flex; flex-direction: column; gap: var(--tm-space-16); }
.list-page__header { display: flex; align-items: center; justify-content: space-between; gap: var(--tm-space-16); }
.list-page__title { margin: 0; font-size: var(--tm-font-size-16); font-weight: var(--tm-font-weight-semibold); color: var(--tm-color-text); }
.list-page__tabs { margin-bottom: calc(var(--tm-space-8) * -1); }
.list-page__toolbar { display: flex; flex-wrap: wrap; gap: var(--tm-space-12); }
.list-page__search { width: 240px; }
.list-page__filter { width: 160px; }
.list-page__footer { display: flex; align-items: center; justify-content: space-between; gap: var(--tm-space-16); }
.list-page__total { font-size: var(--tm-font-size-12); color: var(--tm-color-text-3); }
.list-page__pager { display: flex; align-items: center; gap: var(--tm-space-4); }
</style>
