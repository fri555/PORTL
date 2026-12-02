<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link2, Upload } from 'lucide-vue-next'

const props = defineProps<{
  operator: 'video-super-resolution' | 'video-transfer'
  initialData?: Record<string, any>
  initialName?: string
  submitting?: boolean
  queued?: boolean
}>()
const emit = defineEmits<{
  submit: [payload: Record<string, any>, name?: string]
  'update-name': [name: string]
  back: []
}>()

const isTransfer = computed(() => props.operator === 'video-transfer')
const name = ref(String(props.initialName ?? '').slice(0, 20))
const sourceUrl = ref(String(props.initialData?.sourceUrl ?? ''))
const sourceName = ref(String(props.initialData?.sourceName ?? ''))
const resolution = ref(String(props.initialData?.targetResolution ?? '1080p'))
const error = ref('')
const resolutions = ['720p', '1080p', '1440p', '4K']

function chooseFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  sourceName.value = file.name
  if (!name.value) emit('update-name', file.name.replace(/\.[^.]+$/, '').slice(0, 20))
}
function submit() {
  error.value = ''
  if (!name.value.trim()) { error.value = '请输入任务名称'; return }
  if (!sourceUrl.value.trim() && !sourceName.value) { error.value = isTransfer.value ? '请粘贴抖音视频链接' : '请粘贴视频链接或选择本地视频'; return }
  if (sourceUrl.value.trim()) {
    try {
      const url = new URL(sourceUrl.value.trim())
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protocol')
    } catch { error.value = '请输入有效的视频链接'; return }
  }
  emit('submit', {
    sourceUrl: sourceUrl.value.trim(),
    sourceName: sourceName.value,
    ...(isTransfer.value ? {} : { targetResolution: resolution.value }),
    prototypeDemo: true,
  }, name.value.trim())
}
</script>

<template>
  <section class="media-tool-config" :aria-label="isTransfer ? '视频转存配置' : '视频超分配置'">
    <header><div><span class="media-tool-config__eyebrow">{{ isTransfer ? '链接转存' : '画质增强' }}</span><h1>{{ isTransfer ? '视频转存' : '视频超分' }}</h1><p>{{ isTransfer ? '粘贴抖音视频链接，转存为内部可用视频文件。' : '选择目标分辨率，将低分辨率视频增强为高清版本。' }}</p></div><button type="button" @click="emit('back')">返回任务列表</button></header>
    <form @submit.prevent="submit">
      <label class="media-tool-config__field"><span>任务名称</span><input :value="name" maxlength="20" placeholder="请输入20个字符以内的任务名称" @input="name = ($event.target as HTMLInputElement).value; emit('update-name', name)" /></label>
      <label class="media-tool-config__field"><span><Link2 :size="15" />视频链接</span><input v-model="sourceUrl" type="url" :placeholder="isTransfer ? '粘贴抖音视频链接' : '粘贴视频链接（可选）'" /></label>
      <label v-if="!isTransfer" class="media-tool-config__upload"><Upload :size="20" /><span><strong>{{ sourceName || '选择本地视频' }}</strong><small>原型仅记录文件名，不上传或读取视频内容</small></span><input type="file" accept="video/*" @change="chooseFile" /></label>
      <label v-if="!isTransfer" class="media-tool-config__field"><span>目标分辨率</span><select v-model="resolution"><option v-for="item in resolutions" :key="item" :value="item">{{ item }}</option></select></label>
      <p v-if="error" class="media-tool-config__error" role="alert">{{ error }}</p>
      <div class="media-tool-config__actions"><button type="button" @click="emit('back')">取消</button><button type="submit" :disabled="submitting">{{ submitting ? '提交中…' : queued ? '保存修改' : '开始处理' }}</button></div>
    </form>
  </section>
</template>

<style scoped>
.media-tool-config{box-sizing:border-box;width:min(760px,100%);margin:0 auto;padding:32px;color:#111}.media-tool-config header{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;margin-bottom:28px}.media-tool-config__eyebrow{color:#999;font-size:12px}.media-tool-config h1{margin:6px 0 8px;font-size:22px;font-weight:600}.media-tool-config header p{margin:0;color:#888;font-size:13px;line-height:20px}.media-tool-config header button{border:0;background:transparent;color:#666;font-size:13px;cursor:pointer}.media-tool-config form{display:flex;flex-direction:column;gap:20px}.media-tool-config__field{display:flex;flex-direction:column;gap:8px;color:#444;font-size:13px}.media-tool-config__field>span{display:flex;align-items:center;gap:6px}.media-tool-config__field input,.media-tool-config__field select{box-sizing:border-box;width:100%;height:40px;border:1px solid #dfe2e6;border-radius:8px;padding:0 12px;background:#fff;color:#111;font:inherit;outline:0}.media-tool-config__field input:focus,.media-tool-config__field select:focus{border-color:#b7b7b7;box-shadow:0 0 0 3px rgba(17,17,17,.06)}.media-tool-config__upload{position:relative;display:flex;align-items:center;gap:12px;border:1px dashed #d8d8d8;border-radius:10px;padding:18px;color:#666;cursor:pointer}.media-tool-config__upload:hover{background:#fafafa}.media-tool-config__upload span{display:flex;flex-direction:column;gap:4px}.media-tool-config__upload strong{color:#333;font-size:13px;font-weight:500}.media-tool-config__upload small{color:#999;font-size:12px}.media-tool-config__upload input{position:absolute;inset:0;opacity:0;cursor:pointer}.media-tool-config__error{margin:0;color:#d65555;font-size:12px}.media-tool-config__actions{display:flex;justify-content:flex-end;gap:12px;padding-top:8px}.media-tool-config__actions button{height:36px;border:1px solid #dce1e7;border-radius:8px;background:#fff;padding:0 18px;color:#333;font-size:14px;cursor:pointer}.media-tool-config__actions button[type=submit]{border-color:#111;background:#111;color:#fff}.media-tool-config__actions button:disabled{opacity:.5;cursor:not-allowed}@media(max-width:760px){.media-tool-config{padding:20px}.media-tool-config header{flex-direction:column;gap:12px}}
</style>
