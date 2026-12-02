<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { copyTextWithTimeout } from '@/utils/copyText'

const props = defineProps<{ id: string; label?: string }>()
const feedback = ref<'' | 'copied' | 'failed'>('')
let timer: number | undefined

/** 非安全上下文（如局域网 http）没有 navigator.clipboard，退回到 execCommand。 */
async function copyText(text: string) {
  try {
    await copyTextWithTimeout(text)
    return true
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.setAttribute('readonly', '')
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.appendChild(field)
    field.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch { copied = false }
    field.remove()
    return copied
  }
}

async function copy() {
  feedback.value = (await copyText(props.id)) ? 'copied' : 'failed'
  window.clearTimeout(timer)
  timer = window.setTimeout(() => { feedback.value = '' }, 1600)
}

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <button
    type="button"
    class="task-id-copy"
    :class="`task-id-copy--${feedback || 'idle'}`"
    data-testid="task-id-copy"
    :title="`${label ?? '任务ID'}：${id}（点击复制）`"
    :aria-label="`复制${label ?? '任务ID'} ${id}`"
    @click.stop="copy"
  >
    <Check v-if="feedback === 'copied'" :size="12" />
    <Copy v-else :size="12" />
    <span class="task-id-copy__text">{{ id }}</span>
    <span class="task-id-copy__tip" role="status" aria-live="polite">{{ feedback === 'copied' ? '已复制' : feedback === 'failed' ? '复制失败，请手动复制' : '' }}</span>
  </button>
</template>

<style scoped>
.task-id-copy {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 180px;
  min-width: 0;
  flex: none;
  padding: 2px 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #999;
  font: inherit;
  cursor: pointer;
}
.task-id-copy:hover { border-color: #e5e5e5; background: #f7f7f7; color: #555; }
.task-id-copy:focus-visible { outline: 2px solid #111; outline-offset: 1px; }
.task-id-copy--copied { color: #21915a; }
.task-id-copy--failed { color: #c43c35; }
.task-id-copy__text {
  overflow: hidden;
  max-width: 162px;
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.task-id-copy__tip {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  z-index: 5;
  padding: 4px 8px;
  border-radius: 6px;
  background: #1c1c1e;
  color: #fff;
  font-size: 12px;
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  white-space: nowrap;
  pointer-events: none;
}
.task-id-copy__tip:empty { display: none; }
</style>
