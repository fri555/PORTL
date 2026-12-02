<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Check, ChevronDown, CircleHelp, Database, Film, ImageOff, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-vue-next'
import { createElementReplacementInput, getDemoElementReplacementInput, getReplacementGroupReferences, getReplacementMediaUrl, isReplacementRemoteReference, MAX_REPLACEMENT_REFERENCES, MAX_REPLACEMENT_REFERENCES_PER_GROUP, replacementModels, replacementModelLabels, replacementResolutions, validateElementReplacement } from '@/composables/useElementReplacement'
import { listVideoTasks } from '@/composables/useVideoPrototype'
import { registerLocalVideo, releaseLocalVideo } from '@/components/video-generation/storyboard/local-preview'
import type { ElementReplacementInput, ReplacementGroup, ReplacementMedia, ReplacementSettings, ReplacementType } from '@/types/element-replacement'
import { planElementReplacementReasonRetry, planElementReplacementRetry, type ElementReplacementRetryPlan } from '@/utils/elementReplacementRetry'
import { composeReplacementPrompt } from '@/utils/elementReplacementPrompt'
import ReplacementMediaDialog from './ReplacementMediaDialog.vue'
import ParamSelect from './ParamSelect.vue'

const props = defineProps<{ initialData?: Record<string, any>; initialName?: string; queued?: boolean; submitting?: boolean; submissionStage?: string; retryVersion?: number; retryErrorCode?: string; retryReasonCodes?: string }>()
const emit = defineEmits<{ submit: [payload: ElementReplacementInput, name: string]; updateName: [name: string] }>()
const input = reactive<ElementReplacementInput>(createElementReplacementInput(props.initialData))
const retryOriginalState = {
  settings: { ...input.settings },
  scope: input.scope,
  personSelection: input.personSelection,
  structure: input.structure,
  strategy: input.strategy,
  singleShotOptimization: input.singleShotOptimization,
}
const retryAdjustment = ref<ElementReplacementRetryPlan | null>(null)
const retryAdjustmentUndone = ref(false)
const retryAdjustmentManual = ref(false)
if (props.retryVersion) {
  const reasonCodes = (props.retryReasonCodes ?? '').split(',').filter(Boolean)
  const plan = reasonCodes.length ? planElementReplacementReasonRetry(input, reasonCodes) : planElementReplacementRetry(input, props.retryErrorCode)
  if (plan && (reasonCodes.length || plan.changes.length)) {
    Object.assign(input.settings, plan.settings)
    if (reasonCodes.length) {
      input.scope = plan.scope
      input.personSelection = plan.personSelection
      input.structure = plan.structure
      input.strategy = 'other'
    }
    retryAdjustment.value = plan
  }
}
const taskTitle = ref(props.initialName ?? '元素替换')
const sourceMode = ref<'upload' | 'url' | 'material'>(input.sourceVideo?.source === 'url' ? 'url' : input.sourceVideo?.source === 'upload' ? 'upload' : 'material')
const videoLinkDraft = ref(input.sourceVideo && /^https?:\/\//i.test(input.sourceVideo.url) ? input.sourceVideo.url : '')
const strategyChoices = [
  { value: 'scene_all_surface', label: '默认', use: '默认首选，处理场景最多最广，大多数常规替换', limit: '人物特写、人物相似、人物遮挡方面效果一般' },
  { value: 'scene_all_spatial', label: '优先背景', use: '替换背景时可选，替换物体时不推荐', limit: '存在表情丢失的情况' },
  { value: 'scene_all_motion', label: '优先人物', use: '人脸比较相似，或前面模板替换后看上去有人脸融合时尝试；只在人物替换下推荐使用', limit: '存在表情丢失的情况' },
] as const
const caseChoices = strategyChoices
const scopeChoices = [
  { value: 'scene', label: '全画面处理', use: '整帧重绘，稳定性更高', limit: '其他人物或画面细节可能跟着变化' },
  { value: 'persons', label: '只处理人物区域', use: '背景保留原视频', limit: '人物被遮挡、动作复杂时稳定性略低' },
] as const
const personSelectionChoices = [
  { value: 'all', label: '所有人物', use: '处理画面中所有人物，稳定性更高', limit: '镜头切换频繁时非目标人物可能变动' },
  { value: 'reference', label: '指定人物', use: '只处理与参考图绑定的人物，其余不动', limit: '侧面、背面角度可能识别失败而漏处理' },
] as const
const structureChoices = [
  { value: 'surface', label: '表面优先', use: '口型保持更好', limit: '原人物与目标人脸接近时可能出现融合' },
  { value: 'spatial', label: '空间优先', use: '保留人物身前的特效和遮挡', limit: '表情细节可能丢失' },
  { value: 'motion', label: '动作优先', use: '优先保证动作连贯', limit: '人脸表情可能有所损失' },
] as const
const personInstructionPresets = ['保持人物面部特征一致', '保持人物发型与妆容', '保持人物服装与配饰细节']
const sceneInstructionPresets = ['保持原视频镜头运动', '保持光影与色调一致', '保持背景元素不变']
const advanced = ref(false)
const attemptedSubmit = ref(false)
const strategyOpen = ref(false)
const casesOpen = ref(false)
const strategyRoot = ref<HTMLElement | null>(null)
const casesRoot = ref<HTMLElement | null>(null)
const videoFile = ref<HTMLInputElement | null>(null)
const referenceFile = ref<HTMLInputElement | null>(null)
const uploadGroupId = ref('')
const dialog = ref<{ kind: 'video' | 'image'; mode: 'url' | 'material'; groupId?: string } | null>(null)
const imagePreview = ref<ReplacementMedia | null>(null)
const imagePreviewDialog = ref<HTMLElement | null>(null)
const errors = ref<string[]>([])
const notice = ref('')
const videoFailed = ref(false)
const imageReading = ref(false)
const referenceFailures = ref(new Set<string>())
const referenceVersions = reactive<Record<string, number>>({})
const ownedVideoIds = new Set<string>()
const readers = new Set<FileReader>()
let disposed = false
let previewFocus: HTMLElement | null = null
const typeChoices: { value: ReplacementType; label: string }[] = [{ value: 'person', label: '模特' }, { value: 'product', label: '商品' }, { value: 'background', label: '场景' }]
const ratioChoices: { value: ElementReplacementInput['settings']['ratio']; label: string }[] = [{ value: 'adaptive', label: '原视频比例' }, { value: '16:9', label: '16:9' }, { value: '4:3', label: '4:3' }, { value: '1:1', label: '1:1' }, { value: '3:4', label: '3:4' }, { value: '9:16', label: '9:16' }, { value: '21:9', label: '21:9' }]
const sourceUrl = computed(() => getReplacementMediaUrl(input.sourceVideo))
const resolutionChoices = replacementResolutions
const sourceNeedsServerPreview = computed(() => !sourceUrl.value && !!input.sourceVideo && isReplacementRemoteReference(input.sourceVideo.url, 'video'))
const currentDialogMedia = computed(() => dialog.value?.kind === 'video' ? input.sourceVideo : null)
const totalReferences = computed(() => input.groups.reduce((total, group) => total + getReplacementGroupReferences(group).length, 0))
const currentStrategy = computed(() => input.strategy === 'other' ? { label: '自定义' } : (strategyChoices.find((item) => item.value === input.strategy) ?? strategyChoices[0]))
const descriptionPlaceholder = computed(() => ({ person: '描述原视频中需要替换的人物，如：左侧穿黑色外套的模特', product: '描述原视频中需要替换的商品，如：手中展示的运动鞋', background: '描述原视频中需要替换的背景，如：人物身后的街道' })[input.replacementType])
const composedPrompt = computed(() => composeReplacementPrompt(input.replacementType, input.groups.map(group => group.description), input.preservePrompt, input.groups.map(group => getReplacementGroupReferences(group).length), input.structure))
const singleShotFrameLimit = computed<number | null>(() => {
  if (!input.singleShotOptimization) return null
  const duration = input.sourceVideo?.duration
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0) return null
  return duration > 10 ? 3 : 2
})
const singleShotDurationMissing = computed(() => !!input.singleShotOptimization && singleShotFrameLimit.value === null)
const showMultiPersonHint = computed(() => input.replacementType === 'person' && input.groups.length > 1)
const retryReasonSelected = computed(() => (props.retryReasonCodes ?? '').split(',').filter(Boolean).length > 0)
const retryAdjustmentTitle = computed(() => {
  if (retryAdjustmentUndone.value) return '已撤销自动调整'
  if (retryAdjustmentManual.value) return '已手动调整'
  return retryAdjustment.value?.changes.length ? '已自动调整' : '已补充提示词'
})
const referenceHelp = '文件上传支持JPG、JPEG、PNG、WEBP、GIF、BMP，最多5张；单张不超过 10 MiB'
const MIB = 1024 * 1024
const uploadRules = {
  video: { maximum: 100 * MIB, extensions: ['mp4', 'mov'], mime: { mp4: ['video/mp4'], mov: ['video/quicktime', 'video/mov'] } },
  image: { maximum: 10 * MIB, extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'], mime: { jpg: ['image/jpeg'], jpeg: ['image/jpeg'], png: ['image/png'], webp: ['image/webp'], gif: ['image/gif'], bmp: ['image/bmp', 'image/x-ms-bmp'] } },
} as const
const personInstruction = computed({ get: () => '', set: (value: string) => appendInstruction(value) })
const sceneInstruction = computed({ get: () => '', set: (value: string) => appendInstruction(value) })

function uploadError(file: File, kind: keyof typeof uploadRules): string {
  const rule = uploadRules[kind]
  const extension = file.name.toLowerCase().match(/\.([^.]+)$/)?.[1] ?? ''
  const expectedMime = (rule.mime as Record<string, readonly string[]>)[extension]
  if (!rule.extensions.includes(extension as never) || !expectedMime?.includes(file.type.toLowerCase())) return kind === 'video' ? '仅支持 MP4、MOV 视频，且扩展名与实际类型一致' : '仅支持 JPG、JPEG、PNG、WEBP、GIF、BMP 图片，且扩展名与实际类型一致'
  if (file.size > rule.maximum) return kind === 'video' ? '本地上传视频不能超过 100 MiB' : '本地上传图片不能超过 10 MiB'
  return ''
}
function appendInstruction(value: string) {
  const preset = value.trim()
  if (!preset) return
  const parts = input.preservePrompt.split(/[；;]/).map((part) => part.trim()).filter(Boolean)
  if (parts.includes(preset)) return
  const next = [...parts, preset].join('；')
  if (next.length > 500) { notice.value = '补充要求不能超过 500 字，请先精简内容'; return }
  input.preservePrompt = next
}
const strategyPresets: Partial<Record<ElementReplacementInput['strategy'] & string, { scope: 'scene' | 'persons'; personSelection: 'all' | 'reference'; structure: 'surface' | 'spatial' | 'motion' }>> = {
  scene_all_surface: { scope: 'scene', personSelection: 'all', structure: 'surface' },
  scene_all_spatial: { scope: 'scene', personSelection: 'all', structure: 'spatial' },
  scene_all_motion: { scope: 'scene', personSelection: 'all', structure: 'motion' },
}
function selectStrategy(value: NonNullable<ElementReplacementInput['strategy']>) {
  const preset = strategyPresets[value]
  if (preset) {
    input.scope = preset.scope
    input.personSelection = preset.personSelection
    input.structure = preset.structure
  }
  input.strategy = value
  strategyOpen.value = false
}
function setScope(value: string) { input.scope = value as ElementReplacementInput['scope'] }
function setPersonSelection(value: string) { input.personSelection = value as ElementReplacementInput['personSelection'] }
function setStructure(value: string) { input.structure = value as ElementReplacementInput['structure'] }

watch(() => input.replacementType, (type, previousType) => {
  const previousDefault = previousType === 'background' ? '保持原视频的人物、动作和镜头' : '保持原视频的动作、镜头和背景'
  const nextDefault = type === 'background' ? '保持原视频的人物、动作和镜头' : '保持原视频的动作、镜头和背景'
  input.preservePrompt = input.preservePrompt.split(/([；;])/).map((part, index) => index % 2 === 0 && part.trim() === previousDefault ? part.replace(previousDefault, nextDefault) : part).join('')
}, { immediate: true })
watch(input, () => { errors.value = [] }, { deep: true, flush: 'sync' })
watch([() => input.scope, () => input.personSelection, () => input.structure], () => {
  if (input.strategy !== 'other') input.strategy = 'other'
}, { flush: 'sync' })
watch(taskTitle, (name) => { errors.value = []; emit('updateName', name) })
watch(() => input.settings.model, (model) => {
  if (model !== 'seedance-2.5') return
  input.settings.ratio = 'adaptive'
  input.settings.duration = -1
})
function undoRetryAdjustment() {
  retryAdjustmentUndone.value = true
  Object.assign(input.settings, retryOriginalState.settings)
  input.scope = retryOriginalState.scope
  input.personSelection = retryOriginalState.personSelection
  input.structure = retryOriginalState.structure
  input.strategy = retryOriginalState.strategy
  input.singleShotOptimization = retryOriginalState.singleShotOptimization
}
watch([() => input.scope, () => input.personSelection, () => input.structure, () => input.singleShotOptimization], () => {
  if (retryAdjustment.value && !retryAdjustmentUndone.value) retryAdjustmentManual.value = true
}, { flush: 'sync' })

function referencedByTask(identifier: string) {
  function contains(value: unknown): boolean {
    if (typeof value === 'string') return value === identifier
    if (Array.isArray(value)) return value.some(contains)
    if (value && typeof value === 'object') return Object.values(value).some(contains)
    return false
  }
  return listVideoTasks().some((task) => contains(task.input))
}
function releaseUnusedVideos(currentUrl?: string) {
  for (const identifier of ownedVideoIds) {
    if (identifier === currentUrl || referencedByTask(identifier)) continue
    releaseLocalVideo(identifier)
    ownedVideoIds.delete(identifier)
  }
}
function replaceVideo(media: ReplacementMedia) {
  input.sourceVideo = { ...media }
  videoLinkDraft.value = /^https?:\/\//i.test(media.url) ? media.url : ''
  videoFailed.value = false
  notice.value = ''
  releaseUnusedVideos(media.url)
}
function chooseVideoMode(mode: 'upload' | 'url' | 'material') {
  if (mode === 'upload') videoFile.value?.click()
  else { sourceMode.value = mode; dialog.value = { kind: 'video', mode } }
}
function applyVideoLink() {
  const value = videoLinkDraft.value.trim()
  if (!value || input.sourceVideo?.url === value) return
  try {
    const parsed = new URL(value)
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) throw new Error('invalid')
  } catch { notice.value = '请输入有效的 HTTP 或 HTTPS 视频链接'; return }
  sourceMode.value = 'url'
  replaceVideo({ id: `video-link-${Date.now()}`, name: parsedVideoName(value), kind: 'video', source: 'url', url: value })
}
function parsedVideoName(value: string) {
  try { return decodeURIComponent(new URL(value).pathname.split('/').filter(Boolean).at(-1) || '视频链接') } catch { return '视频链接' }
}
function loadCase(strategy: NonNullable<ElementReplacementInput['strategy']>) {
  useDemo()
  input.strategy = strategy
  taskTitle.value = `元素替换-${strategyChoices.find(item => item.value === strategy)?.label ?? '案例'}`
  casesOpen.value = false
}
function uploadVideo(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  const error = uploadError(file, 'video')
  if (error) { notice.value = error; return }
  const sourceId = registerLocalVideo(file)
  ownedVideoIds.add(sourceId)
  sourceMode.value = 'upload'
  replaceVideo({ id: sourceId, name: file.name, kind: 'video', source: 'upload', url: sourceId })
}
function chooseReferenceUpload(groupId: string) {
  const group = input.groups.find((item) => item.id === groupId)
  if (!group || !canAddReference(group)) return
  uploadGroupId.value = groupId
  referenceFile.value?.click()
}
async function uploadReference(event: Event) {
  const target = event.target as HTMLInputElement
  const selected = Array.from(target.files ?? [])
  target.value = ''
  if (!selected.length) return
  const groupId = uploadGroupId.value
  const group = input.groups.find((item) => item.id === groupId)
  if (!group) return
  const capacity = Math.min(MAX_REPLACEMENT_REFERENCES_PER_GROUP - getReplacementGroupReferences(group).length, MAX_REPLACEMENT_REFERENCES - totalReferences.value)
  if (capacity <= 0) { notice.value = `参考图总数最多 ${MAX_REPLACEMENT_REFERENCES} 张`; return }
  const files = selected.slice(0, capacity)
  const error = files.map(file => uploadError(file, 'image')).find(Boolean)
  if (error) { notice.value = error; return }
  if (selected.length > capacity) notice.value = `已按上限添加 ${capacity} 张，单组最多 ${MAX_REPLACEMENT_REFERENCES_PER_GROUP} 张、总计最多 ${MAX_REPLACEMENT_REFERENCES} 张`
  const version = (referenceVersions[groupId] ?? 0) + 1
  referenceVersions[groupId] = version
  imageReading.value = true
  if (selected.length <= capacity) notice.value = ''
  try {
    const urls = await Promise.all(files.map(file => new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        readers.add(reader)
        reader.onload = () => { readers.delete(reader); resolve(String(reader.result)) }
        reader.onerror = () => { readers.delete(reader); reject(new Error('read')) }
        reader.onabort = () => { readers.delete(reader); reject(new Error('aborted')) }
        reader.readAsDataURL(file)
      })))
    if (disposed) return
    const activeGroup = input.groups.find((item) => item.id === groupId)
    if (activeGroup && referenceVersions[groupId] === version) {
      const additions = urls.map((url, index): ReplacementMedia => ({ id: `replacement-image-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`, name: files[index]!.name, kind: 'image', source: 'upload', url }))
      if (additions.some(media => !getReplacementMediaUrl(media))) { notice.value = '当前图片格式暂不支持，请更换图片'; return }
      setGroupReferences(activeGroup, [...getReplacementGroupReferences(activeGroup), ...additions])
    }
  } catch { if (!disposed) notice.value = '图片读取失败，请重新选择' }
  finally { if (!disposed) imageReading.value = readers.size > 0 }
}
function selectMedia(media: ReplacementMedia) {
  if (dialog.value?.kind === 'video') replaceVideo(media)
  else {
    const group = input.groups.find((item) => item.id === dialog.value?.groupId)
    if (group) {
      appendReference(group, media)
      referenceFailures.value.delete(media.id)
      referenceVersions[group.id] = (referenceVersions[group.id] ?? 0) + 1
    }
  }
  dialog.value = null
}
function addGroup() {
  input.groups.push({ id: `replacement-group-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, description: '', references: [], reference: null })
}
function canAddReference(group: ReplacementGroup) {
  return getReplacementGroupReferences(group).length < MAX_REPLACEMENT_REFERENCES_PER_GROUP && totalReferences.value < MAX_REPLACEMENT_REFERENCES
}
function setGroupReferences(group: ReplacementGroup, references: ReplacementMedia[]) {
  group.references = references
  group.reference = references[0] ?? null
}
function appendReference(group: ReplacementGroup, media: ReplacementMedia) {
  if (!canAddReference(group)) { notice.value = `参考图总数最多 ${MAX_REPLACEMENT_REFERENCES} 张`; return }
  setGroupReferences(group, [...getReplacementGroupReferences(group), { ...media }])
}
function removeReference(group: ReplacementGroup, referenceId: string) {
  setGroupReferences(group, getReplacementGroupReferences(group).filter(reference => reference.id !== referenceId))
  referenceFailures.value.delete(referenceId)
}
function groupError(group: ReplacementGroup) {
  if (!attemptedSubmit.value) return ''
  const references = getReplacementGroupReferences(group)
  if (references.some((reference) => referenceFailures.value.has(reference.id))) return '参考图加载失败，请删除后重新添加'
  if (!group.description.trim()) return '请补充原元素说明'
  if (!references.length) return '请上传目标参考图'
  return ''
}
function typeKeydown(event: KeyboardEvent, index: number) {
  let target = index
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = (index + 1) % typeChoices.length
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = (index + typeChoices.length - 1) % typeChoices.length
  else if (event.key === 'Home') target = 0
  else if (event.key === 'End') target = typeChoices.length - 1
  else return
  event.preventDefault()
  input.replacementType = typeChoices[target]!.value
  const controls = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('button')
  controls?.[target]?.focus()
}
function removeGroup(id: string) { if (input.groups.length > 1) input.groups = input.groups.filter((group) => group.id !== id) }
function useDemo() {
  Object.assign(input, createElementReplacementInput(getDemoElementReplacementInput()))
  sourceMode.value = 'material'
  videoLinkDraft.value = input.sourceVideo && /^https?:\/\//i.test(input.sourceVideo.url) ? input.sourceVideo.url : ''
  videoFailed.value = false
  notice.value = ''
  releaseUnusedVideos(input.sourceVideo?.url)
}
function submit() {
  if (props.submitting) return
  attemptedSubmit.value = true
  if (videoLinkDraft.value.trim() && videoLinkDraft.value.trim() !== input.sourceVideo?.url) {
    applyVideoLink()
    if (notice.value === '请输入有效的 HTTP 或 HTTPS 视频链接') return
  }
  const sourceDuration = input.sourceVideo?.duration
  input.settings.duration = input.settings.model === 'seedance-2.5' ? -1 : typeof sourceDuration === 'number' && Number.isFinite(sourceDuration) && sourceDuration > 0 ? Math.max(1, Math.round(sourceDuration)) : null
  input.settings.singleShotFrameLimit = singleShotFrameLimit.value
  input.audioUrls = []
  errors.value = validateElementReplacement(input)
  if (!taskTitle.value.trim()) errors.value.unshift('请输入任务名称')
  else if (taskTitle.value.trim().length > 50) errors.value.unshift('任务名称不能超过50个字符')
  if (input.preservePrompt.length > 500) errors.value.push('补充要求不能超过500个字符')
  if (imageReading.value) { errors.value.push('参考图读取中，请稍后再试'); return }
  if (errors.value.length) return
  emit('submit', JSON.parse(JSON.stringify({ ...input, prototypeDemo: false })) as ElementReplacementInput, taskTitle.value.trim())
}
async function previewReference(reference: ReplacementMedia) {
  imagePreview.value = reference
  previewFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  await nextTick()
  imagePreviewDialog.value?.focus()
}
function closeImagePreview() { imagePreview.value = null; previewFocus?.focus() }
function videoMetadata(event: Event) {
  const duration = (event.target as HTMLVideoElement).duration
  if (input.sourceVideo && Number.isFinite(duration) && duration > 0) input.sourceVideo.duration = duration
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && (strategyOpen.value || casesOpen.value)) {
    strategyOpen.value = false
    casesOpen.value = false
    return
  }
  if (!imagePreview.value) return
  if (event.key === 'Escape') { event.preventDefault(); closeImagePreview() }
  if (event.key === 'Tab') { event.preventDefault(); imagePreviewDialog.value?.querySelector<HTMLButtonElement>('button')?.focus() }
}
function documentPointer(event: PointerEvent) {
  const target = event.target as Node
  if (strategyOpen.value && strategyRoot.value && !strategyRoot.value.contains(target)) strategyOpen.value = false
  if (casesOpen.value && casesRoot.value && !casesRoot.value.contains(target)) casesOpen.value = false
}
onMounted(() => {
  window.addEventListener('keydown', keydown)
  document.addEventListener('pointerdown', documentPointer)
})
onBeforeUnmount(() => {
  disposed = true
  readers.forEach((reader) => reader.abort())
  releaseUnusedVideos()
  window.removeEventListener('keydown', keydown)
  document.removeEventListener('pointerdown', documentPointer)
})
</script>

<template>
  <form class="replacement-config" novalidate @submit.prevent="submit">
    <div v-if="retryAdjustment" class="retry-adjustment-banner" data-testid="retry-adjustment-banner" role="status">
      <RotateCcw :size="15" />
      <div class="retry-adjustment-banner__content">
        <strong data-testid="retry-adjustment-title">{{ retryAdjustmentTitle }}</strong>
        <p v-if="retryAdjustment.reason">{{ retryAdjustment.reason }}</p>
        <p v-if="retryReasonSelected" data-testid="retry-adjustment-unified">已根据您选择的具体原因，调整对应任务参数，调整后将重新生成。重新生成的视频将保存为 V{{ retryVersion }} 版本。</p>
        <p v-for="change in retryAdjustment.changes" :key="change.field">{{ change.label }}：{{ change.before }} → {{ change.after }}</p>
        <p v-if="retryAdjustment.changes.length === 0 && retryAdjustment.check">参数保持当前值，已按原因补充提示词约束。</p>
        <p v-if="retryAdjustment.check" data-testid="retry-adjustment-check">{{ retryAdjustment.check }}</p>
      </div>
      <button v-if="!retryAdjustmentUndone && !retryAdjustmentManual" type="button" data-testid="undo-retry-adjustment" @click="undoRetryAdjustment">撤销调整</button>
    </div>
    <p v-if="retryVersion" class="retry-banner" data-testid="retry-banner" role="status"><RotateCcw :size="14" /><span>已带入上一版本配置，调整后将重新生成。重新生成的视频将保存为<strong>V{{ retryVersion }}</strong> 版本；原版本及其结果保持不变。</span></p>

    <div class="config-toolbar">
      <div class="config-toolbar__title"><strong>新建任务</strong><span>选择原视频与目标参考图，生成保持原视频动作和镜头的替换结果</span></div>
      <div ref="casesRoot" class="cases-entry">
        <button type="button" class="cases-button" data-testid="element-replace-cases" aria-haspopup="menu" :aria-expanded="casesOpen" @click="casesOpen = !casesOpen"><span>标杆案例</span><ChevronDown :size="14" :class="{ expanded: casesOpen }" /></button>
        <div v-if="casesOpen" class="cases-menu" role="menu" aria-label="标杆案例">
          <button v-for="item in caseChoices" :key="item.value" type="button" role="menuitem" @click="loadCase(item.value)"><strong>{{ item.label }}</strong><small>{{ item.use }}</small></button>
        </div>
      </div>
    </div>

    <section class="cfg-section">
      <h2 class="cfg-section-title">任务名称 <span class="cfg-required">*</span></h2>
      <div class="name-field">
        <input v-model="taskTitle" aria-label="任务名称" maxlength="50" placeholder="请输入任务名称" />
        <span>{{ taskTitle.length }}/50</span>
      </div>
      <p v-if="attemptedSubmit && !taskTitle.trim()" class="field-error">请输入任务名称</p>
    </section>

    <input ref="videoFile" class="hidden-file" type="file" accept=".mp4,.mov,video/mp4,video/quicktime" aria-label="上传原视频" data-testid="replacement-video-file" @change="uploadVideo" />
    <input ref="referenceFile" class="hidden-file" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,image/jpeg,image/png,image/webp,image/gif,image/bmp" aria-label="上传目标参考图" data-testid="replacement-reference-file" @change="uploadReference" />

    <section class="cfg-section">
      <div class="title-row">
        <h2 class="cfg-section-title">原视频 <span class="cfg-required">*</span></h2>
        <span class="inline-hint">本地上传支持 MP4、MOV，文件不超过 100 MiB</span>
      </div>
      <input v-model="videoLinkDraft" class="video-url" data-testid="video-url-input" aria-label="视频链接" placeholder="粘贴视频链接，当前仅支持1个视频" @keydown.enter.prevent="applyVideoLink" @blur="applyVideoLink" />
      <div class="video-sources" aria-label="原视频来源">
        <button type="button" data-testid="video-upload" :class="{ active: sourceMode === 'upload' }" @click="chooseVideoMode('upload')"><Upload :size="15" />本地上传</button>
        <button type="button" data-testid="video-materials" :class="{ active: sourceMode === 'material' }" @click="chooseVideoMode('material')"><Database :size="15" />素材库</button>
      </div>
      <template v-if="input.sourceVideo">
        <div class="video-preview">
          <video v-if="sourceUrl" :key="sourceUrl" :src="sourceUrl" :poster="input.sourceVideo.poster" controls playsinline preload="metadata" aria-label="原视频预览" @loadedmetadata="videoMetadata" @error="videoFailed = true" />
          <div v-else class="video-unavailable"><Film :size="36" :stroke-width="1" /><span>{{ sourceNeedsServerPreview ? '素材引用已记录，浏览器暂不支持直接预览' : '重新选择本地视频后预览' }}</span></div>
        </div>
        <p class="media-caption" :title="input.sourceVideo.name">{{ input.sourceVideo.name }}</p>
        <p v-if="videoFailed" class="media-notice" role="status">当前视频暂时无法播放，可更换视频或检查链接。</p>
        <p v-else-if="!sourceUrl && !sourceNeedsServerPreview" class="media-notice">本地视频预览仅在当前页面会话中保留。</p>
      </template>
      <div v-else class="video-empty">
        <Film :size="40" :stroke-width="1.1" />
        <h3>添加原视频</h3>
        <p>从素材库选择、上传视频或粘贴链接</p>
        <button type="button" class="demo-button" data-testid="use-demo-media" @click="useDemo">填充测试素材</button>
      </div>
    </section>

    <section class="cfg-section">
      <div class="title-row title-row--settings">
        <h2 class="cfg-section-title cfg-section-title--lg">替换设置</h2>
      </div>

      <div class="settings-row">
        <div class="settings-field">
          <span class="field-label">视频模型</span>
          <select v-model="input.settings.model" class="settings-select" aria-label="视频模型"><option v-for="model in replacementModels" :key="model" :value="model">{{ replacementModelLabels[model] }}</option></select>
        </div>
        <div class="settings-field">
          <span class="field-label">单人单镜头优化 <small class="field-subtext" data-testid="single-shot-subtext">上传视频是否为单人单镜头，不切换镜头</small></span>
          <div class="single-shot-control">
            <select :value="input.singleShotOptimization ? 'yes' : 'no'" class="settings-select" aria-label="单人单镜头优化" data-testid="single-shot-select" @change="input.singleShotOptimization = ($event.target as HTMLSelectElement).value === 'yes'">
              <option value="no">否</option>
              <option value="yes">是</option>
            </select>
            <span v-if="singleShotFrameLimit !== null" class="readonly-chip" data-testid="single-shot-frame-limit">单镜头帧上限 <strong>{{ singleShotFrameLimit }}</strong><small>只读</small></span>
            <span v-else-if="singleShotDurationMissing" class="field-error" role="status" data-testid="single-shot-duration-error">无法读取视频时长，请重新选择源视频</span>
          </div>
        </div>
      </div>

      <div class="strategy-block">
        <span class="field-label">推荐策略</span>
        <div ref="strategyRoot" class="strategy">
          <button type="button" class="strategy-trigger" data-testid="recommend-strategy" aria-haspopup="listbox" :aria-expanded="strategyOpen" @click="strategyOpen = !strategyOpen">
            <span>{{ currentStrategy.label }}</span>
            <ChevronDown :size="16" :class="{ expanded: strategyOpen }" />
          </button>
          <div v-if="strategyOpen" class="strategy-menu" role="listbox" aria-label="推荐策略">
            <button v-for="item in strategyChoices" :key="item.value" type="button" role="option" :aria-selected="input.strategy === item.value" :class="{ selected: input.strategy === item.value }" @click="selectStrategy(item.value)">
              <span class="strategy-menu__text">
                <strong>{{ item.label }}</strong>
                <small>适用：{{ item.use }}</small>
                <small v-if="item.limit">局限：{{ item.limit }}</small>
              </span>
              <Check v-if="input.strategy === item.value" :size="15" />
            </button>
          </div>
        </div>
        <p v-if="input.strategy === 'other'" class="field-hint" data-testid="custom-strategy-hint">自定义：请手动调整下方的作用范围、人物选择、结构保持</p>
      </div>

      <div class="param-grid">
        <ParamSelect label="作用范围" testid="scope-select" :model-value="input.scope ?? ''" :options="scopeChoices" @update:model-value="setScope" />
        <ParamSelect label="人物选择" testid="person-selection-select" :model-value="input.personSelection ?? ''" :options="personSelectionChoices" @update:model-value="setPersonSelection" />
        <ParamSelect label="结构保持" testid="structure-select" :model-value="input.structure ?? ''" :options="structureChoices" @update:model-value="setStructure" />
      </div>

      <div class="pills-row">
        <div class="pills" role="radiogroup" aria-label="替换类型">
          <button v-for="(type, typeIndex) in typeChoices" :key="type.value" type="button" role="radio" :aria-checked="input.replacementType === type.value" :data-type="type.value" :tabindex="input.replacementType === type.value ? 0 : -1" :class="{ active: input.replacementType === type.value }" @keydown="typeKeydown($event, typeIndex)" @click="input.replacementType = type.value">{{ type.label }}</button>
        </div>
        <button type="button" class="add-group" data-testid="add-group" @click="addGroup"><Plus :size="15" />添加替换组</button>
      </div>
      <p class="field-hint reference-limit-hint" data-testid="reference-limit-hint">模特/商品/场景合计最多上传 5 张参考图，单个替换组可上传多张，推荐上传元素对应的三视图。</p>
      <p v-if="showMultiPersonHint" class="field-hint" data-testid="multi-person-hint">人物替换有多个替换组时，每个重要人物分别上传参考图。</p>
      <p class="field-hint reference-total" data-testid="reference-total">已上传 {{ totalReferences }}/{{ MAX_REPLACEMENT_REFERENCES }} 张参考图</p>

      <div class="replace-box">
        <section v-for="(group, index) in input.groups" :key="group.id" class="group" data-testid="replacement-group">
          <header class="group-head">
            <strong data-testid="group-title">替换 {{ index + 1 }}</strong>
            <button type="button" class="group-remove" data-testid="remove-group" :aria-label="`删除替换 ${index + 1}`" :disabled="input.groups.length === 1" @click="removeGroup(group.id)"><Trash2 :size="15" /></button>
          </header>
          <div class="group-labels">
            <span class="field-label field-label--required">原元素说明 <span class="cfg-required">*</span></span>
            <div class="ref-label">
              <span class="field-label field-label--required">目标参考图 <span class="cfg-required">*</span></span>
              <button type="button" class="help-icon" :title="referenceHelp" :aria-label="referenceHelp"><CircleHelp :size="13" /></button>
              <div class="reference-actions">
                <button type="button" data-testid="add-reference" :aria-label="`替换 ${index + 1} 选择素材库`" :disabled="!canAddReference(group)" @click="dialog = { kind: 'image', mode: 'material', groupId: group.id }">素材库</button>
                <button type="button" data-testid="add-reference" :aria-label="`替换 ${index + 1} 上传参考图`" :disabled="imageReading || !canAddReference(group)" @click="chooseReferenceUpload(group.id)">本地上传</button>
              </div>
            </div>
          </div>
          <div class="group-body">
            <label class="desc-field">
              <textarea v-model="group.description" rows="3" maxlength="100" :aria-label="`替换 ${index + 1} 原元素说明`" :placeholder="descriptionPlaceholder" />
            </label>
            <div class="ref-field">
              <div class="image-row">
                <div v-if="getReplacementGroupReferences(group).length" class="image-strip">
                  <article v-for="(reference, referenceIndex) in getReplacementGroupReferences(group)" :key="reference.id" class="thumb-box">
                    <img v-if="getReplacementMediaUrl(reference) && !referenceFailures.has(reference.id)" :src="getReplacementMediaUrl(reference)" :alt="reference.name" data-testid="reference-preview" @error="referenceFailures.add(reference.id)" @load="referenceFailures.delete(reference.id)" />
                    <ImageOff v-else-if="getReplacementMediaUrl(reference)" :size="22" :stroke-width="1.2" aria-label="参考图加载失败" />
                    <span v-else class="thumb-link"><span>素材引用</span><small>暂不支持预览</small></span>
                    <div class="thumb-actions">
                      <button type="button" :aria-label="`预览替换 ${index + 1} 参考图 ${referenceIndex + 1}`" :disabled="referenceFailures.has(reference.id) || !getReplacementMediaUrl(reference)" @click="previewReference(reference)">预览</button>
                      <button type="button" :aria-label="`删除参考图 ${referenceIndex + 1}`" @click="removeReference(group, reference.id)">删除</button>
                    </div>
                  </article>
                </div>
                <button v-if="canAddReference(group)" type="button" class="thumb-add" @click="dialog = { kind: 'image', mode: 'material', groupId: group.id }"><Plus :size="18" :stroke-width="1.4" /><span>添加</span></button>
              </div>
            </div>
          </div>
          <p v-if="groupError(group)" class="field-error" role="status">{{ groupError(group) }}</p>
        </section>
      </div>
    </section>

    <section class="cfg-section">
      <h2 class="cfg-section-title">补充要求</h2>
      <div class="instruction-row">
        <label class="instruction-field"><select v-model="personInstruction" aria-label="人物推荐指令"><option value="">请选择人物推荐指令</option><option v-for="preset in personInstructionPresets" :key="preset" :value="preset">{{ preset }}</option></select></label>
        <label class="instruction-field"><select v-model="sceneInstruction" aria-label="画面推荐指令"><option value="">请选择画面推荐指令</option><option v-for="preset in sceneInstructionPresets" :key="preset" :value="preset">{{ preset }}</option></select></label>
      </div>
      <div class="prompt-field">
        <textarea v-model="input.preservePrompt" maxlength="500" aria-label="补充要求" placeholder="请输入补充要求" />
        <span class="prompt-count">{{ input.preservePrompt.length }}/500</span>
      </div>
      <div class="final-prompt-readonly" data-testid="final-prompt-readonly">
        <span class="final-prompt-readonly__label">完整提示词（只读）</span>
        <p>{{ composedPrompt }}</p>
      </div>
    </section>

    <section class="cfg-section advanced-section">
      <div class="advanced-head">
        <h2 class="cfg-section-title">高级设置</h2>
        <button type="button" class="advanced-trigger" data-testid="advanced-settings" aria-controls="replacement-advanced-fields" :aria-expanded="advanced" @click="advanced = !advanced"><span>{{ advanced ? '收起' : '展开' }}</span><ChevronDown :size="16" :class="{ expanded: advanced }" /></button>
      </div>
      <div v-if="advanced" id="replacement-advanced-fields" class="advanced-fields">
        <label class="advanced-param"><span>输出分辨率</span><select v-model="input.settings.resolution" aria-label="输出分辨率"><option v-for="resolution in resolutionChoices" :key="resolution" :value="resolution">{{ resolution.toUpperCase() }}</option></select></label>
        <label class="advanced-param"><span>画面比例</span><select v-model="input.settings.ratio" aria-label="画面比例" :disabled="input.settings.model === 'seedance-2.5'"><option v-for="ratio in ratioChoices" :key="ratio.value" :value="ratio.value">{{ ratio.label }}</option></select></label>
        <label class="advanced-param"><span>同步音频</span><select :value="input.settings.generateAudio ? 'true' : 'false'" aria-label="生成同步音频" @change="input.settings.generateAudio = ($event.target as HTMLSelectElement).value === 'true'"><option value="true">生成</option><option value="false">不生成</option></select></label>
      </div>
    </section>

    <div class="submit-bar">
      <ul v-if="errors.length" class="validation-errors" role="alert"><li v-for="(error, index) in errors" :key="index">{{ error }}</li></ul>
      <p v-if="input.groups.some(group => getReplacementGroupReferences(group).some(reference => referenceFailures.has(reference.id)))" class="form-notice" role="status">参考图暂时无法加载，请检查链接或重新选择</p>
      <p v-if="notice" class="form-notice" role="status">{{ notice }}</p>
      <button type="submit" class="submit-button" data-testid="generate-replacement" :disabled="submitting">{{ submitting ? submissionStage || '正在提交' : queued ? '保存修改' : retryVersion ? '生成新版本' : '开始替换' }}</button>
    </div>
    <ReplacementMediaDialog v-if="dialog" :key="`${dialog.kind}-${dialog.mode}-${dialog.groupId ?? ''}`" :kind="dialog.kind" :mode="dialog.mode" :type="input.replacementType" :initial-media="currentDialogMedia" @select="selectMedia" @close="dialog = null" />
    <div v-if="imagePreview" ref="imagePreviewDialog" class="reference-preview-mask" role="dialog" aria-modal="true" aria-label="参考图预览" tabindex="-1" @click.self="closeImagePreview"><img :src="getReplacementMediaUrl(imagePreview)" :alt="imagePreview.name" /><button type="button" aria-label="关闭参考图预览" @click="closeImagePreview"><X :size="22" /></button></div>
  </form>
</template>

<style scoped>
.replacement-config{display:flex;flex-direction:column;gap:24px;width:100%;max-width:864px;margin:0 auto;padding:16px 32px 0;box-sizing:border-box;color:#111;font-size:14px;line-height:22px}
.replacement-config.element-config-content{padding:16px 32px 0}
.hidden-file{display:none}
.config-toolbar{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-top:2px}
.config-toolbar__title{display:flex;flex-direction:column;gap:4px;min-width:0}
.config-toolbar__title strong{font-size:16px;font-weight:500;line-height:24px}
.config-toolbar__title span{color:#999;font-size:12px;line-height:20px}
.cases-entry{position:relative;flex-shrink:0}
.cases-button{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#333;font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.cases-button:hover{background:#f7f7f9}
.cases-button svg{transition:transform .16s ease}
.cases-button svg.expanded{transform:rotate(180deg)}
.cases-menu{position:absolute;top:38px;right:0;z-index:20;display:flex;flex-direction:column;width:320px;padding:4px;border:1px solid #eaeaea;border-radius:10px;background:#fff;box-shadow:0 8px 24px #0000001a}
.cases-menu button{display:flex;flex-direction:column;gap:2px;padding:8px 10px;border:0;border-radius:6px;background:transparent;text-align:left;cursor:pointer}
.cases-menu button:hover{background:#f7f7f9}
.cases-menu strong{color:#111;font-size:13px;font-weight:500;line-height:20px}
.cases-menu small{color:#999;font-size:11px;line-height:17px}
.cfg-section{display:flex;flex-direction:column;gap:8px}
.cfg-section-title{margin:0;color:#111;font-size:14px;font-weight:400;line-height:22px}
.cfg-section-title--lg{font-size:16px;font-weight:500;line-height:24px}
.cfg-required{color:#ff3c3c}
.title-row{display:flex;align-items:center;gap:8px;min-height:22px}
.title-row--settings{gap:6px}
.inline-hint{color:#999;font-size:12px;line-height:18px}
.help-icon{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex-shrink:0;padding:0;border:0;border-radius:50%;background:transparent;color:#bebebe;cursor:help}
.help-icon:hover{color:#888}
.ref-total{margin-left:auto;color:#999;font-size:12px;line-height:18px;white-space:nowrap}
.name-field{position:relative}
.name-field input{width:100%;height:32px;padding:5px 48px 5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;outline:none;box-sizing:border-box}
.name-field input:focus,.video-url:focus,.instruction-field select:focus,.advanced-param select:focus{border-color:#111}
.name-field>span{position:absolute;top:50%;right:12px;transform:translateY(-50%);color:#bebebe;font-size:12px;line-height:20px}
.video-url{width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;outline:none;box-sizing:border-box}
.video-url::placeholder{color:#bebebe}
.video-sources{display:flex;align-items:center;gap:12px}
.video-sources button{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 16px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;cursor:pointer;white-space:nowrap}
.video-sources button:first-child{background:#fbfbfb}
.video-sources button:hover{border-color:#c9ccd1;background:#f7f7f9}
.video-sources button.active{border-color:#111;background:#f7f7f9;font-weight:500}
.video-preview{width:min(100%,260px);aspect-ratio:3/4;margin-inline:auto;overflow:hidden;border-radius:6px;background:#111}
.video-preview video{display:block;width:100%;height:100%;object-fit:contain;background:#111}
.video-unavailable{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;height:100%;color:#888;font-size:12px}
.media-caption{margin:0;overflow:hidden;color:#999;font-size:12px;line-height:18px;text-overflow:ellipsis;white-space:nowrap}
.media-notice{margin:0;color:#999;font-size:12px;line-height:18px}
.video-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:200px;padding:32px 16px;border:1px dashed #dfe2e6;border-radius:8px;background:#fafafa;color:#999;text-align:center;box-sizing:border-box}
.video-empty h3{margin:0;color:#555;font-size:14px;font-weight:500;line-height:22px}
.video-empty p{margin:0;font-size:12px;line-height:18px}
.demo-button{height:30px;margin-top:2px;padding:0 12px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#555;font:inherit;font-size:12px;cursor:pointer}
.demo-button:hover{border-color:#999;color:#111}
.strategy-block{display:flex;flex-direction:column;gap:8px;margin-top:4px;margin-bottom:12px}
.settings-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.settings-field{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.field-subtext{margin-left:6px;color:#999;font-size:12px;font-weight:400}
.single-shot-control{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.single-shot-control .settings-select{width:min(200px,100%)}
.readonly-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid #e6e8eb;border-radius:14px;background:#f7f7f9;color:#555;font-size:12px;line-height:18px}
.readonly-chip strong{color:#111;font-size:13px}
.readonly-chip small{color:#999;font-size:11px}
.reference-total{color:#666}
.settings-select{width:min(392px,100%);height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;outline:none;box-sizing:border-box}
.settings-select:focus{border-color:#111}
.param-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-bottom:4px}
.final-prompt-readonly{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid #eaeaea;border-radius:8px;background:#fafafa}
.final-prompt-readonly__label{color:#999;font-size:12px;line-height:18px}
.final-prompt-readonly p{margin:0;color:#333;font-size:13px;line-height:21px;white-space:pre-wrap;word-break:break-word}
.field-label{color:#111;font-size:14px;line-height:22px}
.field-label--required{font-weight:400}
.strategy{position:relative;width:min(392px,100%)}
.strategy-trigger{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;cursor:pointer;box-sizing:border-box}
.strategy-trigger:hover{border-color:#c9ccd1}
.strategy-trigger svg{flex-shrink:0;color:#999;transition:transform .16s ease}
.strategy-trigger svg.expanded{transform:rotate(180deg)}
.strategy-menu{position:absolute;top:38px;left:0;right:0;z-index:20;display:flex;flex-direction:column;gap:2px;padding:4px;border:1px solid #eaeaea;border-radius:10px;background:#fff;box-shadow:0 8px 24px #0000001a}
.strategy-menu button{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:#111;text-align:left;cursor:pointer}
.strategy-menu button:hover{background:#f7f7f9}
.strategy-menu button.selected{background:#f7f7f9}
.strategy-menu__text{display:flex;flex-direction:column;gap:2px;min-width:0}
.strategy-menu__text strong{font-size:13px;font-weight:500;line-height:20px}
.strategy-menu__text small{color:#999;font-size:11px;line-height:17px}
.strategy-menu svg{flex-shrink:0;color:#111}
.pills-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.pills{display:flex;flex-wrap:wrap;gap:8px}
.pills button{height:28px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#999;font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.pills button:hover{color:#111}
.pills button.active{background:#f7f7f9;color:#111;font-weight:500}
.add-group{display:inline-flex;align-items:center;gap:4px;height:32px;margin-left:auto;padding:0 16px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.add-group:hover{border-color:#c9ccd1;background:#f7f7f9}
.replace-box{display:flex;flex-direction:column;gap:12px;min-height:160px;margin-top:4px}
.group{display:flex;flex-direction:column;gap:0;min-height:178px;padding:11px 12px 18px 16px;border:1px solid #eaeaea;border-radius:12px;background:#fff;box-sizing:border-box}
.group-head{display:flex;align-items:center;justify-content:space-between;gap:8px;height:32px;margin-right:4px}
.group-head strong{font-size:14px;font-weight:500;line-height:22px}
.group-remove{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:transparent;color:#999;cursor:pointer}
.group-remove:hover:not(:disabled){background:#f7f7f9;color:#d65b5b}
.group-remove:disabled{opacity:.35;cursor:not-allowed}
.group-labels{display:flex;align-items:center;margin-top:3px;min-height:22px}
.group-labels>.field-label{width:376px;flex-shrink:0;max-width:100%}
.ref-label{display:flex;align-items:center;gap:4px;flex:1;min-width:0;margin-left:16px}
.group-body{display:flex;align-items:flex-start;min-width:0;margin-top:8px}
.group>.field-error{margin-top:8px}
.desc-field{position:relative;display:block;width:376px;max-width:100%;height:80px;flex-shrink:0;border:1px solid #dfe2e6;border-radius:8px;background:#fff;overflow:hidden;box-sizing:border-box}
.desc-field:focus-within{border-color:#111}
.desc-field textarea{width:100%;height:100%;padding:5px 12px 0;border:0;background:transparent;color:#111;font:inherit;font-size:13px;line-height:21px;resize:none;outline:none;box-sizing:border-box}
.desc-field textarea::placeholder{color:#bebebe}
.ref-field{display:flex;flex:1;min-width:0;flex-direction:column;gap:8px;margin-left:16px}
.reference-actions{display:flex;align-items:center;gap:8px;height:24px;margin-left:auto}
.reference-actions button{height:24px;padding:2px 10px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#333;font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}
.reference-actions button:hover:not(:disabled){border-color:#999;color:#111}
.reference-actions button:disabled{opacity:.4;cursor:not-allowed}
.image-row{display:flex;align-items:flex-start;gap:8px;min-width:0}
.image-strip{display:flex;gap:8px;height:80px;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
.image-strip::-webkit-scrollbar{display:none}
.thumb-box{position:relative;width:80px;height:80px;flex-shrink:0;overflow:hidden;border:1px solid #eaeaea;border-radius:8px;background:#f7f7f9}
.thumb-box img{display:block;width:100%;height:100%;object-fit:cover}
.thumb-box>svg{position:absolute;inset:0;margin:auto;color:#a7acb5}
.thumb-link{display:flex;width:100%;height:100%;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#999;font-size:11px;line-height:15px}
.thumb-link small{font-size:10px;color:#b4b7bd}
.thumb-actions{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;background:#1119;opacity:0;transition:opacity .15s ease}
.thumb-box:hover .thumb-actions,.thumb-box:focus-within .thumb-actions{opacity:1}
.thumb-actions button{height:22px;padding:0 7px;border:1px solid #ffffff80;border-radius:6px;background:#ffffff26;color:#fff;font:inherit;font-size:11px;line-height:18px;cursor:pointer}
.thumb-actions button:hover:not(:disabled){background:#ffffff3d}
.thumb-actions button:disabled{opacity:.4;cursor:not-allowed}
.thumb-add{display:flex;width:80px;height:80px;flex-shrink:0;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:1px dashed #d5d8dd;border-radius:8px;background:#fafafa;color:#999;font:inherit;font-size:11px;line-height:16px;cursor:pointer}
.thumb-add:hover{border-color:#999;color:#111}
.field-hint{margin:0;color:#999;font-size:12px;line-height:18px}
.field-error{margin:0;color:#e05454;font-size:12px;line-height:18px}
.instruction-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.instruction-field{display:flex;flex-direction:column;min-width:0}
.instruction-field select{width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;outline:none;box-sizing:border-box}
.prompt-field{position:relative}
.prompt-field textarea{width:100%;height:154px;min-height:154px;padding:12px 16px 26px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:13px;line-height:22px;resize:none;outline:none;box-sizing:border-box}
.prompt-field textarea:focus{border-color:#111}
.prompt-field textarea::placeholder{color:#bebebe}
.prompt-count{position:absolute;right:12px;bottom:8px;color:#bebebe;font-size:11px;line-height:16px;pointer-events:none}
.advanced-section{gap:8px}
.advanced-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.advanced-trigger{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0;border:0;background:transparent;color:#666;font:inherit;font-size:13px;line-height:20px;cursor:pointer}
.advanced-trigger:hover{color:#111}
.advanced-trigger svg{transition:transform .16s ease}
.advanced-trigger svg.expanded{transform:rotate(180deg)}
.advanced-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:16px;row-gap:20px;padding-top:8px}
.advanced-param{display:flex;flex-direction:column;gap:8px;min-width:0}
.advanced-param>span{color:#111;font-size:13px;line-height:20px}
.advanced-param select{width:100%;height:32px;padding:4px 10px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:13px;outline:none;box-sizing:border-box}
.advanced-param select:disabled{background:#f7f7f9;color:#999;cursor:not-allowed}
.submit-bar{position:sticky;bottom:0;z-index:2;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;margin-top:-24px;padding:16px 0 0;background:#fff}
.validation-errors{width:100%;margin:0;padding:10px 14px 10px 30px;border:1px solid #f3d6d6;border-radius:8px;background:#fff8f8;color:#c54c4c;box-sizing:border-box;font-size:12px;line-height:21px}
.form-notice{margin:0;color:#bf7944;font-size:12px;line-height:20px}
.submit-button{width:100%;height:36px;padding:0 16px;border:1px solid #111;border-radius:8px;background:#111;color:#fff;font:inherit;font-size:14px;font-weight:500;line-height:22px;cursor:pointer}
.submit-button:hover:not(:disabled){background:#292929}
.submit-button:disabled{opacity:.55;cursor:wait}
.retry-banner{display:flex;align-items:flex-start;gap:7px;padding:9px 12px;border:1px solid #f3e2b5;border-radius:8px;background:#fff8e6;color:#8a5a00;font-size:12px;line-height:19px}
.retry-banner>svg{flex-shrink:0;margin-top:2px}
.retry-banner strong{font-weight:600}
.retry-adjustment-banner{display:flex;align-items:flex-start;gap:10px;padding:11px 12px;border:1px solid #f3e2b5;border-radius:8px;background:#fff8e6;color:#8a5a00;font-size:12px;line-height:19px}
.retry-adjustment-banner>svg{flex-shrink:0;margin-top:2px}
.retry-adjustment-banner__content{display:flex;flex:1;min-width:0;flex-direction:column;gap:3px}
.retry-adjustment-banner__content strong{font-weight:600}
.retry-adjustment-banner__content p{margin:0}
.retry-adjustment-banner>button{flex-shrink:0;padding:4px 9px;border:1px solid #e4c77d;border-radius:6px;background:#fff;color:#8a5a00;cursor:pointer;font-size:12px;line-height:18px}
.retry-adjustment-banner>button:hover{background:#fffdf6}
.reference-preview-mask{position:fixed;inset:0;z-index:1700;display:flex;align-items:center;justify-content:center;padding:30px;background:#111c;box-sizing:border-box;outline:none}
.reference-preview-mask>img{max-width:90%;max-height:90%;object-fit:contain;border-radius:6px}
.reference-preview-mask>button{position:absolute;right:24px;top:20px;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:7px;background:#1119;color:#fff;cursor:pointer}
@media(max-width:760px){
  .replacement-config.element-config-content{padding:16px 16px 0}
  .config-toolbar__title span{display:none}
  .group-labels{flex-direction:column;align-items:flex-start;gap:6px}
  .group-labels>.field-label{width:100%}
  .ref-label{width:100%;margin-left:0}
  .group-body{flex-direction:column;gap:10px}
  .desc-field{width:100%}
  .ref-field{width:100%;margin-left:0}
  .instruction-row{grid-template-columns:1fr}
  .advanced-fields{grid-template-columns:1fr}
  .param-grid{grid-template-columns:1fr}
  .settings-row{grid-template-columns:1fr}
  .add-group{margin-left:0}
  .cases-menu{width:280px}
}
@media(max-width:520px){
  .video-sources button{padding:0 12px}
  .title-row{flex-wrap:wrap}
  .ref-total{margin-left:0}
  .retry-adjustment-banner{flex-wrap:wrap}
  .retry-adjustment-banner>button{margin-left:25px}
  .reference-actions{flex-wrap:wrap;height:auto;margin-left:0}
}
</style>
