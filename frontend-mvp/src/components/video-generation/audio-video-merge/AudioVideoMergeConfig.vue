<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Database, Film, Music2, Trash2, Upload } from 'lucide-vue-next'

interface MergeMedia {
  id: string
  name: string
  type: string
  size: number
  source: 'upload' | 'mock'
}

const props = withDefaults(defineProps<{ initialData?: Record<string, any>; initialName?: string; submitting?: boolean }>(), { submitting: false })
const emit = defineEmits<{ submit: [payload: Record<string, any>, name: string]; 'update-name': [name: string]; back: [] }>()
const name = ref(String(props.initialName ?? '').slice(0, 20))
const videos = ref<MergeMedia[]>(Array.isArray(props.initialData?.videos) ? props.initialData.videos : [])
const audios = ref<MergeMedia[]>(Array.isArray(props.initialData?.audios) ? props.initialData.audios : [])
const speedControlTarget = ref<'audio' | 'video'>(props.initialData?.speedControlTarget === 'video' ? 'video' : 'audio')
const maxSpeedRatio = ref(Number(props.initialData?.maxSpeedRatio ?? 1.25))
const error = ref('')
const canSubmit = computed(() => !props.submitting)

watch(name, value => emit('update-name', value))

function mediaId() {
  return typeof crypto?.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}
function addFiles(event: Event, kind: 'video' | 'audio') {
  const target = event.target as HTMLInputElement
  const files = Array.from(target.files ?? [])
  const items = files.map(file => ({ id: mediaId(), name: file.name, type: file.type, size: file.size, source: 'upload' as const }))
  if (kind === 'video') videos.value.push(...items)
  else audios.value.push(...items)
  target.value = ''
  error.value = ''
}
function fillMockData() {
  name.value = '音视频合成演示'
  videos.value = [
    { id: mediaId(), name: '城市运动开场.mp4', type: 'video/mp4', size: 6_815_744, source: 'mock' },
    { id: mediaId(), name: '防水性能特写.mp4', type: 'video/mp4', size: 1_153_024, source: 'mock' },
    { id: mediaId(), name: '品牌收尾画面.mp4', type: 'video/mp4', size: 945_152, source: 'mock' },
  ]
  audios.value = [
    { id: mediaId(), name: '活力旁白.mp3', type: 'audio/mpeg', size: 3_145_728, source: 'mock' },
  ]
  speedControlTarget.value = 'audio'
  maxSpeedRatio.value = 1.25
  error.value = ''
}
function move(items: MergeMedia[], index: number, delta: number) {
  const next = index + delta
  if (next < 0 || next >= items.length) return
  const [item] = items.splice(index, 1)
  if (item) items.splice(next, 0, item)
}
function formatSize(size: number) {
  if (!size) return '—'
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`
}
function submit() {
  const trimmedName = name.value.trim()
  if (!trimmedName || trimmedName.length > 20) error.value = '请输入 20 个字符以内的任务名称'
  else if (!videos.value.length) error.value = '请至少添加 1 个视频素材'
  else if (!audios.value.length) error.value = '请至少添加 1 个音频素材'
  else if (!Number.isFinite(maxSpeedRatio.value) || maxSpeedRatio.value < 1 || maxSpeedRatio.value > 3) error.value = '最大倍速需在 1.00～3.00 之间'
  else {
    error.value = ''
    emit('submit', { videos: videos.value, audios: audios.value, speedControlTarget: speedControlTarget.value, maxSpeedRatio: Number(maxSpeedRatio.value.toFixed(2)) }, trimmedName)
  }
}
</script>

<template>
  <form class="merge-config" @submit.prevent="submit">
    <section class="name-section">
      <div class="name-section__heading"><label for="merge-task-name">任务名称 <span>*</span></label><button type="button" class="mock-fill" data-testid="fill-merge-mock" @click="fillMockData"><Database :size="15" />填充 Mock 数据</button></div>
      <div class="name-field"><input id="merge-task-name" v-model="name" aria-label="任务名称" maxlength="20" placeholder="请输入任务名称" /><small>{{ name.length }}/20</small></div>
    </section>

    <div class="source-grid">
      <section class="source-panel">
        <header><span class="source-icon"><Film :size="18" /></span><div><h2>视频素材 <b>*</b></h2><p>MP4、MOV、MKV、AVI、WEBM、M4V</p></div></header>
        <div class="source-actions">
          <label><Upload :size="15" />本地选择<input type="file" accept=".mp4,.mov,.mkv,.avi,.webm,.m4v,video/*" multiple @change="addFiles($event, 'video')" /></label>
        </div>
        <ol v-if="videos.length" class="media-list" data-testid="merge-video-list">
          <li v-for="(item, index) in videos" :key="item.id">
            <span class="order">{{ index + 1 }}</span><span class="media-icon"><Film :size="16" /></span><span class="media-name"><strong>{{ item.name }}</strong><small>{{ formatSize(item.size) }} · {{ item.source === 'upload' ? '本地上传' : 'Mock 数据' }}</small></span>
            <span class="item-actions"><button type="button" title="上移" :disabled="index === 0" @click="move(videos, index, -1)"><ArrowUp :size="14" /></button><button type="button" title="下移" :disabled="index === videos.length - 1" @click="move(videos, index, 1)"><ArrowDown :size="14" /></button><button type="button" title="移除" @click="videos.splice(index, 1)"><Trash2 :size="14" /></button></span>
          </li>
        </ol>
        <div v-else class="source-empty"><Film :size="24" /><span>按合成顺序添加视频</span></div>
      </section>

      <section class="source-panel">
        <header><span class="source-icon"><Music2 :size="18" /></span><div><h2>音频素材 <b>*</b></h2><p>MP3、WAV、AAC、M4A、FLAC、OGG</p></div></header>
        <div class="source-actions">
          <label><Upload :size="15" />本地选择<input type="file" accept=".mp3,.wav,.aac,.m4a,.flac,.ogg,audio/*" multiple @change="addFiles($event, 'audio')" /></label>
        </div>
        <ol v-if="audios.length" class="media-list" data-testid="merge-audio-list">
          <li v-for="(item, index) in audios" :key="item.id">
            <span class="order">{{ index + 1 }}</span><span class="media-icon"><Music2 :size="16" /></span><span class="media-name"><strong>{{ item.name }}</strong><small>{{ formatSize(item.size) }} · {{ item.source === 'upload' ? '本地上传' : 'Mock 数据' }}</small></span>
            <span class="item-actions"><button type="button" title="上移" :disabled="index === 0" @click="move(audios, index, -1)"><ArrowUp :size="14" /></button><button type="button" title="下移" :disabled="index === audios.length - 1" @click="move(audios, index, 1)"><ArrowDown :size="14" /></button><button type="button" title="移除" @click="audios.splice(index, 1)"><Trash2 :size="14" /></button></span>
          </li>
        </ol>
        <div v-else class="source-empty"><Music2 :size="24" /><span>按合成顺序添加音频</span></div>
      </section>
    </div>

    <section class="strategy-section">
      <div><h2>时长适配</h2><p>选择变速一侧</p></div>
      <div class="strategy-controls">
        <div class="segmented" role="radiogroup" aria-label="时长调整对象">
          <button type="button" :aria-pressed="speedControlTarget === 'audio'" @click="speedControlTarget = 'audio'">调整音频</button>
          <button type="button" :aria-pressed="speedControlTarget === 'video'" @click="speedControlTarget = 'video'">调整视频</button>
        </div>
        <label class="ratio-field"><span>最大倍速</span><input v-model.number="maxSpeedRatio" aria-label="最大倍速" type="number" min="1" max="3" step="0.05" /><small>1.00～3.00</small></label>
      </div>
    </section>

    <p v-if="error" role="alert" class="form-error">{{ error }}</p>
    <footer><button type="submit" class="primary" data-testid="audio-video-merge-submit" :disabled="!canSubmit">开始合成</button></footer>
  </form>
</template>

<style scoped>
.merge-config{box-sizing:border-box;display:flex;width:100%;min-width:0;flex-direction:column;gap:22px;padding-bottom:28px;color:#18181b;font-size:13px}.merge-config button,.merge-config input{font:inherit}.name-section__heading{display:flex;align-items:center;justify-content:space-between;gap:16px}.name-section label{font-weight:500}.name-section label span,.source-panel h2 b{color:#dc6262}.name-field{position:relative;margin-top:8px}.name-section input{box-sizing:border-box;width:100%;height:38px;border:1px solid #e4e4e7;border-radius:7px;padding:0 60px 0 11px;outline:none}.name-field small{position:absolute;right:11px;top:10px;color:#a1a1aa}.mock-fill{display:inline-flex;height:32px;align-items:center;justify-content:center;gap:6px;border:1px solid #d8d8dc;border-radius:6px;background:#fff;padding:0 11px;color:#3f3f46;cursor:pointer}.mock-fill:hover{background:#f6f6f7}.source-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.source-panel{display:flex;min-height:334px;min-width:0;flex-direction:column;border:1px solid #e4e4e7;border-radius:8px;background:#fff;padding:16px}.source-panel header{display:flex;align-items:center;gap:10px}.source-icon,.media-icon{display:grid;place-items:center;background:#f1f2f4;color:#606168}.source-icon{width:34px;height:34px;border-radius:7px}.source-panel h2{margin:0;font-size:14px;font-weight:600}.source-panel header p{margin:4px 0 0;color:#8b8b92;font-size:11px}.source-actions{display:flex;gap:8px;margin:16px 0 12px}.source-actions label{display:inline-flex;height:32px;align-items:center;justify-content:center;gap:6px;border:1px solid #dedee2;border-radius:6px;background:#fff;padding:0 10px;color:#3f3f46;cursor:pointer}.source-actions input{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.media-list{display:flex;flex-direction:column;gap:7px;margin:0;padding:0;list-style:none}.media-list li{display:grid;grid-template-columns:22px 32px minmax(0,1fr) auto;align-items:center;gap:8px;border:1px solid #ededf0;border-radius:7px;padding:8px}.order{color:#929298;text-align:center}.media-icon{width:32px;height:32px;border-radius:6px}.media-name{min-width:0}.media-name strong,.media-name small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.media-name strong{font-size:12px;font-weight:500}.media-name small{margin-top:3px;color:#999;font-size:10px}.item-actions{display:flex;gap:1px}.item-actions button{display:grid;width:26px;height:26px;place-items:center;border:0;border-radius:5px;background:transparent;color:#71717a;cursor:pointer}.item-actions button:hover{background:#f4f4f5}.item-actions button:disabled{opacity:.25;cursor:not-allowed}.source-empty{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:9px;border:1px dashed #dddde2;border-radius:7px;color:#aaa;font-size:12px}.strategy-section{display:flex;align-items:center;justify-content:space-between;gap:24px;border:1px solid #e4e4e7;border-radius:8px;padding:16px}.strategy-section h2{margin:0;font-size:14px}.strategy-section p{margin:5px 0 0;color:#929298;font-size:11px}.strategy-controls{display:flex;align-items:flex-end;gap:18px}.segmented{display:flex;border:1px solid #dedee2;border-radius:7px;background:#f6f6f7;padding:3px}.segmented button{height:30px;border:0;border-radius:5px;background:transparent;padding:0 13px;color:#71717a;cursor:pointer}.segmented button[aria-pressed=true]{background:#fff;color:#18181b;box-shadow:0 1px 3px #00000014}.ratio-field{display:grid;grid-template-columns:auto 90px;align-items:center;gap:7px}.ratio-field>span{grid-column:1/-1;font-size:11px;color:#71717a}.ratio-field input{box-sizing:border-box;width:90px;height:36px;border:1px solid #dedee2;border-radius:7px;padding:0 9px;outline:none}.ratio-field small{color:#999;font-size:10px}.form-error{margin:0;color:#c24138;font-size:12px}.merge-config footer{display:flex;justify-content:flex-end;gap:9px;border-top:1px solid #f0f0f2;padding-top:16px}.merge-config footer button{height:36px;min-width:82px;border:1px solid #dedee2;border-radius:7px;background:#fff;cursor:pointer}.merge-config footer .primary{border-color:#18181b;background:#18181b;color:#fff}.merge-config footer button:disabled{opacity:.5;cursor:wait}@media(max-width:900px){.source-grid{grid-template-columns:1fr}.source-panel{min-height:280px}.strategy-section{align-items:flex-start;flex-direction:column}.strategy-controls{width:100%;justify-content:space-between}}@media(max-width:560px){.name-section__heading{align-items:flex-start;flex-direction:column}.strategy-controls{align-items:stretch;flex-direction:column}.segmented button{flex:1}.ratio-field{grid-template-columns:auto 1fr}.source-actions{flex-direction:column}.source-actions label{width:100%;box-sizing:border-box}.item-actions{flex-direction:column}}
/* ── 自适应居中（同 VideoGenerateConfig 口径）──
   根容器保持整块滚动区（width:100%），只给直接内容块限宽 + margin-inline:auto，
   沿用本页既有 1080px 定宽 token；显式子选择器不会命中 position:fixed 的遮罩/抽屉。 */
.merge-config>.name-section,
.merge-config>.source-grid,
.merge-config>.strategy-section,
.merge-config>.form-error,
.merge-config>footer{box-sizing:border-box;width:100%;max-width:1080px;margin-inline:auto}
</style>
