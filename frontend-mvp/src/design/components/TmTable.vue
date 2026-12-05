<script setup lang="ts">
import type { TmTableColumn } from '../types'

withDefaults(defineProps<{
  columns: TmTableColumn[]
  rows: Record<string, unknown>[]
  rowKey?: string
  loading?: boolean
  emptyText?: string
}>(), {
  rowKey: 'id',
  loading: false,
  emptyText: '暂无数据',
})
</script>

<template>
  <div class="tm-table">
    <table>
      <colgroup>
        <col v-for="column in columns" :key="column.key" :style="{ width: column.width }">
      </colgroup>
      <thead>
        <tr>
          <th v-for="column in columns" :key="column.key" :style="{ textAlign: column.align || 'left' }">
            {{ column.title }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td :colspan="columns.length" class="tm-table__state">加载中…</td>
        </tr>
        <tr v-else-if="!rows.length">
          <td :colspan="columns.length" class="tm-table__state">{{ emptyText }}</td>
        </tr>
        <tr v-for="(row, index) in rows" v-else :key="String(row[rowKey] ?? index)">
          <td v-for="column in columns" :key="column.key" :style="{ textAlign: column.align || 'left' }">
            <slot :name="`cell-${column.key}`" :row="row" :index="index">
              {{ row[column.key] }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.tm-table { width: 100%; overflow: auto; background: var(--tm-color-surface); border: 1px solid var(--tm-color-border); border-radius: var(--tm-radius-12); }
table { width: 100%; border-collapse: collapse; }
thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: var(--tm-control-lg);
  padding: 0 var(--tm-space-16);
  background: var(--tm-color-subtle);
  border-bottom: 1px solid var(--tm-color-border);
  font-size: var(--tm-font-size-12);
  font-weight: var(--tm-font-weight-medium);
  color: var(--tm-color-text-2);
  white-space: nowrap;
}
tbody td {
  padding: var(--tm-space-12) var(--tm-space-16);
  border-bottom: 1px solid var(--tm-color-divider);
  font-size: var(--tm-font-size-14);
  color: var(--tm-color-text);
  vertical-align: middle;
}
tbody tr:last-child td { border-bottom: none; }
tbody tr:hover td { background: var(--tm-color-subtle); }
.tm-table__state { height: var(--tm-space-32); text-align: center; color: var(--tm-color-text-3); font-size: var(--tm-font-size-12); }
</style>
