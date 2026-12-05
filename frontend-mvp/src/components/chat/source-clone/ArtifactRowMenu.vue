<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, ChevronLeft, Download, Folder, Library, NotebookPen } from 'lucide-vue-next'
import type { KnowledgeDestination } from '@/types/knowledge-source'

/** 产物行的「更多」菜单：下载与保存到知识库；保存沿用会话行菜单的二级落点视图。 */
const props = defineProps<{ fileName: string; destinations: KnowledgeDestination[] }>()
const emit = defineEmits<{ download: []; save: [destination: KnowledgeDestination] }>()

const view = ref<'actions' | 'save'>('actions')
const pickedId = ref('')
const picked = computed(() => props.destinations.find(item => item.id === pickedId.value))

function choose(destination: KnowledgeDestination) {
  pickedId.value = destination.id
  emit('save', destination)
  view.value = 'actions'
}
</script>

<template>
  <div class="artifact-row-menu" :class="{ 'artifact-row-menu--save': view === 'save' }" role="menu" data-testid="artifact-row-menu" @click.stop>
    <template v-if="view === 'actions'">
      <button type="button" role="menuitem" data-testid="artifact-menu-download" @click="emit('download')"><Download :size="14" />下载</button>
      <button
        type="button"
        role="menuitem"
        :disabled="!destinations.length"
        :title="destinations.length ? '保存到知识库' : '暂无可写入位置'"
        data-testid="artifact-menu-save"
        @click="view = 'save'"
      >
        <Library :size="14" />保存到知识库
      </button>
    </template>

    <template v-else>
      <div class="artifact-row-menu__head">
        <button type="button" aria-label="返回" data-testid="artifact-menu-back" @click="view = 'actions'"><ChevronLeft :size="14" /></button>
        <strong>保存到知识库</strong>
      </div>
      <p class="artifact-row-menu__file">{{ fileName }}</p>
      <button
        v-for="destination in destinations"
        :key="destination.id"
        type="button"
        role="menuitemradio"
        :aria-checked="destination.id === pickedId"
        :data-testid="'artifact-menu-target-' + destination.id"
        @click="choose(destination)"
      >
        <span class="artifact-row-menu__icon"><NotebookPen v-if="!destination.parentId" :size="13" /><Folder v-else :size="13" /></span>
        <span class="artifact-row-menu__name">{{ destination.path || destination.name }}</span>
        <span class="artifact-row-menu__check"><Check v-if="destination.id === pickedId" :size="12" /></span>
      </button>
      <p v-if="!destinations.length" class="artifact-row-menu__empty">暂无可写入位置</p>
    </template>
  </div>
</template>

<style scoped>
.artifact-row-menu {
  position: absolute;
  z-index: 60;
  top: 30px;
  right: 10px;
  width: 156px;
  padding: 5px;
  border: 1px solid #ededed;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.artifact-row-menu--save { width: 208px; }

.artifact-row-menu button {
  display: flex;
  width: 100%;
  height: 30px;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 0;
  border-radius: 6px;
  color: #333;
  background: transparent;
  font-size: 12px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.artifact-row-menu button:hover { background: #f7f7f9; }

.artifact-row-menu button[disabled] { color: #a0a5ad; cursor: not-allowed; }

.artifact-row-menu button[disabled]:hover { background: transparent; }

.artifact-row-menu button[aria-checked='true'] { color: #111; background: #f7f7f9; }

.artifact-row-menu__head {
  display: flex;
  height: 24px;
  align-items: center;
  gap: 2px;
  padding: 0 4px;
  color: #888;
  font-size: 11px;
}

.artifact-row-menu__head button {
  display: grid;
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 6px;
  color: #666;
}

.artifact-row-menu__head strong { flex: 1; font-size: 11px; font-weight: 500; }

.artifact-row-menu__file {
  overflow: hidden;
  margin: 0 0 2px;
  padding: 0 9px;
  color: #9aa0a8;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.artifact-row-menu__icon { display: grid; width: 14px; flex: 0 0 14px; place-items: center; color: #6c7683; }

.artifact-row-menu__name { overflow: hidden; flex: 1; text-overflow: ellipsis; white-space: nowrap; }

.artifact-row-menu__check { display: grid; width: 12px; flex: 0 0 12px; place-items: center; color: #0066ff; }

.artifact-row-menu__empty { margin: 4px 9px; color: #a0a5ad; font-size: 11px; }
</style>
