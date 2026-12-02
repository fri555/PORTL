<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronLeft, ChevronRight, Copy, Download, Ellipsis, Eye, Mic, Plus, Search, Trash2, Video, X } from 'lucide-vue-next'
import { speechCharacterCount, speechFormatLabel, speechVoiceName } from '@/composables/useSpeechSynthesis'
import { toChineseFailureReason } from '@/utils/taskFailure'
import type { VideoCapability, VideoTask } from '@/types/video-generation'
import type { ElementReplacementInput } from '@/types/element-replacement'
import TaskIdCopy from './TaskIdCopy.vue'
import { createElementReplacementInput, getReplacementMediaUrl } from '@/composables/useElementReplacement'
import { recordAdoptionBehavior } from '@/composables/useAdoptionReview'
import { groupTaskVersions, taskVersionNumber, videoTaskDisplayName } from '@/composables/useVideoPrototype'
const props = defineProps<{ meta: VideoCapability; tasks: VideoTask[]; unavailable?: boolean; singleVersion?: boolean }>()
const emit = defineEmits<{ create: [name: string]; view: [id: string]; copy: [id: string]; remove: [id: string]; removeGroup: [ids: string[]]; square: [] }>()
const keyword = ref('')
const status = ref('')
const creating = ref(false)
const name = ref('')
const error = ref('')
const deleting = ref('')
const cardMenu = ref('')
const rows = computed(() => groupTaskVersions(props.tasks))
const isElementMulti = computed(() => props.meta.operator === 'element-replace' && !props.singleVersion)
const childStatusLabels: Record<string, string> = { draft: '草稿', queued: '排队中', processing: '处理中', completed: '已完成', failed: '失败', timeout: '超时' }
const terminalStatuses = ['completed', 'failed', 'timeout']
function parentStatus(row: { versions: VideoTask[] }) {
  if (row.versions.some(task => task.status === 'processing')) return 'processing'
  if (row.versions.every(task => terminalStatuses.includes(task.status))) return 'ended'
  return 'queued'
}
function rowMatches(row: { task: VideoTask; versions: VideoTask[] }) {
  if (!status.value) return true
  if (isElementMulti.value) return parentStatus(row) === status.value
  return row.task.status === status.value
}
const deletingRow = computed(() => rows.value.find(row => row.task.id === deleting.value))
const nameInput = ref<HTMLInputElement | null>(null)
const nameTrigger = ref<HTMLElement | null>(null)
const emptyImage = `${import.meta.env.BASE_URL}assets/video-generation/task-empty.svg`
const hasContent = computed(() => props.tasks.length > 0 || keyword.value.trim() !== '' || status.value !== '')
const statuses = computed(() => {
  if (props.meta.operator === 'speech-synthesis') return [
    { value: '', label: '全部' }, { value: 'queued', label: '排队中' }, { value: 'processing', label: '合成中' },
    { value: 'completed', label: '已完成' }, { value: 'failed', label: '失败' },
  ]
  if (isElementMulti.value) return [
    { value: '', label: '全部' }, { value: 'queued', label: '排队中' },
    { value: 'processing', label: '处理中' }, { value: 'ended', label: '已结束' },
  ]
  if (props.meta.operator === 'element-replace') return [
    { value: '', label: '全部' }, { value: 'queued', label: '排队中' },
    { value: 'processing', label: '处理中' }, { value: 'completed', label: '已完成' },
    { value: 'failed', label: '失败' }, { value: 'timeout', label: '超时' },
  ]
  if (props.meta.operator === 'audio-video-merge') return [
    { value: '', label: '全部' }, { value: 'queued', label: '排队中' },
    { value: 'processing', label: '处理中' }, { value: 'completed', label: '已完成' },
    { value: 'failed', label: '失败' }, { value: 'timeout', label: '超时' },
    { value: 'cancelled', label: '已取消' },
  ]
  return [
    { value: '', label: '全部' }, { value: 'queued', label: '排队中' },
    { value: 'processing', label: props.meta.processingLabel }, { value: 'completed', label: '已完成' },
    { value: 'failed', label: '已失败' }, { value: 'timeout', label: '已超时' },
  ]
})
const filtered = computed(() => rows.value
  .map((row, index) => ({ row, index }))
  .filter(({ row }) => rowMatches(row) && row.task.name.toLowerCase().includes(keyword.value.trim().toLowerCase()))
  .sort((a, b) => a.index - b.index)
  .map(({ row }) => row))
function count(value: string) {
  return rows.value.filter(row => !value || (isElementMulti.value ? parentStatus(row) === value : row.task.status === value)).length
}
function label(value: string) { return statuses.value.find(item => item.value === value)?.label ?? childStatusLabels[value] ?? value }
function childLabel(value: string) { return childStatusLabels[value] ?? value }
function isBusy(task: VideoTask) { return ['queued', 'processing'].includes(task.status) }
function nameParts(value: string) {
  const needle = keyword.value.trim()
  if (!needle) return [{ text: value, hit: false }]
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return value.split(new RegExp(`(${escaped})`, 'gi')).filter(Boolean).map(text => ({ text, hit: text.toLowerCase() === needle.toLowerCase() }))
}
function trimKeyword() { keyword.value = keyword.value.trim() }
function confirmDelete() {
  const row = deletingRow.value
  if (!row) return
  if (row.versions.length > 1) emit('removeGroup', row.versions.map(task => task.id))
  else emit('remove', row.task.id)
  close()
}
function failureReason(task: VideoTask) {
  return toChineseFailureReason(task.remoteJob?.error?.message ?? task.input.failureReason ?? task.input.errorMessage, task.remoteJob?.error?.code)
}
function createdAt(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString('sv-SE') }
function taskTime(task: VideoTask) {
  if (!['element-replace', 'speech-synthesis'].includes(task.operator)) return createdAt(task.createdAt)
  if (task.status === 'queued') return '尚未开始'
  const date = new Date(task.startedAt ?? '')
  return `开始执行：${Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' })}`
}
function cardCover(task: VideoTask) {
  if (task.operator !== 'element-replace') return ''
  const replacement = task.input as Partial<ElementReplacementInput>
  return replacement.resultVideo?.poster || replacement.sourceVideo?.poster || ''
}
function latestVideoUrl(task: VideoTask) {
  const taskInput = createElementReplacementInput(task.input)
  const media = taskInput.resultVideo ?? (task.input.prototypeDemo === false ? null : taskInput.sourceVideo)
  return getReplacementMediaUrl(media)
}
function canDownloadLatest(row: { task: VideoTask }) {
  return row.task.status === 'completed' && !!latestVideoUrl(row.task)
}
function absoluteUrl(url: string) {
  if (!url || /^https?:\/\//i.test(url)) return url
  try { return new URL(url, window.location.href).href } catch { return url }
}
function latestDownloadName(row: { task: VideoTask }) {
  const name = `${row.task.name}-V${taskVersionNumber(row.task)}`
  return /\.(mp4|mov)$/i.test(name) ? name : `${name}.mp4`
}
function downloadLatest(row: { task: VideoTask }) {
  recordAdoptionBehavior({
    target: { capability: 'element-replace', taskId: row.task.versionGroup || row.task.id, versionId: row.task.id, versionLabel: `V${taskVersionNumber(row.task)}` },
    actionType: 'download',
    entry: '任务列表',
  })
  cardMenu.value = ''
}
function canView(task: VideoTask) {
  return ['queued', 'processing', 'completed'].includes(task.status) || (['element-replace', 'speech-synthesis'].includes(task.operator) && ['failed', 'timeout'].includes(task.status))
}
function toggleCardMenu(id: string) { cardMenu.value = cardMenu.value === id ? '' : id }
function closeCardMenu(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('.task-card__menu-wrap')) return
  cardMenu.value = ''
}
async function openCreate(event: Event) {
  nameTrigger.value = event.currentTarget as HTMLElement
  name.value = `${props.meta.namePrefix}-${new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`.slice(0, props.meta.operator === 'element-replace' ? 50 : 20)
  if (['element-replace', 'speech-synthesis', 'video-generate', 'audio-video-merge'].includes(props.meta.operator)) { emit('create', name.value); return }
  error.value = ''; creating.value = true
  await nextTick(); nameInput.value?.focus(); nameInput.value?.select()
}
function close() { creating.value = false; deleting.value = ''; nameTrigger.value?.focus() }
function confirmCreate() {
  if (!name.value.trim()) { error.value = '请输入任务名称'; return }
  if (name.value.length > 20) { error.value = '任务名称不能超过20个字符'; return }
  emit('create', name.value.trim()); close()
}
function onKey(event: KeyboardEvent) { if (event.key === 'Escape') close() }
onMounted(() => { window.addEventListener('keydown', onKey); window.addEventListener('click', closeCardMenu) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); window.removeEventListener('click', closeCardMenu) })
</script>

<template>
  <section class="task-list">
    <div class="task-list__header">
      <div class="task-list__breadcrumb">
        <template v-if="!isElementMulti">
          <button type="button" class="task-list__breadcrumb-link" @click="emit('square')">能力广场</button>
          <ChevronRight :size="12" class="task-list__breadcrumb-sep" />
        </template>
        <span class="task-list__breadcrumb-current" :title="meta.title">{{ meta.title }}</span>
      </div>
      <button v-if="hasContent" type="button" class="task-list__create-btn" data-testid="new-task" :disabled="unavailable" @click="openCreate"><Plus :size="14" />新建</button>
    </div>
    <div v-if="hasContent" class="task-list__search">
      <div class="task-list__search-box">
        <Search :size="16" class="task-list__search-icon" />
        <input v-model="keyword" aria-label="搜索任务" placeholder="搜索任务名称" autocomplete="off" @keydown.enter="trimKeyword" />
        <button v-if="keyword" type="button" class="task-list__search-clear" aria-label="清空搜索" @click="keyword = ''"><X :size="16" /></button>
      </div>
      <button type="button" class="task-list__search-btn" @click="trimKeyword">搜索</button>
    </div>
    <div v-if="hasContent" class="task-list__tabs" role="tablist" aria-label="任务状态">
      <button v-for="item in statuses" :key="item.value" type="button" role="tab" :aria-selected="status === item.value" :data-status="item.value" :data-testid="`tab-${item.value || 'all'}`" class="task-list__tab" :class="{ 'task-list__tab--active': status === item.value }" @click="status = item.value">{{ item.label }}<span class="task-list__tab-count">{{ count(item.value) }}</span></button>
    </div>
    <div v-if="filtered.length" class="task-list__cards" :class="{ 'task-list__cards--element': isElementMulti }">
      <template v-for="row in filtered" :key="row.task.id">
      <article v-if="isElementMulti" class="task-card task-card--element" data-testid="task-card" data-production-testid="element-replace-card">
        <button type="button" class="task-card__cover" data-testid="element-replace-card-cover" :aria-label="`查看${row.task.name}`" :title="row.task.status === 'queued' ? '查看并修改配置' : '查看'" :disabled="unavailable || !canView(row.task)" @click="emit('view', row.task.id)">
          <img v-if="cardCover(row.task)" :src="cardCover(row.task)" :alt="row.task.name" data-testid="element-replace-card-cover-img" />
          <span v-else class="task-card__cover-fallback"><Video :size="30" :stroke-width="1.2" /></span>
          <span v-if="row.versions.length > 1" class="task-version task-version--cover" data-testid="task-version-count">{{ row.versions.length }} 个版本</span>
        </button>
        <div class="task-card__info">
          <div class="task-card__head">
            <p class="task-card__name" data-testid="element-replace-card-name"><strong><template v-for="(part, index) in nameParts(videoTaskDisplayName(row.task))" :key="index"><mark v-if="part.hit" class="task-card__hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></strong></p>
            <span class="task-status" :class="row.task.status" data-testid="element-replace-card-status">{{ childLabel(row.task.status) }}</span>
            <div class="task-card__menu-wrap">
              <button type="button" class="task-card__more" data-testid="element-replace-card-more" aria-label="更多操作" title="更多操作" @click.stop="toggleCardMenu(row.task.id)"><Ellipsis :size="17" /></button>
              <div v-if="cardMenu === row.task.id" class="task-card__menu" role="menu">
                <a v-if="canDownloadLatest(row)" role="menuitem" data-testid="element-replace-card-download" :href="absoluteUrl(latestVideoUrl(row.task))" :download="latestDownloadName(row)" target="_blank" rel="noopener noreferrer" @click="downloadLatest(row)"><Download :size="14" />下载</a>
                <button type="button" role="menuitem" data-testid="element-replace-card-copy" @click="emit('copy', row.task.id); cardMenu = ''"><Copy :size="14" />复制</button>
                <button type="button" role="menuitem" class="danger" data-testid="element-replace-card-remove" :disabled="unavailable || row.versions.some(isBusy)" @click="deleting = row.task.id; cardMenu = ''"><Trash2 :size="14" />删除</button>
              </div>
            </div>
          </div>
          <div class="task-card__meta">
            <TaskIdCopy :id="row.task.id" label="任务 ID" />
            <time data-testid="element-replace-card-task-id">{{ createdAt(row.task.createdAt) }}</time>
          </div>
          <p v-if="['failed', 'timeout'].includes(row.task.status)" class="task-card__time task-card__failure" data-testid="task-failure-reason">{{ failureReason(row.task) }}</p>
        </div>
      </article>
      <article v-else class="task-card" data-testid="task-card">
        <div class="task-card__icon"><Mic v-if="meta.operator === 'speech-synthesis'" :size="20" /><Video v-else :size="20" /></div>
        <div class="task-card__info">
          <div class="task-card__head">
            <p class="task-card__name"><strong><template v-for="(part, index) in nameParts(row.task.name)" :key="index"><mark v-if="part.hit" class="task-card__hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></strong></p>
            <span v-if="row.versions.length > 1 && !singleVersion" class="task-version" data-testid="task-version-count">{{ row.versions.length }} 个版本</span>
            <span class="task-status" :class="row.task.status">{{ label(row.task.status) }}</span>
            <TaskIdCopy :id="row.task.id" />
          </div>
          <p v-if="meta.operator === 'speech-synthesis'" class="task-card__time speech-task-summary">{{ speechVoiceName(row.task.input.speaker) }}<span>·</span>{{ speechCharacterCount(row.task.input.text) }} 字符<span>·</span>{{ speechFormatLabel(row.task.input.format) }}<span>·</span>{{ taskTime(row.task) }}</p>
          <p v-else class="task-card__time">{{ taskTime(row.task) }}</p>
          <p v-if="['failed', 'timeout'].includes(row.task.status)" class="task-card__time task-card__failure" data-testid="task-failure-reason">{{ failureReason(row.task) }}</p>
        </div>
        <div class="task-card__actions">
          <button type="button" class="task-card__action" :aria-label="`查看${row.task.name}`" :title="row.task.status === 'queued' ? '查看并修改配置' : '查看'" :disabled="unavailable || !canView(row.task)" @click="emit('view', row.task.id)"><Eye :size="16" /></button>
          <button type="button" class="task-card__action" :aria-label="`复制${row.task.name}`" title="复制" @click="emit('copy', row.task.id)"><Copy :size="16" /></button>
          <button type="button" class="task-card__action task-card__action--danger" :aria-label="`删除${row.task.name}`" title="删除" :disabled="unavailable || row.versions.some(isBusy)" @click="deleting = row.task.id"><Trash2 :size="16" /></button>
        </div>
      </article>
      </template>
    </div>
    <div v-else-if="hasContent" class="task-list__state">
      <div class="task-list__empty" data-testid="task-empty-search">
        <img :src="emptyImage" alt="" class="task-list__empty-img" />
        <p class="task-list__empty-search-text">未找到相关任务</p>
      </div>
    </div>
    <div v-else class="task-list__state" data-testid="task-empty">
      <div class="task-list__empty">
        <img :src="emptyImage" alt="" class="task-list__empty-img" />
        <div class="task-list__empty-text">
          <p class="task-list__empty-title">暂无{{ meta.title }}任务</p>
          <p class="task-list__empty-desc">{{ meta.operator === 'element-replace' ? '请点击「新建任务」按钮开始创建第一个任务' : '请点击「新建」按钮开始创建第一个任务' }}</p>
        </div>
        <button type="button" class="task-list__empty-btn" data-testid="new-task" :disabled="unavailable" :title="unavailable ? '线上当前尚未开放任务创建' : undefined" @click="openCreate"><Plus :size="14" />{{ meta.operator === 'element-replace' ? '新建任务' : '新建' }}</button>
        <p v-if="unavailable" class="task-list__empty-unavailable">线上当前尚未开放任务创建</p>
      </div>
    </div>
    <div v-if="hasContent" class="task-list__pager">
      <span class="task-list__pager-info">共 {{ filtered.length }} 项，1/1</span>
      <div class="task-list__pager-ctrl">
        <button type="button" aria-label="上一页" disabled><ChevronLeft :size="14" /></button>
        <button type="button" aria-label="下一页" disabled><ChevronRight :size="14" /></button>
      </div>
    </div>
    <div v-if="creating || deleting" class="video-dialog-overlay" @mousedown.self="close">
      <section class="video-dialog" :role="deleting ? 'alertdialog' : 'dialog'" aria-modal="true" :aria-label="deleting ? '删除任务' : '新建任务'">
        <header><h2>{{ deleting ? '删除任务' : '新建任务' }}</h2><button aria-label="关闭" @click="close"><X :size="18" /></button></header>
        <form v-if="creating" @submit.prevent="confirmCreate">
          <label for="video-task-name">任务名称</label>
          <div class="video-dialog__field">
            <input id="video-task-name" ref="nameInput" v-model="name" aria-label="任务名称" placeholder="请输入任务名称" maxlength="20" @input="error = ''" />
            <span class="video-dialog__count">{{ name.length }}/20</span>
          </div>
          <p v-if="error" role="alert" class="error">{{ error }}</p>
          <footer><button type="button" class="video-dialog__btn" @click="close">取消</button><button type="submit" class="video-dialog__btn video-dialog__btn--primary">新建</button></footer>
        </form>
        <template v-else><p class="video-dialog__text">{{ deletingRow && deletingRow.versions.length > 1 ? `确定删除该任务吗？删除后无法恢复，其 ${deletingRow.versions.length} 个版本将一并删除。` : '确定删除该任务吗？删除后无法恢复。' }}</p><footer><button type="button" class="video-dialog__btn" @click="close">取消</button><button type="button" data-testid="confirm-delete" class="video-dialog__btn video-dialog__btn--primary" @click="confirmDelete">删除</button></footer></template>
      </section>
    </div>
  </section>
</template>

<style scoped>
.task-list{height:100%;min-height:0;overflow-y:auto;padding:21px 32px 16px;display:flex;flex-direction:column;gap:16px;color:#111;font-size:14px;font-family:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
.task-list button{font:inherit;cursor:pointer}
.task-list__header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0}
.task-list__breadcrumb{display:flex;align-items:center;gap:4px;min-width:0;overflow:hidden}
.task-list__breadcrumb-link{border:none;background:transparent;padding:0;cursor:pointer;font-size:14px;font-weight:400;line-height:22px;color:#999;white-space:nowrap;flex-shrink:1;min-width:0}
.task-list__breadcrumb-link:hover{color:#111}
.task-list__breadcrumb-sep{flex-shrink:0;color:#999}
.task-list__breadcrumb-current{font-size:14px;font-weight:500;line-height:22px;color:#111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.task-list__create-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;flex-shrink:0;height:32px;padding:5px 16px;border:none;border-radius:8px;background:#111;color:#fff;font-size:14px}
.task-list__create-btn:disabled{opacity:.4;cursor:not-allowed}
.task-list__search{display:flex;align-items:center;gap:12px;flex-shrink:0}
.task-list__search-box{position:relative;width:280px}
.task-list__search-box input{width:100%;height:32px;box-sizing:border-box;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:5px 24px;font-size:14px;outline:0}
.task-list__search-box input:focus{border-color:#111}
.task-list__search-icon{position:absolute;left:8px;top:50%;transform:translateY(-50%);color:#999;z-index:1}
.task-list__search-clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:none;background:transparent;cursor:pointer;color:#999;z-index:1}
.task-list__search-clear:hover{color:#111}
.task-list__search-btn{height:32px;padding:5px 16px;border:none;border-radius:8px;background:#111;color:#fff;font-size:14px}
.task-list__tabs{display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex-shrink:0}
.task-list__tab{display:inline-flex;align-items:center;gap:4px;height:28px;padding:3px 12px;border:none;border-radius:6px;background:transparent;font-size:14px;line-height:22px;color:#777;box-sizing:border-box;white-space:nowrap}
.task-list__tab:hover{background:#f7f7f9}
.task-list__tab--active{background:#f7f7f9;color:#111;font-weight:500}
.task-list__tab-count{font-size:12px;line-height:20px;color:#999}
.task-list__tab--active .task-list__tab-count{color:#666}
.task-list__cards{display:flex;flex-direction:column;gap:12px}
.task-card{display:flex;align-items:center;min-height:74px;padding:0 16px;border:1px solid #dfe2e6;border-radius:12px;background:#fff;box-sizing:border-box;position:relative;cursor:pointer}
@media(hover:hover){.task-card:hover{box-shadow:0 24px 20px -28px #00000029;z-index:1}}
.task-card__icon{display:grid;place-items:center;width:40px;height:40px;flex-shrink:0;background:#f3f3f3;border-radius:8px}
.task-card__info{flex:1;min-width:0;margin-left:12px}
.task-card__head{display:flex;align-items:center;gap:4px;min-width:0}
.task-card__name{margin:0;font-size:14px;font-weight:500;line-height:22px;color:#111;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.task-card__name strong{font-weight:500}
.task-card__hit{margin:0;padding:0;border:none;background:transparent;color:#0066ff;font:inherit;font-weight:500}
.task-card__time{margin:0;font-size:12px;line-height:20px;color:#999}
.task-card__actions{display:flex;align-items:center;gap:16px;flex-shrink:0;margin-left:16px}
.task-card__action{display:inline-flex;align-items:center;padding:0;border:none;background:none;width:16px;height:16px;color:#666;cursor:pointer}
.task-card__action:disabled{opacity:.5;cursor:not-allowed}
@media(hover:hover){.task-card__action:not(:disabled):hover{color:#111}.task-card__action--danger:not(:disabled):hover{color:#e5484d}}
.task-list__state{flex:1;display:flex;align-items:center;justify-content:center;padding:24px 0;color:#999}
.task-list__empty{display:flex;flex-direction:column;align-items:center}
.task-list__empty-img{display:block;width:80px;height:80px}
.task-list__empty-text{display:flex;flex-direction:column;align-items:center;margin:4px 0 16px}
.task-list__empty-search-text{margin:4px 0 0;font-size:14px;font-weight:500;line-height:22px;color:#111}
.task-list__empty-title{margin:0;font-size:14px;font-weight:500;line-height:22px;color:#111}
.task-list__empty-desc{margin:0;font-size:12px;line-height:20px;color:#999}
.task-list__empty-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:32px;padding:0 16px;border:none;border-radius:8px;background:#111;color:#fff;font-size:14px}
.task-list__empty-btn:disabled{opacity:.4;cursor:not-allowed}
.task-list__empty-unavailable{margin:12px 0 0;font-size:12px;line-height:20px;color:#999}
.task-list__pager{display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:12px}
.task-list__pager-info{color:#666;font-size:13px}
.task-list__pager-ctrl{display:flex;align-items:center;gap:8px}
.task-list__pager-ctrl button{display:grid;place-items:center;width:24px;height:24px;padding:0;border:none;border-radius:4px;background:transparent;color:#666}
.task-list__pager-ctrl button:disabled{opacity:.4;cursor:not-allowed}
.video-dialog-overlay{position:fixed;z-index:100;inset:0;display:grid;place-items:center;background:#0006;padding:20px}
.video-dialog{box-sizing:border-box;display:flex;flex-direction:column;width:min(480px,calc(100vw - 32px));padding:14px 18px 20px 24px;border:.5px solid #eaeaea;border-radius:12px;background:#fff;box-shadow:0 20px 50px #0002}
.video-dialog header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}
.video-dialog h2{display:flex;align-items:center;height:32px;margin:0;font-size:16px;font-weight:500;line-height:24px}
.video-dialog header button{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:8px;background:transparent;color:#666;cursor:pointer}
.video-dialog header button:hover{background:#f7f7f9}
.video-dialog label{display:block;font-size:14px;line-height:22px;font-weight:400;color:#111}
.video-dialog__field{position:relative;margin:8px 6px 0 0}
.video-dialog__field input{box-sizing:border-box;width:100%;height:32px;padding:5px 48px 5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;font:inherit;font-size:14px;outline:0}
.video-dialog__field input:focus{border-color:#111}
.video-dialog__count{position:absolute;top:50%;right:12px;transform:translateY(-50%);font-size:12px;line-height:20px;color:#bfbfbf;pointer-events:none}
.video-dialog__text{margin:0 6px 0 0;font-size:14px;line-height:22px;color:#111}
.video-dialog footer{display:flex;justify-content:flex-end;gap:12px;margin:24px 6px 0 0}
.video-dialog__btn{width:60px;height:32px;padding:5px 0;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font-size:14px;box-shadow:none}
.video-dialog__btn--primary{border-color:#111;background:#111;color:#fff}
.error{margin:4px 6px 0 0;font-size:12px;line-height:20px;color:#f63434}
@media(max-width:760px){.task-list{padding:16px}.task-list__search-box{width:100%}.task-list__search{flex-wrap:wrap}.task-card{padding:0 12px;min-height:70px}.task-card__actions{gap:12px;margin-left:8px}.task-card__head{flex-wrap:wrap}.task-list__pager{padding-top:8px}}
</style>
<style scoped>.task-card__info .speech-task-summary{display:flex;align-items:center;gap:9px;flex-wrap:wrap;line-height:20px}.speech-task-summary>span{color:#ccc}.task-card__info .task-card__failure{color:#c43c35}.task-version{font-size:12px;line-height:20px;font-weight:500;white-space:nowrap;border-radius:4px;padding:0 6px;color:#1677ff;background:#e9f2ff}.task-status{font-size:12px;line-height:20px;white-space:nowrap;border-radius:4px;background:#f2f2f2;padding:0 6px;color:#777}.task-status.completed{color:#21915a;background:#eaf7f0}.task-status.processing{color:#1677ff;background:#e9f2ff}.task-status.queued{color:#946200;background:#fff6db}.task-status.timeout,.task-status.failed{color:#c43c35;background:#fff0ef}</style>
<style scoped>
.task-list__cards--element{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:24px 16px;align-items:start}
.task-card--element{display:flex;min-width:0;min-height:0;flex-direction:column;align-items:stretch;gap:12px;padding:0;border:0;border-radius:0;background:transparent;cursor:default}
.task-card--element:hover{box-shadow:none}
.task-card__cover{position:relative;display:block;width:100%;aspect-ratio:303/170;overflow:hidden;padding:0;border:0;border-radius:10px;background:#f7f7f9;cursor:pointer}
.task-card__cover:disabled{cursor:not-allowed}
.task-card__cover img{display:block;width:100%;height:100%;object-fit:cover}
.task-card__cover-fallback{display:grid;width:100%;height:100%;place-items:center;color:#bebebe;background:linear-gradient(135deg,#f7f7f9,#eceef1)}
.task-card__cover>.task-version--cover{position:absolute;top:8px;right:8px;font-size:10px;line-height:16px;padding:1px 5px;border-radius:4px;box-shadow:0 1px 4px #0000000d}
.task-card--element .task-card__info{display:flex;min-width:0;flex-direction:column;gap:4px;margin:0}
.task-card--element .task-card__head{align-items:center;gap:6px}
.task-card--element .task-card__name{flex:1;min-width:0;font-size:14px;line-height:22px}
.task-card--element .task-card__head .task-status{flex-shrink:0}
.task-card__meta{display:flex;min-width:0;align-items:center;gap:12px;color:#999;font-size:12px;line-height:20px}
.task-card__meta :deep(.task-id-copy){max-width:110px;padding:0;font-size:12px;line-height:20px}
.task-card__meta :deep(.task-id-copy__text){max-width:92px;font-family:inherit}
.task-card__meta time{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.task-card--element .task-card__failure{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:0;font-size:12px;line-height:20px}
.task-card__menu-wrap{position:relative;top:auto;right:auto;flex-shrink:0;margin-left:auto}
.task-card--element{position:relative}
.task-card__more{display:grid;width:24px;height:24px;place-items:center;padding:0;border:0;border-radius:6px;background:#ffffffd9;color:#666;cursor:pointer;opacity:0;transition:opacity .15s,background .15s}
.task-card--element:hover .task-card__more,.task-card__more:focus-visible,.task-card__more[aria-expanded=true]{opacity:1}
.task-card__more:hover{background:#fff;color:#111}
.task-card__menu{position:absolute;z-index:20;top:30px;right:0;width:104px;padding:4px;border:1px solid #eaeaea;border-radius:8px;background:#fff;box-shadow:0 8px 24px #00000014}
.task-card__menu button,.task-card__menu a{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 8px;border:0;border-radius:5px;background:transparent;color:#333;font-size:13px;text-align:left;cursor:pointer;text-decoration:none;box-sizing:border-box}
.task-card__menu button:hover,.task-card__menu a:hover{background:#f7f7f9}
.task-card__menu button.danger{color:#d65b5b}
.task-card__menu button:disabled{opacity:.4;cursor:not-allowed}
@media(max-width:1709px){.task-list__cards--element{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1379px){.task-list__cards--element{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:1059px){.task-list__cards--element{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:680px){.task-list__cards--element{grid-template-columns:1fr}.task-card__more{opacity:1}}
</style>
