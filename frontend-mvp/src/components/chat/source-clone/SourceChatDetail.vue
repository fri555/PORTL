<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { routeLocationKey } from 'vue-router'
import {
  ArrowUp,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  CirclePause,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Globe2,
  Image as ImageIcon,
  Link2,
  PanelRight,
  Pencil,
  Plus,
  Play,
  Presentation,
  ShieldCheck,
  Share2,
  Timer,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-vue-next'
import { expertAgents as agents, getHistoricalExpert } from '@/utils/expertPrototypeStore'
import { dailyAssistant } from '@/mock/agents'
import { ElMessage } from 'element-plus'
import ExpertMentionMenu from './ExpertMentionMenu.vue'
import { useExpertCatalog, isExpertAvailable } from '@/composables/useExpertCatalog'
import { useExpertMention } from '@/composables/useExpertMention'
import AnswerCitations from './AnswerCitations.vue'
import ArtifactPanel from './ArtifactPanel.vue'
import UserMessageBubble from './UserMessageBubble.vue'
import ConversationAutomationCard from './ConversationAutomationCard.vue'
import { getAvailableAutomationSubject, isAutomationRequest, parseAutomationSchedule } from '@/utils/conversationAutomation'
import { getPendingHomeAttachments, type HomeAttachmentMeta } from '@/composables/useHomeAttachments'
import InlineExecutionTrace from './InlineExecutionTrace.vue'
import ExpertTodoProgress from './ExpertTodoProgress.vue'
import { citationSources, citedParagraphs, dailySource } from '@/mock/citations'
import type { CitationPreviewLoader } from '@/types/citation'
import type { KnowledgeRole } from '@/types/knowledge-permission'
import FollowUpPlan from './FollowUpPlan.vue'
import TaskStallReminder from './TaskStallReminder.vue'
import ApprovalModeControl, { type ApprovalMode } from './ApprovalModeControl.vue'
import { readPrototypeChatValue, writePrototypeChatValue } from '@/utils/prototypeChatStore'
import { clearSessionRuntime, markSessionBackground, markSessionForeground, markSessionRunning, SESSION_EXECUTION_DURATION_MS } from '@/utils/sessionRuntime'
import { recordExpertSuccessfulSend } from '@/utils/expertSendRecent'

const props = defineProps<{ sessionId: string; agentId?: string; initialPrompt?: string; approvalMode?: ApprovalMode; persistState?: boolean }>()
const emit = defineEmits<{ share: [] }>()

const route = inject(routeLocationKey, null)
const routeLocation = route?.fullPath ?? window.location.href
const demoQuery = new URLSearchParams(routeLocation.split('?')[1]?.split('#')[0] ?? '')
const assetBase = import.meta.env.BASE_URL
const taskFilesOpen = ref(false)
const artifactFullscreen = ref(false)
const citationPanelOpen = ref(false)
const citationExplorer = ref<InstanceType<typeof AnswerCitations> | null>(null)
const isCitationDemo = computed(() => props.sessionId.startsWith('citation-'))
const previewPermission = demoQuery.get('permissionRole') as KnowledgeRole | null
const knowledgePreviewRole: KnowledgeRole = ['OWNER', 'MANAGER', 'EDITOR', 'DOWNLOADER', 'READER'].includes(previewPermission ?? '') ? previewPermission! : 'DOWNLOADER'
const answerSources = computed(() => {
  if (!isCitationDemo.value) return [{ ...dailySource, permissionRole: knowledgePreviewRole }]
  if (props.sessionId === 'citation-empty') return []
  return citationSources.filter((_, index) => props.sessionId !== 'citation-missing-metadata' || index !== 0).map((source, index) => ({
    ...source,
    ...(source.type === 'knowledge' ? { permissionRole: knowledgePreviewRole } : {}),
    ...(props.sessionId === 'citation-web-missing' && source.type === 'web' ? { title:'', origin:'', url:'', publishedAt:'', capturedAt:'', summary:'' } : {}),
    access: props.sessionId === 'citation-restricted' && index === 0 ? 'forbidden' as const : source.access,
  }))
})
const answerParagraphs = computed(() => props.sessionId === 'citation-empty' ? [{ text:'这是一条没有使用外部知识或网页来源的回答示例。', citations:[] }] : isCitationDemo.value ? citedParagraphs : [{ text: '已为你汇总当前授权范围内的日程和待办，以下为示例内容。', citations: [{ sourceId: dailySource.id, fragmentId: 'daily-items' }] }])
const previewAttempts = new Map<string, number>()
const loadCitationPreview: CitationPreviewLoader = async source => {
  const attempt = previewAttempts.get(source.id) ?? 0
  previewAttempts.set(source.id, attempt + 1)
  if (props.sessionId === 'citation-failure' && source.type === 'knowledge' && attempt === 0) throw new Error('Preview unavailable')
  return source.fragments
}
function onCitationPanel(open: boolean) { citationPanelOpen.value = open; if (open) taskFilesOpen.value = false }
function openTaskFiles() { citationExplorer.value?.closePanel(false); taskFilesOpen.value = true }
function toggleTaskFiles() {
  if (taskFilesOpen.value) {
    taskFilesOpen.value = false
    artifactFullscreen.value = false
    return
  }
  openTaskFiles()
}
// 全屏预览浮层覆盖整个工作区，先收起溯源面板，避免出现无法点击的浮层。
function onArtifactFullscreen(value: boolean) {
  artifactFullscreen.value = value
  if (value) citationExplorer.value?.closePanel(false)
}

// 消息导航轨：每条提问和每段内容一个短横标记，悬停出预览卡，点击滚到对应位置。
const anchorHover = ref(-1)
interface AnchorItem { id: string; label: string; preview: string }
const anchorItems = computed<AnchorItem[]>(() => {
  const items: AnchorItem[] = [{ id: 'anchor-msg-0', label: '本次提问', preview: title.value }]
  followUps.value.forEach((turn, index) => {
    items.push({ id: `anchor-msg-${index + 1}`, label: turn.interjected ? `插话 ${index + 1}` : `第 ${index + 1} 次追问`, preview: turn.text })
  })
  if (isDwsAction.value) {
    items.push({ id: 'dws-anchor-auth', label: '钉钉授权', preview: '钉钉账号授权' })
    if (dwsStage.value !== 'auth') items.push({ id: 'dws-anchor-confirm', label: '操作确认', preview: '确认后才会创建待办' })
    return items
  }
  if (isExpert.value) {
    items.push({ id: 'anchor-data', label: '阶段状态', preview: '阶段状态与执行过程' })
    if (planStatus.value === 'done') items.push({ id: 'anchor-report', label: '出报告', preview: '出报告 · 文件呈现示例' })
    return items
  }
  items.push({ id: 'anchor-calendar', label: '今日日程', preview: '今日日程 · 时间、主题、参与人' })
  items.push({ id: 'anchor-todo', label: '待办事项', preview: '待办事项 · 状态与截止时间' })
  items.push({ id: 'anchor-note', label: '补充说明', preview: '补充说明 · 口径与来源' })
  return items
})
function anchorPreviewText(item: AnchorItem): string {
  const text = item.preview.replace(/\s+/g, ' ').trim()
  return text.length > 22 ? `${text.slice(0, 22)}…` : text
}
function scrollToAnchor(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// 产物栏打开或引用预览展开时，右侧快捷跳转保持可用；窄屏折叠为可展开入口。
const narrowScreen = ref(false)
const anchorExpanded = ref(false)
function updateNarrow() { narrowScreen.value = window.innerWidth <= 900 }
onMounted(() => {
  updateNarrow()
  window.addEventListener('resize', updateNarrow)
  window.addEventListener('tianma:session-terminated', onSessionTerminated as EventListener)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', updateNarrow)
  window.removeEventListener('tianma:session-terminated', onSessionTerminated as EventListener)
})

// 首页发送的图片附件：会话内可点开灯箱并下载原图。
const homeImages = computed(() => getPendingHomeAttachments().filter(item => item.kind === 'image' && !!item.dataUrl))
const lightbox = ref<HomeAttachmentMeta | null>(null)
function downloadImage(item: HomeAttachmentMeta) {
  if (!item.dataUrl) return
  const anchor = document.createElement('a')
  anchor.href = item.dataUrl
  anchor.download = item.name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
const prompt = ref('')
const input = ref<HTMLTextAreaElement | null>(null)
const { availableExperts } = useExpertCatalog()
// Preserve the stored ID even when an expert is no longer selectable.
const pendingExpertId = ref('')
const pendingExpert = computed(() => getHistoricalExpert(pendingExpertId.value))
const pendingExpertName = computed(() => pendingExpert.value?.name || (pendingExpertId.value ? '历史专家（暂不可用）' : ''))
const followUps = ref<{ id: number; text: string; expert: string; expertId?: string; usesExpert: boolean; time: string; templateLabel: string; interjected?: boolean; interjectStatus?: 'pending' | 'accepted' | 'unprocessed'; automationRequest?: string; automationSupplement?: boolean }[]>([])
type SendMode = 'queue' | 'interject'
type DeliveryStatus = 'queued' | 'started' | 'processed' | 'unprocessed'
interface QueuedMessage {
  id: number
  text: string
  expert: string
  expertId?: string
  usesExpert: boolean
  time: string
  templateLabel: string
  deliveryStatus: DeliveryStatus
}
const sendMode = ref<SendMode>('queue')
const queuedMessages = ref<QueuedMessage[]>([])
const editingQueueId = ref<number | null>(null)
const queueEditingText = ref('')
const automationPending = ref<Record<string, boolean>>({})
const pendingAutomationKey = computed(() => {
  const latest = [...followUps.value].reverse().find(turn => turn.automationRequest && automationPending.value[String(turn.id)])
  return latest ? String(latest.id) : automationPending.value.initial ? 'initial' : undefined
})
/** 本轮执行中收到的插话条数（执行中插入的消息）。 */
const interjectedCount = computed(() => followUps.value.filter(turn => turn.interjected).length)
const queuedCount = computed(() => queuedMessages.value.filter(turn => turn.deliveryStatus === 'queued').length)
const runningSession = computed(() => planStatus.value === 'running')
const sendActionLabel = computed(() => sendMode.value === 'interject' ? '插话' : '排队')
const followUpRunning = ref(false)
const followUpBlocked = ref(false)
const mention = useExpertMention(prompt, input, availableExperts, agent => { pendingExpertId.value = agent.id })
const { open: mentionOpen, keyword: mentionKeyword, results: mentionResults, allResults: mentionAllResults, activeIndex: mentionIndex, hasMore: mentionHasMore } = mention
function detailKeydown(event: KeyboardEvent) {
  if (mention.keydown(event)) return
  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitFollowUp() }
}
const fixtureUserTime = '2026-10-12 09:01:00'
const fixtureAnswerTime = '2026-10-12 09:01:18'
type PlanStatus = 'waiting' | 'paused' | 'running' | 'awaiting_clarification' | 'awaiting_confirmation' | 'unknown' | 'failed' | 'cancelled' | 'superseded' | 'done'
const allowedDemoStates: PlanStatus[] = ['waiting','paused','running','awaiting_clarification','awaiting_confirmation','unknown','failed','cancelled','superseded','done']
interface PlanClarification { id: string; label: string; required: boolean; value: string; defaultValue?: string; defaultValid?: boolean }
function demoClarifications(): PlanClarification[] {
  switch (demoQuery.get('clarification')) {
    case 'required': return [{ id: 'scope', label: '分析范围', required: true, value: '' }]
    case 'optional-default': return [{ id: 'format', label: '报告格式', required: false, value: '', defaultValue: 'DOCX', defaultValid: true }]
    case 'optional-invalid': return [{ id: 'note', label: '补充说明', required: false, value: '', defaultValue: '未校验内容', defaultValid: false }]
    case 'optional-empty': return [{ id: 'note', label: '补充说明', required: false, value: '' }]
    default: return []
  }
}
const authorizationKind = demoQuery.get('authorization') === 'tool' ? '工具调用' : '对外分享'
const requestedDemoState = demoQuery.get('planState') as PlanStatus
/** 演示参数：拉长单轮执行时长（毫秒），方便演示并行会话、任务中排队与插话；默认 1.8 秒。
 *  URL 参数会写入 sessionStorage，SPA 内切换会话后依然生效（整轮演示使用同一时长）。 */
const execDurationMs = (() => {
  const parse = (raw: unknown) => {
    const num = Number(raw)
    return Number.isFinite(num) && num >= 600 && num <= 60000 ? num : undefined
  }
  const fromUrl = parse(demoQuery.get('execMs'))
  if (fromUrl !== undefined) {
    try { sessionStorage.setItem('tianma.prototype.execMs', String(fromUrl)) } catch { /* 原型：忽略 */ }
    return fromUrl
  }
  try { return parse(sessionStorage.getItem('tianma.prototype.execMs')) } catch { return undefined }
})()
interface FailedExecutionAttempt { version: number; steps: ExecutionStep[] }
interface PrototypePlanSnapshot {
  status: PlanStatus
  startedAt: number | null
  finishedAt: number | null
  attempt: number
  failedAttempts: FailedExecutionAttempt[]
  stoppedSteps: ExecutionStep[] | null
  draft: string
  followUps: typeof followUps.value
  queuedMessages: QueuedMessage[]
  selectedExpertId: string
  officialTemplate: boolean
  dwsStage: 'auth' | 'confirm' | 'done' | 'cancelled'
  clarifications: PlanClarification[]
  clarificationConfirmed: boolean
  authorizationConfirmed: boolean
  initialAutomationRequest?: string
}
const candidateSnapshot = props.persistState ? readPrototypeChatValue<PrototypePlanSnapshot>('plan:' + props.sessionId) : null
const savedPlan = candidateSnapshot && typeof candidateSnapshot.status === 'string' ? candidateSnapshot : null
const initialAutomationRequest = ref(savedPlan?.initialAutomationRequest ?? (isAutomationRequest(props.initialPrompt ?? '') ? props.initialPrompt! : ''))
const automationMessage = computed(() => isAutomationRequest(prompt.value.trim()) || (!!pendingAutomationKey.value && (!!parseAutomationSchedule(prompt.value.trim()) || /^(?:(?:(?:时间|触发规则|执行时间)(?:是|为|[:：])|改为|改成|调整为|换成)\s*)?(?:每天|每日|工作日|每周|每星期|每礼拜|每月)|^(?:执行内容|任务内容)(?:是|为|[:：])/.test(prompt.value.trim()))))
const sendingBlocked = computed(() => !prompt.value.trim() || planStatus.value === 'cancelled' || (!automationMessage.value && (['awaiting_clarification','awaiting_confirmation','unknown'].includes(planStatus.value) || (!runningSession.value && (followUpRunning.value || followUpBlocked.value)))))
function initialPlanStatus(): PlanStatus {
  if (!/expert|bswjqns/.test(props.sessionId)) return 'waiting'
  if (savedPlan) {
    if (!allowedDemoStates.includes(savedPlan.status) || (savedPlan.status === 'running' && (typeof savedPlan.startedAt !== 'number' || !Number.isFinite(savedPlan.startedAt) || savedPlan.startedAt < 0 || savedPlan.startedAt > Date.now()))) return 'unknown'
    return savedPlan.status === 'paused' ? 'waiting' : savedPlan.status
  }
  return allowedDemoStates.includes(requestedDemoState) ? requestedDemoState === 'paused' ? 'waiting' : requestedDemoState : 'waiting'
}
const planStatus = ref<PlanStatus>(initialPlanStatus())
const clarifications = ref<PlanClarification[]>(Array.isArray(savedPlan?.clarifications) ? savedPlan.clarifications.filter(item => item && typeof item.id === 'string' && typeof item.label === 'string' && typeof item.required === 'boolean' && typeof item.value === 'string') : demoClarifications())
const clarificationConfirmed = ref(savedPlan?.clarificationConfirmed === true)
const authorizationRequired = ['tool','business'].includes(demoQuery.get('authorization') ?? '')
const humanAuthorizationRequired = demoQuery.get('humanRequired') === '1'
const authorizationConfirmed = ref(savedPlan?.authorizationConfirmed === true)
const skippedClarifications = computed(() => clarifications.value.filter(item => !item.required))
const missingRequiredClarification = computed(() => clarifications.value.some(item => item.required && !item.value.trim()))
const executionStartedAt = ref<number | null>(savedPlan?.startedAt ?? null)
const executionFinishedAt = ref<number | null>(savedPlan?.finishedAt ?? null)
const executionAttempt = ref(Math.max(1, savedPlan?.attempt ?? 1))
const failedAttempts = ref<FailedExecutionAttempt[]>(Array.isArray(savedPlan?.failedAttempts) ? savedPlan.failedAttempts : [])
const stoppedSteps = ref<ExecutionStep[] | null>(Array.isArray(savedPlan?.stoppedSteps) ? savedPlan.stoppedSteps : null)
const executionNow = ref(Date.now())
let executionClock: number | undefined
if (savedPlan) {
  prompt.value = typeof savedPlan.draft === 'string' ? savedPlan.draft : ''
  followUps.value = Array.isArray(savedPlan.followUps) ? savedPlan.followUps : []
  queuedMessages.value = Array.isArray(savedPlan.queuedMessages) ? savedPlan.queuedMessages : []
  pendingExpertId.value = typeof savedPlan.selectedExpertId === 'string' ? savedPlan.selectedExpertId : ''
}
const planStateLabel = computed(() => ({ waiting:'等待执行', paused:'等待执行', running:'执行中', awaiting_clarification:'待补充', awaiting_confirmation:'待确认', unknown:'结果待核实', failed:'执行失败', cancelled:'已终止', superseded:'已被替代', done:'模拟完成' })[planStatus.value])
const planTitle = computed(() => ({ waiting:'执行计划已就绪', paused:'执行计划已就绪', running:'计划正在执行', awaiting_clarification:'请补充任务信息', awaiting_confirmation:'等待操作确认', unknown:'执行结果待核实', failed:'计划执行失败', cancelled:'执行已停止', superseded:'计划已被替代', done:'执行已完成' })[planStatus.value])
const artifactFailed = ref(demoQuery.get('artifactState') === 'failed')
const artifactRetrying = ref(false)
let executionTimer: number | undefined
const fullPlanOpen = ref(false)
const templateInput = ref<HTMLInputElement | null>(null)
const uploadedTemplateName = ref('')
const templateHintDismissed = ref(false)
const officialTemplate = ref(savedPlan?.officialTemplate ?? (demoQuery.get('template') === 'official'))
const draftOfficialTemplate = ref(false)
const composingNewRequest = computed(() => !!prompt.value.length || !!followUps.value.length || ['done','superseded'].includes(planStatus.value))
const composerTemplate = computed({get:()=>composingNewRequest.value ? draftOfficialTemplate.value : officialTemplate.value, set:value=>{if(composingNewRequest.value)draftOfficialTemplate.value=value;else officialTemplate.value=value}})
const selectedAgent = computed(() => getHistoricalExpert(props.agentId ?? ''))
// The suggestion belongs to the separate context-suggestions feature; this prototype consumes a supplied choice only.
const templateSuggestionAvailable = computed(() => props.sessionId === 'expert-template' || demoQuery.get('templateSuggestion') === '1')
const templateLabel = computed(() => uploadedTemplateName.value || (officialTemplate.value ? '天马集团PPT统一模板-20251119版' : '普通模板'))
const contextSuggestions = ref([
  '把今天的待办按优先级排序',
  '帮我起草经营复盘会议纪要',
  '继续查看本周剩余日程',
])
const dwsStage = ref<'auth' | 'confirm' | 'done' | 'cancelled'>(savedPlan?.dwsStage && ['auth','confirm','done','cancelled'].includes(savedPlan.dwsStage) ? savedPlan.dwsStage : 'auth')
const isDwsAction = computed(() => props.sessionId.includes('dws-action'))

// A conversation keeps the mode selected at creation, including subsequent prop updates.
// Restore persisted approval mode snapshot; default to 'autonomous' when no saved value.
const savedApprovalMode = typeof localStorage !== 'undefined' ? localStorage.getItem('expert_approval_mode_snapshot') : null
const normalizedApprovalMode = ref<ApprovalMode>(
  (savedApprovalMode === 'default' || savedApprovalMode === 'autonomous' ? savedApprovalMode : 'autonomous')
)
// Persist approval mode changes
watch(normalizedApprovalMode, (mode) => {
  localStorage.setItem('expert_approval_mode_snapshot', mode)
})
const isExpert = computed(
  () => props.sessionId.includes('expert') || props.sessionId.includes('bswjqns'),
)
type ExecutionStepStatus = 'waiting' | 'running' | 'done' | 'failed' | 'cancelled'
interface ExecutionStep {
  title: string
  detail: string
  status: ExecutionStepStatus
  duration: string
}
const executionSteps = computed<ExecutionStep[]>(() => {
  if (isDwsAction.value && dwsStage.value === 'auth') return [
    { title: '理解任务', detail: '已识别待办内容、执行人与截止时间', status: 'done', duration: '0.8 秒' },
    { title: '完成账号授权', detail: '需要本人完成钉钉账号授权', status: 'waiting', duration: '—' },
    { title: '创建钉钉待办', detail: '等待授权完成', status: 'waiting', duration: '—' },
  ]
  if (isDwsAction.value && dwsStage.value === 'confirm') return [
    { title: '理解任务', detail: '已识别待办内容、执行人与截止时间', status: 'done', duration: '0.8 秒' },
    { title: '完成账号授权', detail: '钉钉账号已授权', status: 'done', duration: '1.4 秒' },
    { title: '创建钉钉待办', detail: '等待用户确认执行', status: 'waiting', duration: '—' },
  ]
  if (isDwsAction.value && dwsStage.value === 'cancelled') return [
    { title: '理解任务', detail: '已识别待办内容、执行人与截止时间', status: 'done', duration: '0.8 秒' },
    { title: '完成账号授权', detail: '钉钉账号已授权', status: 'done', duration: '1.4 秒' },
    { title: '创建钉钉待办', detail: '用户已取消，待办尚未创建', status: 'cancelled', duration: '—' },
  ]
  if (isDwsAction.value && dwsStage.value === 'done') return [
    { title: '理解任务', detail: '已识别待办内容、执行人与截止时间', status: 'done', duration: '0.8 秒' },
    { title: '完成账号授权', detail: '钉钉账号已授权', status: 'done', duration: '1.4 秒' },
    { title: '创建钉钉待办', detail: '待办创建成功，已同步至待办中心', status: 'done', duration: '0.9 秒' },
  ]
  if (!isExpert.value) return [
    { title: '理解任务', detail: '已识别用户目标与当前会话范围', status: 'done', duration: '0.8 秒' },
    { title: '读取授权资料', detail: '已处理当前账号可访问的信息', status: 'done', duration: '1.6 秒' },
    { title: '生成结果', detail: '已组织并检查回复内容', status: 'done', duration: '0.7 秒' },
  ]
  if (planStatus.value === 'done') {
    const elapsed = executionStartedAt.value === null ? null : Math.max(0, (executionFinishedAt.value ?? executionNow.value) - executionStartedAt.value)
    return [
      { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
      { title: '读取授权资料', detail: '已处理当前账号可访问的信息', status: 'done', duration: elapsed === null ? '4.6 秒' : durationText(Math.min(1200, elapsed)) },
      { title: '生成结果', detail: '已形成结论并检查文件产物', status: 'done', duration: elapsed === null ? '2.1 秒' : durationText(Math.max(0, elapsed - 1200)) },
    ]
  }
  if (planStatus.value === 'failed') return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '读取授权资料', detail: '读取超时，可重试本轮执行', status: 'failed', duration: '3.8 秒' },
    { title: '生成结果', detail: '等待资料处理完成', status: 'waiting', duration: '—' },
  ]
  if (planStatus.value === 'running') {
    const elapsed = Math.max(0, executionNow.value - (executionStartedAt.value ?? executionNow.value))
    return [
      { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
      { title: '读取授权资料', detail: elapsed < 1200 ? '正在读取已授权范围内的资料' : '已处理当前账号可访问的信息', status: elapsed < 1200 ? 'running' : 'done', duration: durationText(Math.min(1200, elapsed)) },
      { title: '生成结果', detail: elapsed < 1200 ? '等待资料处理完成' : '正在形成结论并检查文件产物', status: elapsed < 1200 ? 'waiting' : 'running', duration: elapsed < 1200 ? '—' : durationText(elapsed - 1200) },
    ]
  }
  if (planStatus.value === 'unknown') return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '核实执行结果', detail: '尚未取得可确认的执行结果；核实前不能重复启动', status: 'waiting', duration: '—' },
    { title: '生成结果', detail: '结果未确认，暂不展示成功或文件', status: 'waiting', duration: '—' },
  ]
  if (planStatus.value === 'awaiting_clarification') return [
    { title: '理解任务', detail: '等待用户补充任务信息', status: 'waiting', duration: '—' },
    { title: '读取授权资料', detail: '澄清完成前不执行', status: 'waiting', duration: '—' },
    { title: '生成结果', detail: '等待资料处理完成', status: 'waiting', duration: '—' },
  ]
  if (planStatus.value === 'awaiting_confirmation' && authorizationKind === '工具调用') return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '工具调用', detail: '等待你确认读取已授权资料，本次调用尚未执行', status: 'waiting', duration: '—' },
    { title: '生成结果', detail: '等待工具调用完成', status: 'waiting', duration: '—' },
  ]
  if (planStatus.value === 'awaiting_confirmation') return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '读取授权资料', detail: '已处理当前账号可访问的信息', status: 'done', duration: '4.6 秒' },
    { title: authorizationKind, detail: '等待用户确认操作对象与影响范围', status: 'waiting', duration: '—' },
  ]
  if (planStatus.value === 'cancelled' && stoppedSteps.value) return stoppedSteps.value
  if (planStatus.value === 'cancelled' || planStatus.value === 'superseded') return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '读取授权资料', detail: planStatus.value === 'cancelled' ? '执行已由用户停止' : '已有新计划替代本轮执行', status: 'cancelled', duration: '—' },
    { title: '生成结果', detail: '未执行', status: 'cancelled', duration: '—' },
  ]
  return [
    { title: '理解任务', detail: '已确认目标、范围和输出要求', status: 'done', duration: '1.2 秒' },
    { title: '读取授权资料', detail: '等待计划开始执行', status: 'waiting', duration: '—' },
    { title: '生成结果', detail: '等待资料处理完成', status: 'waiting', duration: '—' },
  ]
})
const completedExecutionSteps = computed(() => executionSteps.value.filter(step => step.status === 'done').length)
const processHeadline = computed(() => {
  if (isDwsAction.value && dwsStage.value === 'auth') return '等待账号授权'
  if (isDwsAction.value && dwsStage.value === 'confirm') return '等待操作确认'
  if (isDwsAction.value && dwsStage.value === 'cancelled') return '已取消'
  if (!isExpert.value || planStatus.value === 'done') return '处理完成'
  return ({ failed: '执行失败', running: '执行中', cancelled: '已终止', superseded: '已被替代', awaiting_confirmation: '等待确认', awaiting_clarification: '等待补充', unknown: '结果待核实', waiting: '计划就绪', paused: '计划就绪' } as Record<PlanStatus, string>)[planStatus.value]
})
const processingDuration = computed(() => durationText(executionSteps.value.reduce((total, step) => total + (parseFloat(step.duration) || 0) * 1000, 0)))
function durationText(milliseconds: number) { return (Math.max(0, milliseconds) / 1000).toFixed(1) + ' 秒' }
function handleDwsAuthorized() {
  if (dwsStage.value === 'auth') dwsStage.value = !humanAuthorizationRequired ? 'done' : 'confirm'
}

const title = computed(() =>
  isDwsAction.value
    ? props.initialPrompt || '帮我创建一个明天下午 3 点提交经营复盘的钉钉待办'
    : isExpert.value
      ? props.initialPrompt || '你能做什么'
      : props.initialPrompt || (isCitationDemo.value ? '制度查询时，如何结合知识库和公开网页？' : '获取下我钉钉上相关信息'),
)
const expertName = computed(() =>
  isExpert.value ? selectedAgent.value?.name || '业务专家' : dailyAssistant.name,
)
const automationSubjectId = computed(() => props.agentId || dailyAssistant.id)
const automationSubjectName = computed(() => selectedAgent.value?.name || (props.agentId && props.agentId !== dailyAssistant.id ? '执行对象暂不可用' : dailyAssistant.name))
const placeholder = computed(() =>
  planStatus.value === 'running'
    ? sendMode.value === 'queue'
      ? '任务执行中，补充消息将排队，当前任务完成后再处理…'
      : '任务执行中，本条消息将作为插话，在当前步骤结束后处理…'
    : isExpert.value
      ? `向${expertName.value}补充任务要求，输入 @ 可切换专家…`
      : '描述你的任务，输入 @ 可快捷选择专家…',
)

function preparePlan() {
  if (!isExpert.value || !['waiting','awaiting_clarification'].includes(planStatus.value)) return
  if (missingRequiredClarification.value) { planStatus.value = 'awaiting_clarification'; return }
  if (normalizedApprovalMode.value === 'autonomous') {
    clarificationConfirmed.value = true
    planStatus.value = 'waiting'
    beginExecution()
    return
  }
  planStatus.value = clarifications.value.length && !clarificationConfirmed.value ? 'awaiting_clarification' : 'waiting'
}
function confirmClarifications() {
  if (planStatus.value !== 'awaiting_clarification' || missingRequiredClarification.value) return
  clarificationConfirmed.value = true
  planStatus.value = 'waiting'
  preparePlan()
}
function finishExecutionClock() {
  if (executionClock) window.clearInterval(executionClock)
  executionClock = undefined
}
function scheduleExecution() {
  window.clearTimeout(executionTimer)
  finishExecutionClock()
  executionNow.value = Date.now()
  const finishesAt = (executionStartedAt.value ?? Date.now()) + (execDurationMs ?? SESSION_EXECUTION_DURATION_MS)
  const complete = () => {
    if (planStatus.value !== 'running') return
    const activeQueued = queuedMessages.value.find(turn => turn.deliveryStatus === 'started')
    if (activeQueued) {
      activeQueued.deliveryStatus = 'processed'
      queuedMessages.value = queuedMessages.value.filter(turn => turn.id !== activeQueued.id)
    }
    const nextQueued = queuedMessages.value.find(turn => turn.deliveryStatus === 'queued')
    if (nextQueued) {
      startQueuedMessage(nextQueued)
      return
    }
    executionFinishedAt.value = finishesAt
    executionNow.value = finishesAt
    planStatus.value = 'done'
    finishExecutionClock()
    clearSessionRuntime(props.sessionId, 'success')
  }
  if (Date.now() >= finishesAt) { complete(); return }
  executionClock = window.setInterval(() => { executionNow.value = Date.now() }, 100)
  executionTimer = window.setTimeout(complete, finishesAt - Date.now())
}
function beginExecution(startedAt = Date.now()) {
  if (!['waiting','failed','awaiting_confirmation'].includes(planStatus.value) || followUpRunning.value || followUpBlocked.value || missingRequiredClarification.value) return
  if (authorizationRequired && !authorizationConfirmed.value) {
    if (!humanAuthorizationRequired) authorizationConfirmed.value = true
    else { planStatus.value = 'awaiting_confirmation'; return }
  }
  executionStartedAt.value = startedAt
  executionFinishedAt.value = null
  planStatus.value = 'running'
  markSessionRunning(props.sessionId, startedAt, { durationMs: execDurationMs })
  scheduleExecution()
}
function startQueuedMessage(turn: QueuedMessage) {
  const startedAt = Date.now()
  turn.deliveryStatus = 'started'
  const nextId = Math.max(0, ...followUps.value.map(item => item.id)) + 1
  followUps.value.push({
    id: nextId,
    text: turn.text,
    expert: turn.expert,
    expertId: turn.expertId,
    usesExpert: turn.usesExpert,
    time: turn.time,
    templateLabel: turn.templateLabel,
  })
  executionStartedAt.value = startedAt
  executionFinishedAt.value = null
  executionNow.value = startedAt
  executionAttempt.value++
  markSessionRunning(props.sessionId, startedAt, { durationMs: execDurationMs })
  scheduleExecution()
}
function runPlan() {
  if (!['waiting'].includes(planStatus.value) || followUpRunning.value || followUpBlocked.value) return
  if (prompt.value.length) {
    ElMessage.info('请先发送修改意见，生成新计划后再执行')
    return
  }
  beginExecution()
}
function stopPlan() {
  if (!['waiting','running','awaiting_clarification','awaiting_confirmation'].includes(planStatus.value)) return
  executionNow.value = Date.now()
  stoppedSteps.value = executionSteps.value.map(step => step.status === 'done' ? { ...step } : { ...step, status: 'cancelled', detail: step.status === 'running' ? '执行已由用户停止' : '本阶段未执行' })
  window.clearTimeout(executionTimer)
  finishExecutionClock()
  executionFinishedAt.value = Date.now()
  planStatus.value = 'cancelled'
  queuedMessages.value.forEach(turn => {
    if (turn.deliveryStatus === 'queued' || turn.deliveryStatus === 'started') turn.deliveryStatus = 'unprocessed'
  })
  followUps.value.forEach(turn => {
    if (turn.interjected && (!turn.interjectStatus || turn.interjectStatus === 'pending')) turn.interjectStatus = 'unprocessed'
  })
  prompt.value = ''
  clearSessionRuntime(props.sessionId, 'terminated')
}
function onSessionTerminated(event: Event) {
  const sessionId = (event as CustomEvent<{ sessionId?: string }>).detail?.sessionId
  if (sessionId === props.sessionId) stopPlan()
}
function confirmAuthorization() {
  if (planStatus.value !== 'awaiting_confirmation') return
  authorizationConfirmed.value = true
  beginExecution(Date.now() - (authorizationKind === '工具调用' ? 0 : 1200))
}
function retryPlan() {
  if (planStatus.value !== 'failed' || followUpRunning.value || followUpBlocked.value) return
  if (prompt.value.length) { ElMessage.info('请先发送修改意见，或清空草稿后重试'); return }
  failedAttempts.value.push({ version: executionAttempt.value, steps: executionSteps.value.map(step => ({ ...step })) })
  executionAttempt.value++
  beginExecution()
}
function choosePptTemplate(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!/\.pptx?$/i.test(file.name)) { ElMessage.error('仅支持上传 PPT 或 PPTX 模板'); return }
  if (file.size > 50 * 1024 * 1024) { ElMessage.error('PPT 模板不能超过 50MB'); return }
  uploadedTemplateName.value = file.name
  officialTemplate.value = true
  draftOfficialTemplate.value = true
  templateHintDismissed.value = false
  ElMessage.success('PPT 模板已交给模板套用技能')
  ;(event.target as HTMLInputElement).value = ''
}
function clearPptTemplate() {
  uploadedTemplateName.value = ''
  officialTemplate.value = false
  draftOfficialTemplate.value = false
}function retryArtifact(useOrdinary = false) {
  if (artifactRetrying.value) return
  if (useOrdinary) officialTemplate.value=false
  artifactRetrying.value=true
  executionTimer=window.setTimeout(()=>{artifactFailed.value=false;artifactRetrying.value=false},700)
}
function modifyPlan() {
  nextTick(() => input.value?.focus())
}
function submitFollowUp() {
  if (sendingBlocked.value) return
  const text = prompt.value.trim()
  if (automationMessage.value) {
    const supplement = !isAutomationRequest(text) && !!pendingAutomationKey.value
    const subject = getAvailableAutomationSubject(pendingExpertId.value || automationSubjectId.value)
    if (!supplement && !subject) { ElMessage.error('该执行对象暂不可用，请重新选择'); return }
    if (supplement) {
      const key = pendingAutomationKey.value!
      if (key === 'initial') initialAutomationRequest.value += '\n' + text
      else {
        const turn = followUps.value.find(item => String(item.id) === key)
        if (turn) turn.automationRequest += '\n' + text
      }
    }
    followUps.value.push({ id: followUps.value.length + 1, text, expert: subject?.name || automationSubjectName.value, expertId: subject?.id || automationSubjectId.value, usesExpert: false, time: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date()), templateLabel: '', ...(supplement ? { automationSupplement: true } : { automationRequest: text }) })
    prompt.value = ''
    return
  }
  // 执行中默认排队；用户切到插话后，才立即上屏并进入后续步骤上下文。
  if (!text || ['awaiting_clarification','awaiting_confirmation','unknown','cancelled'].includes(planStatus.value) || followUpRunning.value || followUpBlocked.value) return
  const targetExpertId = pendingExpertId.value || (isExpert.value ? props.agentId || selectedAgent.value?.id : '')
  const targetExpert = targetExpertId ? agents.find(agent => agent.id === targetExpertId) : null
  if (targetExpertId && (!targetExpert || !isExpertAvailable(targetExpert))) { ElMessage.error('该专家暂不可用，请重新选择'); return }
  const choice = draftOfficialTemplate.value
  const metadata = {
    expert: targetExpert?.name || expertName.value,
    expertId: targetExpertId || '',
    usesExpert: !!targetExpertId || isExpert.value,
    time: new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date()),
    templateLabel: choice ? templateLabel.value : '普通模板',
  }
  if (planStatus.value === 'running' && sendMode.value === 'queue') {
    const nextId = Math.max(0, ...queuedMessages.value.map(item => item.id)) + 1
    queuedMessages.value.push({ id: nextId, text, ...metadata, deliveryStatus: 'queued' })
  } else {
    const interjected = planStatus.value === 'running'
    followUps.value.push({ id: followUps.value.length+1, text, ...metadata, interjected, ...(interjected ? { interjectStatus: 'pending' as const } : {}) })
  }
  if (targetExpertId) recordExpertSuccessfulSend(targetExpertId)
  templateHintDismissed.value = false
  draftOfficialTemplate.value = false
  prompt.value = ''
  if (planStatus.value === 'waiting') planStatus.value='superseded'
}
function moveQueuedMessage(index: number, direction: -1 | 1) {
  const target = index + direction
  if (target < 0 || target >= queuedMessages.value.length) return
  if (queuedMessages.value[index]?.deliveryStatus !== 'queued' || queuedMessages.value[target]?.deliveryStatus !== 'queued') return
  const next = [...queuedMessages.value]
  ;[next[index], next[target]] = [next[target], next[index]]
  queuedMessages.value = next
}
function startEditingQueue(turn: QueuedMessage) {
  if (turn.deliveryStatus !== 'queued') return
  editingQueueId.value = turn.id
  queueEditingText.value = turn.text
  nextTick(() => {
    const field = document.querySelector<HTMLTextAreaElement>(`[data-testid="queue-edit-${turn.id}"]`)
    field?.focus()
    field?.select()
  })
}
function saveQueuedEdit(turn: QueuedMessage) {
  const text = queueEditingText.value.trim()
  if (!text) return
  turn.text = text
  editingQueueId.value = null
  queueEditingText.value = ''
}
function cancelQueuedEdit() {
  editingQueueId.value = null
  queueEditingText.value = ''
}
function removeQueuedMessage(turn: QueuedMessage) {
  if (turn.deliveryStatus !== 'queued') return
  queuedMessages.value = queuedMessages.value.filter(item => item.id !== turn.id)
  if (editingQueueId.value === turn.id) cancelQueuedEdit()
}

function openDwsAuthorization() {
  window.open('about:blank', 'dingtalk-oauth', 'width=520,height=720')
}
function insertQuickPrompt(text: string) {
  const el = input.value
  const start = el?.selectionStart ?? prompt.value.length
  const end = el?.selectionEnd ?? prompt.value.length
  prompt.value = `${prompt.value.slice(0, start)}${text}${prompt.value.slice(end)}`
  nextTick(() => el?.focus())
}
function useSuggestion(text: string) {
  prompt.value = text
  submitFollowUp()
  contextSuggestions.value = []
}
function savePrototypePlan() {
  if (!props.persistState) return
  writePrototypeChatValue('plan:' + props.sessionId, {
    status: planStatus.value,
    startedAt: executionStartedAt.value, finishedAt: executionFinishedAt.value,
    attempt: executionAttempt.value, failedAttempts: failedAttempts.value,
    stoppedSteps: stoppedSteps.value, draft: prompt.value, followUps: followUps.value,
    queuedMessages: queuedMessages.value,
    selectedExpertId: pendingExpertId.value, officialTemplate: officialTemplate.value, dwsStage: dwsStage.value,
    clarifications: clarifications.value, clarificationConfirmed: clarificationConfirmed.value, authorizationConfirmed: authorizationConfirmed.value,
    initialAutomationRequest: initialAutomationRequest.value,
  } satisfies PrototypePlanSnapshot)
}
watch([planStatus, clarifications, clarificationConfirmed, authorizationConfirmed, executionStartedAt, executionFinishedAt, executionAttempt, failedAttempts, stoppedSteps, prompt, followUps, queuedMessages, pendingExpertId, officialTemplate, dwsStage, initialAutomationRequest], savePrototypePlan, { deep: true, flush: 'sync' })
onMounted(() => {
  if (initialAutomationRequest.value) { savePrototypePlan(); return }
  if (isExpert.value && planStatus.value === 'running') {
    if (executionStartedAt.value === null) executionStartedAt.value = Date.now()
    // 回到正在执行的会话：转前台接管进度，不重新开始执行
    markSessionForeground(props.sessionId, executionStartedAt.value, execDurationMs)
    scheduleExecution()
  } else if (planStatus.value === 'awaiting_confirmation' && authorizationRequired && !humanAuthorizationRequired) beginExecution()
  else preparePlan()
  savePrototypePlan()
})
onBeforeUnmount(() => {
  savePrototypePlan()
  window.clearTimeout(executionTimer)
  finishExecutionClock()
  // 用户切走时任务转后台继续执行；其余状态清掉运行时记录
  if (planStatus.value === 'running') markSessionBackground(props.sessionId, executionStartedAt.value ?? Date.now(), execDurationMs)
  else clearSessionRuntime(props.sessionId)
})
</script>

<template>
  <section class="detail-shell" :class="{ 'detail-shell--preview': citationPanelOpen, 'detail-shell--artifacts': taskFilesOpen }">
    <div class="detail-shell__main">
    <div class="conversation" role="log" data-testid="conversation-log" aria-label="会话内容">
      <div class="conversation-inner">
        <div class="user-row" id="anchor-msg-0">
          <div class="user-message">
            <UserMessageBubble :text="title" />
            <time class="message-time" :title="fixtureUserTime" data-testid="user-message-time">{{ fixtureUserTime }}</time>
          </div>
        </div>
        <div v-if="homeImages.length" class="sent-attachments" data-testid="sent-image-attachments">
          <button v-for="image in homeImages" :key="image.id" type="button" :title="image.name" @click="lightbox = image">
            <img :src="image.dataUrl" :alt="image.name" /><span>{{ image.name }}</span>
          </button>
        </div>
        <ConversationAutomationCard v-if="initialAutomationRequest" :request="initialAutomationRequest" :session-id="sessionId" request-key="initial" :subject-id="automationSubjectId" :subject-name="automationSubjectName" @pending-change="automationPending.initial = $event" />
        <article v-else class="answer">
          <header class="answer-agent">
            <img
              :src="isExpert ? (selectedAgent?.avatarUrl || `${assetBase}assets/production-home/mascot-xiaoma.png`) : `${assetBase}assets/production-home/mascot-xiaoma.png`"
              alt=""
            />
            <div>
              <strong>{{ expertName }}</strong
              ><span
                >{{ isExpert ? selectedAgent?.developerDepartment || '业务专家' : '通用助手 · 默认智能体' }}</span
              >
            </div>
          </header>
          <InlineExecutionTrace
            :status="isDwsAction ? (dwsStage === 'done' ? 'done' : dwsStage === 'cancelled' ? 'cancelled' : 'waiting') : isExpert ? planStatus : 'done'"
            :headline="processHeadline"
            :steps="executionSteps"
            :attempt="executionAttempt"
          />
          <p v-if="interjectedCount && planStatus === 'done'" class="interject-done" data-testid="interject-done">
            <CheckCircle2 :size="13" />本轮结果已结合任务中收到的 {{ interjectedCount }} 条插话。
          </p>
          <template v-if="isDwsAction">
            <TaskStallReminder v-if="isDwsAction" :task-id="sessionId" :title="title" :agent-name="expertName" :detail-url="'/PORTL/chat/' + encodeURIComponent(sessionId)" :state="dwsStage === 'auth' ? 'dws_auth' : dwsStage === 'confirm' ? 'awaiting_confirmation' : dwsStage" :progress-key="dwsStage" />
            <p>创建待办属于钉钉写操作。首次使用需要本人完成账号授权；自主执行可在授权完成后自动同意本轮操作确认。</p>

            <section
              v-if="dwsStage === 'auth'"
              class="dws-card dws-auth-card"
              data-testid="dws-auth-card"
              id="dws-anchor-auth"
            >
              <span class="dws-card__icon"><ShieldCheck :size="22" /></span>
              <div class="dws-card__body">
                <h2>需要授权钉钉账号</h2>
                <p>
                  授权后可在当前账号权限范围内使用日程、待办、消息和文档能力。授权状态最长保持 30
                  天。
                </p>
                <small>仅在执行操作时使用授权，不会把凭据发送给模型。</small>
                <footer>
                  <button
                    type="button"
                    class="secondary"
                    aria-label="去授权钉钉账号"
                    @click="openDwsAuthorization"
                  >
                    去授权<ExternalLink :size="14" />
                  </button>
                  <button
                    type="button"
                    class="primary"
                    aria-label="已完成钉钉授权"
                    @click="handleDwsAuthorized"
                  >
                    已授权
                  </button>
                </footer>
              </div>
            </section>

            <template v-else>
              <div v-if="dwsStage !== 'cancelled'" class="dws-success" data-testid="dws-auth-success">
                <CheckCircle2 :size="16" />{{ dwsStage === 'done' ? !humanAuthorizationRequired ? '账号已授权，已自动同意本轮操作。' : '账号已授权，操作已由你确认。' : '账号授权成功，操作仍需你确认。' }}
              </div>
              <section
                v-if="dwsStage === 'confirm'"
                class="dws-card dws-confirm-card"
                data-testid="dws-confirm-card"
                id="dws-anchor-confirm"
              >
                <span class="dws-card__icon is-warning"><CalendarCheck :size="22" /></span>
                <div class="dws-card__body">
                  <h2>确认创建待办</h2>
                  <dl>
                    <dt>待办名称</dt>
                    <dd>提交经营复盘</dd>
                    <dt>执行人</dt>
                    <dd>朝暮（我）</dd>
                    <dt>截止时间</dt>
                    <dd>明天 15:00</dd>
                    <dt>优先级</dt>
                    <dd>中</dd>
                  </dl>
                  <p class="dws-warning">正式使用时，确认后才会创建待办并同步到待办中心；本页仅演示。</p>
                  <footer>
                    <button type="button" class="secondary" @click="dwsStage = 'cancelled'">取消</button
                    ><button
                      type="button"
                      class="primary"
                      aria-label="确认执行钉钉操作"
                      @click="dwsStage = 'done'"
                    >
                      确认执行
                    </button>
                  </footer>
                </div>
              </section>
              <section v-else-if="dwsStage === 'done'" class="dws-result" data-testid="dws-result-card">
                <CheckCircle2 :size="22" />
                <div>
                  <strong>待办创建成功</strong>
                  <p>已同步至钉钉与天马智擎待办中心，截止时间：明天 15:00。</p>
                </div>
              </section>
              <section v-else class="artifact-feedback" role="status"><strong>操作已取消</strong><p>待办尚未创建。如需继续，请重新发起请求。</p></section>
            </template>
          </template>
          <template v-else-if="isExpert">
            <p>
              已为「{{
                expertName
              }}」生成执行计划，将围绕你的任务整理资料并形成结果。
            </p>
            <section class="plan-card" data-testid="expert-auto-plan">
              <header>
                <div>
                  <span class="plan-icon"><Timer :size="19" /></span>
                  <div>
                    <strong>{{ planTitle }}</strong>
                    <p v-if="planStatus === 'waiting'">
                      {{ normalizedApprovalMode === 'autonomous' ? '已跳过计划确认，直接执行。' : '请确认计划后点击「立即执行」。' }}
                    </p>
                    <p v-else-if="planStatus === 'awaiting_clarification'">{{ missingRequiredClarification ? '缺少必填信息，补充后才能执行。' : '请确认非必填信息，可保留空值。' }}</p>
                    <p v-else-if="planStatus === 'running'">
                      {{ normalizedApprovalMode === 'autonomous' ? '正在自动处理需求澄清、审批执行等请求。' : '等待你确认需求澄清、审批执行等请求。' }}
                    </p>
                    <p v-else-if="planStatus === 'awaiting_confirmation'">{{ authorizationKind }}前需要你确认，本次操作尚未执行。</p>
                    <p v-else-if="planStatus === 'unknown'">执行结果尚未核实，不能重复启动或显示成功。</p>
                    <p v-else-if="planStatus === 'failed'">资料读取暂时失败；保留本轮计划，可重试执行。</p>
                    <p v-else-if="planStatus === 'superseded'">已被新计划替代，历史内容继续保留</p><p v-else-if="planStatus === 'cancelled'">任务已终止，当前会话不再接受回复</p><p v-else>模拟执行完成，以下展示文件产物的呈现方式</p>
                  </div>
                </div>
                <span class="plan-state" :class="planStatus">{{ planStateLabel }}</span>
              </header>
              <button type="button" class="plan-line" data-testid="expert-plan-one-line" :aria-expanded="fullPlanOpen" aria-label="查看完整执行计划" @click="fullPlanOpen = !fullPlanOpen"><span class="plan-line-count">3 项</span><strong>整理资料 → 形成结论 → 生成报告与 PPTX</strong><small>PPT 模板：{{ templateLabel }}</small><ChevronDown :size="14" /></button>
              <ol v-if="fullPlanOpen" class="plan-details" data-testid="expert-plan-details">
                <li>整理本轮任务所需的已授权资料，确认分析范围。</li>
                <li>分析资料并形成结论，整理报告内容与演示结构。</li>
                <li>生成报告与 PPTX；使用所选模板「{{ templateLabel }}」。</li>
              </ol>
              <footer>
                <button v-if="planStatus === 'waiting'" type="button" @click="modifyPlan">
                  <CirclePause :size="15" />修改计划</button
                ><button
                  v-if="planStatus === 'waiting'"
                  type="button"
                  :disabled="!!prompt.length"
                  class="run-now"
                  @click="runPlan"
                >
                  <Play :size="15" />立即执行
                </button><button v-if="planStatus === 'running'" type="button" @click="stopPlan">停止执行</button>
                <template v-if="planStatus === 'awaiting_confirmation'"><button type="button" @click="stopPlan">拒绝并停止</button><button type="button" class="run-now" @click="confirmAuthorization">确认操作</button></template>
                <button v-if="planStatus === 'failed'" type="button" class="run-now" @click="retryPlan">重试执行</button>
              </footer>
            </section>
            <TaskStallReminder :key="sessionId" :task-id="'task-' + sessionId" :title="title" :agent-name="expertName" :detail-url="'/PORTL/chat/' + encodeURIComponent(sessionId)" :executed-at="new Date(executionStartedAt ?? Date.now()).toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' })" :failure-reason="planStatus === 'failed' ? '资料读取失败，请重试或检查数据源权限。' : ''" :state="planStatus" :progress-key="planStatus + '-' + completedExecutionSteps" :demo-waiting="demoQuery.get('reminderDemo') === '1'" />
            <section v-if="planStatus === 'awaiting_clarification'" class="clarification-card" data-testid="clarification-card">
              <strong>请补充任务信息</strong>
              <label v-for="item in clarifications" :key="item.id">
                <span>{{ item.label }}（{{ item.required ? '必填' : '非必填' }}）</span>
                <input v-model="item.value" data-testid="clarification-input" :aria-label="item.label" :placeholder="item.defaultValid && item.defaultValue ? '默认值：' + item.defaultValue : '可填写任务信息'" />
              </label>
              <p>必填信息必须补充；非必填信息可留空，不会替你编造。</p>
              <button type="button" data-testid="confirm-clarifications" :disabled="missingRequiredClarification" @click="confirmClarifications">确认补充</button>
            </section>
            <p v-else-if="skippedClarifications.length && normalizedApprovalMode === 'autonomous'" class="clarification-summary" data-testid="clarification-summary">非必填澄清已跳过：<span v-for="item in skippedClarifications" :key="item.id">{{ item.label }}：{{ item.value || '空' }}；</span></p>
            <section v-if="planStatus === 'awaiting_confirmation'" class="artifact-feedback" role="status"><strong>待确认操作：{{ authorizationKind }}</strong><p>{{ authorizationKind === '工具调用' ? '工具：读取已授权资料（演示） · 范围：本轮任务。' : '对象：本轮任务报告 · 范围：外部收件人（演示） · 权限：仅查看。' }}确认后才继续；原型不会实际调用或发送。</p></section>
            <h2 id="anchor-data">阶段状态</h2>
            <p>
              {{
                planStatus === 'done'
                  ? '模拟任务已完成。正式结果需由执行服务返回，引用与文件仅展示真实生成的内容。'
                  : '任务尚未完成，完成前不展示可下载文件。'
              }}
            </p>
            <template v-if="planStatus === 'done'"
              ><h2 id="anchor-report">文件呈现示例</h2>
              <div v-if="artifactFailed" class="artifact-feedback" role="alert"><strong>{{ officialTemplate ? '官方模板套用失败' : '文件校验失败' }}</strong><p>{{ officialTemplate ? '版式校验未通过，自动重试后仍未完成。请重试或选择普通模板。' : '生成文件尚未通过完整性检查，暂不提供预览或下载。' }}</p><button type="button" :disabled="artifactRetrying" @click="retryArtifact()">{{ artifactRetrying ? '正在重试…' : '重试生成' }}</button><button v-if="officialTemplate" type="button" :disabled="artifactRetrying" @click="retryArtifact(true)">改用普通模板</button></div>
              <div v-else class="deliverables">
                <article>
                  <span class="file-icon blue"><FileText :size="20" /></span>
                  <div>
                    <strong>任务报告.docx</strong
                    ><small>规范标题、结论摘要、数据表与来源脚注</small>
                  </div>
                  <button type="button" disabled title="演示文件尚未真实生成">
                    <Download :size="15" />示例文件
                  </button>
                </article>
                <article>
                  <span class="file-icon green"><FileSpreadsheet :size="20" /></span>
                  <div>
                    <strong>任务明细.xlsx</strong><small>筛选、冻结表头、统一数值与日期格式</small>
                  </div>
                  <button type="button" disabled title="演示文件尚未真实生成">
                    <Download :size="15" />示例文件
                  </button>
                </article>
                <article>
                  <span class="file-icon orange"><Presentation :size="20" /></span>
                  <div>
                    <strong>任务汇报.pptx</strong><small>模板：{{ templateLabel }}</small>
                  </div>
                  <button type="button" disabled title="演示文件尚未真实生成">
                    <Download :size="15" />示例文件
                  </button>
                </article>
                <article><span class="file-icon blue"><FileText :size="20" /></span><div><strong>任务报告.pdf</strong><small>分页与预览一致、字体完整、来源链接可访问</small></div><button type="button" disabled title="演示文件尚未真实生成"><Download :size="15" />示例文件</button></article>
              </div>
            </template>

          </template>
          <template v-else>
            <AnswerCitations ref="citationExplorer" :answer-id="`answer-${sessionId}`" :paragraphs="answerParagraphs" :sources="answerSources" :load-preview="loadCitationPreview" :demo="isCitationDemo" @panel-change="onCitationPanel">
              <template v-if="!isCitationDemo">
            <h2 id="anchor-calendar">今日日程</h2>
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>主题</th>
                  <th>参与人</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>11:30–12:00</td>
                  <td>项目进度沟通</td>
                  <td>清晖、朝暮</td>
                </tr>
                <tr>
                  <td>15:00–16:00</td>
                  <td>经营数据复盘</td>
                  <td>业务运营组</td>
                </tr>
              </tbody>
            </table>
            <h2 id="anchor-todo">待办事项</h2>
            <table>
              <thead>
                <tr>
                  <th>状态</th>
                  <th>待办</th>
                  <th>截止时间</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>进行中</td>
                  <td>确认本周重点货号清单</td>
                  <td>今天 18:00</td>
                </tr>
                <tr>
                  <td>未开始</td>
                  <td>提交经营复盘报告</td>
                  <td>明天 12:00</td>
                </tr>
              </tbody>
            </table>
            <h2 id="anchor-note">补充说明</h2>
            <p>以上内容来自当前授权范围内的钉钉数据。涉及重要安排时，建议再次确认。</p>
              </template>
            </AnswerCitations>
          </template>

          <p
            v-if="(!isDwsAction && !isExpert) || dwsStage === 'done' || planStatus === 'done'"
            class="complete"
          >
            {{ isExpert ? '模拟完成' : '全部完成' }} · 处理用时 {{ processingDuration }}
          </p>
          <time class="message-time" :title="fixtureAnswerTime" data-testid="assistant-message-time">{{ fixtureAnswerTime }}</time>
          <div class="answer-actions">
            <button type="button" aria-label="复制回答" title="复制"><Copy :size="16" /></button>
            <button type="button" aria-label="引用回答" title="引用"><Link2 :size="16" /></button>
            <button type="button" aria-label="分享回答" title="分享" @click="emit('share')">
              <Share2 :size="16" />
            </button>
          </div>
          <div
            v-if="!isCitationDemo && !isExpert && (!isDwsAction || dwsStage === 'done') && contextSuggestions.length"
            class="context-suggestions"
            data-testid="context-suggestions"
          >
            <span>你还可以继续问</span>
            <button
              v-for="item in contextSuggestions"
              :key="item"
              type="button"
              @click="useSuggestion(item)"
            >
              {{ item }}
            </button>
          </div>
        </article>
        <template v-for="(turn, turnIndex) in followUps" :key="turn.id">
          <div class="user-row sent-follow-up" :id="`anchor-msg-${turnIndex + 1}`"><div class="user-message"><UserMessageBubble :text="turn.text" test-id="sent-follow-up" /><time class="message-time" :title="turn.time">{{turn.time}}</time><em v-if="turn.interjected" class="interject-tag" data-testid="interject-tag">执行中插入</em></div></div>
          <p v-if="turn.interjected" class="interject-ack" :class="{ 'interject-ack--unprocessed': turn.interjectStatus === 'unprocessed' }" :data-testid="'interject-ack-' + turn.id">{{ turn.interjectStatus === 'unprocessed' ? '任务已终止，本条插话未处理。' : '已收到插话，当前任务继续执行；本条补充将在当前步骤结束后处理。' }}</p>
          <ConversationAutomationCard v-if="turn.automationRequest" :request="turn.automationRequest" :session-id="sessionId" :request-key="String(turn.id)" :subject-id="turn.expertId || dailyAssistant.id" :subject-name="turn.expert" @pending-change="automationPending[String(turn.id)] = $event" />
          <p v-else-if="turn.automationSupplement" class="automation-supplement">已更新自动化配置，请核对后确认创建。</p>
          <p v-else class="follow-up-routing" data-testid="follow-up-expert">本轮专家：{{turn.expert}} · 历史回复保留原专家。</p>
          <FollowUpPlan v-if="turn.usesExpert && !turn.interjected" :active="turn.id === followUps.at(-1)?.id && !['running','awaiting_clarification','awaiting_confirmation','unknown'].includes(planStatus)" :approval-mode="normalizedApprovalMode" :template-label="turn.templateLabel" :state-key="persistState ? sessionId + ':turn:' + turn.id : undefined" @running="followUpRunning = $event" @blocked="followUpBlocked = $event" @modify="input?.focus()" />
        </template>
      </div>
    </div>

    <aside
      class="anchor-rail"
      :class="{ 'anchor-rail--collapsed': narrowScreen && !anchorExpanded }"
      aria-label="回答锚点"
      @mouseleave="anchorHover = -1"
    >
      <span class="visually-hidden">回答锚点</span>
      <div class="anchor-dashes">
        <button
          v-for="(item, index) in anchorItems"
          :key="item.id"
          class="anchor-dash"
          :class="{ 'is-active': anchorHover === index }"
          type="button"
          :aria-label="item.label"
          @mouseenter="anchorHover = index"
          @focus="anchorHover = index"
          @click="scrollToAnchor(item.id)"
        />
      </div>
      <button v-if="narrowScreen" class="anchor-collapse" type="button" @click="anchorExpanded = false">收起快捷跳转</button>
      <div v-if="anchorHover >= 0" class="anchor-preview" role="tooltip">
        <p
          v-for="(item, index) in anchorItems"
          :key="item.id"
          :class="{ 'is-active': index === anchorHover }"
        >
          {{ anchorPreviewText(item) }}
        </p>
      </div>
    </aside>
    <button
      class="anchor-panel-toggle"
      type="button"
      :aria-expanded="taskFilesOpen"
      :title="taskFilesOpen ? '收起任务文件' : '展开任务文件'"
      @click="toggleTaskFiles"
    >
      <PanelRight :size="16" /><span class="visually-hidden">展开任务文件（产物栏）</span>
    </button>
    <button v-if="narrowScreen" class="anchor-fab" type="button" :aria-expanded="anchorExpanded" @click="anchorExpanded = !anchorExpanded">
      <Link2 :size="14" />快捷跳转
    </button>

    <div class="compact-composer">
      <ExpertMentionMenu v-if="mentionOpen" id="detail-expert-mentions" :experts="mentionResults" :total="mentionAllResults.length" :active-index="mentionIndex" :keyword="mentionKeyword" :has-more="mentionHasMore" @load-more="mention.loadMore" @select="mention.choose" @close="mentionOpen = false" @panel-press="mention.onPanelPress" />
      <section v-if="queuedMessages.length" class="queued-message-list" data-testid="queued-message-list" aria-label="待发送消息队列">
        <div class="queued-message-list__head">
          <strong>待发送消息</strong>
          <span>{{ queuedCount }} 条排队</span>
        </div>
        <article
          v-for="(turn, queueIndex) in queuedMessages"
          :key="turn.id"
          class="queued-message"
          :class="`queued-message--${turn.deliveryStatus}`"
          :data-testid="`queued-message-${turn.id}`"
        >
          <GripVertical v-if="turn.deliveryStatus === 'queued'" :size="17" class="queued-message__grip" aria-hidden="true" />
          <span v-else class="queued-message__grip" aria-hidden="true"></span>
          <span class="queued-message__number">{{ queueIndex + 1 }}</span>
          <div class="queued-message__content">
            <template v-if="editingQueueId === turn.id && turn.deliveryStatus === 'queued'">
              <textarea
                v-model="queueEditingText"
                :data-testid="`queue-edit-${turn.id}`"
                aria-label="编辑排队消息"
                rows="2"
                @keydown.enter.exact.prevent="saveQueuedEdit(turn)"
                @keydown.esc.prevent="cancelQueuedEdit"
              />
              <div class="queued-message__edit-actions">
                <button type="button" @click="saveQueuedEdit(turn)">保存</button>
                <button type="button" @click="cancelQueuedEdit">取消</button>
              </div>
            </template>
            <p v-else>{{ turn.text }}</p>
            <em class="queued-message__status" :data-testid="`queue-status-${turn.id}`">
              {{ turn.deliveryStatus === 'queued' ? '排队中' : turn.deliveryStatus === 'started' ? '排队已开始' : turn.deliveryStatus === 'processed' ? '已处理' : '未处理' }}
            </em>
          </div>
          <div class="queued-message__actions">
            <button
              v-if="turn.deliveryStatus === 'queued' && queueIndex > 0"
              type="button"
              title="上移"
              aria-label="上移排队消息"
              @click="moveQueuedMessage(queueIndex, -1)"
            ><ArrowUp :size="15" /></button>
            <button
              v-if="turn.deliveryStatus === 'queued'"
              type="button"
              title="编辑"
              aria-label="编辑排队消息"
              @click="startEditingQueue(turn)"
            ><Pencil :size="15" /></button>
            <button
              v-if="turn.deliveryStatus === 'queued'"
              type="button"
              title="删除"
              aria-label="删除排队消息"
              @click="removeQueuedMessage(turn)"
            ><Trash2 :size="15" /></button>
          </div>
        </article>
      </section>
      <div v-if="(isExpert || pendingExpertId) && !mentionOpen" class="template-tip ppt-skill-card" data-testid="ppt-template-skill">
        <span class="skill-icon"><Presentation :size="17" /></span>
        <span><strong>PPT 模板（技能待选型）</strong>{{ uploadedTemplateName ? uploadedTemplateName : '上传模板，演示预期入口；实际套用能力待验证' }}</span>
        <input ref="templateInput" class="visually-hidden" type="file" accept=".ppt,.pptx" @change="choosePptTemplate" />
        <button v-if="uploadedTemplateName" type="button" aria-label="移除PPT模板" @click="clearPptTemplate"><X :size="14" /></button>
        <button type="button" :disabled="['running','awaiting_clarification','awaiting_confirmation','unknown','cancelled'].includes(planStatus)||followUpRunning||followUpBlocked" @click="templateInput?.click()"><UploadCloud :size="14" />{{ uploadedTemplateName ? '更换' : '上传模板' }}</button>
      </div>
      <div class="detail-input-line" data-testid="expert-inline-input">
        <ExpertTodoProgress v-if="isExpert && executionSteps.length" :steps="executionSteps" />
        <button type="button" class="composer-plus-btn" aria-label="上传文件" title="上传文件">
        <Plus :size="20" />
      </button>
      <div v-if="pendingExpertId || isExpert" class="next-expert-chip" data-testid="selected-expert-chip"><span>{{ pendingExpertName || expertName }}</span><button v-if="pendingExpertId" type="button" aria-label="移除所选专家" @click="pendingExpertId = ''; input?.focus()"><X :size="13" /></button></div>
      <textarea
        @compositionstart="mention.startComposition()"
        @compositionend="mention.endComposition"
        @input="mention.inputChanged" @click="mention.update" @keyup="mention.caretChanged" @select="mention.update" @blur="mention.onBlur" @keydown="detailKeydown"
        role="combobox" aria-autocomplete="list" :aria-expanded="mentionOpen" aria-controls="detail-expert-mentions" :aria-activedescendant="mentionOpen && mentionResults.length ? `detail-expert-mentions-${mentionIndex}` : undefined"
        ref="input"
        v-model="prompt"
        :placeholder="planStatus === 'cancelled' ? '任务已终止，当前会话不可继续回复' : pendingExpertId ? `向${pendingExpertName}描述下条消息的任务…` : placeholder"
        :disabled="planStatus === 'cancelled'"
        aria-label="继续对话"
        rows="1"
      />
      </div>
      <div v-if="runningSession" class="send-mode-control" role="group" aria-label="发送方式">
        <button
          type="button"
          :class="{ 'is-active': sendMode === 'queue' }"
          :aria-pressed="sendMode === 'queue'"
          data-testid="send-mode-queue"
          @click="sendMode = 'queue'"
        ><strong>排队</strong><span>{{ queuedCount }} 条待发送</span></button>
        <button
          type="button"
          :class="{ 'is-active': sendMode === 'interject' }"
          :aria-pressed="sendMode === 'interject'"
          data-testid="send-mode-interject"
          @click="sendMode = 'interject'"
        ><strong>插话</strong><span>当前步骤后处理</span></button>
      </div>
      <ApprovalModeControl v-if="isExpert" v-model="normalizedApprovalMode" />
      <button type="button" class="composer-globe-btn" aria-label="联网搜索" title="联网搜索">
        <Globe2 :size="18" />
      </button>
      <button
        type="button"
        aria-label="发送"
        :title="planStatus === 'cancelled' ? '任务已终止' : prompt.trim() ? `发送（${sendActionLabel}）` : '请输入内容'"
        :disabled="sendingBlocked"
        @click="submitFollowUp"
      >
        <ArrowUp :size="16" />
      </button>
      <small>内容由 AI 生成，请核实重要信息</small>
    </div>

    </div>

    <aside v-if="taskFilesOpen" class="artifact-side" :class="{ 'artifact-side--fullscreen': artifactFullscreen }" data-testid="conversation-task-files">
      <ArtifactPanel :session-id="sessionId" @close="taskFilesOpen = false" @fullscreen-change="onArtifactFullscreen" />
    </aside>
  </section>

    <Teleport to="body">
      <div v-if="lightbox" class="image-lightbox" role="dialog" aria-modal="true" aria-label="图片预览" @click.self="lightbox = null">
        <div class="image-lightbox__panel">
          <header><strong>{{ lightbox.name }}</strong><button type="button" aria-label="关闭图片预览" @click="lightbox = null"><X :size="18" /></button></header>
          <img :src="lightbox.dataUrl" :alt="lightbox.name" />
          <footer><button type="button" @click="downloadImage(lightbox)"><Download :size="14" />下载原图</button></footer>
        </div>
      </div>
    </Teleport>
</template>

<style scoped>
.clarification-card { display:grid; gap:12px; margin:16px 0; padding:16px; border:1px solid #dce8f8; border-radius:12px; background:#f8fbff; }
.clarification-card label { display:grid; gap:6px; font-size:13px; }
.clarification-card input { padding:9px 10px; border:1px solid #d5dce7; border-radius:6px; font:inherit; }
.clarification-card p,.clarification-summary { color:#657181; font-size:12px; }
.clarification-card button { justify-self:end; padding:8px 14px; border:0; border-radius:6px; background:#1677ff; color:white; cursor:pointer; }
.process-attempts { margin-top: 16px; border-top: 1px solid #edf0f3; padding-top: 10px; }
.process-attempts h3 { margin: 0 0 8px; color: #7a8593; font-size: 11px; font-weight: 500; }
.process-attempts article { margin-top: 7px; padding: 10px 12px; border: 1px solid #f0d9d8; border-radius: 8px; background: #fff8f7; }
.process-attempts article header { color: #b34d48; font-size: 12px; }
.process-attempts p { display: flex; align-items: center; gap: 10px; margin: 5px 0 0; color: #8a7572; font-size: 11px; }
.process-attempts p strong { font-weight: 500; }
.process-attempts time { margin-left: auto; white-space: nowrap; }
.artifact-feedback {padding:16px;border:1px solid #f0d7af;border-radius:10px;background:#fff9ef;margin:16px 0;font-size:13px;line-height:1.8;color:#775827}.artifact-feedback p{margin:6px 0}.artifact-feedback button{padding:7px 12px;margin:6px 10px 0 0;border:1px solid #e2c79d;border-radius:6px;background:white;cursor:pointer}
.detail-shell {
  position: relative;
  display: flex;
  height: calc(100vh - 57px);
  min-height: 620px;
  background: #fff;
  color: #1a1a1a;
  font-family: var(--figma-font-family);
}
/* 对话列与文件侧栏并排：侧栏占布局宽度，对话区随之收窄，消息导航轨贴在对话列右缘。 */
.detail-shell__main {
  position: relative;
  height: 100%;
  flex: 1 1 auto;
  min-width: 0;
}
.conversation {
  height: 100%;
  overflow: auto;
  padding: 32px 76px 142px;
}
.conversation-inner {
  width: min(800px, 100%);
  margin: 0 auto;
}
.user-row {
  display: flex;
  justify-content: flex-end;
  margin: 8px 0 32px;
}
.user-message {
  display: flex;
  max-width: 75%;
  flex-direction: column;
  align-items: flex-end;
  gap: 5px;
}
.user-message time {
  color: #a0a0a0;
  font-size: 10px;
}
.user-bubble {
  padding: 11px 16px;
  border-radius: 14px 4px 14px 14px;
  background: #f3f3f3;
  font-size: 14px;
  line-height: 22px;
}
.answer {
  font-size: 14px;
  line-height: 1.8;
  color: #2c2c2c;
}
.answer-agent {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-bottom: 12px;
}
.answer-agent img {
  width: 36px;
  height: 36px;
  border: 1px solid #eee;
  border-radius: 10px;
  object-fit: cover;
}
.answer-agent strong,
.answer-agent span {
  display: block;
}
.answer-agent strong {
  font-size: 14px;
}
.answer-agent span {
  font-size: 12px;
  color: #999;
}
.process-summary {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0 0 18px;
  color: #768293;
  font-size: 11px;
}
.process-summary span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.process-summary span svg {
  color: #329068;
}
.process-summary button {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: #376fae;
  font: 11px inherit;
  cursor: pointer;
}
.answer h2 {
  margin: 25px 0 8px;
  font-size: 17px;
}
.answer sup {
  color: #2875d4;
  font-weight: 700;
}
.answer table {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0 18px;
  font-size: 13px;
}
.answer th,
.answer td {
  border: 1px solid #e5e5e5;
  padding: 9px 12px;
  text-align: left;
}
.answer th {
  background: #f7f7f7;
  font-weight: 500;
}
.complete {
  margin-top: 28px;
  color: #888;
}
.answer-actions {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.answer-actions button,
.compact-composer button,
.anchor-rail button {
  border: 0;
  background: transparent;
  cursor: pointer;
}
.answer-actions button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 8px;
  color: #777;
}
.answer-actions button:hover {
  background: #f4f4f4;
  color: #111;
}
.context-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 14px;
}
.context-suggestions > span {
  width: 100%;
  color: #999;
  font-size: 11px;
}
.context-suggestions button {
  border: 1px solid #dfe4ec;
  border-radius: 18px;
  padding: 7px 12px;
  background: #fff;
  color: #46566f;
  font: 12px inherit;
  cursor: pointer;
}
.context-suggestions button:hover {
  border-color: #8eb3ef;
  background: #f4f8ff;
  color: #2469c8;
}
.sent-follow-up {
  margin-top: 28px;
}
/* 执行中插话：消息带「执行中插入」标识，发送后给接收提示，完成后给结合说明 */
.interject-tag {
  flex: 0 0 auto;
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #fff4e8;
  color: #d9730d;
  font-size: 10px;
  font-style: normal;
  line-height: 15px;
}
.interject-ack {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 0 0;
  color: #1f7a3d;
  font-size: 12px;
}
.interject-ack::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #34a853;
}
.interject-ack--unprocessed {
  color: #a34d45;
}
.interject-ack--unprocessed::before {
  background: #c45a51;
}
.interject-done {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 8px 0 0;
  padding: 8px 10px;
  border: 1px solid #f3e3c8;
  border-radius: 8px;
  background: #fffaf0;
  color: #9a6b13;
  font-size: 12px;
}
.interject-done svg {
  flex: 0 0 13px;
  color: #c98a1e;
}
.queued-message-list {
  grid-column: 1 / -1;
  min-width: 0;
  margin: -2px 0 5px;
  overflow: hidden;
  border: 1px solid #cfe7f8;
  border-radius: 11px;
  background: #f5fbff;
}
.queued-message-list__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 11px 6px;
  color: #54687c;
  font-size: 11px;
}
.queued-message-list__head strong {
  color: #25384c;
  font-size: 12px;
  font-weight: 600;
}
.queued-message {
  display: grid;
  grid-template-columns: 18px 20px minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  min-height: 42px;
  padding: 7px 8px;
  border-top: 1px solid #deedf8;
}
.queued-message__grip {
  color: #aeb9c5;
}
.queued-message__number {
  color: #2a4057;
  font-size: 12px;
  font-weight: 600;
}
.queued-message__content {
  min-width: 0;
}
.queued-message__content p {
  overflow: hidden;
  margin: 0;
  color: #384959;
  font-size: 12px;
  line-height: 1.55;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.queued-message__status {
  display: inline-block;
  margin-top: 2px;
  color: #6b849a;
  font-size: 10px;
  font-style: normal;
}
.queued-message--unprocessed .queued-message__status {
  color: #c45a51;
}
.queued-message__content textarea {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  resize: vertical;
  padding: 7px 8px;
  border: 1px solid #b9d9ef;
  border-radius: 6px;
  background: #fff;
  color: #263746;
  font: 12px/1.5 inherit;
}
.queued-message__edit-actions {
  display: flex;
  gap: 5px;
  margin-top: 5px;
}
.queued-message__edit-actions button,
.queued-message__actions button {
  display: flex;
  width: auto;
  height: 24px;
  align-items: center;
  justify-content: center;
  padding: 0 7px;
  border-radius: 5px;
  color: #5f7182;
  font-size: 11px;
}
.queued-message__edit-actions button:first-child {
  background: #1d6fd1;
  color: #fff;
}
.queued-message__actions {
  display: flex;
  align-items: center;
  gap: 2px;
}
.queued-message__actions button {
  width: 24px;
  padding: 0;
}
.queued-message__actions button:hover,
.queued-message__edit-actions button:hover {
  background: #e5f2fb;
  color: #245f91;
}
.send-mode-control {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: #f1f3f5;
}
.send-mode-control button {
  display: flex;
  width: auto;
  min-width: 78px;
  height: 28px;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 0 8px;
  border-radius: 5px;
  color: #687482;
}
.send-mode-control button strong {
  font-size: 11px;
  font-weight: 600;
}
.send-mode-control button span {
  font-size: 9px;
  white-space: nowrap;
}
.send-mode-control button.is-active {
  background: #fff;
  color: #1d5f99;
  box-shadow: 0 1px 3px rgba(30, 60, 90, 0.1);
}
/* 消息导航轨：贴右缘的一条窄轨，每条提问一个短横，悬停出预览卡。 */
.anchor-rail {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 6;
  display: flex;
  width: 44px;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 14px 0;
}
.anchor-rail button {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.anchor-panel-toggle {
  position: absolute;
  top: 12px;
  right: 10px;
  z-index: 7;
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #8a9099;
  cursor: pointer;
}
.anchor-panel-toggle:hover,
.anchor-panel-toggle[aria-expanded='true'] {
  background: #f2f3f5;
  color: #303540;
}
.anchor-dashes {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  margin: auto 0;
}
.anchor-rail .anchor-dash {
  width: 14px;
  height: 3px;
  padding: 0;
  border-radius: 2px;
  background: #d2d5da;
  transition: width 120ms ease, background 120ms ease;
}
.anchor-rail .anchor-dash:hover,
.anchor-rail .anchor-dash.is-active {
  width: 18px;
  background: #8b9199;
}
.anchor-preview {
  position: absolute;
  top: 50%;
  right: 48px;
  width: 232px;
  transform: translateY(-50%);
  border: 1px solid #ebe9f4;
  border-radius: 10px;
  padding: 10px 12px;
  background: #fdfcff;
  box-shadow: 0 10px 26px rgba(24, 22, 48, 0.1);
  pointer-events: none;
}
.anchor-preview p {
  overflow: hidden;
  margin: 0;
  color: #8f939c;
  font-size: 12px;
  line-height: 2;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.anchor-preview p.is-active {
  color: #21252d;
  font-weight: 600;
}
.compact-composer {
  position: absolute;
  left: 50%;
  bottom: 16px;
  width: min(800px, calc(100% - 152px));
  transform: translateX(-50%);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: end;
  gap: 5px;
  padding: 12px 12px 9px;
  border: 1px solid #ddd;
  border-radius: 15px;
  background: #fff;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.06);
}
.compact-composer > .detail-input-line {
  grid-column: 1 / -1;
}
.compact-composer textarea {
  height: 42px;
  resize: none;
  border: 0;
  outline: 0;
  font: 14px/22px inherit;
}
.compact-composer button {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 50%;
}
.compact-composer > button:last-of-type {
  background: #111;
  color: #fff;
}
.compact-composer > .send-mode-control {
  grid-column: 1 / 2;
  justify-self: start;
}
.compact-composer button:disabled {
  background: #ddd;
}
.compact-composer small {
  grid-column: 1/-1;
  text-align: center;
  color: #aaa;
  font-size: 10px;
}
/* 任务文件面板是布局内的一列，列表与预览共用同一个形态和宽度，不覆盖对话区。 */
.artifact-side {
  position: relative;
  z-index: 2;
  display: flex;
  height: 100%;
  min-height: 0;
  flex: 0 0 min(70%, 1200px);
  max-width: max(380px, calc(100% - 520px));
  min-width: 0;
  overflow: hidden;
  border-left: 1px solid #e8e8e8;
  background: #fff;
}
/* 全屏预览时把文件列提到左侧会话栏与快捷跳转轨之上，浮层才能盖住整个工作区。 */
.artifact-side--fullscreen {
  z-index: 1200;
}
/* 文件侧栏打开时对话列收窄，右侧只要给窄轨留位，不再按 215px 空留。 */
.detail-shell--artifacts .conversation {
  padding: 32px 60px 142px 34px;
}
.detail-shell--artifacts .compact-composer {
  width: min(720px, calc(100% - 108px));
}
@media (max-width: 900px) {
  .conversation {
    padding: 28px 20px 150px;
  }
  .anchor-rail {
    z-index: 30;
    width: 36px;
  }
  .anchor-preview {
    width: 208px;
    right: 40px;
  }
  .compact-composer {
    width: calc(100% - 32px);
  }
  /* 窄屏下文件区占据整列，对话列让位，避免两边都被压扁。 */
  .detail-shell--artifacts .detail-shell__main {
    display: none;
  }
  .detail-shell--artifacts .artifact-side {
    width: 100%;
    min-width: min(320px, 100%);
    flex: 1 1 100%;
    max-width: none;
  }
}
.plan-card {
  margin: 18px 0;
  border: 1px solid #dbe6f5;
  border-radius: 14px;
  background: #fbfdff;
  padding: 17px;
}
.plan-card > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.plan-card > header > div {
  display: flex;
  align-items: center;
  gap: 10px;
}
.plan-icon {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border-radius: 10px;
  background: #e9f3ff;
  color: #1973da;
}
.plan-card header strong,
.plan-card header p {
  display: block;
  margin: 0;
}
.plan-card header p {
  color: #758397;
  font-size: 11px;
}
.plan-state {
  border-radius: 12px;
  background: #fff3dc;
  padding: 3px 8px;
  color: #b87310;
  font-size: 11px;
}
.plan-state.running {
  background: #eaf7ef;
  color: #248157;
}
.plan-state.cancelled {
  background: #f0f1f3;
  color: #777;
}
.plan-card ol {
  margin: 15px 0;
  padding: 0;
  list-style: none;
}
.plan-card li {
  display: grid;
  grid-template-columns: 27px 1fr auto;
  align-items: center;
  gap: 10px;
  border-top: 1px solid #edf0f4;
  padding: 10px 0;
}
.plan-card li > span {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: #f0f4f9;
  color: #52708f;
  font-size: 11px;
}
.plan-card li strong,
.plan-card li small {
  display: block;
}
.plan-card li strong {
  font-size: 12px;
}
.plan-card li small,
.plan-card li em {
  color: #8b96a4;
  font-size: 10px;
  font-style: normal;
}
.plan-card footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.plan-card footer button {
  display: flex;
  align-items: center;
  gap: 5px;
  border: 1px solid #dce2e9;
  border-radius: 8px;
  background: #fff;
  padding: 7px 11px;
  color: #536174;
  font: 12px inherit;
  cursor: pointer;
}
.plan-card footer .run-now {
  border-color: #1677ff;
  background: #1677ff;
  color: #fff;
}
.deliverables {
  display: grid;
  gap: 8px;
}
.deliverables article {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px solid #e6e9ed;
  border-radius: 10px;
  padding: 11px 12px;
}
.file-icon {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  border-radius: 9px;
}
.file-icon.blue {
  background: #eaf3ff;
  color: #2678d8;
}
.file-icon.green {
  background: #eaf8f0;
  color: #25855b;
}
.file-icon.orange {
  background: #fff1e8;
  color: #d66b25;
}
.deliverables article > div {
  min-width: 0;
  flex: 1;
}
.deliverables strong,
.deliverables small {
  display: block;
}
.deliverables strong {
  font-size: 12px;
}
.deliverables small {
  color: #9099a5;
  font-size: 10px;
}
.deliverables button {
  display: flex;
  align-items: center;
  gap: 5px;
  border: 0;
  background: transparent;
  color: #2875d4;
  font: 11px inherit;
  cursor: pointer;
}
.template-tip {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-top: 9px;
  border-radius: 9px;
  background: #fff7ed;
  padding: 10px 12px;
  color: #b86626;
}
.template-tip span {
  min-width: 0;
  flex: 1;
  color: #7b6656;
  font-size: 11px;
}
.template-tip strong {
  color: #9c561f;
}
.template-tip button {
  border: 0;
  background: transparent;
  color: #b86626;
  font: 11px inherit;
  cursor: pointer;
}
.source-panel {
  margin-top: 22px;
  border: 1px solid #e5e8ed;
  border-radius: 12px;
  padding: 14px 15px;
}
.source-panel > header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
}
.source-panel > header strong {
  font-size: 13px;
}
.source-panel > header span {
  color: #929aa5;
  font-size: 11px;
}
.source-panel > div {
  display: grid;
  grid-template-columns: 82px 1fr;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.source-type {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 6px;
  padding: 5px 7px;
  font-size: 10px;
}
.source-type.knowledge {
  background: #edf5ff;
  color: #2874cf;
}
.source-type.web {
  background: #edf8f2;
  color: #267f58;
}
.source-panel > div > button {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: 8px;
  background: #f8f9fa;
  padding: 8px 9px;
  color: #556273;
  text-align: left;
  cursor: pointer;
}
.source-panel button b {
  color: #3578c7;
}
.source-panel button span {
  min-width: 0;
  flex: 1;
}
.source-panel button strong,
.source-panel button small {
  display: block;
}
.source-panel button strong {
  font-size: 11px;
}
.source-panel button small {
  color: #9199a4;
  font-size: 10px;
}
.dws-card {
  display: flex;
  gap: 14px;
  margin: 16px 0;
  border: 1px solid #dce8f8;
  border-radius: 14px;
  padding: 16px 18px;
  background: #f8fbff;
  line-height: 1.5;
}
.dws-card__icon {
  display: grid;
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  place-items: center;
  border-radius: 11px;
  background: #e8f2ff;
  color: #1677ff;
}
.dws-card__icon.is-warning {
  background: #fff3dc;
  color: #c87911;
}
.dws-card__body {
  min-width: 0;
  flex: 1;
}
.dws-card__body h2 {
  margin: 0;
  font-size: 16px;
}
.dws-card__body p {
  margin: 6px 0;
  color: #596579;
}
.dws-card__body > small {
  color: #8b96a8;
}
.dws-card footer {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 12px;
}
.dws-card footer button {
  display: inline-flex;
  height: 34px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid #d5dce7;
  border-radius: 8px;
  padding: 0 15px;
  background: #fff;
  color: #465366;
  font: 13px inherit;
}
.dws-card footer button.primary {
  border-color: #1677ff;
  background: #1677ff;
  color: #fff;
}
.dws-success {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 12px 0;
  color: #238653;
  font-size: 13px;
}
.dws-card dl {
  display: grid;
  grid-template-columns: 76px 1fr;
  gap: 6px 12px;
  margin: 12px 0;
  font-size: 13px;
}
.dws-card dt {
  color: #8a93a2;
}
.dws-card dd {
  margin: 0;
  color: #333;
}
.dws-card .dws-warning {
  border-top: 1px solid #eadfcd;
  padding-top: 9px;
  color: #a86511;
  font-size: 12px;
}
.dws-result {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin: 18px 0;
  border: 1px solid #cfe9d9;
  border-radius: 13px;
  padding: 17px;
  background: #f4fbf6;
  color: #238653;
}
.dws-result strong {
  display: block;
  color: #246b43;
}
.dws-result p {
  margin: 3px 0 0;
  color: #678272;
  font-size: 13px;
}
.context-suggestions {
  width: min(520px, 100%);
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.context-suggestions button {
  border: 0;
  border-radius: 12px;
  padding: 9px 14px;
  background: #f5f5f5;
  color: #30343a;
  text-align: left;
}
.context-suggestions button::after {
  margin-left: 10px;
  content: '→';
}
.context-suggestions button:hover {
  background: #eceff3;
  color: #111;
}
.process-overview {
  padding: 12px 16px;
  background: #f7f8fa;
  border-radius: 8px;
  margin-bottom: 18px;
  font-size: 13px;
}
.process-overview p {
  margin: 4px 0;
}
.process-overview small {
  color: #6b7280;
}
.process-summary {
  margin: 0 0 12px;
}
.process-summary > button {
  display: flex;
  width: 100%;
  height: 38px;
  align-items: center;
  gap: 9px;
  box-sizing: border-box;
  margin: 0;
  border: 1px solid #e5e8ed;
  border-radius: 10px;
  background: #fafbfc;
  padding: 0 12px;
  color: #596579;
  font: 12px inherit;
  cursor: pointer;
}
.process-summary > button:hover { border-color: #d6dce4; background: #f6f8fa; }
.process-title { display: inline-flex; align-items: center; gap: 7px; color: #394453; font-weight: 600; }
.process-title i { width: 7px; height: 7px; border-radius: 50%; background: #8c98a7; }
.process-summary.done .process-title i { background: #2d966a; }
.process-summary.running .process-title i { background: #2b78d0; box-shadow: 0 0 0 4px #e5f0fc; }
.process-summary.failed .process-title i { background: #d64b45; }
.process-meta { margin-left: auto; color: #8c95a1; }
.process-summary svg { color: #7f8996; transition: transform .16s ease; }
.process-summary svg.open { transform: rotate(180deg); }
.process-overview {
  margin: 0 0 18px;
  border: 1px solid #e4e8ed;
  border-radius: 12px;
  background: #fff;
  padding: 14px 16px 8px;
  font-size: 12px;
}
.process-overview > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding-bottom: 11px; border-bottom: 1px solid #eef0f3; }
.process-overview > header strong,
.process-overview > header small { display: block; }
.process-overview > header strong { color: #303947; font-size: 13px; }
.process-overview > header small { margin-top: 2px; color: #8b94a0; }
.process-overview > header > span { border-radius: 12px; background: #f1f3f5; padding: 3px 8px; color: #8a929d; font-size: 9px; white-space: nowrap; }
.process-overview ol { margin: 0; padding: 0; list-style: none; }
.process-overview li { position: relative; display: grid; grid-template-columns: 25px 1fr auto auto; align-items: center; gap: 10px; min-height: 54px; border-bottom: 1px solid #f1f2f4; }
.process-overview li:last-child { border-bottom: 0; }
.process-step-index { display: grid; width: 20px; height: 20px; place-items: center; border-radius: 50%; background: #eef1f4; color: #7c8794; font-size: 10px; }
.process-overview li.done .process-step-index { background: #e9f7ef; color: #25845c; }
.process-overview li.running .process-step-index { background: #e8f2ff; color: #276fc5; }
.process-overview li.failed .process-step-index { background: #fff0ee; color: #c84a43; }
.process-overview li > div:nth-child(2) strong,
.process-overview li > div:nth-child(2) small { display: block; }
.process-overview li > div:nth-child(2) strong { color: #364150; font-size: 12px; }
.process-overview li > div:nth-child(2) small { margin-top: 1px; color: #8c95a0; font-size: 10px; }
.process-step-state { min-width: 54px; text-align: right; }
.process-step-state span,
.process-step-state time { display: block; }
.process-step-state span { color: #657181; font-size: 10px; }
.process-step-state time { margin-top: 1px; color: #9ca3ad; font-size: 9px; }
.process-overview li.failed .process-step-state span { color: #c84a43; }
.process-overview li.running .process-step-state span { color: #276fc5; }
.process-overview li > button { border: 0; border-radius: 8px; background: #edf4fd; padding: 5px 8px; color: #276fc5; font: 10px inherit; cursor: pointer; }
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.compact-composer .template-tip{position:absolute;bottom:calc(100% + 10px);left:0;right:0;margin:0;box-shadow:0 4px 16px #00000008}.compact-composer .template-tip button{width:auto;flex-shrink:0}.compact-composer .template-tip button:last-child{position:static}
.detail-input-line{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}.detail-input-line>.expert-todo-progress{width:100%;flex-basis:100%;margin-bottom:2px}.detail-input-line textarea{min-width:0;width:0;flex:1;padding-top:4px}.composer-plus-btn,.composer-globe-btn{flex-shrink:0;color:#666;transition:color .15s}.composer-plus-btn:hover,.composer-globe-btn:hover{color:#111}.next-expert-chip{display:flex;flex:0 1 auto;max-width:45%;align-items:center;gap:6px;white-space:nowrap;border-radius:6px;background:#edf5ff;color:#246ec9;padding:4px 8px;font-size:12px}.next-expert-chip span{overflow:hidden;text-overflow:ellipsis}.next-expert-chip button{width:18px!important;height:18px!important;display:grid;place-items:center;background:transparent!important;color:inherit!important}.follow-up-routing{padding:14px;background:#f4f7fb;border-radius:9px;font-size:13px;color:#567}

@media(min-width:1100px){
  .detail-shell--preview .conversation{width:calc(100% - 430px);padding-right:24px;padding-left:36px;box-sizing:border-box}
  .detail-shell--preview .compact-composer{left:calc((100% - 430px)/2);width:min(760px,calc(100% - 500px));box-sizing:border-box}
}
.detail-shell--preview .anchor-rail{z-index:6}
.plan-line{width:100%;background:transparent;text-align:left;cursor:pointer;display:grid;grid-template-columns:auto minmax(0,1fr) auto 14px;align-items:center;gap:9px;margin:14px 0;border-top:1px solid #edf0f4;border-bottom:1px solid #edf0f4;padding:10px 0;white-space:nowrap}.plan-details{margin:0 0 14px;padding-left:24px;color:#637080;font-size:12px;line-height:1.9}.plan-line-count{border-radius:10px;background:#edf4fd;padding:2px 7px;color:#2d72c2;font-size:10px}.plan-line strong{overflow:hidden;text-overflow:ellipsis;font-size:12px}.plan-line small{overflow:hidden;max-width:210px;text-overflow:ellipsis;color:#8a94a1;font-size:10px}.tool-call-row{display:grid;grid-template-columns:30px minmax(0,1fr) auto;align-items:center;gap:10px;padding:12px 0}.tool-call-icon{display:grid;width:28px;height:28px;place-items:center;border-radius:8px;background:#edf4fd;color:#3477c5}.tool-call-row>div strong,.tool-call-row>div small{display:block}.tool-call-row>div strong{font-size:12px}.tool-call-row>div small{margin-top:2px;color:#8b94a0;font-size:10px}.tool-call-row>span:last-child{color:#778291;font-size:10px;white-space:nowrap}.tool-call-row.failed .tool-call-icon{background:#fff0ed;color:#c84a43}.ai-reply-row{display:flex;align-items:flex-start;gap:10px;border-top:1px solid #eef0f3;padding:11px 0 5px}.ai-reply-row>span{flex:none;border-radius:5px;background:#f2f3f5;padding:2px 6px;color:#687382;font-size:10px}.ai-reply-row p{margin:0;color:#586575;font-size:11px}.ppt-skill-card{background:#f7f8fa;color:#4f5b69}.ppt-skill-card .skill-icon{display:grid;width:30px;height:30px;flex:none;place-items:center;border-radius:8px;background:#fff0e8;color:#d3672b}.ppt-skill-card>span:nth-child(2){line-height:1.45}.ppt-skill-card>span:nth-child(2) strong{display:block;color:#343d49}.ppt-skill-card button{display:inline-flex!important;width:auto!important;height:28px!important;align-items:center;gap:4px;border-radius: 8px!important;padding:0 8px!important;background:#fff!important;color:#526173!important}.visually-hidden{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important}
.message-time{display:block;min-height:16px;margin-top:6px;color:#a0a5ad;font-size:10px;line-height:16px;opacity:0;transition:opacity .15s}.user-message>time.message-time{text-align:right;order:2}.user-message:hover>.message-time,.user-message:focus-within>.message-time,.answer:hover>.message-time,.answer:focus-within>.message-time{opacity:1}.process-summary>button{border:0!important;border-radius:0!important;background:transparent!important;padding:5px 0!important;min-height:24px;gap:8px}.process-summary>button:hover{background:transparent!important}.process-title{font-weight:400!important;font-size:12px;color:#7c838c!important}.process-title i{width:5px;height:5px;background:#a3a9b2!important;box-shadow:none!important}.process-meta{font-size:10px}.process-overview{background:transparent!important;border:0!important;border-left:1px solid #eaeaea!important;border-radius:0!important;padding:8px 0 8px 16px!important;margin:4px 0 12px!important}.process-overview>header{border:0!important;padding-bottom:6px!important}.tool-call-row{padding:6px 0!important}.tool-call-icon{background:#f1f2f4!important;color:#858c96!important;width:22px!important;height:22px!important;border-radius:5px!important}.ai-reply-row{padding:7px 0!important;border:0!important}.process-attempts{background:transparent}

.anchor-rail--collapsed{display:none}
.anchor-fab{display:none}
.anchor-collapse{margin-top:8px!important;color:#9aa0a8!important;font-size:11px!important}
@media (max-width:900px){.anchor-fab{display:flex;position:absolute;top:50px;right:8px;z-index:31;align-items:center;gap:5px;padding:7px 10px;border:1px solid #e4e6ea;border-radius:8px;color:#555;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.06);font-size:11px;cursor:pointer}}
.sent-attachments{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin:-20px 0 28px}
.sent-attachments button{display:flex;flex-direction:column;gap:4px;max-width:150px;padding:6px;border:1px solid #eaecef;border-radius:10px;background:#fff;cursor:pointer}
.sent-attachments img{width:100%;max-height:110px;object-fit:cover;border-radius:6px}
.sent-attachments span{overflow:hidden;color:#8a9099;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
.image-lightbox{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;background:rgba(15,18,24,.62)}
.image-lightbox__panel{display:flex;flex-direction:column;width:min(720px,calc(100vw - 40px));max-height:calc(100vh - 60px);padding:14px;border-radius:13px;background:#fff}
.image-lightbox__panel header{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px}
.image-lightbox__panel header strong{overflow:hidden;font-size:13px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.image-lightbox__panel header button{display:grid;place-items:center;width:28px;height:28px;border:0;border-radius: 8px;color:#666;background:transparent;cursor:pointer}
.image-lightbox__panel header button:hover{background:#f2f3f5}
.image-lightbox__panel img{min-height:0;max-height:calc(100vh - 180px);object-fit:contain}
.image-lightbox__panel footer{display:flex;justify-content:flex-end;padding-top:10px}
.image-lightbox__panel footer button{display:inline-flex;align-items:center;gap:5px;padding:7px 12px;border:1px solid #e4e6ea;border-radius:8px;color:#444;background:#fff;font-size:12px;cursor:pointer}
</style>











