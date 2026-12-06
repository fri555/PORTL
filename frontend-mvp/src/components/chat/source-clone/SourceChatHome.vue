<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import {
  AlertCircle,
  ArrowUp,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChartPie,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  Feather,
  FileText,
  FolderOpen,
  Globe2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  UploadCloud,
  UserStar,
  X,
} from 'lucide-vue-next'
import { isExpertAvailable } from '@/composables/useExpertCatalog'
import { useExpertMention } from '@/composables/useExpertMention'
import { homeDraft } from '@/composables/useHomeDraft'
import ExpertMentionMenu from './ExpertMentionMenu.vue'
import type { Agent } from '@/types/agent'
import { AGENT_CATEGORY_META } from '@/types/agent'
import { expertAgents as marketAgents } from '@/utils/expertPrototypeStore'
import QuickPromptPanel from './QuickPromptPanel.vue'
import CaseCard from './CaseCard.vue'
import CaseTemplateDialogs from './CaseTemplateDialogs.vue'
import { defaultDailyQuickPrompts, quickPromptGroupOptions, type DailyQuickPrompt, type QuickPromptGroup } from '@/utils/dailyQuickPromptStore'
import { getDailyCases, incrementCaseClone, prototypeCases, type PrototypeCase } from '@/utils/casePrototypeStore'
import ApprovalModeControl, { type ApprovalMode } from './ApprovalModeControl.vue'
import { setPendingHomeAttachments, type HomeAttachmentMeta } from '@/composables/useHomeAttachments'
import { readAllowedFormats } from '@/utils/uploadFormats'
import type { PrototypeChatMode } from '@/utils/prototypeChatStore'

const props = defineProps<{ initialAgentId?: string; initialPrompt?: string; initialMode?: string; initialApprovalMode?: ApprovalMode }>()
const emit = defineEmits<{
  // 第三个参数为可选，无附件时仍只 emit 两个参数，保持向后兼容
  send: [prompt: string, approvalMode: ApprovalMode, attachments?: HomeAttachmentMeta[]]
  'expert-selected': [id: string]
  'mode-changed': [mode: PrototypeChatMode]
  // 新增的可选 emit：父视图 / 并行任务可按需监听首页附件
  'home-attachments': [attachments: HomeAttachmentMeta[]]
}>()

const productionAssets = `${import.meta.env.BASE_URL}assets/production-home`
const { availableExperts } = { availableExperts: computed(() => marketAgents.filter(isExpertAvailable).sort((a, b) => a.id.localeCompare(b.id))) }
const prompt = homeDraft
if (props.initialPrompt) prompt.value = props.initialPrompt
const networkEnabled = ref(true)
function initialChatMode(value?: string): PrototypeChatMode {
  return value === 'expert' || value === 'query' ? value : 'daily'
}
const currentMode = ref<PrototypeChatMode>(initialChatMode(props.initialMode))
function setMode(mode: PrototypeChatMode) {
  currentMode.value = mode
  emit('mode-changed', mode)
}
const savedApprovalMode = typeof localStorage !== 'undefined' ? localStorage.getItem('expert_approval_mode_snapshot') : null
// Migrate legacy 'default' value to 'autonomous'
if (savedApprovalMode === 'default') {
  localStorage.setItem('expert_approval_mode_snapshot', 'autonomous')
}
const approvalMode = ref<ApprovalMode>(
  props.initialApprovalMode === 'autonomous' || props.initialApprovalMode === 'default'
    ? props.initialApprovalMode
    : (savedApprovalMode === 'autonomous' ? 'autonomous' : 'autonomous'),
)
const selectedExpert = ref<Agent | null>(null)
const selectedDepartment = ref('全部')
const expertQuery = ref('')
const expertSearchOpen = ref(false)
const expertSearchInput = ref<HTMLInputElement | null>(null)
function openExpertSearch() {
  expertSearchOpen.value = true
  void nextTick(() => expertSearchInput.value?.focus())
}
function closeExpertSearch() {
  expertQuery.value = ''
  expertSearchOpen.value = false
}
const queryCategories = ['全部', '销售', '商品', '库存', '财务']
const queryCategory = ref('全部')
const queryBatch = ref(0)
const querySuggestions = [
  { category: '销售', text: '本月各品牌销售额及环比变化' },
  { category: '销售', text: '哪些门店的销售目标完成率最低？' },
  { category: '商品', text: '本月 TOP10 畅销商品有哪些？' },
  { category: '商品', text: '分析新品上市 30 天的动销表现' },
  { category: '库存', text: '各仓库库存周转天数对比' },
  { category: '库存', text: '找出滞销超过 60 天的商品' },
  { category: '财务', text: '本月毛利率波动的主要原因是什么？' },
  { category: '财务', text: '对比各区域利润贡献和费用率' },
]
const visibleQuerySuggestions = computed(() => {
  const source = querySuggestions.filter(item => queryCategory.value === '全部' || item.category === queryCategory.value)
  if (!source.length) return []
  const offset = queryBatch.value % source.length
  return [...source.slice(offset), ...source.slice(0, offset)].slice(0, 4)
})
const input = ref<HTMLTextAreaElement | null>(null)
/** 悬浮快捷提示词时的只读预填正文，点击胶囊后才真正写入 prompt。 */
const previewPrompt = ref<string | null>(null)
function resizeComposerInput() {
  const field = input.value
  if (!field) return
  field.style.height = 'auto'
  field.style.height = `${Math.min(field.scrollHeight, 160)}px`
}
watch([prompt, previewPrompt], () => { void nextTick(resizeComposerInput) }, { flush: 'post' })
function onPromptInput(event: Event) {
  prompt.value = (event.target as HTMLTextAreaElement).value
  mention.inputChanged()
}

// ── 首页对话附件：图片发送前预览 ──
const attachments = ref<HomeAttachmentMeta[]>([])
const allowedFormats = ref<string[]>(readAllowedFormats())
const fileInput = ref<HTMLInputElement | null>(null)
const lightbox = ref<{ name: string; url: string } | null>(null)
const uploadHint = ref('')
const referenceDialogOpen = ref(false)
const referenceTab = ref<'local' | 'knowledge'>('local')
const knowledgeReferences = [
  { id: 'kb-ref-1', name: '双十一销售复盘.pdf', scope: '公共知识库', size: 2480000 },
  { id: 'kb-ref-2', name: '2026 年度经营计划.docx', scope: '公共知识库', size: 986000 },
  { id: 'kb-ref-3', name: '耶运动旗舰店商品资料.xlsx', scope: '个人知识库', size: 1750000 },
  { id: 'kb-ref-4', name: '门店陈列规范.pdf', scope: '公共知识库', size: 765000 },
  { id: 'kb-ref-5', name: '库存周转分析报告.md', scope: '个人知识库', size: 86000 },
]
let hintTimer: ReturnType<typeof setTimeout> | undefined

const imageExts = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp']
const acceptAttr = computed(() => allowedFormats.value.map((format) => `.${format}`).join(','))

function showHint(message: string) {
  uploadHint.value = message
  if (hintTimer) clearTimeout(hintTimer)
  hintTimer = setTimeout(() => { uploadHint.value = '' }, 2600)
}
function extOf(name: string) { return (name.split('.').pop() ?? '').toLowerCase() }
function isImageExt(ext: string) { return imageExts.includes(ext) }
function formatSize(size: number) {
  if (!size) return '0 B'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}
function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(file)
  })
}
function makeAttachmentId() {
  return `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
function fileUrl(file: File): string | undefined {
  try {
    return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined
  } catch {
    return undefined
  }
}

async function onFilesPicked(event: Event) {
  const target = event.target as HTMLInputElement
  const files = Array.from(target.files ?? [])
  target.value = ''
  if (attachments.value.length >= 10) { showHint('最多添加 10 个参考文件'); return }
  for (const file of files) {
    if (attachments.value.length >= 10) { showHint('最多添加 10 个参考文件'); break }
    const ext = extOf(file.name)
    if (!allowedFormats.value.includes(ext)) {
      showHint(`「${file.name}」不在允许上传的文件格式中，请在智能体「能力扩展」里勾选`)
      continue
    }
    if (attachments.value.some((item) => item.name === file.name)) continue
    if (ext === 'txt' && file.size > 10000) {
      try {
        const content = await file.text()
        prompt.value = `${prompt.value}${prompt.value ? '\n' : ''}${content}`
        showHint('TXT 内容超过 10,000 字符，已转换为提问内容')
        continue
      } catch {
        showHint(`「${file.name}」读取失败，文件未加入`)
        continue
      }
    }
    const base = { id: makeAttachmentId(), name: file.name, ext, size: file.size }
    try {
      if (isImageExt(ext)) {
        const dataUrl = await readAsDataUrl(file)
        attachments.value.push({ ...base, kind: 'image', dataUrl, url: dataUrl })
      } else {
        attachments.value.push({ ...base, kind: 'file', url: fileUrl(file) })
      }
    } catch {
      showHint(`「${file.name}」读取失败，文件未加入`)
    }
  }
}

function addFiles(files: File[]) { void onFilesPicked({ target: { files, value: '' } } as unknown as Event) }
function onDrop(event: DragEvent) { addFiles(Array.from(event.dataTransfer?.files ?? [])) }
async function onPaste(event: ClipboardEvent) {
  const files = Array.from(event.clipboardData?.files ?? [])
  if (!files.length) return
  event.preventDefault()
  addFiles(files)
}
function addKnowledgeReference(reference: typeof knowledgeReferences[number]) {
  if (attachments.value.length >= 10) { showHint('最多添加 10 个参考文件'); return }
  if (attachments.value.some(item => item.name === reference.name)) return
  attachments.value.push({ id: makeAttachmentId(), name: reference.name, ext: extOf(reference.name), size: reference.size, kind: 'file' })
  showHint(`已从${reference.scope}添加「${reference.name}」`)
}
function removeAttachment(id: string) {
  const index = attachments.value.findIndex((item) => item.id === id)
  if (index >= 0) attachments.value.splice(index, 1)
}
function openLightbox(att: HomeAttachmentMeta) {
  const url = att.dataUrl || att.url
  if (url) lightbox.value = { name: att.name, url }
}
function closeLightbox() { lightbox.value = null }
function onGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (lightbox.value) lightbox.value = null
  if (referenceDialogOpen.value) referenceDialogOpen.value = false
}
function onWindowResize() {
  updateCaseNav()
  updateDailyPillNav()
  updateExpertPillNav()
}
onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('resize', onWindowResize)
  void nextTick(() => {
    resizeComposerInput()
    updateCaseNav()
    updateDailyPillNav()
    updateExpertPillNav()
  })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('resize', onWindowResize)
  if (hintTimer) clearTimeout(hintTimer)
})

watch(
  () => [props.initialAgentId, props.initialPrompt],
  () => {
    const agent = marketAgents.find(
      (item) => item.id === props.initialAgentId && isExpertAvailable(item),
    )
    if (!agent) return
    selectedExpert.value = agent
    if (props.initialPrompt) prompt.value = props.initialPrompt
    emit('expert-selected', agent.id)
  },
  { immediate: true },
)

watch(approvalMode, (mode) => {
  localStorage.setItem('expert_approval_mode_snapshot', mode)
})

const quickPrompts = ref<DailyQuickPrompt[]>(defaultDailyQuickPrompts.map((item) => ({ ...item })))
const activeGroup = ref<QuickPromptGroup | ''>('')
const managerOpen = ref(false)
const promptGroups = computed<QuickPromptGroup[]>(() => [...quickPromptGroupOptions])
const selectedGroup = computed<' ' | QuickPromptGroup>(() =>
  promptGroups.value.find((group) => group === activeGroup.value) ?? promptGroups.value[0] ?? '',
)
const activePrompts = computed(() => {
  const groupPrompts = quickPrompts.value.filter((item) => item.group === selectedGroup.value)
  return [...groupPrompts.filter((item) => item.isCustom), ...groupPrompts.filter((item) => !item.isCustom)]
})

const dailyPillRow = ref<HTMLElement | null>(null)
const canMoveDailyPrev = ref(false)
const canMoveDailyNext = ref(false)
const expertPillRow = ref<HTMLElement | null>(null)
const canMoveExpertPrev = ref(false)
const canMoveExpertNext = ref(false)

function syncPillNav(row: HTMLElement | null, prev: { value: boolean }, next: { value: boolean }) {
  if (!row) {
    prev.value = false
    next.value = false
    return
  }
  const maxScroll = row.scrollWidth - row.clientWidth
  prev.value = row.scrollLeft > 4
  next.value = row.scrollLeft < maxScroll - 4
}
function updateDailyPillNav() {
  syncPillNav(dailyPillRow.value, canMoveDailyPrev, canMoveDailyNext)
}
function updateExpertPillNav() {
  syncPillNav(expertPillRow.value, canMoveExpertPrev, canMoveExpertNext)
}
function movePillRow(row: HTMLElement | null, direction: -1 | 1) {
  if (!row) return
  row.scrollBy({ left: direction * Math.max(row.clientWidth * 0.8, 180), behavior: 'smooth' })
}
watch(activePrompts, async () => {
  previewPrompt.value = null
  await nextTick()
  if (dailyPillRow.value) dailyPillRow.value.scrollLeft = 0
  updateDailyPillNav()
}, { flush: 'post' })
watch(() => selectedExpert.value?.id, async () => {
  await nextTick()
  if (expertPillRow.value) expertPillRow.value.scrollLeft = 0
  updateExpertPillNav()
}, { flush: 'post' })
const expertCaseList = computed(() => {
  const ids = selectedExpert.value?.capabilities?.caseTemplateIds ?? []
  return ids
    .map(id => prototypeCases.find(item => item.id === id))
    .filter((item): item is PrototypeCase => Boolean(item))
})
const visibleCaseList = computed(() => currentMode.value === 'daily' ? getDailyCases(selectedGroup.value) : expertCaseList.value)
const showCaseBlock = computed(() => currentMode.value === 'daily' || (currentMode.value === 'expert' && visibleCaseList.value.length > 0))
const caseBlockTitle = '不知道做什么，试试最佳实践案例'
const caseDetail = ref<PrototypeCase | null>(null)
const caseRow = ref<HTMLElement | null>(null)
const canMoveCasePrev = ref(false)
const canMoveCaseNext = ref(false)

function updateCaseNav() {
  const row = caseRow.value
  if (!row) {
    canMoveCasePrev.value = false
    canMoveCaseNext.value = false
    return
  }
  canMoveCasePrev.value = row.scrollLeft > 1
  canMoveCaseNext.value = row.scrollLeft + row.clientWidth < row.scrollWidth - 1
}

function moveCases(direction: -1 | 1) {
  const row = caseRow.value
  if (!row) return
  row.scrollBy({
    left: direction * Math.max(row.clientWidth * 0.8, 204),
    behavior: 'smooth',
  })
}

watch(visibleCaseList, async () => {
  await nextTick()
  if (caseRow.value) caseRow.value.scrollLeft = 0
  updateCaseNav()
}, { flush: 'post' })

function createQuickPrompt(item: DailyQuickPrompt) {
  quickPrompts.value.push(item)
}
function updateQuickPrompt(item: DailyQuickPrompt) {
  const index = quickPrompts.value.findIndex(promptItem => promptItem.id === item.id)
  if (index >= 0) quickPrompts.value[index] = item
}
function deleteQuickPrompt(id: string) {
  quickPrompts.value = quickPrompts.value.filter((item) => item.id !== id)
}
function insertPromptText(text: string, replace: boolean) {
  previewPrompt.value = null
  if (replace) {
    prompt.value = text
  } else {
    prompt.value = prompt.value ? `${prompt.value.replace(/\s*$/, '')} ${text}` : text
  }
  nextTick(() => input.value?.focus())
}
function useBubble(item: DailyQuickPrompt) {
  insertPromptText(item.body, false)
  toast(`已填入「${item.name}」`)
}
function addCaseArtifacts(item: PrototypeCase) {
  let added = 0
  for (const asset of item.artifacts ?? []) {
    if (attachments.value.length >= 10) break
    if (attachments.value.some((att) => att.name === asset.name)) continue
    const ext = extOf(asset.name)
    attachments.value.push({
      id: makeAttachmentId(),
      name: asset.name,
      ext,
      size: asset.size,
      kind: isImageExt(ext) ? 'image' : 'file',
      dataUrl: asset.dataUrl,
      url: asset.dataUrl,
      fromCase: true,
    })
    added += 1
  }
  return added
}
function useCase(item: PrototypeCase) {
  const previousPrompt = prompt.value
  const previousAttachments = attachments.value.slice()
  caseDetail.value = null
  incrementCaseClone(item.id)
  insertPromptText(item.prompt, true)
  const addedArtifacts = addCaseArtifacts(item)
  const message = addedArtifacts
    ? `已填入案例提问，并带入 ${addedArtifacts} 个案例产物`
    : previousPrompt.trim()
      ? '已用案例替换了输入框内容'
      : '已填入案例提问，可直接发送或修改'
  if (previousPrompt.trim() || addedArtifacts) {
    toast(message, {
      duration: 5000,
      action: {
        label: '撤销',
        onClick: () => {
          prompt.value = previousPrompt
          attachments.value = previousAttachments
        },
      },
    })
  } else {
    toast(message)
  }
}

const mention = useExpertMention(prompt, input, availableExperts, chooseMention)
function chooseMention(agent: Agent) {
  emit('expert-selected', agent.id)
}
const { open: mentionOpen, keyword: mentionKeyword, results: mentionResults, allResults: mentionAllResults, activeIndex: mentionIndex, hasMore: mentionHasMore } = mention
const departmentOrder = ['通用', 'B2B', 'B2C', '直播', '商品', '门店']
const availableDepartments = ['全部', ...departmentOrder]
const filteredExperts = computed(() => {
  const keyword = expertQuery.value.trim().toLowerCase()
  return availableExperts.value.filter((agent) => {
    const deptLabel = AGENT_CATEGORY_META[agent.category]?.label ?? agent.category
    const departmentMatched = selectedDepartment.value === '全部' || deptLabel === selectedDepartment.value
    const searchText = [agent.name, agent.description, deptLabel, ...agent.quickCommands].join(' ').toLowerCase()
    return departmentMatched && (!keyword || searchText.includes(keyword))
  })
})
const placeholder = computed(() => {
  if (currentMode.value === 'expert' && selectedExpert.value) return `向${selectedExpert.value.name}描述你的任务…`
  if (currentMode.value === 'expert') return '请在下方选择合适的专家，耶虎会把任务托付给他/她高效完成…'
  return '耶虎在线，随时向我提问或上传文件…'
})
const canSend = computed(() => !!prompt.value.trim() && (currentMode.value === 'daily' || !!selectedExpert.value))

function pickExpert(agent: Agent) {
  selectedExpert.value = agent
  prompt.value = ''
  previewPrompt.value = null
  emit('expert-selected', agent.id)
  nextTick(() => input.value?.focus())
}

function useShortcut(text: string) {
  previewPrompt.value = null
  prompt.value = text
  nextTick(() => input.value?.focus())
}

function send() {
  const value = prompt.value.trim()
  if (!value) return
  previewPrompt.value = null
  const payload = attachments.value.map((item) => ({ ...item }))
  if (payload.length) {
    // 附件元信息落到共享状态，供会话详情页做灯箱与下载原图
    setPendingHomeAttachments(payload)
    emit('home-attachments', payload)
    emit('send', value, approvalMode.value, payload)
  } else {
    // 无附件时保持原有两参数 emit，向后兼容
    emit('send', value, approvalMode.value)
  }
  attachments.value = []
  lightbox.value = null
  prompt.value = ''
}

function onKeydown(event: KeyboardEvent) {
  if (previewPrompt.value !== null) return
  if (mention.keydown(event)) return
  if (event.key !== 'Enter' || event.shiftKey) return
  event.preventDefault()
  send()
}
</script>

<template>
  <section class="source-chat-home" data-testid="source-chat-home">
    <div class="source-chat-home__inner">
      <div class="source-chat-home__welcome" data-testid="home-welcome">
        <img
          class="source-chat-home__slogan"
          :src="`${productionAssets}/welcome-slogan-v11.svg`"
          alt="职场超能力，耶虎让你快人一步"
        />
      </div>

      <!-- 模式切换胶囊按钮：日常办公 / 业务专家 / 智能问数 -->
      <div class="source-chat-home__modes" :class="{ 'has-hint': currentMode === 'query', 'is-daily': currentMode === 'daily' }" data-testid="mode-switcher" role="tablist" aria-label="对话模式">
        <button type="button" role="tab" data-mode="daily" :aria-selected="currentMode === 'daily'" :class="{ active: currentMode === 'daily' }" @click="setMode('daily')"><Coffee :size="15" />日常办公</button>
        <button type="button" role="tab" data-mode="expert" :aria-selected="currentMode === 'expert'" :class="{ active: currentMode === 'expert' }" @click="setMode('expert')"><UserStar :size="15" />业务专家</button>
        <button type="button" role="tab" data-mode="query" :aria-selected="currentMode === 'query'" :class="{ active: currentMode === 'query' }" @click="setMode('query')"><ChartPie :size="15" />智能问数</button>
      </div>
      <p v-if="currentMode === 'query'" class="source-chat-home__mode-hint">智能问数 · 直接提问经营指标，返回可下载的数据报表</p>

      <section v-if="currentMode === 'query'" class="source-chat-home__query-start" data-testid="query-suggestions">
        <div class="source-chat-home__query-head"><strong>猜你想问</strong><button type="button" data-testid="query-refresh" @click="queryBatch += 1"><RefreshCw :size="13" />换一批</button></div>
        <div class="source-chat-home__query-tabs" role="tablist" aria-label="问数分类">
          <button v-for="category in queryCategories" :key="category" type="button" role="tab" :aria-selected="queryCategory === category" :class="{ active: queryCategory === category }" @click="queryCategory = category">{{ category }}</button>
        </div>
        <div class="source-chat-home__query-grid">
          <button v-for="item in visibleQuerySuggestions" :key="item.text" type="button" @click="useShortcut(item.text)"><ChartNoAxesCombined :size="16" /><span>{{ item.text }}</span><ArrowUpRight :size="13" /></button>
        </div>
      </section>

      <div v-if="currentMode === 'daily'" class="source-chat-home__quick-start" data-testid="quick-start-bar">
        <div class="source-chat-home__quick-start-groups" role="tablist" aria-label="快捷提示词分类">
          <button
            v-for="group in promptGroups"
            :key="group"
            type="button"
            role="tab"
            data-testid="quick-start-group"
            :data-group="group"
            :aria-selected="selectedGroup === group"
            :class="{ active: selectedGroup === group }"
            @click="activeGroup = group"
          >{{ group }}</button>
        </div>
      </div>

      <div class="source-chat-home__composer" data-testid="hero-composer" @dragover.prevent @drop.prevent="onDrop">
        <img
          class="source-chat-home__mascot"
          :src="`${productionAssets}/mascot-xiaoma-v11.png`"
          alt="耶虎智能助手"
        />
        <ExpertMentionMenu v-if="mentionOpen" id="home-expert-mentions" :experts="mentionResults" :active-index="mentionIndex" :keyword="mentionKeyword" :has-more="mentionHasMore" :total="mentionAllResults.length" @load-more="mention.loadMore" @select="mention.choose" @close="mentionOpen = false" @panel-press="mention.onPanelPress" />
        <div v-if="currentMode === 'expert' && selectedExpert" class="source-chat-home__expert-summary">
          <div class="source-chat-home__selected-row">
            <span data-testid="selected-expert-chip" class="source-chat-home__selected-chip">
              <img :src="selectedExpert.avatarUrl" alt="" />{{ selectedExpert.name }}
              <button type="button" aria-label="取消选择专家" @click="selectedExpert = null"><X :size="14" /></button>
            </span>
          </div>
        </div>
        <div class="source-chat-home__input-line" data-testid="expert-inline-input">
        <textarea
          ref="input"
          :value="previewPrompt ?? prompt"
          :readonly="previewPrompt !== null"
          :class="{ 'is-preview': previewPrompt !== null }"
          rows="1"
          maxlength="10000"
          :placeholder="placeholder"
          :aria-placeholder="placeholder"
          aria-label="向小马提问"
          role="combobox" aria-autocomplete="list" :aria-expanded="mentionOpen" aria-controls="home-expert-mentions" :aria-activedescendant="mentionOpen && mentionResults.length ? `home-expert-mentions-${mentionIndex}` : undefined"
          @input="onPromptInput" @click="mention.update" @keyup="mention.caretChanged" @select="mention.update" @blur="mention.onBlur" @compositionstart="mention.startComposition" @compositionend="mention.endComposition"
          @keydown="onKeydown"
          @paste="onPaste"
        />
        </div>
        <!-- 附件预览区：图片缩略图（点击放大）/ 其它文件 -->
        <div v-if="uploadHint" class="source-chat-home__hint" role="status" data-testid="home-upload-hint">
          <AlertCircle :size="13" />{{ uploadHint }}
        </div>
        <div v-if="attachments.length" class="source-chat-home__attachments" data-testid="home-attachment-list">
          <div
            v-for="att in attachments"
            :key="att.id"
            class="source-chat-home__attachment"
            :data-testid="`home-attachment-${att.kind}`"
          >
            <template v-if="att.kind === 'image'">
              <button
                type="button"
                class="source-chat-home__thumb"
                :aria-label="`放大图片 ${att.name}`"
                data-testid="home-image-thumb"
                @click="openLightbox(att)"
              ><img :src="att.dataUrl" :alt="att.name" /></button>
              <span class="source-chat-home__att-name" :title="att.name">{{ att.name }}</span>
              <span class="source-chat-home__att-size">{{ formatSize(att.size) }}</span>
            </template>
            <template v-else>
              <span class="source-chat-home__att-icon"><FileText :size="14" /></span>
              <span class="source-chat-home__att-name" :title="att.name">{{ att.name }}</span>
              <span class="source-chat-home__att-size">{{ formatSize(att.size) }}</span>
              <a v-if="att.url" class="source-chat-home__att-action" :href="att.url" :download="att.name" aria-label="下载原文件"><Download :size="12" />下载</a>
            </template>
            <span v-if="att.fromCase" class="source-chat-home__att-tag" data-testid="home-attachment-case-tag">参考产物</span>
            <button
              type="button"
              class="source-chat-home__att-remove"
              :aria-label="`移除附件 ${att.name}`"
              data-testid="home-attachment-remove"
              @click="removeAttachment(att.id)"
            ><X :size="12" /></button>
          </div>
        </div>
        <div class="source-chat-home__toolbar">
          <button
            type="button"
            class="source-chat-home__icon-button"
            title="添加参考文件"
            aria-label="添加参考文件"
            data-testid="home-add-reference-file"
            @click="referenceDialogOpen = true"
          >
            <Plus :size="19" />
          </button>
          <input
            ref="fileInput"
            class="source-chat-home__file-input"
            type="file"
            multiple
            :accept="acceptAttr"
            data-testid="home-file-input"
            aria-label="选择参考文件"
            @change="onFilesPicked"
          />
          <ApprovalModeControl v-if="currentMode === 'expert'" v-model="approvalMode" />
          <button
            type="button"
            class="source-chat-home__network"
            :class="{ 'is-enabled': networkEnabled }"
            :title="networkEnabled ? '联网搜索已开启，点击关闭' : '联网搜索已关闭，点击开启'"
            :aria-label="networkEnabled ? '关闭联网搜索' : '开启联网搜索'"
            @click="networkEnabled = !networkEnabled"
          >
            <Globe2 :size="16" />联网查询
          </button>
          <button
            type="button"
            class="source-chat-home__send"
            :disabled="!canSend"
            aria-label="发送"
            :title="canSend ? '发送' : '请输入内容'"
            @click="send"
          >
            <ArrowUp :size="17" :stroke-width="2.2" />
          </button>
        </div>
      </div>

      <div v-if="currentMode === 'daily'" class="source-chat-home__bubbles" data-testid="quick-prompt-bubbles">
        <div class="source-chat-home__pill-viewport">
          <button
            type="button"
            class="source-chat-home__pill-arrow source-chat-home__pill-arrow--prev"
            data-testid="home-prompt-prev"
            aria-label="向左浏览提示词"
            :disabled="!canMoveDailyPrev"
            @click="movePillRow(dailyPillRow, -1)"
          ><ChevronLeft :size="16" /></button>
          <div ref="dailyPillRow" class="source-chat-home__pill-list" data-testid="home-prompt-row" @scroll="updateDailyPillNav">
            <p v-if="!activePrompts.length" class="source-chat-home__bubbles-empty">这个分类还没有提示词，点右侧羽毛笔新建一条</p>
            <button
              v-for="item in activePrompts"
              :key="item.id"
              type="button"
              class="source-chat-home__prompt-pill"
              data-testid="quick-prompt-bubble"
              :title="item.body"
              :aria-label="`${item.name}：${item.body}`"
              @mouseenter="previewPrompt = item.body"
              @mouseleave="previewPrompt = null"
              @click="useBubble(item)"
            >
              <span class="source-chat-home__prompt-pill-name">{{ item.name }}</span>
              <span v-if="item.isCustom" class="source-chat-home__prompt-custom" data-testid="quick-prompt-custom-tag">自定义</span>
              <ArrowUpRight class="source-chat-home__prompt-pill-arrow" :size="13" />
            </button>
          </div>
          <button
            type="button"
            class="source-chat-home__pill-arrow source-chat-home__pill-arrow--next"
            data-testid="home-prompt-next"
            aria-label="向右浏览提示词"
            :disabled="!canMoveDailyNext"
            @click="movePillRow(dailyPillRow, 1)"
          ><ChevronRight :size="16" /></button>
        </div>
        <button
          type="button"
          class="source-chat-home__prompt-pill source-chat-home__prompt-pill--manage"
          data-testid="quick-prompt-manage"
          aria-label="管理快捷提示词"
          title="管理我的提示词"
          @click="managerOpen = true"
        ><Feather :size="15" /></button>
      </div>

      <!-- 专家快捷入口：选中专家后置于案例卡片上方，与日常办公同一胶囊样式 -->
      <div v-if="currentMode === 'expert' && selectedExpert" class="source-chat-home__expert-shortcuts" data-testid="expert-shortcut-grid">
        <div class="source-chat-home__pill-viewport">
          <button
            type="button"
            class="source-chat-home__pill-arrow source-chat-home__pill-arrow--prev"
            data-testid="expert-prompt-prev"
            aria-label="向左浏览快捷入口"
            :disabled="!canMoveExpertPrev"
            @click="movePillRow(expertPillRow, -1)"
          ><ChevronLeft :size="16" /></button>
          <div ref="expertPillRow" class="source-chat-home__pill-list" data-testid="expert-shortcut-row" @scroll="updateExpertPillNav">
            <button
              v-for="shortcut in selectedExpert.quickCommands"
              :key="shortcut"
              type="button"
              class="source-chat-home__prompt-pill"
              :title="`使用快捷入口：${shortcut}`"
              :aria-label="`使用快捷入口：${shortcut}`"
              @mouseenter="previewPrompt = shortcut"
              @mouseleave="previewPrompt = null"
              @click="useShortcut(shortcut)"
            ><span>{{ shortcut }}</span><ArrowUpRight class="source-chat-home__prompt-pill-arrow" :size="13" /></button>
          </div>
          <button
            type="button"
            class="source-chat-home__pill-arrow source-chat-home__pill-arrow--next"
            data-testid="expert-prompt-next"
            aria-label="向右浏览快捷入口"
            :disabled="!canMoveExpertNext"
            @click="movePillRow(expertPillRow, 1)"
          ><ChevronRight :size="16" /></button>
        </div>
        <button
          type="button"
          class="source-chat-home__prompt-pill source-chat-home__prompt-pill--manage"
          data-testid="expert-prompt-manage"
          aria-label="管理快捷提示词"
          title="管理我的提示词"
          @click="managerOpen = true"
        ><Feather :size="15" /></button>
      </div>

      <section v-if="showCaseBlock" class="source-chat-home__cases" data-testid="home-case-block">
        <div class="source-chat-home__cases-head">
          <strong>{{ caseBlockTitle }}</strong>
        </div>
        <div class="source-chat-home__case-viewport">
          <button
            type="button"
            class="source-chat-home__case-arrow source-chat-home__case-arrow--prev"
            data-testid="home-case-prev"
            aria-label="向左浏览案例"
            :disabled="!canMoveCasePrev"
            @click="moveCases(-1)"
          ><ChevronLeft :size="18" /></button>
          <div ref="caseRow" class="source-chat-home__case-row" data-testid="home-case-row" @scroll="updateCaseNav">
            <p v-if="!visibleCaseList.length" class="source-chat-home__cases-empty">这个方向还没有案例，切换上方分类看看其他方向</p>
            <CaseCard
              v-for="item in visibleCaseList"
              :key="item.id"
              :item="item"
              data-testid="home-case-card"
              @open="caseDetail = item"
            />
          </div>
          <button
            type="button"
            class="source-chat-home__case-arrow source-chat-home__case-arrow--next"
            data-testid="home-case-next"
            aria-label="向右浏览案例"
            :disabled="!canMoveCaseNext"
            @click="moveCases(1)"
          ><ChevronRight :size="18" /></button>
        </div>
      </section>

      <!-- 专家选择区域 -->
      <div v-if="currentMode === 'expert' && !selectedExpert" class="source-chat-home__expert-area">
        <div class="source-chat-home__expert-sticky">
          <div class="source-chat-home__expert-toolbar" data-testid="expert-toolbar">
            <div class="source-chat-home__expert-tabs" data-testid="expert-department-tabs" role="tablist" aria-label="按部门筛选专家">
              <button
                v-for="department in availableDepartments"
                :key="department"
                type="button"
                role="tab"
                :data-department="department"
                :aria-selected="selectedDepartment === department"
                :class="{ active: selectedDepartment === department }"
                @click="selectedDepartment = department"
              >{{ department }}</button>
            </div>
            <label v-if="expertSearchOpen" class="source-chat-home__expert-search">
              <Search :size="15" />
              <input
                ref="expertSearchInput"
                v-model="expertQuery"
                aria-label="搜索专家"
                placeholder="搜索专家名称、简介..."
                @keydown.esc="closeExpertSearch"
              />
              <button v-if="expertQuery" type="button" aria-label="清空专家搜索" @click="expertQuery = ''"><X :size="14" /></button>
            </label>
            <button
              v-else
              type="button"
              class="source-chat-home__expert-search-toggle"
              :class="{ 'is-active': !!expertQuery.trim() }"
              data-testid="expert-search-toggle"
              aria-label="搜索专家"
              @click="openExpertSearch"
            ><Search :size="16" /></button>
          </div>
        </div>
        <div v-if="filteredExperts.length" class="source-chat-home__expert-grid" data-testid="expert-grid">
          <div
            v-for="agent in filteredExperts"
            :key="agent.id"
            class="source-chat-home__expert-card"
            data-testid="expert-card"
          >
            <button
              type="button"
              class="source-chat-home__expert-main"
              :aria-label="`选择${agent.name}：${AGENT_CATEGORY_META[agent.category]?.label ?? agent.category}`"
              @click="pickExpert(agent)"
            >
              <img :src="agent.avatarUrl" alt="" />
              <span class="source-chat-home__expert-copy">
                <span class="source-chat-home__expert-line" data-testid="expert-name-row">
                  <strong>{{ agent.name }}</strong>
                  <ArrowUpRight class="source-chat-home__expert-open" :size="14" />
                </span>
                <span
                  class="source-chat-home__expert-description"
                  data-testid="expert-description-row"
                  :title="agent.description"
                >{{ agent.description }}</span>
              </span>
            </button>
          </div>
        </div>
        <div v-else class="source-chat-home__expert-empty">
          <Search :size="24" />
          <strong>未找到匹配的专家</strong>
          <p>尝试更换筛选条件或搜索关键词</p>
          <button type="button" @click="expertQuery = ''; selectedDepartment = '全部'">清空筛选</button>
        </div>
      </div>

      <!-- 图片发送前预览灯箱：仅点击缩略图打开，不提供鼠标悬浮大图 -->
    <div
      v-if="lightbox"
      class="source-chat-home__lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      data-testid="home-image-lightbox"
      @click.self="closeLightbox"
    >
      <button type="button" class="source-chat-home__lightbox-close" aria-label="关闭图片预览" @click="closeLightbox"><X :size="22" /></button>
      <img :src="lightbox.url" :alt="lightbox.name" data-testid="home-image-lightbox-img" />
      <div class="source-chat-home__lightbox-footer">
        <span class="source-chat-home__lightbox-caption">{{ lightbox.name }}</span>
        <a :href="lightbox.url" :download="lightbox.name" data-testid="home-image-download"><Download :size="14" />下载原图</a>
      </div>
    </div>

    <div v-if="referenceDialogOpen" class="source-chat-home__reference-dialog" role="dialog" aria-modal="true" aria-labelledby="reference-dialog-title" data-testid="home-reference-dialog" @click.self="referenceDialogOpen = false">
      <div class="source-chat-home__reference-panel">
        <div class="source-chat-home__reference-head"><strong id="reference-dialog-title">添加参考文件</strong><button type="button" aria-label="关闭添加参考文件" @click="referenceDialogOpen = false"><X :size="18" /></button></div>
        <div class="source-chat-home__reference-tabs" role="tablist" aria-label="参考文件来源">
          <button type="button" role="tab" :aria-selected="referenceTab === 'local'" :class="{ active: referenceTab === 'local' }" data-testid="reference-tab-local" @click="referenceTab = 'local'"><UploadCloud :size="16" />本地文件</button>
          <button type="button" role="tab" :aria-selected="referenceTab === 'knowledge'" :class="{ active: referenceTab === 'knowledge' }" data-testid="reference-tab-knowledge" @click="referenceTab = 'knowledge'"><FolderOpen :size="16" />知识中心</button>
        </div>
        <div v-if="referenceTab === 'local'" class="source-chat-home__reference-local">
          <button type="button" data-testid="reference-choose-local" @click="fileInput?.click()"><UploadCloud :size="30" /><strong>点击选择本地文件</strong><span>支持文档、图片、表格等格式，最多 10 个</span></button>
          <small>也可以直接将文件拖入输入框或粘贴</small>
        </div>
        <div v-else class="source-chat-home__reference-list" data-testid="reference-knowledge-list">
          <button v-for="reference in knowledgeReferences" :key="reference.id" type="button" :disabled="attachments.some(item => item.name === reference.name)" @click="addKnowledgeReference(reference)">
            <FileText :size="18" /><span><strong>{{ reference.name }}</strong><small>{{ reference.scope }} · {{ formatSize(reference.size) }}</small></span><Plus :size="16" />
          </button>
        </div>
        <div class="source-chat-home__reference-footer"><span>已添加 {{ attachments.length }}/10 个文件</span><button type="button" @click="referenceDialogOpen = false">完成</button></div>
      </div>
    </div>

    <QuickPromptPanel
      :open="managerOpen"
      :prompts="quickPrompts"
      @close="managerOpen = false"
      @created="createQuickPrompt"
      @updated="updateQuickPrompt"
      @deleted="deleteQuickPrompt"
    />
    <CaseTemplateDialogs
      :detail="caseDetail"
      @close-detail="caseDetail = null"
      @use="useCase"
    />
    </div>
  </section>
</template>

<style scoped>
.source-chat-home {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 100%;
  overflow: auto;
  padding: max(32px, calc(50vh - 301px)) 24px 40px;
  color: #111;
  font-family: var(--figma-font-family);
}

.source-chat-home__inner {
  width: min(800px, 100%);
  margin: 0 auto;
}

.source-chat-home__welcome {
  position: relative;
  height: 50px;
  text-align: center;
}

.source-chat-home__slogan {
  display: block;
  width: 386px;
  max-width: calc(100% - 74px);
  height: 36px;
  margin: 0 auto;
  object-fit: contain;
}

.source-chat-home__mascot {
  position: absolute;
  right: 28px;
  bottom: calc(100% - 1px);
  z-index: 1;
  width: 68px;
  height: 68px;
  object-fit: contain;
  pointer-events: none;
}

@media (max-width: 900px) {
  .source-chat-home__mascot {
    display: none;
  }
}

.source-chat-home__modes {
  display: flex;
  width: max-content;
  min-width: 306px;
  height: 38px;
  box-sizing: border-box;
  align-items: center;
  gap: 0;
  margin: 24px auto 0;
  border-radius: 24px;
  padding: 3px;
  background: #f7f7f9;
}

.source-chat-home__modes.has-hint { margin-bottom: 8px; }
.source-chat-home__modes.is-daily { margin-bottom: 0; }
.source-chat-home__mode-hint {
  margin: 16px auto 0;
  color: #999;
  font-size: 12px;
  text-align: center;
}

.source-chat-home__modes button {
  display: inline-flex;
  height: 32px;
  min-width: 100px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 0;
  border-radius: 16px;
  padding: 5px 12px;
  background: transparent;
  color: #444;
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
  transition:
    background-color 150ms ease,
    box-shadow 150ms ease,
    color 150ms ease;
}

.source-chat-home__modes button.active {
  background: #fff;
  box-shadow: rgba(0, 0, 0, 0.16) 0 4px 16px -4px;
  color: #111;
  font-weight: 500;
}

.source-chat-home__composer {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  box-sizing: border-box;
  min-height: 150px;
  height: auto;
  flex-direction: column;
  margin-top: 64px;
  border: 0;
  border-radius: 24px;
  padding: 12px;
  background: #fff;
  box-shadow: rgba(0, 0, 0, 0.06) 0 2px 16px 0, rgb(222, 222, 222) 0 0 0 0.5px inset;
}

.source-chat-home__quick-start + .source-chat-home__composer {
  margin-top: 0;
  top: 38px;
}

.source-chat-home__composer:focus-within {
  box-shadow: rgba(0, 0, 0, 0.08) 0 2px 16px 0, rgb(222, 222, 222) 0 0 0 0.5px inset;
}

.source-chat-home__composer textarea {
  display: block;
  width: 100%;
  height: auto;
  min-height: 100px;
  max-height: 208px;
  box-sizing: border-box;
  resize: none;
  border: 0;
  padding: 0 2px;
  background: transparent;
  color: #222;
  font: inherit;
  font-size: 15px;
  line-height: 26px;
  overflow-y: auto;
  outline: none;
}

.source-chat-home__composer textarea::placeholder {
  color: #bebebe;
}

.source-chat-home__composer textarea.is-preview {
  color: #bebebe;
  cursor: default;
}

.source-chat-home__toolbar {
  display: flex;
  height: 32px;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 12px;
}

.source-chat-home__toolbar button {
  border: 0;
  font: inherit;
  cursor: pointer;
}

.source-chat-home__icon-button {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border-radius: 50%;
  background: transparent;
  color: #333;
}

.source-chat-home__icon-button:hover {
  background: #f5f5f5;
}

.source-chat-home__network {
  display: flex;
  height: 32px;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  border-radius: 8px;
  padding: 0 10px;
  background: transparent;
  color: #777;
  font-size: 12px !important;
  white-space: nowrap;
}

.source-chat-home__network.is-enabled {
  background: #eef5ff;
  color: #3b75d6;
}

.source-chat-home__send {
  display: grid;
  width: 32px;
  height: 32px;
  margin-left: auto;
  place-items: center;
  border: 0;
  border-radius: 24px;
  background: #edf6ff;
  color: #246ec9;
}

.source-chat-home__send:disabled {
  background: #a3a3a3;
  color: #fff;
  cursor: default;
}

.source-chat-home__quick-start {
  position: sticky;
  top: 0;
  z-index: 19;
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 32px 0 0;
  padding-bottom: 12px;
  background: #fff;
}

.source-chat-home__quick-start-groups {
  display: flex;
  align-items: center;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.source-chat-home__quick-start-groups::-webkit-scrollbar {
  display: none;
}

.source-chat-home__quick-start-groups button {
  position: relative;
  display: inline-flex;
  height: 36px;
  flex: 0 0 auto;
  align-items: center;
  border: 1px solid #e7e7e9;
  border-radius: 999px;
  padding: 0 13px;
  background: #fff;
  color: #33373d;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease,
    color 150ms ease;
}

.source-chat-home__quick-start-groups button:hover {
  border-color: #d6d7db;
  background: #fafafa;
  color: #111111;
}

.source-chat-home__quick-start-groups button.active {
  border-color: #111111;
  background: #111111;
  color: #fff;
  font-weight: 500;
}

.source-chat-home__bubbles,
.source-chat-home__expert-shortcuts {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}

.source-chat-home__pill-viewport {
  position: relative;
  min-width: 0;
  flex: 1 1 auto;
}

.source-chat-home__pill-list {
  display: flex;
  min-width: 0;
  flex-wrap: nowrap;
  gap: 10px;
  overflow-x: auto;
  padding: 2px;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}

.source-chat-home__pill-list::-webkit-scrollbar {
  display: none;
}

.source-chat-home__pill-list > * {
  scroll-snap-align: start;
}

.source-chat-home__pill-arrow {
  position: absolute;
  top: 50%;
  z-index: 2;
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  transform: translateY(-50%);
  border: 1px solid #e8eaee;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.96);
  color: #3d434d;
  box-shadow: 0 4px 12px rgba(20, 22, 26, 0.1);
  cursor: pointer;
  transition: opacity 150ms ease, background-color 150ms ease;
}

.source-chat-home__pill-arrow--prev {
  left: -11px;
}

.source-chat-home__pill-arrow--next {
  right: -11px;
}

.source-chat-home__pill-arrow:hover:not(:disabled) {
  background: #fff2e9;
  color: #e85a0c;
}

.source-chat-home__pill-arrow:disabled {
  opacity: 0;
  pointer-events: none;
}

.source-chat-home__prompt-pill {
  display: inline-flex;
  height: 34px;
  flex: 0 0 auto;
  align-items: center;
  gap: 7px;
  border: 1px solid #e6e6e6;
  border-radius: 999px;
  padding: 0 15px;
  background: #fff;
  color: #222;
  font: inherit;
  font-size: 13px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    background-color 140ms ease,
    box-shadow 140ms ease;
}

.source-chat-home__prompt-pill:hover {
  border-color: #c9ccd1;
  background: #fcfcfc;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
}

.source-chat-home__prompt-custom {
  display: inline-flex;
  align-items: center;
  height: 16px;
  border-radius: 4px;
  padding: 2px 4px;
  background: #fff4e7;
  color: #ee8700;
  font-size: 10px;
  font-weight: 500;
  line-height: 12px;
}

.source-chat-home__prompt-pill em {
  border-radius: 4px;
  padding: 1px 4px;
  background: #fff2e9;
  color: #e85a0c;
  font-size: 10px;
  font-style: normal;
  font-weight: 600;
}

.source-chat-home__prompt-pill-arrow {
  flex: 0 0 auto;
  color: #b7bbc2;
}

.source-chat-home__prompt-pill--manage {
  width: 34px;
  justify-content: center;
  margin-left: auto;
  border-color: transparent;
  padding: 0;
  background: transparent;
  color: #c5c9cf;
}

.source-chat-home__prompt-pill--manage:hover {
  border-color: #e6e6e6;
  background: #fafafa;
  box-shadow: none;
  color: #7a808a;
}

.source-chat-home__bubbles-empty {
  margin: 0;
  padding: 10px 0;
  color: #9aa1ac;
  font-size: 12.5px;
}

.source-chat-home__cases-empty {
  margin: 0;
  padding: 26px 0;
  color: #9aa1ac;
  font-size: 12.5px;
  text-align: center;
}

.source-chat-home__cases {
  margin-top: 28px;
}

.source-chat-home__cases-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
}

.source-chat-home__cases-head strong {
  color: #2f3338;
  font-size: 16px;
  font-weight: 600;
}

.source-chat-home__case-viewport {
  position: relative;
}

.source-chat-home__case-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding: 0 0 8px;
  scrollbar-width: none;
  scroll-snap-type: x proximity;
}

.source-chat-home__case-row :deep(.case-card) {
  flex: 0 0 calc((100% - 24px) / 4);
}

@media (max-width: 720px) {
  .source-chat-home__case-row :deep(.case-card) {
    flex-basis: calc((100% - 8px) / 2);
  }
}

.source-chat-home__case-row::-webkit-scrollbar {
  display: none;
}

.source-chat-home__case-arrow {
  position: absolute;
  top: 50%;
  z-index: 2;
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  transform: translateY(-50%);
  border: 1px solid #e8eaee;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.96);
  color: #3d434d;
  box-shadow: 0 4px 12px rgba(20, 22, 26, 0.1);
  cursor: pointer;
  transition: opacity 150ms ease, background-color 150ms ease;
}

.source-chat-home__case-arrow--prev {
  left: -10px;
}

.source-chat-home__case-arrow--next {
  right: -10px;
}

.source-chat-home__case-arrow:hover:not(:disabled) {
  background: #fff2e9;
  color: #e85a0c;
}

.source-chat-home__case-arrow:disabled {
  opacity: 0;
  pointer-events: none;
}

.source-chat-home__expert-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 12px;
  row-gap: 8px;
}

.source-chat-home__expert-area {
  margin-top: 14px;
  max-height: 372px;
  overflow: auto;
  border-radius: 12px;
  scrollbar-width: none;
}
.source-chat-home__expert-area::-webkit-scrollbar {
  display: none;
}

.source-chat-home__expert-sticky {
  position: sticky;
  z-index: 4;
  top: 0;
  padding-bottom: 10px;
  background: #fff;
}

.source-chat-home__expert-toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
}
.source-chat-home__expert-toolbar > .source-chat-home__expert-tabs {
  min-width: 0;
  flex: 1;
}
.source-chat-home__expert-toolbar > .source-chat-home__expert-search {
  flex: 0 0 248px;
  margin-bottom: 4px;
}

.source-chat-home__expert-search {
  display: flex;
  width: 248px;
  height: 32px;
  align-items: center;
  gap: 7px;
  border: 1px solid #e3e3e3;
  border-radius: 8px;
  padding: 0 9px;
  color: #999;
}
.source-chat-home__expert-search input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  font: 12px inherit;
}
.source-chat-home__expert-search button {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #999;
}
.source-chat-home__expert-search-toggle {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  transition:
    background 140ms ease,
    color 140ms ease;
}
.source-chat-home__expert-search-toggle:hover {
  background: #f2f3f5;
  color: #111111;
}
.source-chat-home__expert-search-toggle.is-active {
  color: #111111;
}
.source-chat-home__expert-tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;
}
.source-chat-home__expert-tabs::-webkit-scrollbar {
  display: none;
}
.source-chat-home__expert-tabs button {
  height: 30px;
  flex: 0 0 auto;
  border: 0;
  border-radius: 999px;
  padding: 0 12px;
  background: transparent;
  color: #6b7280;
  font: 13px inherit;
  cursor: pointer;
  transition:
    background 140ms ease,
    color 140ms ease;
}
.source-chat-home__expert-tabs button:hover {
  background: #f2f3f5;
  color: #2c313a;
}
.source-chat-home__expert-tabs button.active {
  background: #eef0f3;
  color: #111111;
  font-weight: 600;
}

.source-chat-home__expert-card { position: relative; min-width: 0; border: 1px solid #ededed; border-radius: 14px; background: #fff; }
.source-chat-home__expert-grid .source-chat-home__expert-main {
  display: flex;
  min-width: 0;
  width: 100%;
  min-height: 74px;
  align-items: center;
  gap: 10px;
  border: 0;
  border-radius: 12px;
  padding: 9px 12px;
  background: #fff;
  color: #111;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 140ms ease,
    box-shadow 140ms ease,
    transform 140ms ease;
}

.source-chat-home__expert-card:hover {
  transform: translateY(-1px);
  border-color: #d6d6d6;
  box-shadow: 0 5px 16px rgba(0, 0, 0, 0.07);
}

.source-chat-home__expert-grid img {
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  border-radius: 10px;
  background: #f7f7f7;
  object-fit: cover;
}

.source-chat-home__expert-grid .source-chat-home__expert-copy {
  display: grid;
  flex: 1;
  grid-template-rows: 22px 18px;
  gap: 2px;
  min-width: 0;
}

.source-chat-home__expert-grid strong,
.source-chat-home__expert-description {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.source-chat-home__expert-line {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
}

.source-chat-home__expert-grid strong {
  min-width: 0;
  flex: 1;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}

.source-chat-home__expert-open {
  flex: 0 0 auto;
  color: #9aa1ab;
  transition: color 140ms ease;
}

.source-chat-home__expert-card:hover .source-chat-home__expert-open {
  color: #111111;
}
.source-chat-home__expert-description {
  display: block;
  color: #858b96;
  font-size: 12px;
  line-height: 18px;
  cursor: help;
}
.source-chat-home__expert-empty {
  display: grid;
  min-height: 190px;
  place-items: center;
  align-content: center;
  gap: 8px;
  color: #aaa;
}
.source-chat-home__expert-empty strong {
  color: #555;
  font-size: 13px;
}
.source-chat-home__expert-empty button {
  border: 0;
  background: transparent;
  color: #1677ff;
  font: 12px inherit;
}

.source-chat-home__input-line { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.source-chat-home__input-line textarea { flex: 1; min-width: 0; width: 0; min-height: 26px; height: auto; }
.source-chat-home__expert-summary { flex: 0 1 auto; max-width: 42%; margin-top: 1px; }
.source-chat-home__expert-arrow { position: absolute; right: 13px; top: 14px; color: #27313d; }
.source-chat-home__expert-copy { padding-right: 14px; }


.source-chat-home__selected-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.source-chat-home__selected-chip {
  display: inline-flex;
  max-width: 100%;
  white-space: nowrap;
  height: 28px;
  align-items: center;
  gap: 7px;
  border: 0;
  border-radius: 14px;
  padding: 0 8px 0 4px;
  background: #111111;
  color: #fff;
  font-size: 12.5px;
  font-weight: 500;
}

.selected-expert-name { overflow: hidden; text-overflow: ellipsis; }
.source-chat-home__selected-chip img {
  width: 22px;
  height: 22px;
  flex: 0 0 22px;
  border-radius: 50%;
  object-fit: cover;
}

.source-chat-home__expert-shortcuts {
  justify-content: flex-start;
}

@media (max-width: 760px) {
  .source-chat-home {
    padding: 58px 12px 32px;
  }

  .source-chat-home__mascot {
    right: -4px;
    width: 78px;
    height: 78px;
  }

  .source-chat-home__modes {
    margin-top: 4px;
  }

  .source-chat-home__expert-grid {
    grid-template-columns: 1fr;
  }
}

@media (min-width: 761px) and (max-width: 1100px) {
  .source-chat-home__expert-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.source-chat-home__selected-chip button{display:grid;place-items:center;border:0;background:transparent;color:inherit;cursor:pointer;padding:2px}.source-chat-home__expert-empty p{color:#7b8592;font-size:13px}.source-chat-home__expert-grid button:disabled{opacity:.55;cursor:not-allowed}

/* 首页对话附件：图片缩略图 / 灯箱 */
.source-chat-home__file-input { display: none; }

.source-chat-home__hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 2px 3px 0;
  color: #c0392b;
  font-size: 11px;
  line-height: 16px;
}

.source-chat-home__attachments {
  display: flex;
  max-height: 116px;
  flex-wrap: wrap;
  gap: 6px;
  overflow-y: auto;
  margin: 4px 0 2px;
  padding: 2px 0;
}

.source-chat-home__attachment {
  display: flex;
  height: 44px;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  border: 1px solid #ededed;
  border-radius: 10px;
  padding: 0 6px 0 4px;
  background: #fafafa;
  font-size: 11px;
}

.source-chat-home__thumb {
  display: grid;
  width: 34px;
  height: 34px;
  flex: 0 0 34px;
  place-items: center;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  padding: 0;
  background: #eee;
  cursor: pointer;
}

.source-chat-home__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.source-chat-home__att-icon {
  display: grid;
  width: 30px;
  height: 30px;
  flex: 0 0 30px;
  place-items: center;
  border-radius: 8px;
  background: #eef4ff;
  color: #376fd0;
}

.source-chat-home__att-name {
  max-width: 150px;
  overflow: hidden;
  color: #333;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-chat-home__att-size { flex: 0 0 auto; color: #a1a1aa; }

.source-chat-home__att-tag {
  flex: 0 0 auto;
  border-radius: 4px;
  padding: 3px 5px;
  background: #f6f6f6;
  color: #888;
  font-size: 12px;
  line-height: 1.4;
}

.source-chat-home__att-action {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 3px;
  border: 1px solid #dbe7f8;
  border-radius: 6px;
  padding: 3px 7px;
  background: #fff;
  color: #246ec9;
  font: inherit;
  font-size: 11px;
  text-decoration: none;
  cursor: pointer;
}

.source-chat-home__att-action:hover { background: #eef5ff; }

.source-chat-home__att-remove {
  display: grid;
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #999;
  cursor: pointer;
}

.source-chat-home__att-remove:hover { background: #eee; color: #333; }

.source-chat-home__lightbox {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  background: rgba(17, 17, 17, 0.78);
}

.source-chat-home__lightbox img {
  max-width: 86vw;
  max-height: 78vh;
  border-radius: 8px;
  background: #fff;
  object-fit: contain;
}

.source-chat-home__lightbox-caption { color: #fff; font-size: 13px; }
.source-chat-home__lightbox-footer { display:flex; width:min(720px,calc(100vw - 72px)); align-items:center; justify-content:space-between; gap:16px; }
.source-chat-home__lightbox-footer a { display:inline-flex; flex:0 0 auto; align-items:center; gap:5px; border-radius: 8px; padding:7px 10px; color:#fff; background:rgba(255,255,255,.14); font-size:12px; text-decoration:none; }

.source-chat-home__lightbox-close {
  position: absolute;
  top: 20px;
  right: 24px;
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  cursor: pointer;
}

.source-chat-home__query-start{max-width:800px;margin:22px auto 0}
.source-chat-home__query-head{display:flex;align-items:center;justify-content:space-between}
.source-chat-home__query-head strong{font-size:16px;font-weight:600;line-height:24px}
.source-chat-home__query-head button{display:inline-flex;align-items:center;gap:5px;border:0;border-radius:6px;padding:5px 8px;background:transparent;color:#666;font:inherit;font-size:12px;cursor:pointer}.source-chat-home__query-head button:hover{background:#f7f7f9}
.source-chat-home__query-tabs{display:flex;gap:4px;margin:12px 0}
.source-chat-home__query-tabs button{height:28px;border:0;border-radius:6px;padding:0 12px;background:#f7f7f9;color:#666;font:inherit;font-size:13px;cursor:pointer}.source-chat-home__query-tabs button.active{background:#e8f1ff;color:#0066ff}
.source-chat-home__query-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.source-chat-home__query-grid button{display:flex;min-width:0;height:56px;align-items:center;gap:10px;border:1px solid #eaeaea;border-radius:12px;padding:0 14px;background:#fff;color:#333;font:inherit;font-size:13px;text-align:left;cursor:pointer}.source-chat-home__query-grid button:hover{border-color:#b9d4ff;background:#fafdff}.source-chat-home__query-grid button>svg:first-child{flex:0 0 auto;color:#0066ff}.source-chat-home__query-grid button>svg:last-child{flex:0 0 auto;margin-left:auto;color:#999}.source-chat-home__query-grid span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.source-chat-home__char-count{margin-left:auto;color:#bebebe;font-size:12px;line-height:20px;white-space:nowrap}
.source-chat-home__send:disabled{background:#a3a3a3;color:#fff}
.source-chat-home__send:not(:disabled){background:#0066ff;color:#fff}
.source-chat-home__send:not(:disabled):hover{background:#0052cc}
.source-chat-home__reference-dialog{position:fixed;inset:0;z-index:1050;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.45)}
.source-chat-home__reference-panel{width:min(560px,100%);overflow:hidden;border-radius:16px;background:#fff;box-shadow:0 16px 48px rgba(0,0,0,.16)}
.source-chat-home__reference-head{display:flex;height:64px;align-items:center;justify-content:space-between;padding:0 24px;border-bottom:1px solid #eaeaea}.source-chat-home__reference-head strong{font-size:16px;font-weight:600}.source-chat-home__reference-head button{display:grid;width:32px;height:32px;place-items:center;border:0;border-radius:8px;background:transparent;color:#666;cursor:pointer}.source-chat-home__reference-head button:hover{background:#f7f7f9}
.source-chat-home__reference-tabs{display:flex;gap:24px;padding:0 24px;border-bottom:1px solid #eaeaea}.source-chat-home__reference-tabs button{position:relative;display:flex;height:48px;align-items:center;gap:7px;border:0;background:transparent;color:#666;font:inherit;font-size:14px;cursor:pointer}.source-chat-home__reference-tabs button.active{color:#0066ff;font-weight:500}.source-chat-home__reference-tabs button.active:after{position:absolute;right:0;bottom:0;left:0;height:2px;background:#0066ff;content:''}
.source-chat-home__reference-local{display:flex;min-height:280px;align-items:center;justify-content:center;flex-direction:column;gap:10px;padding:24px}.source-chat-home__reference-local>button{display:flex;width:100%;height:210px;align-items:center;justify-content:center;flex-direction:column;gap:10px;border:1px dashed #d5d5d5;border-radius:12px;background:#fafafa;color:#666;font:inherit;cursor:pointer}.source-chat-home__reference-local>button:hover{border-color:#0066ff;background:#f7faff}.source-chat-home__reference-local strong{color:#111;font-size:14px;font-weight:500}.source-chat-home__reference-local span,.source-chat-home__reference-local small{color:#999;font-size:12px}
.source-chat-home__reference-list{max-height:320px;min-height:280px;overflow:auto;padding:12px 24px}.source-chat-home__reference-list>button{display:flex;width:100%;align-items:center;gap:12px;border:0;border-radius:10px;padding:12px;background:transparent;color:#333;font:inherit;text-align:left;cursor:pointer}.source-chat-home__reference-list>button:hover:not(:disabled){background:#f7f7f9}.source-chat-home__reference-list>button:disabled{opacity:.45;cursor:default}.source-chat-home__reference-list>button>span{display:flex;min-width:0;flex:1;flex-direction:column;gap:3px}.source-chat-home__reference-list strong{overflow:hidden;font-size:14px;font-weight:400;white-space:nowrap;text-overflow:ellipsis}.source-chat-home__reference-list small{color:#999;font-size:12px}
.source-chat-home__reference-footer{display:flex;height:64px;align-items:center;justify-content:space-between;padding:0 24px;border-top:1px solid #eaeaea}.source-chat-home__reference-footer span{color:#999;font-size:12px}.source-chat-home__reference-footer button{height:34px;border:0;border-radius:8px;padding:0 18px;background:#0066ff;color:#fff;font:inherit;font-size:14px;cursor:pointer}
.source-chat-home__expert-card{border-radius:16px}.source-chat-home__expert-grid .source-chat-home__expert-main{height:74px;min-height:74px;border-radius:16px;padding:9px 12px}.source-chat-home__expert-grid img{width:40px;height:40px;flex-basis:40px;border-radius:10px}
.source-chat-home__expert-tabs{gap:2px;padding:0;background:transparent;border-radius:0}.source-chat-home__expert-tabs button{height:32px;border:0;border-radius:8px;padding:0 14px;background:transparent;color:#565c66;font-size:14px}.source-chat-home__expert-tabs button:hover{background:#f5f6f8;color:#111111}.source-chat-home__expert-tabs button.active{background:#f4f5f7;color:#111111;font-weight:600;box-shadow:none}
@media(max-width:720px){.source-chat-home{padding:24px 16px 32px}.source-chat-home__query-grid{grid-template-columns:1fr}.source-chat-home__expert-grid{grid-template-columns:1fr}.source-chat-home__char-count{display:none}.source-chat-home__reference-dialog{padding:16px}}
</style>





