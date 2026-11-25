<script setup lang="ts">
/**
 * 从提示词任务导入 - 已完成提示词任务的 Prompt 复用弹窗
 *
 * 使用方：VideoGenerateConfig（导入结果写入「视频描述」）。
 * 数据源：localStorage 中 operator = prompt-generate / prompt-reverse 且 status = completed 的任务，
 * 与「素材管理」抽屉里的「从图片生成任务导入」保持同一读取范式（只读，不落库）。
 */
import { computed, ref } from 'vue'
import { FileText, Search, Sparkles, X } from 'lucide-vue-next'
import { listVideoTasks } from '@/composables/useVideoPrototype'
import type { VideoTask } from '@/types/video-generation'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  close: []
  select: [payload: { name: string; prompt: string }]
}>()

const query = ref('')

/** 提示词优先取任务结果里保存过的 prompt，其次回退到创作需求 / 逆向片段 */
function taskPrompt(task: VideoTask): string {
  const input = task.input as Record<string, any>
  const direct = [input?.prompt, input?.parameters?.requirements, input?.requirements, input?.importedPrompt]
    .find((value) => typeof value === 'string' && value.trim())
  if (direct) return String(direct).trim()
  if (Array.isArray(input?.results)) {
    return input.results
      .map((item: any) => (typeof item?.prompt === 'string' ? item.prompt.trim() : ''))
      .filter(Boolean)
      .join('\n\n')
  }
  return ''
}

const options = computed(() => {
  if (!props.open) return []
  const keyword = query.value.trim()
  return listVideoTasks()
    .filter(
      (task) =>
        (task.operator === 'prompt-generate' || task.operator === 'prompt-reverse') &&
        task.status === 'completed',
    )
    .map((task) => ({ id: task.id, name: task.name, date: task.createdAt.slice(0, 10), prompt: taskPrompt(task) }))
    .filter((item) => item.prompt)
    .filter((item) => !keyword || item.name.includes(keyword) || item.prompt.includes(keyword))
})

function pick(item: { name: string; prompt: string }) {
  emit('select', { name: item.name, prompt: item.prompt })
}
</script>

<template>
  <div v-if="open" class="pti-mask" @click.self="emit('close')">
    <section class="pti-panel" role="dialog" aria-modal="true" aria-label="从提示词任务导入" data-testid="prompt-task-dialog">
      <header class="pti-head">
        <h2>从提示词任务导入</h2>
        <button type="button" class="pti-close" aria-label="关闭" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div class="pti-search">
        <Search :size="15" />
        <input v-model="query" type="text" aria-label="搜索提示词任务" placeholder="搜索任务名称或 Prompt 内容" />
      </div>

      <div class="pti-body">
        <button
          v-for="item in options"
          :key="item.id"
          type="button"
          class="pti-item"
          data-testid="prompt-task-item"
          @click="pick(item)"
        >
          <span class="pti-item-icon"><FileText :size="16" /></span>
          <span class="pti-item-main">
            <strong>{{ item.name }}</strong>
            <small>{{ item.date }} · {{ item.prompt.length }} 字</small>
            <p>{{ item.prompt }}</p>
          </span>
          <span class="pti-item-action"><Sparkles :size="13" />导入</span>
        </button>
        <p v-if="!options.length" class="pti-empty">暂无已完成的提示词任务</p>
      </div>

      <footer class="pti-foot">
        <button type="button" class="pti-cancel" @click="emit('close')">取消</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.pti-mask {
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, .45);
  padding: 20px;
  box-sizing: border-box;
}
.pti-panel {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: min(640px, 100%);
  border-radius: 24px;
  background: #fff;
  padding: 24px;
  color: #111;
  font-size: 14px;
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .25);
}
.pti-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
}
.pti-head h2 { margin: 0; font-size: 16px; font-weight: 500; }
.pti-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #111;
  cursor: pointer;
}
.pti-close:hover { background: #f5f5f5; }
.pti-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  height: 32px;
  margin: 16px 0 12px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  padding: 0 10px;
  color: #999;
}
.pti-search input {
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  color: #111;
}
.pti-body {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
}
.pti-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fff;
  padding: 12px;
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color .15s, box-shadow .15s;
}
.pti-item:hover { border-color: #d4d4d4; box-shadow: 0 4px 20px 0 rgba(0, 0, 0, .06); }
.pti-item-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 8px;
  background: #f7f7f9;
  color: #737373;
}
.pti-item-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}
.pti-item-main strong { font-size: 14px; font-weight: 500; }
.pti-item-main small { color: #999; font-size: 12px; }
.pti-item-main p {
  margin: 4px 0 0;
  color: #737373;
  font-size: 12px;
  line-height: 20px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.pti-item-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 24px;
  border-radius: 6px;
  background: #111;
  padding: 0 10px;
  color: #fff;
  font-size: 12px;
}
.pti-empty {
  margin: 24px 0;
  text-align: center;
  color: #999;
  font-size: 12px;
}
.pti-foot {
  display: flex;
  justify-content: flex-end;
  flex: none;
  padding-top: 16px;
}
.pti-cancel {
  height: 32px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  background: #fbfbfb;
  padding: 0 16px;
  color: #111;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.pti-cancel:hover { border-color: #d4d4d4; background: #f5f5f5; }
</style>
