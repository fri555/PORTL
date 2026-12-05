<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Check, ChevronDown, CircleHelp, Database, Film, ImageOff, Images, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-vue-next'
import { createElementReplacementInput, createReplacementGroup, getDemoElementReplacementInput, getReplacementGroupReferences, getReplacementMediaUrl, isReplacementRemoteReference, MAX_REPLACEMENT_REFERENCES, MAX_REPLACEMENT_REFERENCES_PER_GROUP, replacementModels, replacementModelLabels, replacementResolutions, validateElementReplacement } from '@/composables/useElementReplacement'
import { listVideoTasks } from '@/composables/useVideoPrototype'
import { registerLocalVideo, releaseLocalVideo } from '@/components/video-generation/storyboard/local-preview'
import type { ElementReplacementInput, ReplacementGroup, ReplacementMedia, ReplacementSettings, ReplacementType } from '@/types/element-replacement'
import { planElementReplacementReasonRetry, planElementReplacementRetry, type ElementReplacementRetryPlan } from '@/utils/elementReplacementRetry'
import { buildReplacementTemplate, composeElementReplacementPrompt, isTemplatePlaceholder, parseReplacementTemplate, renumberGroupPrompts, segmentReplacementTemplate, templateHints } from '@/utils/elementReplacementTemplate'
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
const personSupplementPresets = ['保持人物面部特征一致', '保持人物发型与妆容', '保持人物服装与配饰细节']
const sceneSupplementPresets = ['保持原视频镜头运动', '保持光影与色调一致', '保持背景元素不变']
const advanced = ref(false)
const attemptedSubmit = ref(false)
const strategyOpen = ref(false)
const casesOpen = ref(false)
const strategyRoot = ref<HTMLElement | null>(null)
const strategyMenuStyle = ref<Record<string, string>>({})
const videoFile = ref<HTMLInputElement | null>(null)
const referenceFile = ref<HTMLInputElement | null>(null)
const uploadGroupId = ref('')
const dialog = ref<{ kind: 'video' | 'image'; mode: 'url' | 'material'; groupId?: string } | null>(null)
const editingGroupId = ref('')
const mediaManagerOpen = ref(false)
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
const supplementPresets = computed(() => input.replacementType === 'person' ? personSupplementPresets : sceneSupplementPresets)
const templateHint = computed(() => templateHints[input.replacementType] ?? '')
const composedPrompt = computed(() => composeElementReplacementPrompt(input.groups))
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

function groupImageLabels(): string[] {
  let cursor = 1
  return input.groups.map((group) => {
    const count = getReplacementGroupReferences(group).length
    const label = count ? Array.from({ length: count }, (_, offset) => `@图片${cursor + offset}`).join('、') : `@图片${cursor}`
    cursor += count
    return label
  })
}
function syncPromptImages() {
  renumberGroupPrompts(input.groups, input.groups.map((group) => getReplacementGroupReferences(group).length))
}
function promptSegments(group: ReplacementGroup) {
  return segmentReplacementTemplate(input.replacementType, group.prompt)
}
function imageChip(groupIndex: number, token: number | undefined): { url: string; name: string } | null {
  const group = input.groups[groupIndex]
  if (!group || token === undefined) return null
  const start = Number((groupImageLabels()[groupIndex] ?? '').match(/\d+/)?.[0] ?? 1)
  const reference = getReplacementGroupReferences(group)[token - start]
  if (!reference || referenceFailures.value.has(reference.id)) return null
  const url = getReplacementMediaUrl(reference)
  return url ? { url, name: reference.name } : null
}
const mediaManagerItems = computed(() => {
  const labels = groupImageLabels()
  return input.groups.flatMap((group, groupIndex) => {
    const start = Number((labels[groupIndex] ?? '').match(/\d+/)?.[0] ?? 1)
    return getReplacementGroupReferences(group).map((reference, referenceIndex) => ({ group, groupIndex, reference, token: start + referenceIndex }))
  })
})
function syncGroupFromPrompt(group: ReplacementGroup) {
  const parsed = parseReplacementTemplate(input.replacementType, group.prompt)
  group.description = parsed.source && !isTemplatePlaceholder(input.replacementType, 'source', parsed.source) ? parsed.source : ''
  if (input.replacementType === 'person') group.targetDescription = ''
  else group.targetDescription = parsed.target && !isTemplatePlaceholder(input.replacementType, 'target', parsed.target) ? parsed.target : ''
}
function onPromptInput(group: ReplacementGroup, event: Event) {
  group.prompt = (event.target as HTMLTextAreaElement).value
  syncGroupFromPrompt(group)
}
function onSupplementInput(group: ReplacementGroup, event: Event) {
  group.supplement = (event.target as HTMLTextAreaElement).value
}
function appendGroupSupplement(group: ReplacementGroup, preset: string) {
  const parts = group.supplement.split(/[；;]/).map((part) => part.trim()).filter(Boolean)
  if (parts.includes(preset)) return
  const next = [...parts, preset].join('；')
  if (next.length > 500) { notice.value = '单组补充要求不能超过 500 字，请先精简内容'; return }
  group.supplement = next
}
function rebuildPromptsForType() {
  const labels = groupImageLabels()
  input.groups.forEach((group, index) => {
    group.prompt = buildReplacementTemplate(input.replacementType, group.description, group.targetDescription ?? '', labels[index] || '@图片1')
  })
  syncPromptImages()
}

function uploadError(file: File, kind: keyof typeof uploadRules): string {
  const rule = uploadRules[kind]
  const extension = file.name.toLowerCase().match(/\.([^.]+)$/)?.[1] ?? ''
  const expectedMime = (rule.mime as Record<string, readonly string[]>)[extension]
  if (!rule.extensions.includes(extension as never) || !expectedMime?.includes(file.type.toLowerCase())) return kind === 'video' ? '仅支持 MP4、MOV 视频，且扩展名与实际类型一致' : '仅支持 JPG、JPEG、PNG、WEBP、GIF、BMP 图片，且扩展名与实际类型一致'
  if (file.size > rule.maximum) return kind === 'video' ? '本地上传视频不能超过 100 MiB' : '本地上传图片不能超过 10 MiB'
  return ''
}
const strategyPresets: Partial<Record<ElementReplacementInput['strategy'] & string, { scope: 'scene' | 'persons'; personSelection: 'all' | 'reference'; structure: 'surface' | 'spatial' | 'motion' }>> = {
  scene_all_surface: { scope: 'scene', personSelection: 'all', structure: 'surface' },
  scene_all_spatial: { scope: 'scene', personSelection: 'all', structure: 'spatial' },
  scene_all_motion: { scope: 'scene', personSelection: 'all', structure: 'motion' },
}
function closeStrategyMenu() { strategyOpen.value = false }
function toggleStrategy() {
  if (strategyOpen.value) {
    strategyOpen.value = false
    return
  }
  const trigger = strategyRoot.value?.querySelector<HTMLElement>('.strategy-trigger')
  if (!trigger) {
    strategyOpen.value = true
    return
  }
  const rect = trigger.getBoundingClientRect()
  const viewportWidth = window.innerWidth || 1440
  const viewportHeight = window.innerHeight || 900
  const width = Math.min(Math.max(rect.width, 320), viewportWidth - 16)
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - width - 8))
  const top = rect.bottom + 6
  const maxHeight = Math.max(160, Math.min(320, viewportHeight - top - 12))
  strategyMenuStyle.value = { left: `${left}px`, top: `${top}px`, width: `${width}px`, maxHeight: `${maxHeight}px` }
  strategyOpen.value = true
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

watch(() => input.replacementType, () => rebuildPromptsForType())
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
  input.groups.push(createReplacementGroup(input.replacementType))
  syncPromptImages()
}
function canAddReference(group: ReplacementGroup) {
  return getReplacementGroupReferences(group).length < MAX_REPLACEMENT_REFERENCES_PER_GROUP && totalReferences.value < MAX_REPLACEMENT_REFERENCES
}
function setGroupReferences(group: ReplacementGroup, references: ReplacementMedia[]) {
  group.references = references
  group.reference = references[0] ?? null
  syncPromptImages()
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
function removeGroup(id: string) {
  if (input.groups.length <= 1) return
  input.groups = input.groups.filter((group) => group.id !== id)
  syncPromptImages()
}
function useDemo() {
  Object.assign(input, createElementReplacementInput(getDemoElementReplacementInput()))
  sourceMode.value = 'material'
  videoLinkDraft.value = input.sourceVideo && /^https?:\/\//i.test(input.sourceVideo.url) ? input.sourceVideo.url : ''
  videoFailed.value = false
  notice.value = ''
  syncPromptImages()
  releaseUnusedVideos(input.sourceVideo?.url)
}
function submit() {
  if (props.submitting) return
  attemptedSubmit.value = true
  if (videoLinkDraft.value.trim() && videoLinkDraft.value.trim() !== input.sourceVideo?.url) {
    applyVideoLink()
    if (notice.value === '请输入有效的 HTTP 或 HTTPS 视频链接') return
  }
  input.groups.forEach(syncGroupFromPrompt)
  const sourceDuration = input.sourceVideo?.duration
  input.settings.duration = input.settings.model === 'seedance-2.5' ? -1 : typeof sourceDuration === 'number' && Number.isFinite(sourceDuration) && sourceDuration > 0 ? Math.max(1, Math.round(sourceDuration)) : null
  input.settings.singleShotFrameLimit = singleShotFrameLimit.value
  input.audioUrls = []
  errors.value = validateElementReplacement(input)
  input.groups.forEach((group, index) => {
    if (group.supplement.length > 500) errors.value.push(`第${index + 1}组补充要求不能超过500个字符`)
    if (input.replacementType !== 'person' && !(group.targetDescription ?? '').trim()) errors.value.push(`请填写第${index + 1}组目标元素描述`)
  })
  if (!taskTitle.value.trim()) errors.value.unshift('请输入任务名称')
  else if (taskTitle.value.trim().length > 50) errors.value.unshift('任务名称不能超过50个字符')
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
}
onMounted(() => {
  syncPromptImages()
  window.addEventListener('keydown', keydown)
  window.addEventListener('resize', closeStrategyMenu)
  window.addEventListener('scroll', closeStrategyMenu, true)
  document.addEventListener('pointerdown', documentPointer)
})
onBeforeUnmount(() => {
  disposed = true
  readers.forEach((reader) => reader.abort())
  releaseUnusedVideos()
  window.removeEventListener('keydown', keydown)
  window.removeEventListener('resize', closeStrategyMenu)
  window.removeEventListener('scroll', closeStrategyMenu, true)
  document.removeEventListener('pointerdown', documentPointer)
})
</script>

<template>
  <form data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:460:3:form"  class="replacement-config" novalidate @submit.prevent="submit">
    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:461:5:div"  v-if="retryAdjustment" class="retry-adjustment-banner" data-testid="retry-adjustment-banner" role="status">
      <RotateCcw data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:462:7:RotateCcw"  :size="15" />
      <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:463:7:div"  class="retry-adjustment-banner__content">
        <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:464:9:strong"  data-testid="retry-adjustment-title">{{ retryAdjustmentTitle }}</strong>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:465:9:p"  v-if="retryAdjustment.reason">{{ retryAdjustment.reason }}</p>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:466:9:p"  v-if="retryReasonSelected" data-testid="retry-adjustment-unified">已根据您选择的具体原因，调整对应任务参数，调整后将重新生成。重新生成的视频将保存为 V{{ retryVersion }} 版本。</p>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:467:9:p"  v-for="change in retryAdjustment.changes" :key="change.field">{{ change.label }}：{{ change.before }} → {{ change.after }}</p>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:468:9:p"  v-if="retryAdjustment.changes.length === 0 && retryAdjustment.check">参数保持当前值，已按原因补充提示词约束。</p>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:469:9:p"  v-if="retryAdjustment.check" data-testid="retry-adjustment-check">{{ retryAdjustment.check }}</p>
      </div>
      <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:471:7:button"  v-if="!retryAdjustmentUndone && !retryAdjustmentManual" type="button" data-testid="undo-retry-adjustment" @click="undoRetryAdjustment">撤销调整</button>
    </div>
    <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:473:5:p"  v-if="retryVersion" class="retry-banner" data-testid="retry-banner" role="status"><RotateCcw data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:473:90:RotateCcw"  :size="14" /><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:473:114:span">已带入上一版本配置，调整后将重新生成。重新生成的视频将保存为<strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:473:150:strong">V{{ retryVersion }}</strong> 版本；原版本及其结果保持不变。</span></p>

    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:475:5:div"  class="config-toolbar">
      <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:476:7:div"  class="config-toolbar__title"><strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:476:42:strong">新建任务</strong><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:476:63:span">选择原视频与目标参考图，生成保持原视频动作和镜头的替换结果</span></div>
      <div class="config-toolbar__side">
        <div class="toolbar-name-row">
          <div class="name-field name-field--inline">
            <input v-model="taskTitle" aria-label="任务名称" maxlength="50" placeholder="请输入任务名称" />
            <span>{{ taskTitle.length }}/50</span>
          </div>
          <button type="button" class="cases-button" data-testid="element-replace-cases" aria-haspopup="dialog" :aria-expanded="casesOpen" @click="casesOpen = true">标杆案例</button>
        </div>
        <p v-if="attemptedSubmit && !taskTitle.trim()" class="field-error name-error">请输入任务名称</p>
      </div>
    </div>

    <input data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:489:5:input"  ref="videoFile" class="hidden-file" type="file" accept=".mp4,.mov,video/mp4,video/quicktime" aria-label="上传原视频" data-testid="replacement-video-file" @change="uploadVideo" />
    <input data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:490:5:input"  ref="referenceFile" class="hidden-file" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,image/jpeg,image/png,image/webp,image/gif,image/bmp" aria-label="上传目标参考图" data-testid="replacement-reference-file" @change="uploadReference" />

    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:492:5:div"  class="config-columns">
      <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:493:7:div"  class="config-col config-col--left">
        <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:494:9:section"  class="cfg-section">
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:495:11:div"  class="title-row">
            <h2 data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:496:13:h2"  class="cfg-section-title">原视频 <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:496:47:span"  class="cfg-required">*</span></h2>
            <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:497:13:span"  class="inline-hint">本地上传支持 MP4、MOV，文件不超过 100 MiB</span>
          </div>
          <div class="video-source-row">
            <input v-model="videoLinkDraft" class="video-url" data-testid="video-url-input" aria-label="视频链接" placeholder="粘贴视频链接，当前仅支持1个视频" @keydown.enter.prevent="applyVideoLink" @blur="applyVideoLink" />
            <div class="video-sources" aria-label="原视频来源">
              <button type="button" data-testid="video-upload" :class="{ active: sourceMode === 'upload' }" @click="chooseVideoMode('upload')"><Upload :size="15" />本地上传</button>
              <button type="button" data-testid="video-materials" :class="{ active: sourceMode === 'material' }" @click="chooseVideoMode('material')"><Database :size="15" />素材库</button>
            </div>
          </div>
          <template v-if="input.sourceVideo">
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:505:13:div"  class="video-preview">
              <video data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:506:15:video"  v-if="sourceUrl" :key="sourceUrl" :src="sourceUrl" :poster="input.sourceVideo.poster" controls playsinline preload="metadata" aria-label="原视频预览" @loadedmetadata="videoMetadata" @error="videoFailed = true" />
              <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:507:15:div"  v-else class="video-unavailable"><Film data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:507:53:Film"  :size="36" :stroke-width="1" /><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:507:90:span">{{ sourceNeedsServerPreview ? '素材引用已记录，浏览器暂不支持直接预览' : '重新选择本地视频后预览' }}</span></div>
            </div>
            <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:509:13:p"  class="media-caption" :title="input.sourceVideo.name">{{ input.sourceVideo.name }}</p>
            <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:510:13:p"  v-if="videoFailed" class="media-notice" role="status">当前视频暂时无法播放，可更换视频或检查链接。</p>
            <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:511:13:p"  v-else-if="!sourceUrl && !sourceNeedsServerPreview" class="media-notice">本地视频预览仅在当前页面会话中保留。</p>
          </template>
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:513:11:div"  v-else class="video-empty">
            <Film data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:514:13:Film"  :size="40" :stroke-width="1.1" />
            <h3 data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:515:13:h3">添加原视频</h3>
            <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:516:13:p">从素材库选择、上传视频或粘贴链接</p>
            <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:517:13:button"  type="button" class="demo-button" data-testid="use-demo-media" @click="useDemo">填充测试素材</button>
          </div>
        </section>

        <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:521:9:section"  class="cfg-section">
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:522:11:div"  class="title-row title-row--settings">
            <h2 data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:523:13:h2"  class="cfg-section-title cfg-section-title--lg">替换设置</h2>
          </div>

          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:526:11:div"  class="settings-row">
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:527:13:div"  class="settings-field">
              <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:528:15:span"  class="field-label">视频模型</span>
              <select data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:529:15:select"  v-model="input.settings.model" class="settings-select" aria-label="视频模型"><option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:529:96:option"  v-for="model in replacementModels" :key="model" :value="model">{{ replacementModelLabels[model] }}</option></select>
            </div>
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:531:13:div"  class="settings-field">
              <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:532:15:span"  class="field-label">单人单镜头优化 <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:532:49:small"  class="field-subtext" data-testid="single-shot-subtext">上传视频是否为单人单镜头，不切换镜头</small></span>
              <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:533:15:div"  class="single-shot-control">
                <select data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:534:17:select"  :value="input.singleShotOptimization ? 'yes' : 'no'" class="settings-select" aria-label="单人单镜头优化" data-testid="single-shot-select" @change="input.singleShotOptimization = ($event.target as HTMLSelectElement).value === 'yes'">
                  <option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:535:19:option"  value="no">否</option>
                  <option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:536:19:option"  value="yes">是</option>
                </select>
                <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:538:17:span"  v-if="singleShotFrameLimit !== null" class="readonly-chip" data-testid="single-shot-frame-limit">单镜头帧上限 <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:538:127:strong">{{ singleShotFrameLimit }}</strong><small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:538:170:small">只读</small></span>
                <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:539:17:span"  v-else-if="singleShotDurationMissing" class="field-error" role="status" data-testid="single-shot-duration-error">无法读取视频时长，请重新选择源视频</span>
              </div>
            </div>
            <div class="settings-field settings-field--strategy">
              <span class="field-label">推荐策略</span>
              <div ref="strategyRoot" class="strategy">
              <button type="button" class="strategy-trigger" data-testid="recommend-strategy" aria-haspopup="listbox" :aria-expanded="strategyOpen" @click="toggleStrategy">
                <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:548:17:span">{{ currentStrategy.label }}</span>
                <ChevronDown data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:549:17:ChevronDown"  :size="16" :class="{ expanded: strategyOpen }" />
              </button>
              <div v-if="strategyOpen" class="strategy-menu" :style="strategyMenuStyle" role="listbox" aria-label="推荐策略">
                <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:552:17:button"  v-for="item in strategyChoices" :key="item.value" type="button" role="option" :aria-selected="input.strategy === item.value" :class="{ selected: input.strategy === item.value }" @click="selectStrategy(item.value)">
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:553:19:span"  class="strategy-menu__text">
                    <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:554:21:strong">{{ item.label }}</strong>
                    <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:555:21:small">适用：{{ item.use }}</small>
                    <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:556:21:small"  v-if="item.limit">局限：{{ item.limit }}</small>
                  </span>
                  <Check data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:558:19:Check"  v-if="input.strategy === item.value" :size="15" />
                </button>
              </div>
              </div>
            </div>
          </div>
          <p v-if="input.strategy === 'other'" class="field-hint" data-testid="custom-strategy-hint">自定义：请手动调整下方的作用范围、人物选择、结构保持</p>

          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:565:11:div"  class="param-grid">
            <ParamSelect data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:566:13:ParamSelect"  label="作用范围" testid="scope-select" :model-value="input.scope ?? ''" :options="scopeChoices" @update:model-value="setScope" />
            <ParamSelect data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:567:13:ParamSelect"  label="人物选择" testid="person-selection-select" :model-value="input.personSelection ?? ''" :options="personSelectionChoices" @update:model-value="setPersonSelection" />
            <ParamSelect data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:568:13:ParamSelect"  label="结构保持" testid="structure-select" :model-value="input.structure ?? ''" :options="structureChoices" @update:model-value="setStructure" />
          </div>
        </section>

        <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:572:9:section"  class="cfg-section advanced-section">
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:573:11:div"  class="advanced-head">
            <h2 data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:574:13:h2"  class="cfg-section-title">高级设置</h2>
            <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:575:13:button"  type="button" class="advanced-trigger" data-testid="advanced-settings" aria-controls="replacement-advanced-fields" :aria-expanded="advanced" @click="advanced = !advanced"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:575:192:span">{{ advanced ? '收起' : '展开' }}</span><ChevronDown data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:575:233:ChevronDown"  :size="16" :class="{ expanded: advanced }" /></button>
          </div>
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:577:11:div"  v-if="advanced" id="replacement-advanced-fields" class="advanced-fields">
            <label data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:578:13:label"  class="advanced-param"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:578:43:span">输出分辨率</span><select data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:578:61:select"  v-model="input.settings.resolution" aria-label="输出分辨率"><option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:578:124:option"  v-for="resolution in resolutionChoices" :key="resolution" :value="resolution">{{ resolution.toUpperCase() }}</option></select></label>
            <label data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:579:13:label"  class="advanced-param"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:579:43:span">画面比例</span><select data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:579:60:select"  v-model="input.settings.ratio" aria-label="画面比例" :disabled="input.settings.model === 'seedance-2.5'"><option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:579:169:option"  v-for="ratio in ratioChoices" :key="ratio.value" :value="ratio.value">{{ ratio.label }}</option></select></label>
            <label data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:580:13:label"  class="advanced-param"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:580:43:span">同步音频</span><select data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:580:60:select"  :value="input.settings.generateAudio ? 'true' : 'false'" aria-label="生成同步音频" @change="input.settings.generateAudio = ($event.target as HTMLSelectElement).value === 'true'"><option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:580:240:option"  value="true">生成</option><option data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:580:272:option"  value="false">不生成</option></select></label>
          </div>
        </section>
      </div>

      <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:585:7:div"  class="config-col config-col--right">
        <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:586:9:section"  class="cfg-section groups-section">
          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:587:11:div"  class="groups-toolbar">
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:588:13:div"  class="pills" role="radiogroup" aria-label="替换类型">
              <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:589:15:button"  v-for="(type, typeIndex) in typeChoices" :key="type.value" type="button" role="radio" :aria-checked="input.replacementType === type.value" :data-type="type.value" :tabindex="input.replacementType === type.value ? 0 : -1" :class="{ active: input.replacementType === type.value }" @keydown="typeKeydown($event, typeIndex)" @click="input.replacementType = type.value">{{ type.label }}</button>
            </div>
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:591:13:div"  class="groups-toolbar__actions">
              <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:592:15:button"  type="button" class="media-manager-trigger" data-testid="open-media-manager" aria-haspopup="dialog" @click="mediaManagerOpen = true"><Images data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:592:156:Images"  :size="15" />素材管理 <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:592:182:span"  class="media-manager-count">{{ totalReferences }}</span></button>
              <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:593:15:button"  type="button" class="add-group" data-testid="add-group" @click="addGroup"><Plus data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:593:97:Plus"  :size="15" />添加替换组</button>
            </div>
          </div>
          <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:596:11:p"  class="field-hint reference-limit-hint" data-testid="reference-limit-hint">模特/商品/场景合计最多上传 5 张参考图，单个替换组可上传多张，推荐上传元素对应的三视图。</p>
          <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:597:11:p"  v-if="showMultiPersonHint" class="field-hint" data-testid="multi-person-hint">人物替换有多个替换组时，每个重要人物分别上传参考图。</p>
          <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:598:11:p"  class="field-hint reference-total" data-testid="reference-total">已上传 {{ totalReferences }}/{{ MAX_REPLACEMENT_REFERENCES }} 张参考图</p>
          <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:599:11:p"  class="prompt-legend"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:599:36:span"  class="prompt-legend__swatch"></span>模板中高亮部分为需要你填写的元素描述，其余内容由系统生成，可整体编辑。</p>

          <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:601:11:div"  class="replace-box">
            <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:602:13:section"  v-for="(group, index) in input.groups" :key="group.id" class="group" data-testid="replacement-group">
              <header data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:603:15:header"  class="group-head">
                <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:604:17:strong"  data-testid="group-title">替换 {{ index + 1 }}</strong>
                <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:605:17:span"  class="group-ref-tag" data-testid="group-image-label">{{ groupImageLabels()[index] }}</span>
                <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:606:17:button"  type="button" class="group-remove" data-testid="remove-group" :aria-label="`删除替换 ${index + 1}`" :disabled="input.groups.length === 1" @click="removeGroup(group.id)"><Trash2 data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:606:190:Trash2"  :size="15" /></button>
              </header>
              <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:608:15:div"  class="group-refs">
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:609:17:div"  class="group-refs__head">
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:610:19:span"  class="field-label field-label--required">目标参考图 <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:610:73:span"  class="cfg-required">*</span></span>
                  <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:611:19:button"  type="button" class="help-icon" :title="referenceHelp" :aria-label="referenceHelp"><CircleHelp data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:611:110:CircleHelp"  :size="13" /></button>
                  <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:612:19:div"  class="reference-actions">
                    <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:613:21:button"  type="button" data-testid="add-reference" :aria-label="`替换 ${index + 1} 选择素材库`" :disabled="!canAddReference(group)" @click="dialog = { kind: 'image', mode: 'material', groupId: group.id }">素材库</button>
                    <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:614:21:button"  type="button" data-testid="add-reference" :aria-label="`替换 ${index + 1} 上传参考图`" :disabled="imageReading || !canAddReference(group)" @click="chooseReferenceUpload(group.id)">本地上传</button>
                  </div>
                </div>
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:617:17:div"  class="image-row">
                  <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:618:19:div"  v-if="getReplacementGroupReferences(group).length" class="image-strip">
                    <article data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:619:21:article"  v-for="(reference, referenceIndex) in getReplacementGroupReferences(group)" :key="reference.id" class="thumb-box">
                      <img data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:620:23:img"  v-if="getReplacementMediaUrl(reference) && !referenceFailures.has(reference.id)" :src="getReplacementMediaUrl(reference)" :alt="reference.name" data-testid="reference-preview" @error="referenceFailures.add(reference.id)" @load="referenceFailures.delete(reference.id)" />
                      <ImageOff data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:621:23:ImageOff"  v-else-if="getReplacementMediaUrl(reference)" :size="22" :stroke-width="1.2" aria-label="参考图加载失败" />
                      <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:622:23:span"  v-else class="thumb-link"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:622:55:span">素材引用</span><small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:622:72:small">暂不支持预览</small></span>
                      <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:623:23:div"  class="thumb-actions">
                        <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:624:25:button"  type="button" :aria-label="`预览替换 ${index + 1} 参考图 ${referenceIndex + 1}`" :disabled="referenceFailures.has(reference.id) || !getReplacementMediaUrl(reference)" @click="previewReference(reference)">预览</button>
                        <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:625:25:button"  type="button" :aria-label="`删除参考图 ${referenceIndex + 1}`" @click="removeReference(group, reference.id)">删除</button>
                      </div>
                    </article>
                  </div>
                  <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:629:19:button"  v-if="canAddReference(group)" type="button" class="thumb-add" @click="dialog = { kind: 'image', mode: 'material', groupId: group.id }"><Plus data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:629:162:Plus"  :size="18" :stroke-width="1.4" /><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:629:201:span">添加</span></button>
                </div>
              </div>

              <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:633:15:div"  class="group-prompt">
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:634:17:div"  class="group-prompt__head">
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:635:19:span"  class="field-label">替换提示词</span>
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:636:19:span"  class="group-prompt__hint">可整体编辑</span>
                </div>
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:638:17:div"  class="prompt-editor" :class="{ 'is-editing': editingGroupId === group.id }" data-testid="prompt-editor">
                  <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:639:19:div"  class="prompt-editor__mirror" aria-hidden="true"><template v-for="(segment, segmentIndex) in promptSegments(group)" :key="segmentIndex"><mark data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:639:160:mark"  v-if="segment.highlight">{{ segment.text }}</mark><template v-else-if="segment.image !== undefined && !editingGroupId && imageChip(index, segment.image)"><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:639:320:span"  class="ref-token"><img data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:639:344:img"  :src="imageChip(index, segment.image)?.url" :alt="imageChip(index, segment.image)?.name" />{{ segment.text }}</span></template><span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:639:476:span"  v-else>{{ segment.text }}</span></template></div>
                  <textarea data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:640:19:textarea"  class="prompt-editor__input" :value="group.prompt" :aria-label="`替换 ${index + 1} 提示词`" spellcheck="false" @focus="editingGroupId = group.id" @blur="editingGroupId = ''" @input="onPromptInput(group, $event)" />
                </div>
                <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:642:17:p"  v-if="templateHint" class="template-hint">{{ templateHint }}</p>
              </div>

              <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:645:15:div"  class="group-supplement">
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:646:17:div"  class="group-supplement__head">
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:647:19:span"  class="field-label">补充要求（选填）</span>
                  <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:648:19:span"  class="supplement-count">{{ group.supplement.length }}/500</span>
                </div>
                <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:650:17:div"  class="supplement-chips">
                  <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:651:19:button"  v-for="preset in supplementPresets" :key="preset" type="button" @click="appendGroupSupplement(group, preset)">{{ preset }}</button>
                </div>
                <textarea data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:653:17:textarea"  class="supplement-input" :value="group.supplement" maxlength="500" :aria-label="`替换 ${index + 1} 补充要求`" placeholder="点击上方快捷语带入，可继续编辑；将追加到本组提示词" @input="onSupplementInput(group, $event)" />
              </div>

              <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:656:15:p"  v-if="groupError(group)" class="field-error" role="status">{{ groupError(group) }}</p>
            </section>
          </div>

          <details data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:660:11:details"  class="final-prompt-readonly" data-testid="final-prompt-readonly">
            <summary data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:661:13:summary"  class="final-prompt-readonly__label">完整提示词（只读）</summary>
            <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:662:13:p">{{ composedPrompt }}</p>
          </details>
        </section>
      </div>
    </div>

    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:668:5:div"  class="submit-bar">
      <ul data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:669:7:ul"  v-if="errors.length" class="validation-errors" role="alert"><li data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:669:71:li"  v-for="(error, index) in errors" :key="index">{{ error }}</li></ul>
      <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:670:7:p"  v-if="input.groups.some(group => getReplacementGroupReferences(group).some(reference => referenceFailures.has(reference.id)))" class="form-notice" role="status">参考图暂时无法加载，请检查链接或重新选择</p>
      <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:671:7:p"  v-if="notice" class="form-notice" role="status">{{ notice }}</p>
      <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:672:7:button"  type="submit" class="submit-button" data-testid="generate-replacement" :disabled="submitting">{{ submitting ? submissionStage || '正在提交' : queued ? '保存修改' : retryVersion ? '生成新版本' : '开始替换' }}</button>
    </div>
    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:674:5:div"  v-if="casesOpen" class="cases-drawer-mask" @click.self="casesOpen = false">
      <aside data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:675:7:aside"  class="cases-drawer" role="dialog" aria-modal="true" aria-label="标杆案例">
        <header data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:676:9:header"  class="cases-drawer__head">
          <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:677:11:strong">标杆案例</strong>
          <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:678:11:button"  type="button" class="cases-drawer__close" aria-label="关闭标杆案例" @click="casesOpen = false"><X data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:678:108:X"  :size="18" /></button>
        </header>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:680:9:p"  class="cases-drawer__hint">选择案例后自动填充原视频、参考图与推荐参数</p>
        <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:681:9:div"  class="cases-drawer__list">
          <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:682:11:button"  v-for="item in caseChoices" :key="item.value" type="button" class="cases-drawer__item" @click="loadCase(item.value)">
            <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:683:13:strong">{{ item.label }}</strong>
            <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:684:13:small">{{ item.use }}</small>
            <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:685:13:small"  v-if="item.limit" class="cases-drawer__limit">局限：{{ item.limit }}</small>
          </button>
        </div>
      </aside>
    </div>
    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:690:5:div"  v-if="mediaManagerOpen" class="media-manager-mask" role="dialog" aria-modal="true" aria-label="素材管理" @click.self="mediaManagerOpen = false">
      <section data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:691:7:section"  class="media-manager">
        <header data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:692:9:header"  class="media-manager__head">
          <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:693:11:strong">素材管理</strong>
          <span data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:694:11:span"  class="media-manager__count">已上传 {{ totalReferences }}/{{ MAX_REPLACEMENT_REFERENCES }} 张</span>
          <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:695:11:button"  type="button" class="media-manager__close" aria-label="关闭素材管理" @click="mediaManagerOpen = false"><X data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:695:116:X"  :size="18" /></button>
        </header>
        <p data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:697:9:p"  v-if="!mediaManagerItems.length" class="media-manager__empty">还没有参考图，请在替换组中添加目标参考图</p>
        <ul data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:698:9:ul"  v-else class="media-manager__list">
          <li data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:699:11:li"  v-for="item in mediaManagerItems" :key="item.reference.id">
            <img data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:700:13:img"  v-if="getReplacementMediaUrl(item.reference) && !referenceFailures.has(item.reference.id)" :src="getReplacementMediaUrl(item.reference)" :alt="item.reference.name" @error="referenceFailures.add(item.reference.id)" @load="referenceFailures.delete(item.reference.id)" />
            <ImageOff data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:701:13:ImageOff"  v-else :size="20" :stroke-width="1.2" />
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:702:13:div"  class="media-manager__meta">
              <strong data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:703:15:strong"  :title="item.reference.name">{{ item.reference.name }}</strong>
              <small data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:704:15:small">替换 {{ item.groupIndex + 1 }} · @图片{{ item.token }}</small>
            </div>
            <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:706:13:div"  class="media-manager__actions">
              <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:707:15:button"  type="button" :disabled="referenceFailures.has(item.reference.id) || !getReplacementMediaUrl(item.reference)" :aria-label="`预览素材 ${item.reference.name}`" @click="previewReference(item.reference)">预览</button>
              <button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:708:15:button"  type="button" class="danger" :aria-label="`删除素材 ${item.reference.name}`" @click="removeReference(item.group, item.reference.id)">删除</button>
            </div>
          </li>
        </ul>
      </section>
    </div>
    <ReplacementMediaDialog data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:714:5:ReplacementMediaDialog"  v-if="dialog" :key="`${dialog.kind}-${dialog.mode}-${dialog.groupId ?? ''}`" :kind="dialog.kind" :mode="dialog.mode" :type="input.replacementType" :initial-media="currentDialogMedia" @select="selectMedia" @close="dialog = null" />
    <div data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:715:5:div"  v-if="imagePreview" ref="imagePreviewDialog" class="reference-preview-mask" role="dialog" aria-modal="true" aria-label="参考图预览" tabindex="-1" @click.self="closeImagePreview"><img data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:715:183:img"  :src="getReplacementMediaUrl(imagePreview)" :alt="imagePreview.name" /><button data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:715:259:button"  type="button" aria-label="关闭参考图预览" @click="closeImagePreview"><X data-insp-path="frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue:715:329:X"  :size="22" /></button></div>
  </form>
</template>

<style scoped>
.replacement-config{display:flex;flex:1;flex-direction:column;gap:16px;width:100%;min-height:0;margin:0;padding:14px 28px 0;overflow:hidden;box-sizing:border-box;color:#111;font-size:14px;line-height:22px}
.replacement-config.element-config-content{padding:14px 28px 0;overflow:hidden}
.replacement-config>section,.replacement-config>.config-toolbar,.replacement-config>.retry-banner,.replacement-config>.retry-adjustment-banner{flex-shrink:0}
.hidden-file{display:none}
.config-toolbar{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-top:2px}
.config-toolbar__side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;min-width:0}
.toolbar-name-row{display:flex;align-items:center;gap:10px}
.name-field--inline{width:280px}
.name-error{margin:0}
.config-toolbar__title{display:flex;flex-direction:column;gap:4px;min-width:0}
.config-toolbar__title strong{font-size:16px;font-weight:500;line-height:24px}
.config-toolbar__title span{color:#999;font-size:12px;line-height:20px}
.cases-button{flex-shrink:0;height:32px;padding:0 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#333;font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.cases-button:hover{background:#f7f7f9}
.cases-drawer-mask{position:fixed;inset:0;z-index:1650;background:#0000004d}
.cases-drawer{position:absolute;top:0;right:0;bottom:0;display:flex;width:min(380px,100vw);flex-direction:column;gap:12px;padding:18px 20px;border-left:1px solid #eceef1;background:#fff;box-shadow:-12px 0 32px #00000014;box-sizing:border-box}
.cases-drawer__head{display:flex;align-items:center;gap:10px}
.cases-drawer__head strong{font-size:15px;font-weight:500;line-height:22px}
.cases-drawer__close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-left:auto;padding:0;border:0;border-radius:7px;background:transparent;color:#999;cursor:pointer}
.cases-drawer__close:hover{background:#f7f7f9;color:#111}
.cases-drawer__hint{margin:0;color:#999;font-size:12px;line-height:18px}
.cases-drawer__list{display:flex;flex:1;min-height:0;flex-direction:column;gap:8px;overflow-y:auto}
.cases-drawer__item{display:flex;flex-direction:column;gap:3px;padding:12px;border:1px solid #eceef1;border-radius:10px;background:#fff;text-align:left;cursor:pointer}
.cases-drawer__item:hover{border-color:#d5d8dd;background:#fafafa}
.cases-drawer__item strong{color:#111;font-size:13px;font-weight:500;line-height:20px}
.cases-drawer__item small{color:#999;font-size:12px;line-height:18px}
.cases-drawer__limit{color:#b9a27a}
.cfg-section{display:flex;flex-direction:column;gap:8px}
.name-section{gap:6px}
.cfg-section-title{margin:0;color:#111;font-size:14px;font-weight:400;line-height:22px}
.cfg-section-title--lg{font-size:16px;font-weight:500;line-height:24px}
.cfg-required{color:#ff3c3c}
.title-row{display:flex;align-items:center;gap:8px;min-height:22px}
.title-row--settings{gap:6px}
.inline-hint{color:#999;font-size:12px;line-height:18px}
.help-icon{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex-shrink:0;padding:0;border:0;border-radius:50%;background:transparent;color:#bebebe;cursor:help}
.help-icon:hover{color:#888}
.name-field{position:relative}
.name-field input{width:100%;height:32px;padding:5px 48px 5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;outline:none;box-sizing:border-box}
.name-field input:focus,.video-url:focus,.instruction-field select:focus,.advanced-param select:focus{border-color:#111}
.name-field>span{position:absolute;top:50%;right:12px;transform:translateY(-50%);color:#bebebe;font-size:12px;line-height:20px}
.config-columns{display:grid;flex:1;min-height:0;grid-template-columns:minmax(0,0.92fr) minmax(0,1.18fr);gap:22px;align-items:stretch}
.config-col{display:flex;flex-direction:column;gap:16px;min-width:0;min-height:0}
.config-col--left{overflow:hidden}
.config-col--left>.cfg-section:first-child{display:flex;flex:1;min-height:0;flex-direction:column}
.config-col--right{overflow:hidden}
.video-source-row{display:flex;align-items:center;gap:8px;min-width:0}
.video-source-row .video-url{flex:1;min-width:0}
.video-source-row .video-sources{flex-shrink:0}
.video-url{width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;outline:none;box-sizing:border-box}
.video-url::placeholder{color:#bebebe}
.video-sources{display:flex;align-items:center;gap:12px}
.video-sources button{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 16px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;cursor:pointer;white-space:nowrap}
.video-sources button:first-child{background:#fbfbfb}
.video-sources button:hover{border-color:#c9ccd1;background:#f7f7f9}
.video-sources button.active{border-color:#111;background:#f7f7f9;font-weight:500}
.video-preview{flex:1 1 auto;width:auto;min-height:160px;max-width:100%;max-height:420px;aspect-ratio:3/4;margin:0 auto;overflow:hidden;border-radius:8px;background:#111}
.video-preview video{display:block;width:100%;height:100%;object-fit:contain;background:#111}
.video-unavailable{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;height:100%;color:#888;font-size:12px}
.media-caption{margin:0;overflow:hidden;color:#999;font-size:12px;line-height:18px;text-overflow:ellipsis;white-space:nowrap}
.media-notice{margin:0;color:#999;font-size:12px;line-height:18px}
.video-empty{display:flex;flex:1 1 auto;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:auto;min-height:160px;max-width:100%;max-height:420px;aspect-ratio:3/4;margin:0 auto;padding:22px 16px;border:1px dashed #dfe2e6;border-radius:8px;background:#fafafa;color:#999;text-align:center;box-sizing:border-box}
.video-empty h3{margin:0;color:#555;font-size:14px;font-weight:500;line-height:22px}
.video-empty p{margin:0;font-size:12px;line-height:18px}
.demo-button{height:30px;margin-top:2px;padding:0 12px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#555;font:inherit;font-size:12px;cursor:pointer}
.demo-button:hover{border-color:#999;color:#111}
.strategy-block{display:flex;flex-direction:column;gap:8px;margin-top:4px}
.settings-row{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) minmax(0,0.9fr);gap:12px}
.settings-field{display:flex;flex-direction:column;gap:8px;margin-top:0;min-width:0}
.field-subtext{display:block;margin:2px 0 0;color:#999;font-size:12px;font-weight:400;line-height:16px}
.single-shot-control{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.single-shot-control .settings-select{width:min(200px,100%)}
.readonly-chip{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid #e6e8eb;border-radius:14px;background:#f7f7f9;color:#555;font-size:12px;line-height:18px}
.readonly-chip strong{color:#111;font-size:13px}
.readonly-chip small{color:#999;font-size:11px}
.settings-select{width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;outline:none;box-sizing:border-box}
.settings-row .settings-select{padding-right:26px;font-size:13px}
.settings-select:focus{border-color:#111}
.param-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-bottom:0}
.field-label{color:#111;font-size:14px;line-height:22px}
.field-label--required{font-weight:400}
.strategy{position:relative;width:100%}
.strategy-trigger{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:32px;padding:5px 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;line-height:22px;cursor:pointer;box-sizing:border-box}
.strategy-trigger:hover{border-color:#c9ccd1}
.strategy-trigger svg{flex-shrink:0;color:#999;transition:transform .16s ease}
.strategy-trigger svg.expanded{transform:rotate(180deg)}
.strategy-menu{position:fixed;z-index:30;display:flex;overflow-y:auto;flex-direction:column;gap:2px;padding:4px;border:1px solid #eaeaea;border-radius:10px;background:#fff;box-shadow:0 8px 24px #0000001a;box-sizing:border-box}
.strategy-menu button{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:#111;text-align:left;cursor:pointer}
.strategy-menu button:hover{background:#f7f7f9}
.strategy-menu button.selected{background:#f7f7f9}
.strategy-menu__text{display:flex;flex-direction:column;gap:2px;min-width:0}
.strategy-menu__text strong{font-size:13px;font-weight:500;line-height:20px}
.strategy-menu__text small{color:#999;font-size:11px;line-height:17px}
.strategy-menu svg{flex-shrink:0;color:#111}
.groups-section{gap:8px;height:100%;min-height:0}
.config-col--left .title-row,.config-col--left .video-url,.config-col--left .video-sources,.config-col--left .media-caption,.config-col--left .media-notice{flex-shrink:0}
.groups-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.groups-toolbar__actions{display:flex;align-items:center;gap:8px;margin-left:auto}
.media-manager-trigger{display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#333;font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.media-manager-trigger:hover{border-color:#c9ccd1;background:#f7f7f9}
.media-manager-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#f2f3f5;color:#666;font-size:11px;line-height:18px;box-sizing:border-box}
.pills{display:flex;flex-wrap:wrap;gap:8px}
.pills button{height:28px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#999;font:inherit;font-size:14px;line-height:22px;cursor:pointer}
.pills button:hover{color:#111}
.pills button.active{background:#f7f7f9;color:#111;font-weight:500}
.add-group{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 16px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap}
.add-group:hover{border-color:#c9ccd1;background:#f7f7f9}
.groups-section>.groups-toolbar,.groups-section>.field-hint,.groups-section>.prompt-legend,.groups-section>.final-prompt-readonly{flex-shrink:0}
.prompt-legend{display:flex;align-items:center;gap:6px;margin:2px 0 0;color:#8a6d3b;font-size:12px;line-height:18px}
.prompt-legend__swatch{width:12px;height:12px;flex-shrink:0;border-radius:3px;background:#fff2cc;box-shadow:inset 0 0 0 1px #eccb74}
.replace-box{display:flex;flex:1;min-height:0;flex-direction:column;gap:12px;margin-top:2px;overflow-y:auto;padding-right:4px;scrollbar-width:thin}
.group{display:flex;flex-direction:column;gap:10px;padding:12px 14px 14px;border:1px solid #eaeaea;border-radius:12px;background:#fff;box-sizing:border-box}
.group-head{display:flex;align-items:center;gap:8px;height:28px}
.group-head strong{font-size:14px;font-weight:500;line-height:22px}
.group-ref-tag{display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:10px;background:#f2f3f5;color:#666;font-size:11px;line-height:20px;white-space:nowrap}
.group-remove{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:#999;cursor:pointer}
.group-remove:hover:not(:disabled){background:#f7f7f9;color:#d65b5b}
.group-remove:disabled{opacity:.35;cursor:not-allowed}
.group-prompt{display:flex;flex-direction:column;gap:8px}
.group-prompt__head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.group-prompt__hint{color:#b4b7bd;font-size:11px;line-height:16px}
.prompt-editor{position:relative;border:1px solid #dfe2e6;border-radius:8px;background:#fff;overflow:hidden}
.prompt-editor:focus-within{border-color:#111}
.prompt-editor__mirror,.prompt-editor__input{box-sizing:border-box;width:100%;margin:0;padding:10px 12px;font-family:inherit;font-size:13px;line-height:21px;white-space:pre-wrap;word-break:break-word;letter-spacing:normal;border:0}
.prompt-editor__mirror{min-height:84px;color:#111;pointer-events:none;user-select:none}
.prompt-editor__mirror mark{background:#fff2cc;color:inherit;border-radius:3px;box-shadow:inset 0 0 0 1px #eccb74}
.prompt-editor__input{position:absolute;inset:0;height:100%;background:transparent;color:transparent;caret-color:#111;resize:none;outline:none;overflow:hidden}
.prompt-editor.is-editing .prompt-editor__input{color:#111}
.ref-token{display:inline-flex;align-items:center;gap:3px;height:17px;margin:0 1px;padding:0 5px 0 2px;border:1px solid #e3e6ea;border-radius:9px;background:#f7f8fa;color:#333;font-size:12px;line-height:17px;vertical-align:1px;white-space:nowrap}
.ref-token img{width:13px;height:13px;flex-shrink:0;border-radius:3px;object-fit:cover}
.template-hint{margin:0;color:#999;font-size:12px;line-height:18px}
.group-refs{display:flex;flex-direction:column;gap:8px}
.group-refs__head{display:flex;align-items:center;gap:6px}
.reference-actions{display:flex;align-items:center;gap:8px;margin-left:auto}
.reference-actions button{height:24px;padding:2px 10px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#333;font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}
.reference-actions button:hover:not(:disabled){border-color:#999;color:#111}
.reference-actions button:disabled{opacity:.4;cursor:not-allowed}
.image-row{display:flex;align-items:flex-start;gap:8px;min-width:0}
.image-strip{display:flex;gap:8px;height:72px;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
.image-strip::-webkit-scrollbar{display:none}
.thumb-box{position:relative;width:72px;height:72px;flex-shrink:0;overflow:hidden;border:1px solid #eaeaea;border-radius:8px;background:#f7f7f9}
.thumb-box img{display:block;width:100%;height:100%;object-fit:cover}
.thumb-box>svg{position:absolute;inset:0;margin:auto;color:#a7acb5}
.thumb-link{display:flex;width:100%;height:100%;flex-direction:column;align-items:center;justify-content:center;gap:2px;color:#999;font-size:11px;line-height:15px}
.thumb-link small{font-size:10px;color:#b4b7bd}
.thumb-actions{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;background:#1119;opacity:0;transition:opacity .15s ease}
.thumb-box:hover .thumb-actions,.thumb-box:focus-within .thumb-actions{opacity:1}
.thumb-actions button{height:22px;padding:0 7px;border:1px solid #ffffff80;border-radius:6px;background:#ffffff26;color:#fff;font:inherit;font-size:11px;line-height:18px;cursor:pointer}
.thumb-actions button:hover:not(:disabled){background:#ffffff3d}
.thumb-actions button:disabled{opacity:.4;cursor:not-allowed}
.thumb-add{display:flex;width:72px;height:72px;flex-shrink:0;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:1px dashed #d5d8dd;border-radius:8px;background:#fafafa;color:#999;font:inherit;font-size:11px;line-height:16px;cursor:pointer}
.thumb-add:hover{border-color:#999;color:#111}
.group-supplement{display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px dashed #ececec}
.group-supplement__head{display:flex;align-items:center;justify-content:space-between}
.supplement-count{color:#bebebe;font-size:11px;line-height:16px}
.supplement-chips{display:flex;flex-wrap:wrap;gap:8px}
.supplement-chips button{height:24px;padding:0 10px;border:1px solid #e2e5e9;border-radius:12px;background:#fff;color:#555;font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.supplement-chips button:hover{border-color:#999;color:#111;background:#f7f7f9}
.supplement-input{width:100%;height:48px;padding:6px 10px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:13px;line-height:20px;resize:vertical;outline:none;box-sizing:border-box}
.supplement-input:focus{border-color:#111}
.supplement-input::placeholder{color:#bebebe}
.field-hint{margin:0;color:#999;font-size:12px;line-height:18px}
.field-error{margin:0;color:#e05454;font-size:12px;line-height:18px}
.final-prompt-readonly{display:flex;flex-direction:column;gap:6px;margin-top:4px;padding:10px 12px;border:1px solid #eaeaea;border-radius:8px;background:#fafafa}
.final-prompt-readonly__label{cursor:pointer;color:#999;font-size:12px;line-height:18px;list-style:none}
.final-prompt-readonly__label::-webkit-details-marker{display:none}
.final-prompt-readonly__label::after{content:'展开';float:right;color:#b4b7bd}
.final-prompt-readonly[open] .final-prompt-readonly__label{color:#555}
.final-prompt-readonly[open] .final-prompt-readonly__label::after{content:'收起'}
.final-prompt-readonly p{max-height:96px;margin:0;overflow-y:auto;color:#333;font-size:13px;line-height:21px;white-space:pre-wrap;word-break:break-word}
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
.submit-bar{position:relative;z-index:2;display:flex;flex-shrink:0;flex-direction:column;justify-content:flex-end;gap:8px;padding:12px 0;background:#fff}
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
.media-manager-mask{position:fixed;inset:0;z-index:1600;display:flex;align-items:center;justify-content:center;padding:24px;background:#0007}
.media-manager{display:flex;flex-direction:column;gap:12px;width:min(460px,100%);max-height:min(560px,90vh);padding:16px 18px;border-radius:12px;background:#fff;box-shadow:0 16px 48px #0000002e;box-sizing:border-box}
.media-manager__head{display:flex;align-items:center;gap:10px}
.media-manager__head strong{font-size:15px;font-weight:500;line-height:22px}
.media-manager__count{color:#999;font-size:12px;line-height:18px}
.media-manager__close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin-left:auto;padding:0;border:0;border-radius:7px;background:transparent;color:#999;cursor:pointer}
.media-manager__close:hover{background:#f7f7f9;color:#111}
.media-manager__empty{margin:0;padding:24px 0;color:#999;font-size:13px;line-height:20px;text-align:center}
.media-manager__list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;overflow-y:auto;list-style:none}
.media-manager__list li{display:flex;align-items:center;gap:10px;padding:8px;border:1px solid #eceef1;border-radius:8px}
.media-manager__list img,.media-manager__list li>svg{width:44px;height:44px;flex-shrink:0;border-radius:6px;object-fit:cover;background:#f2f3f5;color:#a7acb5}
.media-manager__meta{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}
.media-manager__meta strong{overflow:hidden;color:#111;font-size:13px;font-weight:400;line-height:20px;text-overflow:ellipsis;white-space:nowrap}
.media-manager__meta small{color:#999;font-size:11px;line-height:16px}
.media-manager__actions{display:flex;gap:6px}
.media-manager__actions button{height:26px;padding:0 10px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#333;font:inherit;font-size:12px;line-height:18px;cursor:pointer}
.media-manager__actions button:hover:not(:disabled){border-color:#999;color:#111}
.media-manager__actions button:disabled{opacity:.4;cursor:not-allowed}
.media-manager__actions button.danger{color:#c54c4c}
.media-manager__actions button.danger:hover{border-color:#e3a3a3}
.reference-preview-mask{position:fixed;inset:0;z-index:1700;display:flex;align-items:center;justify-content:center;padding:30px;background:#111c;box-sizing:border-box;outline:none}
.reference-preview-mask>img{max-width:90%;max-height:90%;object-fit:contain;border-radius:6px}
.reference-preview-mask>button{position:absolute;right:24px;top:20px;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border:0;border-radius:7px;background:#1119;color:#fff;cursor:pointer}
@media(max-width:1024px){
  .replacement-config.element-config-content{height:auto;overflow-y:auto}
  .config-columns{flex:none;grid-template-columns:1fr;align-items:start}
  .config-col--left,.config-col--right{overflow:visible}
  .config-col--left>.cfg-section:first-child{flex:none}
  .video-preview,.video-empty{flex:none;width:min(100%,288px);height:auto;max-height:384px}
  .groups-section{height:auto}
  .replace-box{flex:none;overflow:visible;padding-right:0}
}
@media(max-width:760px){
  .replacement-config.element-config-content{padding:14px 16px 0}
  .config-toolbar{flex-wrap:wrap}
  .config-toolbar__title span{display:none}
  .config-toolbar__side{width:100%;align-items:stretch}
  .toolbar-name-row{flex-wrap:wrap}
  .name-field--inline{width:100%}
  .instruction-row,.advanced-fields,.param-grid,.settings-row{grid-template-columns:1fr}
  .add-group{margin-left:0}
  .groups-toolbar__actions{width:100%;margin-left:0}
}
@media(max-width:520px){
  .video-sources button{padding:0 12px}
  .title-row{flex-wrap:wrap}
  .retry-adjustment-banner{flex-wrap:wrap}
  .retry-adjustment-banner>button{margin-left:25px}
  .reference-actions{flex-wrap:wrap;height:auto;margin-left:0}
}
</style>
