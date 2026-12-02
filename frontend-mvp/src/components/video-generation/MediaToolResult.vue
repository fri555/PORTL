<script setup lang="ts">
import { computed } from 'vue'
import { CheckCircle2, ExternalLink } from 'lucide-vue-next'
import type { VideoTask } from '@/types/video-generation'

const props = defineProps<{ task: VideoTask }>()
defineEmits<{
  back: []
  recreate: [id: string]
  retry: [id: string]
  'switch-version': [id: string]
  'delete-version': [id: string]
}>()
const isTransfer = computed(() => props.task.operator === 'video-transfer')
const safeSourceUrl = computed(() => {
  const value = String(props.task.input.sourceUrl ?? '').trim()
  if (!value) return ''
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch { return '' }
})
</script>

<template>
  <section class="media-tool-result" aria-label="视频工具处理结果">
    <header><div><span>处理完成</span><h1>{{ task.name }}</h1></div><button type="button" @click="$emit('back')">返回任务列表</button></header>
    <div class="media-tool-result__success"><CheckCircle2 :size="28" /><strong>{{ isTransfer ? '视频已转存' : '视频超分完成' }}</strong><p>这是本地原型演示结果，未调用线上算子或生成真实媒体文件。</p></div>
    <dl><dt>任务类型</dt><dd>{{ isTransfer ? '视频转存' : '视频超分' }}</dd><dt>源视频</dt><dd>{{ task.input.sourceName || task.input.sourceUrl || '本地视频' }}</dd><dt v-if="!isTransfer">目标分辨率</dt><dd v-if="!isTransfer">{{ task.input.targetResolution }}</dd><dt>创建时间</dt><dd>{{ new Date(task.createdAt).toLocaleString('zh-CN') }}</dd></dl>
    <div class="media-tool-result__actions"><a v-if="safeSourceUrl" :href="safeSourceUrl" target="_blank" rel="noreferrer"><ExternalLink :size="15" />查看源链接</a><button type="button" @click="$emit('recreate', task.id)">重新创建</button><button type="button" @click="$emit('retry', task.id)">编辑重试</button></div>
  </section>
</template>

<style scoped>
.media-tool-result{box-sizing:border-box;width:min(760px,100%);margin:0 auto;padding:32px;color:#111}.media-tool-result header{display:flex;align-items:flex-start;justify-content:space-between;gap:24px}.media-tool-result header span{color:#999;font-size:12px}.media-tool-result h1{margin:6px 0 0;font-size:22px;font-weight:600}.media-tool-result header button{border:0;background:transparent;color:#666;font-size:13px;cursor:pointer}.media-tool-result__success{display:flex;flex-direction:column;align-items:center;margin:32px 0;border:1px solid #e8f5ee;border-radius:14px;padding:32px 20px;background:#f6fcf8;color:#279364;text-align:center}.media-tool-result__success strong{margin-top:12px;font-size:16px;font-weight:500}.media-tool-result__success p{margin:8px 0 0;color:#7b8d83;font-size:12px;line-height:20px}.media-tool-result dl{display:grid;grid-template-columns:100px 1fr;gap:14px;margin:0;padding:20px 0;border-top:1px solid #eee;border-bottom:1px solid #eee;font-size:13px}.media-tool-result dt{color:#999}.media-tool-result dd{margin:0;color:#333;overflow-wrap:anywhere}.media-tool-result__actions{display:flex;justify-content:flex-end;gap:12px;margin-top:24px}.media-tool-result__actions a,.media-tool-result__actions button{display:inline-flex;height:36px;align-items:center;gap:6px;border:1px solid #dce1e7;border-radius:8px;background:#fff;padding:0 14px;color:#333;font-size:13px;text-decoration:none;cursor:pointer}.media-tool-result__actions button:last-child{border-color:#111;background:#111;color:#fff}@media(max-width:760px){.media-tool-result{padding:20px}.media-tool-result header{flex-direction:column;gap:12px}}
</style>
