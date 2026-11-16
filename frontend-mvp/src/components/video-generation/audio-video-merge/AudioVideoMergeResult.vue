<script setup lang="ts">
import { Download, Film, Music2 } from 'lucide-vue-next'
import type { VideoTask } from '@/types/video-generation'

defineProps<{ task: VideoTask }>()
defineEmits<{ back: [] }>()
</script>

<template>
  <section class="merge-result">
    <div class="preview"><Film :size="34" /><strong>音视频合成结果</strong><span>原型预览</span></div>
    <div class="result-heading"><div><h2>{{ task.name }}</h2><p>{{ task.input.videos?.length ?? 0 }} 段视频 · {{ task.input.audios?.length ?? 0 }} 段音频</p></div><button type="button" title="原型暂不生成真实文件" disabled><Download :size="15" />下载视频</button></div>
    <div class="source-summary">
      <section><h3><Film :size="16" />视频序列</h3><ol><li v-for="(item, index) in task.input.videos" :key="item.id"><span>{{ index + 1 }}</span>{{ item.name }}</li></ol></section>
      <section><h3><Music2 :size="16" />音频序列</h3><ol><li v-for="(item, index) in task.input.audios" :key="item.id"><span>{{ index + 1 }}</span>{{ item.name }}</li></ol></section>
    </div>
    <dl><div><dt>时长调整对象</dt><dd>{{ task.input.speedControlTarget === 'video' ? '视频' : '音频' }}</dd></div><div><dt>最大倍速</dt><dd>{{ Number(task.input.maxSpeedRatio ?? 1.25).toFixed(2) }} 倍</dd></div></dl>
    <footer><button type="button" @click="$emit('back')">返回任务列表</button></footer>
  </section>
</template>

<style scoped>
.merge-result{display:flex;width:min(960px,100%);flex-direction:column;gap:18px;padding-bottom:28px;color:#18181b;font-size:13px}.preview{display:flex;min-height:280px;flex-direction:column;align-items:center;justify-content:center;gap:8px;border-radius:8px;background:#171717;color:#fff}.preview strong{font-size:16px}.preview span{color:#a1a1aa;font-size:11px}.result-heading{display:flex;align-items:center;justify-content:space-between;gap:16px}.result-heading h2{margin:0;font-size:17px}.result-heading p{margin:5px 0 0;color:#8b8b92}.result-heading button,.merge-result footer button{display:inline-flex;height:36px;align-items:center;justify-content:center;gap:6px;border:1px solid #18181b;border-radius:7px;background:#18181b;padding:0 14px;color:#fff;font:inherit}.result-heading button:disabled{border-color:#e4e4e7;background:#f4f4f5;color:#a1a1aa}.source-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.source-summary section,.merge-result dl>div{border:1px solid #e4e4e7;border-radius:8px;padding:14px}.source-summary h3{display:flex;align-items:center;gap:7px;margin:0 0 12px;font-size:13px}.source-summary ol{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}.source-summary li{display:flex;align-items:center;gap:8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.source-summary li span{display:grid;width:20px;height:20px;flex-shrink:0;place-items:center;border-radius:5px;background:#f1f2f4;color:#777;font-size:10px}.merge-result dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:0}.merge-result dt{margin-bottom:6px;color:#8b8b92;font-size:11px}.merge-result dd{margin:0}.merge-result footer{display:flex;justify-content:flex-end}.merge-result footer button{cursor:pointer}@media(max-width:680px){.source-summary,.merge-result dl{grid-template-columns:1fr}.result-heading{align-items:flex-start;flex-direction:column}}
</style>
