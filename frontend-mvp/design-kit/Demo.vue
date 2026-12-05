<script setup lang="ts">
import { ref } from 'vue'
import TmButton from '../src/design/components/TmButton.vue'
import TmInput from '../src/design/components/TmInput.vue'
import TmSelect from '../src/design/components/TmSelect.vue'
import TmTable from '../src/design/components/TmTable.vue'
import TmTabs from '../src/design/components/TmTabs.vue'
import TmDialog from '../src/design/components/TmDialog.vue'
import TmTag from '../src/design/components/TmTag.vue'
import ListPage from '../src/design/skeletons/ListPage.vue'
import type { TmTableColumn } from '../src/design/types'

const inputValue = ref('知识中心升级')
const invalidValue = ref('')
const selectValue = ref<string | number | null>('running')
const invalidSelect = ref<string | number | null>(null)
const tab = ref('all')
const dialogOpen = ref(false)
const drawerOpen = ref(false)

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
]

const rows = [
  { id: '1', name: '知识中心升级', owner: '李欣', status: '进行中' },
  { id: '2', name: '内容中心素材库', owner: '王磊', status: '已完成' },
]
</script>

<template>
  <main class="demo tm-kit">
    <header class="demo__header">
      <h1 class="demo__title">天马设计底座</h1>
      <p class="demo__meta">tokens + 7 components + 1 skeleton</p>
    </header>

    <section class="card">
      <h2 class="card__title">Button</h2>
      <div class="row">
        <TmButton>主要按钮</TmButton>
        <TmButton variant="secondary">次要按钮</TmButton>
        <TmButton variant="ghost">文字按钮</TmButton>
        <TmButton variant="danger">删除</TmButton>
        <TmButton loading>提交中</TmButton>
        <TmButton disabled>禁用</TmButton>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">Input / Select</h2>
      <div class="row">
        <TmInput v-model="inputValue" placeholder="搜索项目名称" clearable class="w240" />
        <TmInput v-model="invalidValue" placeholder="必填项" invalid class="w240" />
        <TmInput model-value="不可编辑" disabled class="w240" />
        <TmSelect v-model="selectValue" :options="statusOptions" class="w240" />
        <TmSelect v-model="invalidSelect" :options="statusOptions" invalid placeholder="未选择" class="w240" />
        <TmSelect model-value="running" :options="statusOptions" disabled class="w240" />
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">Tabs / Tag</h2>
      <TmTabs v-model="tab" :items="tabs" />
      <div class="row demo__tags">
        <TmTag>默认</TmTag>
        <TmTag tone="primary">进行中</TmTag>
        <TmTag tone="success">已完成</TmTag>
        <TmTag tone="warning">已暂停</TmTag>
        <TmTag tone="danger">失败</TmTag>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">Table / Dialog</h2>
      <TmTable :columns="columns" :rows="rows" row-key="id">
        <template #cell-status="{ row }">
          <TmTag :tone="row.status === '已完成' ? 'success' : 'primary'">{{ row.status }}</TmTag>
        </template>
      </TmTable>
      <div class="row demo__actions">
        <TmButton variant="secondary" @click="dialogOpen = true">打开弹窗</TmButton>
        <TmButton variant="secondary" @click="drawerOpen = true">打开抽屉</TmButton>
      </div>
    </section>

    <section class="card">
      <h2 class="card__title">ListPage 骨架</h2>
      <ListPage />
    </section>

    <TmDialog v-model:open="dialogOpen" title="新建项目">
      <p class="demo__body-text">弹窗正文使用 14px 正文与 24px 内边距。</p>
      <template #footer>
        <TmButton variant="secondary" @click="dialogOpen = false">取消</TmButton>
        <TmButton @click="dialogOpen = false">确定</TmButton>
      </template>
    </TmDialog>

    <TmDialog v-model:open="drawerOpen" mode="drawer" title="项目详情">
      <p class="demo__body-text">抽屉从右侧进入，标题与操作区固定，正文滚动。</p>
      <template #footer>
        <TmButton variant="secondary" @click="drawerOpen = false">关闭</TmButton>
      </template>
    </TmDialog>
  </main>
</template>

<style>
body { margin: 0; background: var(--tm-color-bg); }
</style>

<style scoped>
.demo { max-width: 1200px; margin: 0 auto; padding: var(--tm-space-32) var(--tm-space-24); display: flex; flex-direction: column; gap: var(--tm-space-16); }
.demo__header { display: flex; align-items: baseline; gap: var(--tm-space-12); }
.demo__title { margin: 0; font-size: var(--tm-font-size-24); font-weight: var(--tm-font-weight-semibold); }
.demo__meta { margin: 0; color: var(--tm-color-text-3); font-size: var(--tm-font-size-12); }
.demo__tags { margin-top: var(--tm-space-16); }
.demo__actions { margin-top: var(--tm-space-16); }
.demo__body-text { margin: 0; color: var(--tm-color-text-2); }
.card { background: var(--tm-color-surface); border: 1px solid var(--tm-color-border); border-radius: var(--tm-radius-12); padding: var(--tm-space-16); }
.card__title { margin: 0 0 var(--tm-space-12); font-size: var(--tm-font-size-14); font-weight: var(--tm-font-weight-semibold); color: var(--tm-color-text-2); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tm-space-12); }
.w240 { width: 240px; }
</style>
