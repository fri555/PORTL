<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Archive, BarChart3, Boxes, ChevronRight, Clapperboard, Database, FileImage, FileText,
  Flame, Home, Image, Layers, LayoutGrid, ListTodo, LoaderCircle, Mic, Package,
  Palette, PanelLeftClose, PanelLeftOpen, Radar, Replace, ScanLine, Scissors, Video,
} from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import VideoTaskList from '@/components/video-generation/VideoTaskList.vue'
import ContentCenterDemoPage from '@/components/video-generation/ContentCenterDemoPage.vue'
import ShortVideoTaskList from '@/components/video-generation/content-center/ShortVideoTaskList.vue'
import ComingSoonModule from '@/components/video-generation/content-center/ComingSoonModule.vue'
import SmartMixList from '@/components/video-generation/content-center/SmartMixList.vue'
import StoryboardConfig from '@/components/video-generation/storyboard/StoryboardConfig.vue'
import StoryboardResult from '@/components/video-generation/storyboard/StoryboardResult.vue'
import ReverseConfig from '@/components/video-generation/storyboard/ReverseConfig.vue'
import ReverseResult from '@/components/video-generation/storyboard/ReverseResult.vue'
import PromptConfig from '@/components/video-generation/prompt/PromptConfig.vue'
import PromptResult from '@/components/video-generation/prompt/PromptResult.vue'
import ImageMaterials from '@/components/video-generation/images/ImageMaterials.vue'
import AssetLibrary from '@/components/video-generation/assets/AssetLibrary.vue'
import MaterialLibrary from '@/components/video-generation/materials/MaterialLibrary.vue'
import DouyinHotVideo from '@/components/video-generation/DouyinHotVideo.vue'
import ViralReplicateDemo from '@/components/video-generation/viral-replicate/ViralReplicateDemo.vue'
import ElementReplacementConfig from '@/components/video-generation/element-replace/config/ElementReplacementConfig.vue'
import ElementReplacementResult from '@/components/video-generation/element-replace/result/ElementReplacementResult.vue'
import ElementReplacementProcessing from '@/components/video-generation/element-replace/ElementReplacementProcessing.vue'
import SpeechSynthesisConfig from '@/components/video-generation/speech-synthesis/SpeechSynthesisConfig.vue'
import SpeechSynthesisProcessing from '@/components/video-generation/speech-synthesis/SpeechSynthesisProcessing.vue'
import SpeechSynthesisResult from '@/components/video-generation/speech-synthesis/SpeechSynthesisResult.vue'
import VideoGenerateConfig from '@/components/video-generation/video-generate/VideoGenerateConfig.vue'
import VideoGenerateResult from '@/components/video-generation/video-generate/VideoGenerateResult.vue'
import AudioVideoMergeConfig from '@/components/video-generation/audio-video-merge/AudioVideoMergeConfig.vue'
import AudioVideoMergeResult from '@/components/video-generation/audio-video-merge/AudioVideoMergeResult.vue'
import MediaToolConfig from '@/components/video-generation/MediaToolConfig.vue'
import MediaToolResult from '@/components/video-generation/MediaToolResult.vue'
import { normalizeSpeechInput, speechValidationMessage } from '@/composables/useSpeechSynthesis'
import { videoCapabilities } from '@/mock/video-generation'
import { advancePrototypeVideoQueue, enqueuePrototypeVideoTask, listTaskVersions, listVideoTasks, nextTaskVersion, startPrototypeVideoQueue, taskVersionGroup, taskVersionNumber, updateQueuedPrototypeVideoTask, useVideoPrototype, videoTaskDisplayName } from '@/composables/useVideoPrototype'
import { releaseUnusedTaskVideos } from '@/composables/videoTaskMedia'
import type { VideoOperator, VideoTask } from '@/types/video-generation'
import { toChineseFailureReason } from '@/utils/taskFailure'

const route = useRoute()
const router = useRouter()

interface VideoNavItem {
  accessKey: string
  label: string
  path: string
  icon: string
  badge?: string
}
interface VideoNavGroup {
  key: string
  title: string | null
  items: VideoNavItem[]
}

const menuIcons: Record<string, Component> = {
  home: Home, 'material-hub': Layers, 'material-library': Database, 'asset-library': Archive,
  'task-manage': ListTodo, 'short-video-task': Clapperboard, 'platform-data': BarChart3,
  'content-data': FileText, 'douyin-hot-video': Flame, 'competitor-monitor': Radar,
  'viral-replicate': Replace, 'element-swap': Replace, 'smart-mix': Scissors,
  'smart-create': Palette, 'capability-square': LayoutGrid, 'fast-main-image': Image,
  'multi-angle-image': ScanLine, 'product-replace': Package, 'product-detail': FileImage,
  'matching-set': Boxes,
}
const videoNavGroups: VideoNavGroup[] = [
  { key: 'top', title: null, items: [
    { accessKey: 'home', label: '首页', path: '/video-gen/home', icon: 'home' },
    { accessKey: 'material-hub', label: '内容素材库', path: '/video-gen/material-hub', icon: 'material-hub' },
    { accessKey: 'material-library', label: '素材库', path: '/video-gen/material-library', icon: 'material-library', badge: '开放内测' },
    { accessKey: 'asset-library', label: '资产库', path: '/video-gen/asset-library', icon: 'asset-library' },
    { accessKey: 'task-manage', label: '任务管理', path: '/video-gen/task-manage', icon: 'task-manage' },
    { accessKey: 'short-video-task', label: '短视频任务', path: '/video-gen/short-video-task', icon: 'short-video-task', badge: '开放内测' },
  ] },
  { key: 'data-center', title: '数据中心', items: [
    { accessKey: 'platform-data', label: '平台数据', path: '/video-gen/platform-data', icon: 'platform-data' },
    { accessKey: 'content-data', label: '内容数据', path: '/video-gen/content-data', icon: 'content-data' },
  ] },
  { key: 'creative-center', title: '创意中心', items: [
    { accessKey: 'douyin-hot-video', label: '爆款发现', path: '/video-gen/douyin-hot-video', icon: 'douyin-hot-video', badge: '开放内测' },
    { accessKey: 'competitor-monitor', label: '竞品监控', path: '/video-gen/competitor-monitor', icon: 'competitor-monitor' },
  ] },
  { key: 'video-create', title: '视频生成', items: [
    { accessKey: 'viral-replicate', label: '爆款复刻', path: '/video-gen/viral-replicate', icon: 'viral-replicate', badge: '开放内测' },
    { accessKey: 'element-swap', label: '元素替换', path: '/video-gen/element-replace', icon: 'element-swap', badge: '开放内测' },
    { accessKey: 'smart-mix', label: '智能混剪', path: '/video-gen/smart-mix', icon: 'smart-mix', badge: '开放内测' },
    { accessKey: 'smart-create', label: '智能画布', path: '/video-gen/smart-create', icon: 'smart-create' },
    { accessKey: 'capability-square', label: '能力广场', path: '/video-gen/capability-square', icon: 'capability-square', badge: '开放内测' },
  ] },
  { key: 'image-create', title: '图片生成', items: [
    { accessKey: 'fast-main-image', label: '极速主图', path: '/video-gen/image-generate', icon: 'fast-main-image' },
    { accessKey: 'multi-angle-image', label: '多角度主图', path: '/video-gen/multi-angle-image', icon: 'multi-angle-image' },
    { accessKey: 'product-replace', label: '商品替换', path: '/video-gen/product-replace', icon: 'product-replace' },
    { accessKey: 'product-detail', label: '商品详情页', path: '/video-gen/product-detail', icon: 'product-detail' },
    { accessKey: 'matching-set', label: '搭配套装', path: '/video-gen/matching-set', icon: 'matching-set' },
  ] },
]
const videoNavItems = videoNavGroups.flatMap(group => group.items)
const videoNavPaths = new Set(videoNavItems.map(item => item.path))
const placeholderKeys = new Set(['task-manage', 'multi-angle-image', 'product-replace', 'product-detail', 'matching-set'])
const comingSoonKeys = new Set(['home', 'material-hub', 'platform-data', 'content-data', 'competitor-monitor', 'smart-create'])

const { tasks, refresh, save, remove } = useVideoPrototype()
const sidebarOpen = ref(typeof window === 'undefined' || window.innerWidth > 720)
const hasHeaderActions = ref(false)
const draftTaskName = ref<string | null>(null)
const submitting = ref(false)
const editingQueued = ref(false)
const editingRevision = ref<number | undefined>()
const editorVersion = ref(0)
const pendingRetryResultId = ref<string | null>(null)
let stopQueue: (() => void) | undefined
const section = computed(() => String(route.params.capability ?? 'capability-square'))
const isSingleElementMode = computed(() => section.value === 'element-replace' && route.query.mode === 'single')
const isElementMultiView = computed(() => section.value === 'element-replace' && !isSingleElementMode.value)
const isSquare = computed(() => section.value === 'capability-square')
const isDouyin = computed(() => section.value === 'douyin-hot-video')
const isViralReplicate = computed(() => section.value === 'viral-replicate')
const isMaterialLibrary = computed(() => section.value === 'material-library')
const isAssetLibrary = computed(() => section.value === 'asset-library')
const isOnlyShot = computed(() => isAssetLibrary.value && route.query.only === 'shot')
const isComingSoon = computed(() => comingSoonKeys.has(section.value))
const isCapabilityArea = computed(() => section.value === 'capability-square' || (!videoNavPaths.has(`/video-gen/${section.value}`) && videoCapabilities.some(item => item.operator === section.value)))
const placeholderItem = computed(() => videoNavItems.find(item => placeholderKeys.has(item.accessKey) && item.path === `/video-gen/${section.value}`))
const capability = computed(() => videoCapabilities.find(item => item.operator === section.value))
function isMenuActive(item: VideoNavItem) {
  if (item.accessKey === 'material-library') return isMaterialLibrary.value
  if (item.accessKey === 'asset-library') return isAssetLibrary.value
  if (item.accessKey === 'element-swap') return section.value === 'element-replace'
  if (item.accessKey === 'fast-main-image') return section.value === 'image-generate'
  if (item.accessKey === 'capability-square') return isCapabilityArea.value
  return route.path === item.path || route.path.startsWith(`${item.path}/`)
}
const onlineOperators = new Set<VideoOperator>(['storyboard', 'prompt-reverse', 'image-generate', 'prompt-generate', 'video-generate', 'video-super-resolution', 'video-transfer', 'speech-synthesis'])
const isPrototypeCapability = (operator: VideoOperator) => !onlineOperators.has(operator)
const view = computed(() => String(route.query.view ?? 'list'))
const currentTask = computed(() => tasks.value.find(task => task.id === String(route.query.id) && task.operator === capability.value?.operator))
const copySourceTask = computed(() => tasks.value.find(task => task.id === String(route.query.copyFrom) && task.operator === capability.value?.operator))
const retrySourceTask = computed(() => tasks.value.find(task => task.id === String(route.query.retryFrom) && task.operator === capability.value?.operator))
const configSourceTask = computed(() => currentTask.value ?? retrySourceTask.value ?? copySourceTask.value)
const retryVersion = computed(() => retrySourceTask.value?.operator === 'element-replace' && !isSingleElementMode.value ? nextTaskVersion(tasks.value, retrySourceTask.value) : undefined)
const elementVersions = computed(() => section.value === 'element-replace' && !isSingleElementMode.value && currentTask.value ? listTaskVersions(tasks.value, currentTask.value) : [])
const initialTaskName = computed(() => currentTask.value?.name ?? retrySourceTask.value?.name ?? String(route.query.name ?? capability.value?.title ?? ''))
const taskName = computed(() => ['element-replace', 'speech-synthesis', 'video-generate', 'prompt-generate', 'audio-video-merge', 'video-super-resolution', 'video-transfer'].includes(section.value) && view.value === 'config' && draftTaskName.value !== null ? draftTaskName.value : initialTaskName.value)
const breadcrumbTaskName = computed(() => {
  if (section.value !== 'element-replace') return taskName.value
  if (isSingleElementMode.value) return currentTask.value?.name ?? taskName.value
  if (currentTask.value) return videoTaskDisplayName(currentTask.value)
  if (retrySourceTask.value && retryVersion.value) return `${initialTaskName.value} V${retryVersion.value}`
  return taskName.value
})
const taskStatusLabels = computed(() => {
  const concise = ['element-replace', 'speech-synthesis'].includes(capability.value?.operator ?? '')
  return { draft: '草稿', queued: '排队中', processing: capability.value?.processingLabel ?? '处理中', completed: '已完成', failed: concise ? '失败' : '已失败', timeout: concise ? '超时' : '已超时' }
})
const taskStatusLabel = computed(() => currentTask.value ? taskStatusLabels.value[currentTask.value.status] : '')
const operatorTasks = computed(() => tasks.value.filter(task => task.operator === capability.value?.operator))
const configComponent = computed(() => section.value === 'audio-video-merge' ? AudioVideoMergeConfig : section.value === 'video-generate' ? VideoGenerateConfig : section.value === 'speech-synthesis' ? SpeechSynthesisConfig : section.value === 'element-replace' ? ElementReplacementConfig : section.value === 'storyboard' ? StoryboardConfig : section.value === 'prompt-reverse' ? ReverseConfig : PromptConfig)
const resultComponent = computed(() => section.value === 'audio-video-merge' ? AudioVideoMergeResult : section.value === 'video-generate' ? VideoGenerateResult : section.value === 'speech-synthesis' ? SpeechSynthesisResult : section.value === 'element-replace' ? ElementReplacementResult : section.value === 'storyboard' ? StoryboardResult : section.value === 'prompt-reverse' ? ReverseResult : PromptResult)
function modeQuery() { return isSingleElementMode.value ? { mode: 'single' } : {} }
function square() { router.push('/video-gen/capability-square') }
function openCapability(operator: VideoOperator) {
  router.push({ path: `/video-gen/${operator}`, query: { from: 'capability-square', ...(operator === 'element-replace' ? { mode: 'single' } : {}) } })
}
function list() { router.push({ path: `/video-gen/${section.value}`, query: { from: 'capability-square', ...modeQuery() } }) }
function setView(nextView: string, id?: string, name?: string) {
  return router.push({ path: `/video-gen/${section.value}`, query: { from: 'capability-square', ...modeQuery(), view: nextView, ...(id ? { id } : {}), ...(name ? { name } : {}) } })
}
function create(name: string) { setView('config', undefined, name) }
function copyTask(id: string) {
  const task = tasks.value.find(item => item.id === id && item.operator === capability.value?.operator)
  if (!task) return
  const matched = task.name.match(/^(.*?)(?:（(\d+)）)?$/)
  const base = (matched?.[1] || task.name).trim()
  const maxVersion = tasks.value
    .filter(item => item.operator === task.operator)
    .reduce((max, item) => {
      const itemMatch = item.name.match(/^(.*?)(?:（(\d+)）)?$/)
      if ((itemMatch?.[1] || item.name).trim() !== base) return max
      return Math.max(max, itemMatch?.[2] ? Number(itemMatch[2]) : 1)
    }, 1)
  const suffix = `（${maxVersion + 1}）`
  const limit = task.operator === 'element-replace' ? 50 : 20
  const name = `${base.slice(0, Math.max(1, limit - suffix.length))}${suffix}`
  router.push({ path: `/video-gen/${section.value}`, query: { from: 'capability-square', ...modeQuery(), view: 'config', copyFrom: id, name } })
}
function retryTask(id: string, reasonCodes: string[] = []) {
  const task = tasks.value.find(item => item.id === id && item.operator === capability.value?.operator)
  if (!task) return
  router.push({ path: `/video-gen/${section.value}`, query: { from: 'capability-square', ...modeQuery(), view: 'config', retryFrom: id, ...(reasonCodes.length ? { retryReasons: reasonCodes.join(',') } : {}) } })
}
function open(id: string) {
  const task = tasks.value.find(item => item.id === id)
  return setView(task?.status === 'queued' ? 'config' : task?.status === 'processing' ? 'processing' : task?.status === 'completed' ? 'result' : 'status', id)
}
function saveTask(task: VideoTask) {
  const previous = tasks.value.find(item => item.id === task.id)
  save(task)
  releaseUnusedTaskVideos(previous, tasks.value)
}
async function submit(input: Record<string, any>, configuredName?: string) {
  if (!capability.value || submitting.value) return
  let name = taskName.value
  if (capability.value.operator === 'speech-synthesis') {
    name = (configuredName ?? taskName.value).trim()
    const error = speechValidationMessage(name, input)
    if (error) { ElMessage.error(error); return }
    input = normalizeSpeechInput(input)
  }
  if (capability.value.operator === 'element-replace') {
    name = (configuredName ?? taskName.value).trim()
    if (!name || name.length > 50) { ElMessage.error('请输入50个字符以内的任务名称'); return }
    const { resultVideo: _resultVideo, resultUsesOriginal: _resultUsesOriginal, ...nextInput } = input
    input = { ...nextInput, prototypeDemo: true }
  }
  if (capability.value.operator === 'video-generate') {
    name = (configuredName ?? taskName.value).trim()
    if (!name || name.length > 20) { ElMessage.error('请输入20个字符以内的任务名称'); return }
  }
  if (['audio-video-merge', 'video-super-resolution', 'video-transfer'].includes(capability.value.operator)) {
    name = (configuredName ?? taskName.value).trim()
    if (!name || name.length > 20) { ElMessage.error('请输入20个字符以内的任务名称'); return }
  }
  if (capability.value.operator === 'prompt-generate' && configuredName) {
    name = configuredName.trim()
    if (!name || name.length > 20) { ElMessage.error('请输入20个字符以内的任务名称'); return }
  }
  if (['element-replace', 'speech-synthesis'].includes(capability.value.operator)) {
    submitting.value = true
    try {
      if (route.query.id) {
        const previous = currentTask.value
        if (!previous || !editingQueued.value) throw new Error('只有排队中的任务可以修改；历史任务请使用复制')
        updateQueuedPrototypeVideoTask(previous.id, editingRevision.value, name, input)
        releaseUnusedTaskVideos(previous, listVideoTasks())
        ElMessage.success('修改已保存，队列位置保持不变')
        await list()
      } else {
        const task: VideoTask = { id: `video-${crypto.randomUUID()}`, operator: capability.value.operator, name, status: 'queued', createdAt: new Date().toISOString(), input }
        const isElementRetry = capability.value.operator === 'element-replace' && !!retrySourceTask.value
        if (isElementRetry) {
          if (!isSingleElementMode.value) {
            task.versionGroup = taskVersionGroup(retrySourceTask.value!)
            task.version = nextTaskVersion(tasks.value, retrySourceTask.value!)
          }
          pendingRetryResultId.value = task.id
        }
        enqueuePrototypeVideoTask(task)
        refresh()
        if (task.version) {
          ElMessage.success(`已作为版本 V${task.version} 加入队列，原版本保留不变`)
          await setView('processing', task.id)
        } else if (isElementRetry) {
          ElMessage.success('已加入队列，生成完成后将自动打开结果')
          await setView('processing', task.id)
        } else if (tasks.value.find(item => item.id === task.id)?.status === 'queued') {
          ElMessage.success('任务已加入队列，可在列表查看或修改配置')
          await list()
        } else await setView('processing', task.id)
      }
    } catch (error) {
      refresh()
      ElMessage.error(error instanceof Error ? error.message : '本地任务保存失败，请重试')
      if (route.query.id) {
        editingRevision.value = currentTask.value?.revision
        draftTaskName.value = null
        editorVersion.value++
        if (currentTask.value?.status !== 'queued') await open(String(route.query.id))
      }
    } finally { submitting.value = false }
    return
  }
  const task: VideoTask = { id: currentTask.value?.id ?? `video-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, operator: capability.value.operator, name, status: 'processing', createdAt: currentTask.value?.createdAt ?? new Date().toISOString(), input }
  try { saveTask(task); setView('processing', task.id) } catch { ElMessage.error('本地保存失败，图片可能超出浏览器存储空间，请减少图片后重试') }
}
function completeDemo() {
  if (!currentTask.value) return
  const input = currentTask.value.operator === 'element-replace' ? { ...currentTask.value.input, resultVideo: currentTask.value.input.sourceVideo, resultUsesOriginal: true } : currentTask.value.input
  try { saveTask({ ...currentTask.value, input, status: 'completed' }); setView('result', currentTask.value.id) } catch { ElMessage.error('本地任务保存失败，请重试') }
}
function updateInput(input: Record<string, any>) {
  if (!currentTask.value) return
  try { saveTask({ ...currentTask.value, input }) } catch { ElMessage.error('本地保存失败，请减少参考素材后重试') }
}
function deleteTask(id: string) {
  const task = tasks.value.find(item => item.id === id)
  if (task && ['queued', 'processing'].includes(task.status)) return
  try {
    remove(id)
    releaseUnusedTaskVideos(task, tasks.value)
  } catch { ElMessage.error('删除失败，请重试') }
}
function deleteTaskGroup(ids: string[]) {
  const group = tasks.value.filter(item => ids.includes(item.id))
  if (!group.length || group.some(item => ['queued', 'processing'].includes(item.status))) return
  try {
    for (const item of group) { remove(item.id); releaseUnusedTaskVideos(item, tasks.value) }
  } catch { ElMessage.error('删除失败，请重试') }
}
async function deleteVersion(id: string) {
  const task = tasks.value.find(item => item.id === id)
  if (!task) return
  const remaining = listTaskVersions(tasks.value, task).filter(item => item.id !== id)[0]
  deleteTask(id)
  if (tasks.value.some(item => item.id === id)) return
  ElMessage.success(`已删除版本 V${taskVersionNumber(task)}`)
  if (id !== route.query.id) return
  if (remaining) await open(remaining.id)
  else await list()
}
function toggleSidebar() { sidebarOpen.value = !sidebarOpen.value }
function navigate(path: string) {
  if (window.innerWidth <= 720) sidebarOpen.value = false
  router.push(path)
}
let mobileViewport = typeof window !== 'undefined' && window.innerWidth <= 720
function updateViewport() {
  const mobile = window.innerWidth <= 720
  if (mobile !== mobileViewport) sidebarOpen.value = !mobile
  mobileViewport = mobile
}
watch(() => route.fullPath, () => {
  draftTaskName.value = null
  refresh()
  editingQueued.value = view.value === 'config' && currentTask.value?.status === 'queued'
  editingRevision.value = currentTask.value?.revision
  if (pendingRetryResultId.value && view.value !== 'processing') pendingRetryResultId.value = null
  if (view.value === 'result' && currentTask.value && currentTask.value.status !== 'completed') void open(currentTask.value.id)
}, { immediate: true })
watch(() => currentTask.value?.status, status => {
  if (view.value === 'processing' && status === 'completed' && currentTask.value) void setView('result', currentTask.value.id)
  if (!currentTask.value || pendingRetryResultId.value !== currentTask.value.id) return
  if (status === 'failed' || status === 'timeout') {
    pendingRetryResultId.value = null
    void setView('status', currentTask.value.id)
  }
})
function resumeQueue() { try { advancePrototypeVideoQueue(); refresh() } catch { ElMessage.error('本地任务状态暂时无法更新，请重试') } }
onMounted(() => {
  hasHeaderActions.value = Boolean(document.getElementById('app-sidebar-actions'))
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: true }))
  window.addEventListener('tianma:video-sidebar', toggleSidebar)
  window.addEventListener('resize', updateViewport)
  window.addEventListener('focus', resumeQueue)
  stopQueue = startPrototypeVideoQueue()
})
onBeforeUnmount(() => {
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: false }))
  window.removeEventListener('tianma:video-sidebar', toggleSidebar)
  window.removeEventListener('resize', updateViewport)
  window.removeEventListener('focus', resumeQueue)
  stopQueue?.()
})
</script>

<template>
  <div class="video-layout" :class="{ 'video-layout--collapsed': !sidebarOpen }">
    <aside aria-label="视频生成导航" class="video-sidebar" :class="{ 'video-sidebar--collapsed': !sidebarOpen }" :aria-hidden="!sidebarOpen" :inert="!sidebarOpen">
      <Teleport to="#app-sidebar-actions" :disabled="!hasHeaderActions">
        <button class="video-sidebar__collapse" type="button" :aria-label="sidebarOpen ? '收起侧边栏' : '展开侧边栏'" :aria-expanded="sidebarOpen" @click="toggleSidebar">
          <PanelLeftClose v-if="sidebarOpen" :size="16" /><PanelLeftOpen v-else :size="16" />
        </button>
      </Teleport>
      <div class="video-sidebar__content">
        <nav aria-label="视频生成菜单">
          <section v-for="group in videoNavGroups" :key="group.key" class="video-sidebar__group">
            <p v-if="group.title" class="video-sidebar__group-title">{{ group.title }}</p>
            <div class="video-sidebar__items">
              <button
                v-for="item in group.items"
                :key="item.accessKey"
                type="button"
                class="video-sidebar__item"
                :class="{ active: isMenuActive(item) }"
                :data-testid="'video-nav-' + item.accessKey"
                @click="navigate(item.path)"
              >
                <component :is="menuIcons[item.icon]" :size="16" />
                <span class="video-sidebar__text">
                  <span class="video-sidebar__label">{{ item.label }}</span>
                  <span v-if="item.badge" class="video-sidebar__badge">{{ item.badge }}</span>
                </span>
              </button>
            </div>
          </section>
        </nav>
      </div>
    </aside>
    <main class="video-surface">
      <section v-if="isSquare" class="capability-square">
        <h1>能力广场</h1>
        <div class="capability-grid">
          <button v-for="item in videoCapabilities" :key="item.operator" class="capability-card" :data-testid="`capability-${item.operator}`" @click="openCapability(item.operator)">
            <div class="capability-card__head"><span class="capability-card__icon"><Image v-if="item.operator === 'image-generate'" :size="20" /><Mic v-else-if="item.operator === 'speech-synthesis'" :size="20" /><Video v-else :size="20" /></span><strong>{{ item.title }}</strong><span class="capability-card__tag">{{ isPrototypeCapability(item.operator) ? '原型演示' : '在线体验' }}</span></div>
            <p>{{ item.description }}</p>
          </button>
        </div>
      </section>
      <DouyinHotVideo v-else-if="isDouyin" />
      <ViralReplicateDemo v-else-if="isViralReplicate" />
      <ShortVideoTaskList v-else-if="section === 'short-video-task'" />
      <SmartMixList v-else-if="section === 'smart-mix'" />
      <ComingSoonModule v-else-if="isComingSoon" />
      <ImageMaterials v-else-if="section === 'image-generate'" />
      <MaterialLibrary v-else-if="isMaterialLibrary" />
      <AssetLibrary v-else-if="isAssetLibrary" />
      <template v-else-if="capability">
        <header v-if="view !== 'list'" class="video-breadcrumb"><template v-if="!isElementMultiView"><button @click="square">能力广场</button><ChevronRight :size="12" /></template><button @click="list">{{ capability.title }}</button><template v-if="view !== 'list'"><ChevronRight :size="12" /><strong>{{ breadcrumbTaskName }}</strong><span v-if="currentTask" class="video-status">{{ taskStatusLabel }}</span></template></header>
        <VideoTaskList v-if="view === 'list'" :key="section" class="video-content" :meta="capability" :tasks="operatorTasks" :single-version="isSingleElementMode" @create="create" @view="open" @copy="copyTask" @remove="deleteTask" @remove-group="deleteTaskGroup" @square="square" />
        <MediaToolConfig v-else-if="['video-super-resolution', 'video-transfer'].includes(section) && view === 'config'" :key="`${section}-${route.query.id ?? route.query.copyFrom ?? route.query.retryFrom ?? route.query.name}-${editorVersion}`" class="video-config-content" :operator="section as 'video-super-resolution' | 'video-transfer'" :initial-data="configSourceTask?.input" :initial-name="initialTaskName" :queued="editingQueued" :submitting="submitting" @update-name="draftTaskName = $event" @submit="submit" @back="list" />
        <component :is="configComponent" v-else-if="view === 'config'" :key="`${section}-${route.query.id ?? route.query.copyFrom ?? route.query.retryFrom ?? route.query.name}-${editorVersion}`" class="video-config-content" :class="{ 'element-config-content': section === 'element-replace' }" :initial-data="configSourceTask?.input" :initial-name="initialTaskName" :queued="editingQueued" :retry-version="retryVersion" :retry-error-code="retrySourceTask?.remoteJob?.error?.code" :retry-reason-codes="String(route.query.retryReasons ?? '')" :submitting="submitting" @update-name="draftTaskName = $event" @submit="submit" @back="list" />
        <ElementReplacementProcessing v-else-if="section === 'element-replace' && view === 'processing' && currentTask" :managed="!!currentTask.prototypeQueue" @complete="completeDemo" />
        <SpeechSynthesisProcessing v-else-if="section === 'speech-synthesis' && view === 'processing' && currentTask" :managed="!!currentTask.prototypeQueue" @complete="completeDemo" />
        <section v-else-if="view === 'processing' && currentTask" class="video-processing">
          <span class="video-demo-label">原型演示</span><LoaderCircle :size="28" class="video-spinner" /><h2>{{ capability.processingLabel }}</h2><p>此为异步任务，您可同时处理多条任务，任务完成后在列表点击查看结果。</p><button class="video-primary" @click="completeDemo">查看演示结果</button><button class="video-plain" @click="list">返回任务列表</button>
        </section>
        <MediaToolResult v-else-if="['video-super-resolution', 'video-transfer'].includes(section) && view === 'result' && currentTask?.status === 'completed'" :key="currentTask.id" class="video-result-content" :task="currentTask" @recreate="copyTask" @retry="retryTask" @back="list" />
        <component :is="resultComponent" v-else-if="view === 'result' && currentTask?.status === 'completed'" :key="currentTask.id" class="video-result-content" :task="currentTask" :versions="section === 'element-replace' ? elementVersions : undefined" :show-versions="!isSingleElementMode" @update-input="updateInput" @recreate="copyTask" @retry="retryTask" @switch-version="open" @delete-version="deleteVersion" @back="list" />
        <section v-else-if="view === 'status' && currentTask" class="video-missing" role="status"><h2>{{ taskStatusLabel }}</h2><p>{{ currentTask.remoteJob?.error?.message ? toChineseFailureReason(currentTask.remoteJob.error.message, currentTask.remoteJob.error.code) : '任务未生成可用结果，配置已保留，可返回列表复制后重试。' }}</p><button v-if="section === 'element-replace'" type="button" class="video-primary" data-testid="replacement-retry" @click="retryTask(currentTask.id)">编辑重试</button><div v-if="elementVersions.length > 1" class="video-version-links" data-testid="replacement-version-links"><span>历史版本</span><button v-for="item in elementVersions.filter(version => version.id !== currentTask?.id)" :key="item.id" type="button" @click="open(item.id)">V{{ taskVersionNumber(item) }} · {{ taskStatusLabels[item.status] }}</button></div></section>
        <div v-else class="video-missing"><p>任务不存在或已删除</p><button class="video-primary" @click="list">返回任务列表</button></div>
      </template>
      <ContentCenterDemoPage
        v-else-if="placeholderItem"
        :key="placeholderItem.accessKey"
        :module-key="placeholderItem.accessKey"
        :data-testid="'video-placeholder-' + placeholderItem.accessKey"
        :initial-state="String(route.query.demoState ?? 'success')"
      />
      <div v-else class="video-missing"><p>暂未找到该能力</p><button class="video-primary" @click="square">返回能力广场</button></div>
    </main>
  </div>
</template>

<style scoped>
.video-layout{display:flex;height:100%;min-height:0;background:#f9fafb;font-family: var(--figma-font-family);color:#111}.video-sidebar{--video-sidebar-width:270px;width:var(--video-sidebar-width);flex-shrink:0;height:100%;box-sizing:border-box;overflow:hidden;background:#f9fafb;transition:width .18s ease,visibility .18s}.video-sidebar__content{box-sizing:border-box;width:var(--video-sidebar-width);height:100%;padding:14px 12px;overflow-x:hidden;overflow-y:auto;scrollbar-width:none}.video-sidebar__content::-webkit-scrollbar{display:none}.video-sidebar--collapsed{width:0;visibility:hidden}@media(prefers-reduced-motion:reduce){.video-sidebar{transition-duration:0s}}.video-sidebar__collapse{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex-shrink:0;padding:0;border:0;border-radius:8px;background:transparent;color:#111;cursor:pointer}@media(hover:hover){.video-sidebar__collapse:hover{background:#edeef1}}.video-sidebar nav{display:flex;min-height:100%;flex-direction:column;gap:12px;padding-right:0}.video-sidebar__group{display:flex;flex-direction:column}.video-sidebar__group-title{display:flex;align-items:center;margin:0 0 12px;padding:0 12px;color:#999;font-size:12px;line-height:20px}.video-sidebar__items{display:flex;flex-direction:column;gap:2px}.video-sidebar__item{display:flex;gap:10px;align-items:center;width:100%;height:36px;box-sizing:border-box;border:0;border-radius:10px;background:transparent;padding:0 12px;color:#111;font-size:14px;line-height:22px;text-align:left;cursor:pointer}.video-sidebar__item>svg{flex-shrink:0}.video-sidebar__text{display:flex;min-width:0;align-items:center;gap:4px}.video-sidebar__label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.video-sidebar__badge{display:inline-flex;flex-shrink:0;align-items:center;padding:2px 4px;border-radius:8px 8px 8px 0;background:#ffeae9;color:#ff3c3c;font-size:10px;font-weight:500;line-height:12px;white-space:nowrap}@media(hover:hover){.video-sidebar__item:hover:not(.active){background:#edeef1}}.video-sidebar__item.active{background:#edeef1;font-weight:500}.video-placeholder{display:flex;flex:1;min-height:0;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px;text-align:center}.video-placeholder__icon{display:grid;width:56px;height:56px;place-items:center;border-radius:14px;background:#f6f6f6;color:#666}.video-placeholder h1{margin:0;font-size:20px;font-weight:500;line-height:28px}.video-placeholder p{margin:0;color:#999;font-size:14px;line-height:22px}.video-surface{display:flex;flex:1;min-width:0;min-height:0;flex-direction:column;overflow:hidden;margin:0 8px 8px 0;border:1px solid #edeef1;border-radius:12px;background:#fff}.video-layout--collapsed .video-surface{margin-left:8px}.capability-square{height:100%;overflow-y:auto;padding:20px 32px 0}.capability-square h1{font-size:16px;font-weight:500;line-height:24px;margin:0 0 16px}.capability-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.capability-card{height:120px;display:flex;flex-direction:column;align-items:flex-start;padding:16px;border:1px solid #f1f1f1;border-radius:16px;background:#fff;box-shadow:0 3px 16px rgba(248,248,248,1);cursor:pointer;text-align:left;transition:box-shadow .2s}.capability-card:hover{box-shadow:0 24px 20px -28px #00000029}.capability-card__head{display:flex;align-items:center;min-width:0;white-space:nowrap}.capability-card__icon{display:grid;place-items:center;width:36px;height:36px;flex-shrink:0;background:#eee;border-radius:10px;margin-right:12px}.capability-card strong{font-size:14px;font-weight:500}.capability-card__tag{min-width:48px;height:16px;box-sizing:border-box;background:#e6f4ff;color:#1d77ff;font-size:10px;font-weight:500;line-height:12px;padding:2px 0;border-radius:4px;margin-left:4px;text-align:center}.capability-card p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#999;font-size:12px;line-height:20px;margin:12px 0 0}.video-breadcrumb{display:flex;align-items:center;gap:10px;height:64px;min-height:64px;padding:0 32px;font-size:14px;color:#999}.video-breadcrumb button{border:0;background:transparent;padding:0;color:#777;font:inherit;cursor:pointer}.video-breadcrumb>span,.video-breadcrumb strong{color:#111;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.video-breadcrumb>svg{flex-shrink:0}.video-breadcrumb .video-status{padding:2px 6px;background:#f2f6ff;color:#1677ff;font-size:12px;font-weight:400;border-radius:4px;flex-shrink:0}.video-breadcrumb .video-retry-tag{padding:2px 6px;background:#fff6db;color:#946200;font-size:12px;font-weight:400;border-radius:4px;flex-shrink:0;white-space:nowrap}.video-version-links{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin-top:8px;font-size:12px;color:#999}.video-version-links button{height:28px;padding:0 10px;border:1px solid #eaeaea;border-radius:6px;background:#fff;color:#333;font:inherit;font-size:12px;cursor:pointer}.video-version-links button:hover{background:#f7f7f8}.video-content{flex:1;min-height:0}.video-config-content,.video-result-content{min-height:0;flex:1;overflow:auto;padding:24px 24px 0}.video-processing,.video-missing{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;padding:32px;gap:16px;text-align:center}.video-processing h2{font-size:16px;margin:0}.video-processing p{color:#999;font-size:14px;max-width:600px}.video-spinner{animation:video-spin 1.3s linear infinite}.video-demo-label{padding:3px 7px;background:#fff7df;border-radius:4px;color:#a77b18;font-size:12px}.video-primary{height:36px;border:1px solid #111;border-radius:8px;background:#111;color:#fff;padding:0 16px;cursor:pointer;font-size:14px}.video-plain{border:0;background:transparent;font-size:14px;color:#777;cursor:pointer}@keyframes video-spin{to{transform:rotate(360deg)}}@media(max-width:1200px){.capability-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:760px){.video-layout{min-height:0;height:100%;flex-direction:column}.video-sidebar{width:100%;height:auto;flex-shrink:0}.video-sidebar__content{width:100%;height:auto;padding:8px;overflow-x:auto;overflow-y:hidden}.video-sidebar--collapsed{display:none}.video-sidebar nav{min-height:0;flex-direction:row;gap:4px}.video-sidebar__group{flex-shrink:0}.video-sidebar__group-title{display:none}.video-sidebar__items{flex-direction:row;gap:2px}.video-sidebar__item{width:auto;flex-shrink:0}.video-surface{min-height:0;margin:0 8px 8px}.capability-square{padding:20px 16px}.capability-grid{grid-template-columns:1fr}.capability-card{height:120px}.video-breadcrumb{padding:0 16px;gap:6px}.video-config-content,.video-result-content{overflow:visible}}
</style>
<style scoped>.element-config-content{padding-top:14px}</style>
