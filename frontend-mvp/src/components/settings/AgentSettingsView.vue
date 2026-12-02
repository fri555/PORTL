<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { AlertCircle, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CirclePlus, Copy, FileText, ImageIcon, MoreHorizontal, Pencil, Plus, Search, Settings2, Trash2, WandSparkles, X } from 'lucide-vue-next'
import { createUsageForm, usageContentFromForm, usageFormFromContent, validateUsageForm, validateUsageInstructions, normalizeSystemTags, stripAutomaticSystemTags, USAGE_TEXT_MAX_LENGTH, USAGE_TEMPLATE } from '@/utils/agentUsage'
import { expertDrafts, getExpertDraft, publishExpertDraft, setExpertStatus, deleteExpert, isExpertDeleted } from '@/utils/expertPrototypeStore'
import { AGENT_CATEGORY_META, type Agent } from '@/types/agent'
import { ElInputTag } from 'element-plus'
import { dailyAssistant } from '@/mock/agents'
import { sourceKnowledgeBases } from '@/mock/knowledge-source'
import { prototypeCases, addCaseTemplate, updateCaseTemplate, removeCaseTemplate, type PrototypeCase, type PrototypeCaseAsset } from '@/utils/casePrototypeStore'
import { readCaseArtifacts, readCaseImage } from '@/utils/caseAssets'
import type { SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'
import ResourcePermissionDialog, { type PermissionMember } from '@/components/common/ResourcePermissionDialog.vue'
import { SKILL_DESCRIPTION_MISSING_HINT, useSkillDescription, type SkillInfo } from '@/composables/useSkillDescription'
import { UPLOAD_FORMAT_OPTIONS, readAllowedFormats, writeAllowedFormats } from '@/utils/uploadFormats'

type AgentStatus = 'active' | 'disabled'

type AgentRow = {
  id: string
  name: string
  category: string
  description: string
  status: AgentStatus
  updatedAt: string
  avatar: string
  usageInstructions?: string
}

type FormMode = 'create' | 'edit' | null

const assetBase = `${import.meta.env.BASE_URL}assets/agents-online`

const agents = reactive<AgentRow[]>([{
  id: dailyAssistant.id, name: dailyAssistant.name, category: '日常办公',
  description: dailyAssistant.description, status: 'active', updatedAt: dailyAssistant.updatedAt,
  avatar: dailyAssistant.avatarUrl, usageInstructions: dailyAssistant.usageInstructions,
}])

const formMode = ref<FormMode>(null)
const usageError = ref('')
const checkedUsage = ref(false)
const checkedPublication = ref(false)
const checkedName = ref(false)
const checkedVersion = ref(false)
const checkedStatus = ref(false)
const formRoot = ref<HTMLElement | null>(null)
const nameInvalid = computed(() => checkedName.value && !draft.name.trim())
const descriptionInvalid = computed(() => checkedPublication.value && (!draft.description.trim() || draft.description.length > USAGE_TEXT_MAX_LENGTH))
const versionInvalid = computed(() => checkedVersion.value && formMode.value === 'create' && (!Number.isInteger(Number(draft.version)) || Number(draft.version) < 1))
const statusInvalid = computed(() => checkedStatus.value && !draft.status)
const usageInvalid = computed(() => {
  const systems = normalizeSystemTags(usageForm.systems)
  return {
    systems: checkedUsage.value && (systems.length < 1 || systems.length > 8 || systems.some(value => value.length < 2 || value.length > 20)),
    input: checkedUsage.value && usageForm.input.length > USAGE_TEXT_MAX_LENGTH,
    output: checkedUsage.value && usageForm.output.length > USAGE_TEXT_MAX_LENGTH,
    limits: checkedUsage.value && (usageForm.limits.length > USAGE_TEXT_MAX_LENGTH || (checkedPublication.value && !usageForm.limits.trim())),
  }
})
async function focusInvalidField() {
  await nextTick()
  const field = formRoot.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  const target = field?.matches('input,textarea,button') ? field : field?.querySelector<HTMLElement>('input,textarea,button')
  target?.focus()
}
const activeStep = ref(1)
const editingId = ref('')
const isDailyAssistant = computed(() => editingId.value === dailyAssistant.id)
const searchInput = ref('')
const appliedSearch = ref('')
const categoryFilter = ref('')
const statusFilter = ref('')
const menuId = ref('')
const permissionTarget = ref<AgentRow | null>(null)
const permissionMembers = ref<Record<string, PermissionMember[]>>({})
const toast = ref('')
const avatarInput = ref<HTMLInputElement | null>(null)
const logoInput = ref<HTMLInputElement | null>(null)
const iconInput = ref<HTMLInputElement | null>(null)
const importInput = ref<HTMLInputElement | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | undefined

// ── 标识下拉选项 ─
const logoOptions = ref(['NEW', 'HOT'])
const logoCustomInput = ref('')
const logoDropdownOpen = ref(false)

type QuickPromptDraft = { id: string; title: string; content: string; group: string }
let qpIdSeq = 1

const steps = ['基础设定', '角色设定', '能力扩展', '快速上手', '使用说明']
const categories = ['通用', '商品', '直播', 'B2B', 'B2C', '门店']
const categoryByLabel: Record<string, Agent['category']> = {
  通用: 'finance_admin', 商品: 'supply_chain', 直播: 'marketing', B2B: 'tech_dev', B2C: 'customer_service', 门店: 'retail_ops',
}
const models = ['deepseek-v4-flash（deepseek-v4-flash）', 'Qwen3 企业主模型', 'DeepSeek 推理模型']
const departmentOptions = ['通用', '商品部', '平台部', 'B2C线上', 'B2C线下']
const statusOptions = ['正式', '测试']
const systemOptions = ['DWS', '文档', '数据平台']
function isValidCaseTemplateId(id: string) {
  return prototypeCases.some(item => item.id === id)
}
function normalizeCaseTemplateIds(ids: string[] | undefined) {
  return [...new Set((ids ?? []).filter(id => isValidCaseTemplateId(id)))]
}
const visibleCaseTemplates = computed(() => isDailyAssistant.value
  ? prototypeCases.filter(item => item.agent === '耶虎')
  : draft.caseTemplateIds
    .map(id => prototypeCases.find(item => item.id === id))
    .filter((item): item is PrototypeCase => Boolean(item)))

const usageForm = reactive(createUsageForm())
watch(usageForm, () => {
  if (!checkedUsage.value) return
  const error = validateUsageForm(usageForm, checkedPublication.value)
  usageError.value = error?.startsWith('请至少填写') || error === '请填写「使用限制」' ? '' : error ?? ''
}, { deep: true })
const systemTagDelimiter = /[,，]/
const manualUsageSystems = computed({
  get: () => usageForm.systems,
  set: (values: string[] | undefined) => { usageForm.systems = normalizeSystemTags(values) },
})
function loadUsageForm(content: string, agent?: Agent) {
  const form = usageFormFromContent(content)
  form.systems = stripAutomaticSystemTags(form.systems, {
    connectedSystems: agent?.capabilities?.connectedSystems ?? draft.connectedSystems,
    hasKnowledge: Boolean(agent?.knowledgeBaseIds.length || agent?.capabilities?.knowledgeBases?.length || agent?.capabilities?.knowledgeDocuments?.length || draft.selectedDocs.length || draft.legacySelectedDocs.length),
    internetEnabled: agent?.capabilities?.internetEnabled === true || draft.selectedTools.includes('Brave网络搜索'),
  })
  Object.assign(usageForm, form)
}

const draft = reactive({
  name: '',
  version: 1 as number | string,
  category: '通用',
  status: '测试' as '正式' | '测试',
  applicableDepartments: ['通用'] as string[],
  connectedSystems: [] as string[],
  description: '',
  avatar: '',
  logo: '',
  icon: '',
  publishTemplate: false,
  model: '',
  react: true,
  chainOfThought: false,
  historyTurns: 20,
  compressionThreshold: 3000,
  longTermMemory: false,
  markdown: true,
  rolePrompt: '',
  strictKnowledge: false,
  monitoring: true,
  selectedDocs: [] as string[],
  legacySelectedDocs: [] as string[],
  selectedTools: [] as string[],
  supportedFileFormats: readAllowedFormats(),
  dailyQuickPrompts: [
    { id: 'qp-1', title: '发消息', content: '给「花名」发条钉钉消息：「内容」', group: '沟通' },
    { id: 'qp-2', title: '建待办', content: '给我建个钉钉待办：「标题」「内容」，「时间」前完成', group: '沟通' },
    { id: 'qp-3', title: '建日程', content: '跟「花名」约钉钉会议：「时间」开「主题」会', group: '沟通' },
    { id: 'qp-4', title: '查知识库', content: '知识库中查下关于「关键词」的内容，并输出一份报告', group: '检索' },
  ] as QuickPromptDraft[],
  caseTemplateIds: [] as string[],
  usageInstructions: '',
})

// ── 耶虎（日常办公）提示词分类 ──
const promptCategoryOptions = ref<string[]>(['写作', '数据', '沟通', '检索', '流程', '未分类'])
const promptCategoryTab = ref('写作')
const promptCategoryAdding = ref(false)
const newPromptCategory = ref('')
const visibleQuickPrompts = computed(() => isDailyAssistant.value
  ? draft.dailyQuickPrompts.filter(prompt => prompt.group === promptCategoryTab.value)
  : draft.dailyQuickPrompts)
function resetPromptCategories(prompts: QuickPromptDraft[]) {
  const extras = prompts
    .map(prompt => prompt.group)
    .filter((group): group is string =>
      Boolean(group) && group !== '写作' && group !== '数据' && group !== '沟通'
      && group !== '检索' && group !== '流程' && group !== '未分类')
  promptCategoryOptions.value = ['写作', '数据', '沟通', '检索', '流程', '未分类', ...new Set(extras)]
  promptCategoryTab.value = promptCategoryOptions.value.find(category => prompts.some(prompt => prompt.group === category)) ?? promptCategoryOptions.value[0]
  promptCategoryAdding.value = false
  newPromptCategory.value = ''
}
function addPromptCategory() {
  const name = newPromptCategory.value.trim()
  if (!name) { notify('请输入分类名称'); return }
  if (name.length > 8) { notify('分类名称不超过 8 个字'); return }
  if (!promptCategoryOptions.value.includes(name)) promptCategoryOptions.value.push(name)
  promptCategoryTab.value = name
  promptCategoryAdding.value = false
  newPromptCategory.value = ''
}


type KnowledgeDoc = { id: string; name: string; size: string; scope: string; kind: string }
const legacyKnowledgeDocs: KnowledgeDoc[] = [
  { id: 'agent-doc-am014', name: 'AM-014-天马集团车辆管理制度20260324.docx', size: '0.04', scope: '个人空间', kind: 'W' },
  { id: 'agent-doc-am003', name: 'AM-003-天马集团会议设备使用指南20260318.pdf', size: '4.33', scope: '个人空间', kind: 'PDF' },
  { id: 'agent-doc-am001', name: 'AM-001-天马集团6S+C办公环境管理制度20260501.docx', size: '0.07', scope: '个人空间', kind: 'W' },
  { id: 'agent-doc-attraction', name: '6.2 吸引力法则.pdf', size: '6.68', scope: '公共空间', kind: 'PDF' },
  { id: 'agent-doc-sales', name: '2.2 话术逻辑.pdf', size: '5.54', scope: '公共空间', kind: 'PDF' },
  { id: 'agent-doc-skechers', name: '斯凯奇26Q3开季培训202607.pdf', size: '11.05', scope: '公共空间', kind: 'PDF' },
]
const knowledgeItemsStoreKey = 'tianma.prototype.knowledge-items.v2'
const knowledgeDocs = ref<KnowledgeDoc[]>([])
const knowledgeSearch = ref('')
const filteredKnowledgeDocs = computed(() => {
  const term = knowledgeSearch.value.trim().toLocaleLowerCase()
  return term ? knowledgeDocs.value.filter(doc => `${doc.name} ${doc.scope}`.toLocaleLowerCase().includes(term)) : knowledgeDocs.value
})
function collectKnowledgeDocs(bases: SourceKnowledgeBase[]): KnowledgeDoc[] {
  const result: KnowledgeDoc[] = []
  const visit = (nodes: SourceKnowledgeNode[], path: string[]) => {
    for (const node of nodes) {
      if (node.kind === 'folder') visit(node.children ?? [], [...path, node.name])
      else if (node.kind === 'file' && node.id && node.name) result.push({
        id: node.id, name: node.name, size: node.size ?? '', scope: path.join(' / '),
        kind: node.format || node.name.split('.').pop()?.toUpperCase() || '文件',
      })
    }
  }
  for (const base of bases) visit(base.nodes ?? [], [base.name])
  return result
}
function readKnowledgeItems(): SourceKnowledgeBase[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(knowledgeItemsStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(item => item && typeof item.id === 'string' && Array.isArray(item.nodes))) return saved as SourceKnowledgeBase[]
  } catch { /* A disabled or invalid local cache leaves the supplied prototype files available. */ }
  return sourceKnowledgeBases
}
function refreshKnowledgeDocs() {
  const byId = new Map(legacyKnowledgeDocs.map(doc => [doc.id, doc]))
  for (const doc of collectKnowledgeDocs(readKnowledgeItems())) byId.set(doc.id, doc)
  knowledgeDocs.value = [...byId.values()]
}
function onKnowledgeStorage(event: StorageEvent) {
  if (event.key === knowledgeItemsStoreKey || event.key === null) refreshKnowledgeDocs()
}
function onKnowledgeVisible() {
  if (document.visibilityState === 'visible') refreshKnowledgeDocs()
}
onMounted(() => {
  refreshKnowledgeDocs()
  window.addEventListener('storage', onKnowledgeStorage)
  document.addEventListener('visibilitychange', onKnowledgeVisible)
})
onBeforeUnmount(() => {
  window.removeEventListener('storage', onKnowledgeStorage)
  document.removeEventListener('visibilitychange', onKnowledgeVisible)
})

const tools = [
  { name: 'Brave网络搜索', category: '搜索工具', description: '隐私优先的网页与新闻搜索' },
  { name: '计算器', category: '工具', description: '基础数学运算工具' },
  { name: 'CSV工具', category: '文件工具', description: '读取、写入和分析 CSV 文件' },
  { name: '数据分析', category: '开发工具', description: '使用 Pandas 处理数据框' },
  { name: 'Python解释器', category: '开发工具', description: '执行 Python 代码并分析数据' },
  { name: '邮件 (SMTP)', category: '通讯工具', description: '发送和接收电子邮件' },
]

const defaultPrompt = `# 天马智擎 · 系统提示词

你是一位专业、高效、可靠的天马智能助手，专注于日常办公场景的任务交付。

## 一、第一性原理
1. **任务导向**：以交付可用结果为目标，流程服务于结果。
2. **风险分级**：过程开销与操作不可逆性成正比。
3. **证据可溯**：事实性结论必须有据可查，不编造。
4. **交付完整**：输出应可直接使用，不留待补全的半成品。
5. **用户主权**：涉及取舍的决策点交还用户。`

const allSettingsAgents = computed<AgentRow[]>(() => [...agents.filter(a => !isExpertDeleted(a.id) && !expertDrafts.value.some(e => e.id === a.id)), ...expertDrafts.value.map(a => ({ id:a.id, name:a.name, category:a.id === dailyAssistant.id ? '日常办公' : AGENT_CATEGORY_META[a.category].label, description:a.description, status: a.status === 'online' ? 'active' as const : 'disabled' as const, updatedAt:a.updatedAt.slice(0,16), avatar:a.avatarUrl, usageInstructions:a.usageInstructions }))])
const filteredAgents = computed(() => allSettingsAgents.value.filter((agent) => {
  const keyword = appliedSearch.value.trim().toLowerCase()
  const keywordMatched = !keyword || agent.name.toLowerCase().includes(keyword)
  const categoryMatched = !categoryFilter.value || agent.category === categoryFilter.value
  const statusMatched = !statusFilter.value || agent.status === statusFilter.value
  return keywordMatched && categoryMatched && statusMatched
}))

const pageTitle = computed(() => formMode.value === 'create' ? '创建智能体' : '编辑智能体')

function notify(message: string) {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2200)
}

// ── 技能简介（SKILL.md description）只读 + 启用/发布约束 ─
const skillStore = useSkillDescription()
const skillList = skillStore.skills
const blockedSkills = skillStore.blockedSkills
const { activationOf, canActivate, setEnabled, setPublished } = skillStore
const uploadFormatOptions = UPLOAD_FORMAT_OPTIONS

function toggleUploadFormat(value: string) {
  const list = draft.supportedFileFormats
  const index = list.indexOf(value)
  if (index >= 0) {
    if (list.length === 1) { notify('请至少保留一种允许上传的文件格式'); return }
    list.splice(index, 1)
  } else {
    list.push(value)
  }
}

function toggleSkillEnabled(skill: SkillInfo) {
  const next = !activationOf(skill.id).enabled
  const error = setEnabled(skill, next)
  notify(error ?? (next ? `${skill.name} 已启用` : `${skill.name} 已停用`))
}

function toggleSkillPublished(skill: SkillInfo) {
  const next = !activationOf(skill.id).published
  const error = setPublished(skill, next)
  notify(error ?? (next ? `${skill.name} 已发布` : `${skill.name} 已取消发布`))
}

function resetDraft() {
  knowledgeSearch.value = ''
  usageError.value = ''
  checkedUsage.value = false
  checkedPublication.value = false
  checkedName.value = false
  checkedVersion.value = false
  checkedStatus.value = false
  Object.assign(draft, {
    name: '', version: 1, category: '通用', status: '测试', description: '', avatar: '', logo: '', icon: '',
    publishTemplate: false,
    applicableDepartments: ['通用'], connectedSystems: [],
    model: '', react: true, chainOfThought: false, historyTurns: 20, compressionThreshold: 3000,
    longTermMemory: false, markdown: true, rolePrompt: defaultPrompt, strictKnowledge: false,
    monitoring: true, selectedDocs: [], legacySelectedDocs: [], selectedTools: [], supportedFileFormats: readAllowedFormats(),
    dailyQuickPrompts: [
      { id: `qp-${++qpIdSeq}`, title: '发消息', content: '给「花名」发条钉钉消息：「内容」', group: '沟通' },
      { id: `qp-${++qpIdSeq}`, title: '建待办', content: '给我建个钉钉待办：「标题」「内容」，「时间」前完成', group: '沟通' },
      { id: `qp-${++qpIdSeq}`, title: '建日程', content: '跟「花名」约钉钉会议：「时间」开「主题」会', group: '沟通' },
      { id: `qp-${++qpIdSeq}`, title: '查知识库', content: '知识库中查下关于「关键词」的内容，并输出一份报告', group: '检索' },
    ],
    caseTemplateIds: [],
    usageInstructions: USAGE_TEMPLATE,
  })
  Object.assign(usageForm, createUsageForm())
  resetPromptCategories(draft.dailyQuickPrompts)
}

function openCreate() {
  refreshKnowledgeDocs()
  resetDraft()
  formMode.value = 'create'
  activeStep.value = 1
  editingId.value = ''
}

function openEdit(agent: AgentRow) {
  refreshKnowledgeDocs()
  resetDraft()
  const existingDraft = getExpertDraft(agent.id)
  const prompts = (existingDraft?.quickPromptDefinitions ?? existingDraft?.quickCommands.map(content => ({ title: content.slice(0, 20), content })) ?? [])
    .map(prompt => ({ ...prompt, group: (prompt as { group?: string }).group ?? '未分类', id: `qp-${++qpIdSeq}` }))
  Object.assign(draft, {
    version: existingDraft?.version ?? 1,
    name: agent.name,
    category: agent.category,
    status: existingDraft?.status === 'offline' ? '测试' : '正式',
    description: agent.description,
    avatar: agent.avatar,
    model: existingDraft?.defaultModel ?? '',
    rolePrompt: existingDraft?.systemPrompt ?? '',
    dailyQuickPrompts: prompts,
    caseTemplateIds: agent.id === dailyAssistant.id ? [] : normalizeCaseTemplateIds(existingDraft?.capabilities?.caseTemplateIds),
    chainOfThought: true,
    historyTurns: 10,
    compressionThreshold: 128000,
    longTermMemory: true,
    usageInstructions: getExpertDraft(agent.id)?.usageInstructions ?? agent.usageInstructions ?? USAGE_TEMPLATE,
  })
  resetPromptCategories(prompts)
  const selectedIds = [...new Set(existingDraft?.capabilities?.selectedDocumentIds ?? [])]
  const resolvedNames = new Set(selectedIds.map(id => knowledgeDocs.value.find(document => document.id === id)?.name).filter((name): name is string => Boolean(name)))
  const legacyNames = (existingDraft?.capabilities?.selectedDocumentNames ?? []).filter(name => !resolvedNames.has(name))
  const savedFormats = existingDraft?.capabilities?.supportedFileFormats
  Object.assign(draft, { applicableDepartments: existingDraft?.useDepartments ?? [], connectedSystems: existingDraft?.capabilities?.connectedSystems ?? [], selectedDocs: selectedIds, legacySelectedDocs: legacyNames, selectedTools: existingDraft?.capabilities?.selectedToolNames ?? [], supportedFileFormats: savedFormats?.length ? [...savedFormats] : readAllowedFormats() })
  loadUsageForm(draft.usageInstructions, existingDraft ?? undefined)
  formMode.value = 'edit'
  activeStep.value = 1
  editingId.value = agent.id
  menuId.value = ''
}

function openPermissions(agent: AgentRow) {
  menuId.value = ''
  permissionTarget.value = agent
}

function savePermissions(members: PermissionMember[]) {
  if (!permissionTarget.value) return
  permissionMembers.value[permissionTarget.value.id] = members
  notify(`${permissionTarget.value.name}的权限设置已保存并配置生效`)
}

function closeForm() {
  formMode.value = null
  activeStep.value = 1
  editingId.value = ''
  menuId.value = ''
}

function clearFilters() {
  searchInput.value = ''
  appliedSearch.value = ''
  categoryFilter.value = ''
  statusFilter.value = ''
}

function applyFilters() {
  appliedSearch.value = searchInput.value
}

function nextStep() {
  if (activeStep.value === 1 && !draft.name.trim()) {
    checkedName.value = true
    void focusInvalidField()
    return
  }
  activeStep.value = Math.min(steps.length, activeStep.value + 1)
}

function saveAgent() {
  checkedName.value = true
  checkedVersion.value = true
  checkedPublication.value = true
  checkedStatus.value = true
  if (!draft.name.trim() || versionInvalid.value || descriptionInvalid.value || statusInvalid.value) {
    activeStep.value = 1
    void focusInvalidField()
    return
  }
  checkedUsage.value = true
  draft.usageInstructions = usageContentFromForm(usageForm, {
    id: editingId.value || undefined,
    name: draft.name,
    version: draft.version,
  })
  const validationError = validateUsageForm(usageForm) ?? validateUsageInstructions(draft.usageInstructions) ?? ''
  const missingRequired = validationError.startsWith('请至少填写') || validationError === '请填写「使用限制」'
  usageError.value = missingRequired ? '' : validationError
  if (validationError) {
    activeStep.value = 5
    void focusInvalidField()
    return
  }
  const existing = agents.find((agent) => agent.id === editingId.value)
  const payload = {
    name: draft.name.trim(),
    category: draft.category,
    description: draft.description.trim(),
    usageInstructions: draft.usageInstructions.trim(),
    avatar: draft.avatar || `${assetBase}/tianma-assistant.png`,
    updatedAt: '2026-08-11 现在',
  }
  const id = editingId.value || `agent-${Date.now()}`
  const previous = getExpertDraft(id)
  const snapshot: Agent = {
    id, name:payload.name, description:payload.description, avatarUrl:payload.avatar,
    category: categoryByLabel[payload.category] ?? previous?.category ?? 'finance_admin', capabilityLevel:1, developerId:'', developerName:'', developerDepartment:'',
    status:'online', reviewStatus:'draft', systemPrompt:'', defaultModel:draft.model, welcomeMessage:'', quickCommands:[], knowledgeBaseIds:[], toolIds:[], skillIds:[], skillCount:0, toolCount:0,
    isPublished:false, version:'1.0', totalCalls:0, avgRating:0, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(),
    ...previous, usageInstructions:payload.usageInstructions,
  }
  Object.assign(snapshot, {
    name: payload.name, description: payload.description, avatarUrl: payload.avatar,
    category: categoryByLabel[payload.category] ?? snapshot.category,
    useDepartments: [...draft.applicableDepartments],
    version: String(draft.version), updatedAt: new Date().toISOString(),
    defaultModel: draft.model, systemPrompt: draft.rolePrompt,
    quickCommands: draft.dailyQuickPrompts.map(prompt => prompt.content),
    quickPromptDefinitions: draft.dailyQuickPrompts.map(({ title, content, group }) => ({ title, content, group })),
    capabilities: {
      ...previous?.capabilities,
      connectedSystems: [...draft.connectedSystems],
      selectedDocumentNames: [...new Set([...draft.legacySelectedDocs, ...draft.selectedDocs.map(id => knowledgeDocs.value.find(document => document.id === id)?.name).filter((name): name is string => Boolean(name))])],
      selectedDocumentIds: [...new Set(draft.selectedDocs)],
      selectedToolNames: [...draft.selectedTools],
      caseTemplateIds: isDailyAssistant.value ? [] : normalizeCaseTemplateIds(draft.caseTemplateIds),
      supportedFileFormats: [...draft.supportedFileFormats],
      internetEnabled: previous && JSON.stringify(normalizeSystemTags(draft.selectedTools).sort()) === JSON.stringify(normalizeSystemTags(previous.capabilities?.selectedToolNames ?? []).sort())
        ? previous.capabilities?.internetEnabled
        : draft.selectedTools.includes('Brave网络搜索'),
    },
  })
  const error = publishExpertDraft(snapshot)
  if (error) { usageError.value = error; notify(error); return }
  writeAllowedFormats([...draft.supportedFileFormats])
  if (existing) Object.assign(existing, payload)
  closeForm()
  notify('智能体已保存，专家中心信息已更新')
}

function deleteAgent(agent: AgentRow) {
  const error = deleteExpert(agent.id)
  if (error) { notify(error); return }
  const index = agents.findIndex((item) => item.id === agent.id)
  if (index >= 0) agents.splice(index, 1)
  menuId.value = ''
  notify('智能体已删除')
}

function toggleAgentStatus(agent: AgentRow) {
  const nextStatus = agent.status === 'active' ? 'disabled' : 'active'
  if (getExpertDraft(agent.id)) {
    const error = setExpertStatus(agent.id, nextStatus === 'active' ? 'online' : 'offline')
    if (error) { notify(error); return }
  } else {
    agent.status = nextStatus
    agent.updatedAt = '刚刚'
  }
  notify(agent.name + (nextStatus === 'active' ? '已启用' : '已停用'))
}
function handleAvatar(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'].includes(file.type)) {
    notify('请上传 JPG、PNG 或 SVG 格式的图标')
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    notify('文件大小不超过 2MB')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const img = new Image()
    img.onload = () => {
      if (img.width !== img.height) {
        notify('图标需为 1:1 正方形比例')
        return
      }
      if (img.width < 128 || img.height < 128) {
        notify('分辨率不低于 128×128px')
        return
      }
      draft.avatar = String(reader.result || '')
    }
    img.src = String(reader.result || '')
  }
  reader.readAsDataURL(file)
}

function handleLogo(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    notify('请上传不超过 2MB 的 JPG、PNG 或 SVG 格式')
    return
  }
  const reader = new FileReader()
  reader.onload = () => { draft.logo = String(reader.result || '') }
  reader.readAsDataURL(file)
}

function selectLogoOption(value: string) {
  draft.logo = value
  logoDropdownOpen.value = false
}
function addLogoOption() {
  const val = logoCustomInput.value.trim()
  if (!val) return
  if (logoOptions.value.includes(val)) {
    notify('该选项已存在')
    return
  }
  logoOptions.value.push(val)
  draft.logo = val
  logoCustomInput.value = ''
  logoDropdownOpen.value = false
}

function handleIcon(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    notify('请上传不超过 2MB 的 JPG、PNG 或 SVG 格式')
    return
  }
  const reader = new FileReader()
  reader.onload = () => { draft.icon = String(reader.result || '') }
  reader.readAsDataURL(file)
}

// ── 快捷提示词弹窗 ─
const promptModalOpen = ref(false)
const promptModalMode = ref<'add' | 'edit'>('add')
const promptEditId = ref('')
const promptFormTitle = ref('')
const promptFormContent = ref('')
const promptFormGroup = ref('')

function openAddPrompt() {
  promptModalMode.value = 'add'
  promptEditId.value = ''
  promptFormTitle.value = ''
  promptFormContent.value = ''
  promptFormGroup.value = isDailyAssistant.value ? promptCategoryTab.value : '未分类'
  promptModalOpen.value = true
}
function openEditPrompt(id: string) {
  const qp = draft.dailyQuickPrompts.find(p => p.id === id)
  if (!qp) return
  promptModalMode.value = 'edit'
  promptEditId.value = id
  promptFormTitle.value = qp.title
  promptFormContent.value = qp.content
  promptFormGroup.value = qp.group
  promptModalOpen.value = true
}
function closePromptModal() {
  promptModalOpen.value = false
}
function confirmPrompt() {
  const title = promptFormTitle.value.trim()
  const content = promptFormContent.value.trim()
  if (!title) { notify('请输入提示词卡片'); return }
  if (!content) { notify('请输入提示词内容'); return }
  if (title.length > 20) { notify('提示词卡片不超过20字'); return }
  if (content.length > 500) { notify('提示词内容不超过500字'); return }
  if (isDailyAssistant.value && !promptFormGroup.value) { notify('请选择分类'); return }
  if (promptModalMode.value === 'edit') {
    const qp = draft.dailyQuickPrompts.find(p => p.id === promptEditId.value)
    if (qp) { qp.title = title; qp.content = content; qp.group = promptFormGroup.value }
  } else {
    draft.dailyQuickPrompts.push({ id: `qp-${++qpIdSeq}`, title, content, group: promptFormGroup.value })
  }
  if (isDailyAssistant.value && promptFormGroup.value) promptCategoryTab.value = promptFormGroup.value
  promptModalOpen.value = false
}

function removeQuickPrompt(id: string) {
  const idx = draft.dailyQuickPrompts.findIndex(qp => qp.id === id)
  if (idx >= 0) draft.dailyQuickPrompts.splice(idx, 1)
}

// ── 案例弹窗 ──
const caseModalOpen = ref(false)
const caseModalMode = ref<'add' | 'edit'>('add')
const caseEditId = ref('')
const caseImageInput = ref<HTMLInputElement | null>(null)
const caseArtifactInput = ref<HTMLInputElement | null>(null)
const caseAssetLoading = ref(false)
const caseAssetError = ref('')
const caseDepartmentOptions = ['通用', '商品', '直播', 'B2B', 'B2C', '门店']
const emptyCaseForm = () => ({ title: '', intro: '', user: '', agent: editingId.value === dailyAssistant.id ? '耶虎' : (draft.name || ''), tag: '通用', subcategory: '', value: '', prompt: '', image: undefined as PrototypeCaseAsset | undefined, artifacts: [] as PrototypeCaseAsset[] })
const caseForm = reactive(emptyCaseForm())
const isYehuCase = computed(() => caseForm.agent.trim() === '耶虎')
const caseUserOpen = ref(false)
const caseUserOptions = computed(() => Array.from(new Set(prototypeCases.map(item => item.user.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN')))
const caseUserMatches = computed(() => {
  const keyword = caseForm.user.trim()
  return caseUserOptions.value.filter(name => name !== keyword && (!keyword || name.includes(keyword))).slice(0, 8)
})
function pickCaseUser(name: string) {
  caseForm.user = name
  caseUserOpen.value = false
}

function openAddCase() {
  caseModalMode.value = 'add'
  caseEditId.value = ''
  caseAssetError.value = ''
  Object.assign(caseForm, emptyCaseForm())
  caseModalOpen.value = true
}
function openEditCase(id: string) {
  const item = prototypeCases.find(entry => entry.id === id)
  if (!item) return
  caseModalMode.value = 'edit'
  caseEditId.value = id
  caseAssetError.value = ''
  Object.assign(caseForm, { title: item.title, intro: item.intro ?? '', user: item.user ?? '', agent: item.agent, tag: item.tag, subcategory: item.subcategory ?? '', value: item.value, prompt: item.prompt, image: item.image, artifacts: [...(item.artifacts ?? [])] })
  caseModalOpen.value = true
}
function closeCaseModal() {
  caseModalOpen.value = false
}
async function uploadCaseImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  caseAssetLoading.value = true
  caseAssetError.value = ''
  try { caseForm.image = await readCaseImage(file) } catch (error) { caseAssetError.value = error instanceof Error ? error.message : '图片上传失败' } finally { caseAssetLoading.value = false; input.value = '' }
}
async function uploadCaseArtifacts(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  if (caseForm.artifacts.length + files.length > 3) { caseAssetError.value = '每个案例最多上传 3 个产物文件'; input.value = ''; return }
  caseAssetLoading.value = true
  caseAssetError.value = ''
  try { caseForm.artifacts.push(...await readCaseArtifacts(files)) } catch (error) { caseAssetError.value = error instanceof Error ? error.message : '产物文件上传失败' } finally { caseAssetLoading.value = false; input.value = '' }
}
function removeCaseImage() { caseForm.image = undefined }
function removeCaseArtifact(id: string) { caseForm.artifacts.splice(caseForm.artifacts.findIndex(item => item.id === id), 1) }
function confirmCase() {
  const title = caseForm.title.trim()
  if (!title) { notify('请输入案例标题'); return }
  if (!caseForm.prompt.trim()) { notify('请输入提示词'); return }
  if (caseAssetLoading.value) return
  const existing = prototypeCases.find(item => item.id === caseEditId.value)
  const payload = {
    title,
    intro: caseForm.intro.trim(),
    agent: caseForm.agent.trim() || draft.name.trim(),
    tag: caseForm.tag.trim() || '通用',
    ...(isYehuCase.value && caseForm.subcategory.trim() ? { subcategory: caseForm.subcategory.trim() } : {}),
    value: caseForm.value.trim(),
    prompt: caseForm.prompt.trim(),
    ...(existing?.dept ? { dept: existing.dept } : {}),
    ...(existing?.art ? { art: existing.art } : {}),
    ...(caseForm.image ? { image: caseForm.image } : {}),
    artifacts: caseForm.artifacts,
    user: caseForm.user.trim(),
    cloneCount: existing?.cloneCount ?? 0,
  }
  if (caseModalMode.value === 'edit') {
    updateCaseTemplate(caseEditId.value, payload)
  } else {
    const created = addCaseTemplate(payload)
    if (!isDailyAssistant.value) draft.caseTemplateIds.push(created.id)
  }
  caseModalOpen.value = false
  notify(caseModalMode.value === 'edit' ? '案例已更新' : '案例已新增')
}
function removeCase(id: string) {
  const item = prototypeCases.find(entry => entry.id === id)
  const index = draft.caseTemplateIds.indexOf(id)
  if (index >= 0) draft.caseTemplateIds.splice(index, 1)
  if (isDailyAssistant.value || item?.agent === draft.name) removeCaseTemplate(id)
  notify(isDailyAssistant.value || item?.agent === draft.name ? '案例已删除' : '已从该智能体移除案例')
}

function exportConfig() {
  const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${draft.name || 'agent'}-config.json`
  anchor.click()
  URL.revokeObjectURL(url)
  notify('配置已导出')
}

function importConfig(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const data: unknown = JSON.parse(String(reader.result))
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('invalid config')
      const imported = data as Record<string, unknown>
      for (const key of Object.keys(draft) as (keyof typeof draft)[]) {
        const value = imported[key]
        const current = draft[key]
        if (Array.isArray(current)) {
          if (!Array.isArray(value)) continue
          if (['connectedSystems', 'applicableDepartments', 'selectedDocs', 'selectedTools', 'supportedFileFormats'].includes(key) && !value.every(item => typeof item === 'string')) throw new Error('invalid list')
          ;(draft as Record<string, unknown>)[key] = value
        } else if (typeof value === typeof current && (typeof value !== 'number' || Number.isFinite(value))) {
          ;(draft as Record<string, unknown>)[key] = value
        }
      }
      if (Array.isArray(imported.selectedDocs)) {
        const knownIds = new Set(knowledgeDocs.value.map(doc => doc.id))
        draft.selectedDocs = imported.selectedDocs.filter((value): value is string => typeof value === 'string' && knownIds.has(value))
        draft.legacySelectedDocs = [...new Set([
          ...draft.legacySelectedDocs,
          ...imported.selectedDocs.filter((value): value is string => typeof value === 'string' && !knownIds.has(value)),
        ])]
      }
      loadUsageForm(draft.usageInstructions)
      usageError.value = validateUsageForm(usageForm, false) ?? ''
      notify(usageError.value || '配置已导入')
    } catch {
      notify('配置文件格式不正确')
    }
  }
  reader.readAsText(file)
}

function toggleArray(list: string[], value: string) {
  const index = list.indexOf(value)
  if (index >= 0) list.splice(index, 1)
  else list.push(value)
}

function toggleLimited(list: string[], value: string, limit: number) {
  const index = list.indexOf(value)
  if (index >= 0) {
    list.splice(index, 1)
    return
  }
  if (list.length >= limit) {
    notify(`最多选择 ${limit} 个`)
    return
  }
  list.push(value)
}
</script>

<template>
  <div data-testid="settings-production-shell" class="h-[calc(100vh-57px)] overflow-hidden bg-[#f5f5f6] p-2 text-[#171717]">
    <template v-if="!formMode">
      <main data-testid="settings-production-card" class="relative mx-auto flex h-full w-full flex-col overflow-hidden rounded-lg border border-[#ececef] bg-white px-5 pb-5 pt-5 sm:px-8">
        <div class="flex shrink-0 flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-4">
            <h1 class="text-[18px] font-semibold">智能体管理</h1>
          </div>
          <div class="flex min-w-0 flex-1 items-center justify-end gap-3 sm:flex-none">
            <label class="flex h-8 min-w-0 flex-1 items-center rounded-lg border border-zinc-200 px-3 sm:w-60 sm:flex-none">
              <Search class="mr-2 h-4 w-4 text-zinc-400" />
              <input v-model="searchInput" class="min-w-0 flex-1 text-sm outline-none placeholder:text-zinc-400" placeholder="搜索智能体名称..." @keyup.enter="applyFilters" />
            </label>
            <button type="button" class="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg bg-[#171717] px-4 text-sm font-medium text-white hover:bg-black" @click="openCreate">
              <CirclePlus class="h-4 w-4" />创建智能体
            </button>
          </div>
        </div>

        <section class="mt-3 grid shrink-0 max-w-[684px] grid-cols-1 gap-3 sm:grid-cols-[240px_240px_60px_60px] sm:items-end sm:gap-x-6">
          <label class="block text-sm font-medium">
            分类
            <span class="relative mt-2 block">
              <select v-model="categoryFilter" class="h-8 w-full appearance-none rounded-lg border border-zinc-200 bg-white px-3 pr-9 text-sm font-normal text-zinc-600 outline-none focus:border-zinc-400">
                <option value="">选择分类</option>
                <option v-for="category in categories" :key="category">{{ category }}</option>
              </select>
              <ChevronDown class="pointer-events-none absolute right-3 top-2 h-4 w-4 text-zinc-300" />
            </span>
          </label>
          <label class="block text-sm font-medium">
            状态
            <span class="relative mt-2 block">
              <select v-model="statusFilter" class="h-8 w-full appearance-none rounded-lg border border-zinc-200 bg-white px-3 pr-9 text-sm font-normal text-zinc-600 outline-none focus:border-zinc-400">
                <option value="">选择状态</option>
                <option value="active">已启用</option>
                <option value="disabled">已停用</option>
              </select>
              <ChevronDown class="pointer-events-none absolute right-3 top-2 h-4 w-4 text-zinc-300" />
            </span>
          </label>
          <button type="button" class="h-8 rounded-lg border border-zinc-200 bg-white text-sm font-medium hover:bg-zinc-50" aria-label="清空智能体筛选" @click="clearFilters">清空</button>
          <button type="button" class="-ml-3 h-8 rounded-lg bg-[#171717] text-sm font-medium text-white hover:bg-black" aria-label="查询智能体" @click="applyFilters">查询</button>
        </section>

        <div data-testid="settings-agent-scroll" class="mt-4 min-h-0 flex-1 overflow-auto">
          <table class="w-full min-w-[820px] table-fixed border-collapse text-left">
            <thead class="bg-[#f7f7f8] text-sm font-medium text-zinc-500">
              <tr data-testid="settings-list-head" class="h-10">
                <th class="w-[24%] px-4 font-medium">名称</th>
                <th class="w-[14%] px-4 font-medium">分类</th>
                <th class="w-[25%] px-4 font-medium">简介</th>
                <th class="w-[14%] px-4 font-medium">状态</th>
                <th class="w-[16%] px-4 font-medium">更新时间</th>
                <th class="w-[7%] px-2 text-center font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="agent in filteredAgents" :key="agent.id" :data-testid="`settings-agent-row-${agent.id}`" class="h-14 border-b border-zinc-100 text-sm hover:bg-zinc-50/70">
                <td class="px-4">
                  <div class="flex min-w-0 items-center gap-3">
                    <img :src="agent.avatar" :alt="agent.name" class="h-9 w-9 shrink-0 rounded-lg object-cover" />
                    <span class="truncate font-semibold text-zinc-900">{{ agent.name }}</span>
                  </div>
                </td>
                <td class="truncate px-4 text-zinc-600">{{ agent.category }}</td>
                <td class="truncate px-4 text-zinc-600" :title="agent.description">{{ agent.description }}</td>
                <td class="px-4">
                  <span class="inline-flex items-center gap-2 text-zinc-600">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="agent.status === 'active'"
                      :aria-label="`${agent.name}${agent.status === 'active' ? '已启用' : '已停用'}，点击切换`"
                      :data-testid="`settings-agent-switch-${agent.id}`"
                      class="relative h-5 w-9 shrink-0 rounded-full transition-colors"
                      :class="agent.status === 'active' ? 'bg-[#171717]' : 'bg-zinc-200'"
                      @click="toggleAgentStatus(agent)"
                    >
                      <i class="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all" :class="agent.status === 'active' ? 'left-[18px]' : 'left-0.5'" />
                    </button>
                    {{ agent.status === 'active' ? '已启用' : '已停用' }}
                  </span>
                </td>
                <td class="px-4 text-zinc-500">{{ agent.updatedAt }}</td>
                <td class="relative px-2 text-right">
                  <button type="button" class="grid h-8 w-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100" aria-label="更多操作" :aria-expanded="menuId === agent.id" @click.stop="menuId = menuId === agent.id ? '' : agent.id"><MoreHorizontal class="h-4 w-4" /></button>
                  <div v-if="menuId === agent.id" role="menu" aria-label="更多操作" class="absolute right-3 top-12 z-30 w-32 rounded-lg border border-zinc-200 bg-white p-1 text-left shadow-lg">
                    <button role="menuitem" type="button" class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-zinc-50" @click.stop="openEdit(agent)"><WandSparkles class="h-4 w-4" />编辑</button>
                    <button role="menuitem" type="button" class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-zinc-50" @click.stop="openPermissions(agent)"><Settings2 class="h-4 w-4" />权限设置</button>
                    <button role="menuitem" type="button" class="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50" @click.stop="deleteAgent(agent)"><Trash2 class="h-4 w-4" />删除</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex shrink-0 items-center justify-between pt-4 text-sm text-zinc-400">
          <span>共 {{ filteredAgents.length }} 项，1/1</span>
          <div class="flex items-center gap-2">
            <button disabled class="grid h-8 w-8 place-items-center rounded-lg border border-zinc-100 text-zinc-300"><ChevronLeft class="h-4 w-4" /></button>
            <button class="grid h-8 w-8 place-items-center rounded-lg border border-zinc-800 text-zinc-900">1</button>
            <button disabled class="grid h-8 w-8 place-items-center rounded-lg border border-zinc-100 text-zinc-300"><ChevronRight class="h-4 w-4" /></button>
          </div>
        </div>
      </main>
    </template>

    <template v-else>
      <main data-testid="settings-production-card" class="relative mx-auto h-full w-full overflow-y-auto rounded-lg border border-[#ececef] bg-white px-5 pb-24 pt-4 sm:px-8">
        <div class="flex items-center gap-2 text-sm">
          <button type="button" class="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-900" @click="closeForm"><ChevronLeft class="h-4 w-4 rounded-sm border border-zinc-400" />智能体管理</button>
          <span class="text-zinc-300">›</span>
          <strong class="font-semibold text-zinc-900">{{ pageTitle }}</strong>
        </div>

        <div role="tablist" aria-label="创建步骤" class="mx-auto mt-8 flex max-w-[620px] items-center pb-1">
          <template v-for="(step, index) in steps" :key="step">
            <button role="tab" type="button" :aria-selected="activeStep === index + 1" class="flex shrink-0 items-center gap-2 text-sm" :class="activeStep === index + 1 ? 'font-semibold text-zinc-900' : index + 1 < activeStep ? 'text-zinc-600' : 'text-zinc-400'" @click="activeStep = index + 1">
              <span class="grid h-6 w-6 place-items-center rounded-full text-xs" :class="index + 1 <= activeStep ? 'bg-[#2d7bf0] text-white' : 'bg-zinc-100 text-zinc-500'">
                <Check v-if="index + 1 < activeStep" class="h-3.5 w-3.5" />
                <span v-else>{{ index + 1 }}</span>
              </span>{{ step }}
            </button>
            <span v-if="index < steps.length - 1" class="mx-3 h-px min-w-12 flex-1" :class="index + 1 < activeStep ? 'bg-[#2d7bf0]' : 'bg-zinc-200'" />
          </template>
        </div>

        <section
          ref="formRoot"
          data-testid="agent-settings-form"
          :data-layout="activeStep === 3 ? 'wide' : 'standard'"
          class="mx-auto mt-6 w-full"
          :class="activeStep === 3 ? 'max-w-[1100px]' : 'max-w-[800px]'"
        >
          <div v-if="activeStep === 1" class="space-y-7">
            <section>
              <h2 class="text-lg font-semibold">基础信息</h2>
              <label class="mt-3 block text-sm font-medium">智能体图标 <b class="text-red-500">*</b></label>
              <div class="mt-2 flex items-center gap-3">
                <button type="button" class="grid h-[52px] w-[52px] place-items-center overflow-hidden rounded-xl bg-[#4aa3ff] text-white" aria-label="上传图标" @click="avatarInput?.click()">
                  <img :src="draft.avatar || `${assetBase}/tianma-assistant.png`" alt="智能体图标" class="h-full w-full object-cover" />
                </button>
                <p class="max-w-[510px] text-xs leading-5 text-zinc-400">支持 JPG、PNG、SVG 格式，建议1:1正方形比例，分辨率不低于128x128px，文件大小不超过2MB</p>
                <input ref="avatarInput" class="hidden" type="file" accept=".jpg,.jpeg,.png,.svg,.webp" @change="handleAvatar" />
              </div>

              <div v-if="draft.name === '耶虎'" class="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="block text-sm font-medium">图标 <b class="text-red-500">*</b><span class="ml-1 inline-flex cursor-help items-center text-zinc-400 transition-colors hover:text-zinc-600" title="用于侧边栏、收藏等场景的小尺寸图标"><CircleHelp :size="12" /></span></label>
                  <div class="mt-2 flex items-center gap-3">
                    <button type="button" class="grid h-[44px] w-[44px] place-items-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-white text-zinc-400 hover:border-zinc-400" aria-label="上传图标" @click="iconInput?.click()">
                      <img v-if="draft.icon" :src="draft.icon" alt="图标" class="h-full w-full object-cover" />
                      <span v-else class="flex items-center gap-1 text-xs"><ImageIcon :size="14" />图标</span>
                    </button>
                    <input ref="iconInput" class="hidden" type="file" accept=".jpg,.jpeg,.png,.svg,.webp" @change="handleIcon" />
                  </div>
                  <p class="mt-1 text-[11px] text-zinc-400">JPG/PNG/SVG，1:1，≥128px，≤2MB</p>
                </div>
                <div>
                  <label class="block text-sm font-medium">标识<span class="ml-1 inline-flex cursor-help items-center text-zinc-400 transition-colors hover:text-zinc-600" title="聊天界面顶部展示的品牌标识"><CircleHelp :size="12" /></span></label>
                  <div class="mt-2">
                    <el-select v-model="draft.logo" placeholder="请选择标识" allow-create default-first-option filterable clearable style="width: 100%">
                      <el-option v-for="opt in logoOptions" :key="opt" :label="opt" :value="opt" />
                    </el-select>
                  </div>
                  <p class="mt-1 text-[11px] text-zinc-400">单选，可自定义选项</p>
                </div>
              </div>

              <div class="mt-5 grid gap-4 sm:grid-cols-[1fr_80px]">
                <label class="block text-sm font-medium">名称 <b class="text-red-500">*</b>
                  <span class="relative mt-2 block"><input v-model="draft.name" :aria-invalid="nameInvalid || undefined" :class="{ 'usage-invalid': nameInvalid }" maxlength="50" class="h-10 w-full rounded-lg border border-zinc-200 px-3 pr-14 text-sm outline-none focus:border-zinc-400" placeholder="请输入智能体名称" /><small class="absolute right-3 top-3 text-zinc-300">{{ draft.name.length }}/50</small></span>
                </label>
                <label class="block text-sm font-medium">版本
                  <input v-model="draft.version" :type="formMode === 'edit' ? 'text' : 'number'" :aria-invalid="versionInvalid || undefined" :class="{ 'usage-invalid': versionInvalid }" aria-label="版本" min="1" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none" />
                </label>
              </div>

              <label class="mt-5 block text-sm font-medium">分类 <b class="text-red-500">*</b>
                <select v-model="draft.category" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none"><option v-for="category in categories" :key="category">{{ category }}</option></select>
              </label>
              <label class="mt-5 block text-sm font-medium">状态 <b class="text-red-500">*</b>
                <select v-model="draft.status" :class="['mt-2 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none', { 'usage-invalid': statusInvalid }]"><option v-for="mode in statusOptions" :key="mode">{{ mode }}</option></select>
              </label>
              <div class="mt-5 grid gap-5 sm:grid-cols-2">
                <fieldset class="min-w-0 border-0 p-0">
                  <legend class="text-sm font-medium">适用部门 <b class="text-red-500">*</b></legend>
                  <p class="mt-1 text-xs text-zinc-400">用于首页部门 Tab 筛选，不直接授予访问权限</p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <button v-for="department in departmentOptions" :key="department" type="button" class="rounded-full border px-3 py-1.5 text-xs" :class="draft.applicableDepartments.includes(department) ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-zinc-200 text-zinc-500'" @click="toggleArray(draft.applicableDepartments, department)">{{ department }}</button>
                  </div>
                </fieldset>
                <fieldset class="min-w-0 border-0 p-0">
                  <legend class="text-sm font-medium">接入系统标签</legend>
                  <p class="mt-1 text-xs text-zinc-400">首页卡片最多展示 3 个，每个标签不超过 6 个字符</p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    <button v-for="system in systemOptions" :key="system" type="button" class="rounded-full border px-3 py-1.5 text-xs" :class="draft.connectedSystems.includes(system) ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-zinc-200 text-zinc-500'" @click="toggleLimited(draft.connectedSystems, system, 3)">{{ system }}</button>
                  </div>
                  <small class="mt-2 block text-zinc-400">已选择 {{ draft.connectedSystems.length }}/3，最多选择 3 个</small>
                </fieldset>
              </div>
              <label class="mt-5 block text-sm font-medium">简介 <b class="text-red-500">*</b>
                <span class="relative mt-2 block"><textarea v-model="draft.description" :aria-invalid="descriptionInvalid || undefined" :class="{ 'usage-invalid': descriptionInvalid }" maxlength="500" rows="4" class="w-full resize-none rounded-lg border border-zinc-200 p-3 pb-8 text-sm outline-none focus:border-zinc-400" placeholder="简短描述它的功能..." /><small class="absolute bottom-3 right-3 text-zinc-300">{{ draft.description.length }} / 500</small></span>
              </label>
            </section>

            <section class="border-t border-zinc-100 pt-5">
              <h2 class="text-lg font-semibold">发布设置</h2>
              <div class="mt-4 flex items-center justify-between gap-4">
                <div><div class="text-sm font-medium">发布为模版</div><p class="mt-1 text-xs text-zinc-400">发布后，该智能体会显示在“发现模版”中，供他人复制使用（保存后生效）。</p></div>
                <button type="button" role="switch" :aria-checked="draft.publishTemplate" class="relative h-5 w-9 rounded-full transition" :class="draft.publishTemplate ? 'bg-[#171717]' : 'bg-zinc-200'" @click="draft.publishTemplate = !draft.publishTemplate"><i class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition" :class="draft.publishTemplate ? 'left-[18px]' : 'left-0.5'" /></button>
              </div>
            </section>

            <section class="border-t border-zinc-100 pt-5">
              <h2 class="text-lg font-semibold">模型配置</h2>
              <label class="mt-4 block text-sm font-medium">基座模型 <b class="text-red-500">*</b><select v-model="draft.model" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none"><option value="">请从列表中选择模型</option><option v-for="model in models" :key="model">{{ model }}</option></select></label>
              <div class="mt-4 grid gap-3 sm:grid-cols-2">
                <button v-for="item in [{ key: 'react', title: '任务规划与执行（ReAct）', desc: '允许智能体将复杂问题拆解为步骤' }, { key: 'chainOfThought', title: '深度思维链（Chain of Thought）', desc: '回答前进行逐步逻辑推导' }]" :key="item.key" type="button" class="rounded-lg border border-zinc-200 p-3 text-left" @click="(draft as any)[item.key] = !(draft as any)[item.key]"><span class="flex items-center justify-between text-sm font-medium">{{ item.title }}<i class="h-4 w-7 rounded-full" :class="(draft as any)[item.key] ? 'bg-[#171717]' : 'bg-zinc-200'" /></span><small class="mt-1 block text-zinc-400">{{ item.desc }}</small></button>
              </div>
            </section>
          </div>

          <div v-else-if="activeStep === 2">
            <div class="rounded-xl border border-zinc-200 p-4">
              <div class="flex items-center justify-between"><h2 class="font-semibold">角色设定</h2><div class="flex gap-3 text-zinc-400"><WandSparkles class="h-4 w-4" /><Copy class="h-4 w-4" /></div></div>
              <textarea v-model="draft.rolePrompt" class="mt-3 h-[390px] w-full resize-none text-sm leading-7 outline-none" placeholder="你是一个专业的助手，请遵循以下规则..." />
              <div class="flex items-center justify-end gap-3 text-xs text-zinc-500"><button type="button" role="switch" :aria-checked="draft.markdown" class="h-4 w-7 rounded-full" :class="draft.markdown ? 'bg-[#171717]' : 'bg-zinc-200'" @click="draft.markdown = !draft.markdown" />Markdown渲染 <span>{{ draft.rolePrompt.length }} chars</span></div>
            </div>
          </div>

          <div v-else-if="activeStep === 3" class="space-y-7">
            <section>
              <div class="flex items-center justify-between"><div><h2 class="text-lg font-semibold">知识库</h2><p class="mt-1 text-xs text-zinc-400">关联文档以增强回答能力</p></div><label class="flex items-center gap-2 text-sm">严格模式<input v-model="draft.strictKnowledge" type="checkbox" /></label></div>
              <label class="mt-4 flex h-10 items-center rounded-lg border border-zinc-200 px-3"><Search class="mr-2 h-4 w-4 text-zinc-400" /><input v-model="knowledgeSearch" class="flex-1 text-sm outline-none" placeholder="搜索文档名称..." /></label>
              <div v-if="draft.legacySelectedDocs.length" class="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500"><span>旧引用</span><span v-for="name in draft.legacySelectedDocs" :key="name" class="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-1"><FileText class="h-3 w-3" />{{ name }}<button type="button" :aria-label="`移除旧引用 ${name}`" @click="toggleArray(draft.legacySelectedDocs, name)"><X class="h-3 w-3" /></button></span></div>
              <div class="mt-3 grid max-h-[390px] gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                <button v-for="doc in filteredKnowledgeDocs" :key="doc.id" :data-testid="`agent-knowledge-file-${doc.id}`" type="button" class="flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left" :class="draft.selectedDocs.includes(doc.id) ? 'border-blue-400 bg-blue-50/40' : 'border-zinc-200'" @click="toggleArray(draft.selectedDocs, doc.id)"><span class="grid h-9 w-9 shrink-0 place-items-center rounded bg-blue-500 text-[10px] font-bold text-white">{{ doc.kind }}</span><span class="min-w-0 flex-1"><b class="block truncate text-sm font-medium">{{ doc.name }}</b><small class="block truncate text-zinc-400">{{ doc.size }}　<span class="text-blue-400">{{ doc.scope }}</span></small></span><input type="checkbox" :checked="draft.selectedDocs.includes(doc.id)" tabindex="-1" /></button>
              </div>
              <p v-if="!filteredKnowledgeDocs.length" class="mt-3 text-sm text-zinc-400">暂无匹配文档</p>
            </section>
            <section>
              <div class="flex items-center justify-between"><div><h2 class="text-lg font-semibold">工具箱</h2><p class="mt-1 text-xs text-zinc-400">拓展智能体的操作能力</p></div><button type="button" class="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm"><Plus class="h-4 w-4" />添加技能</button></div>
              <div data-testid="tool-card-grid" data-layout="cards" class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3"><button v-for="tool in tools" :key="tool.name" type="button" class="rounded-xl border p-3 text-left" :class="draft.selectedTools.includes(tool.name) ? 'border-blue-400 bg-blue-50/40' : 'border-zinc-200'" @click="toggleArray(draft.selectedTools, tool.name)"><span class="flex justify-between"><b class="text-sm">{{ tool.name }}</b><input type="checkbox" :checked="draft.selectedTools.includes(tool.name)" tabindex="-1" /></span><small class="mt-1 block text-blue-500">{{ tool.category }}</small><p class="mt-2 line-clamp-2 text-xs text-zinc-400">{{ tool.description }}</p></button></div>
            </section>

            <section class="border-t border-zinc-100 pt-6" data-testid="settings-upload-formats">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 class="text-lg font-semibold">允许上传的文件格式</h2>
                  <p class="mt-1 text-xs text-zinc-400">首页对话仅可上传勾选的格式</p>
                </div>
                <span class="text-xs text-zinc-400">已选择 {{ draft.supportedFileFormats.length }}/{{ uploadFormatOptions.length }}</span>
              </div>
              <div class="mt-4 flex flex-wrap gap-2">
                <button
                  v-for="option in uploadFormatOptions"
                  :key="option.value"
                  type="button"
                  :data-testid="`settings-upload-format-${option.value}`"
                  :aria-pressed="draft.supportedFileFormats.includes(option.value)"
                  class="rounded-full border px-3 py-1.5 text-xs transition"
                  :class="draft.supportedFileFormats.includes(option.value) ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-zinc-200 text-zinc-500'"
                  @click="toggleUploadFormat(option.value)"
                >{{ option.label }}</button>
              </div>
              <p class="mt-2 text-[11px] text-zinc-400">至少保留一种格式。</p>
            </section>

            <section class="border-t border-zinc-100 pt-6" data-testid="settings-skill-section">
              <div>
                <h2 class="text-lg font-semibold">技能（Skill）</h2>
                <p class="mt-1 text-xs text-zinc-400">技能简介来自当前版本 SKILL.md 的 description，只读展示，不允许手动输入；智能体简介仍可编辑</p>
              </div>
              <div
                v-if="blockedSkills.length"
                role="alert"
                data-testid="settings-skill-blocked-hint"
                class="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700"
              >
                <AlertCircle class="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>有 {{ blockedSkills.length }} 个技能缺少或无法解析 SKILL.md description：允许保存智能体，但这些技能不得启用或发布。{{ SKILL_DESCRIPTION_MISSING_HINT }}。</span>
              </div>
              <div data-testid="skill-card-grid" data-layout="cards" class="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div
                  v-for="skill in skillList"
                  :key="skill.id"
                  :data-testid="`settings-skill-${skill.id}`"
                  class="rounded-xl border border-zinc-200 p-4"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-2">
                      <strong class="text-sm font-medium text-zinc-900">{{ skill.name }}</strong>
                      <span class="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">{{ skill.identifier }}</span>
                    </div>
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        :aria-checked="activationOf(skill.id).enabled"
                        :aria-label="`${skill.name}启用技能`"
                        :data-testid="`settings-skill-enable-${skill.id}`"
                        :disabled="!canActivate(skill)"
                        :title="!canActivate(skill) ? SKILL_DESCRIPTION_MISSING_HINT : '启用 / 停用技能'"
                        class="relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                        :class="activationOf(skill.id).enabled ? 'bg-[#171717]' : 'bg-zinc-200'"
                        @click="toggleSkillEnabled(skill)"
                      ><i class="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all" :class="activationOf(skill.id).enabled ? 'left-[18px]' : 'left-0.5'" /></button>
                      <span class="text-xs text-zinc-500">启用</span>
                      <button
                        type="button"
                        :data-testid="`settings-skill-publish-${skill.id}`"
                        :disabled="!canActivate(skill) || !activationOf(skill.id).enabled"
                        :title="!canActivate(skill) ? SKILL_DESCRIPTION_MISSING_HINT : (!activationOf(skill.id).enabled ? '请先启用该技能' : '发布 / 取消发布技能')"
                        class="h-8 rounded-lg border px-3 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40"
                        :class="activationOf(skill.id).published ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'"
                        @click="toggleSkillPublished(skill)"
                      >{{ activationOf(skill.id).published ? '已发布' : '发布' }}</button>
                    </div>
                  </div>

                  <div class="mt-3">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span class="font-medium text-zinc-600">技能简介 <span class="font-normal text-zinc-400">（只读 · 来源当前版本 SKILL.md）</span></span>
                      <span v-if="!canActivate(skill)" class="text-amber-600">{{ SKILL_DESCRIPTION_MISSING_HINT }}</span>
                    </div>
                    <div
                      v-if="canActivate(skill)"
                      :data-testid="`settings-skill-description-${skill.id}`"
                      class="skill-readonly mt-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm leading-6 text-zinc-700"
                    >{{ skill.description }}</div>
                    <div
                      v-else
                      :data-testid="`settings-skill-description-${skill.id}`"
                      class="skill-readonly skill-readonly--missing mt-2 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 px-3 py-2 text-sm text-amber-700"
                    >{{ SKILL_DESCRIPTION_MISSING_HINT }}</div>
                    <p v-if="!canActivate(skill)" class="mt-2 text-[11px] text-amber-600">该技能可随智能体保存，但简介缺失 / 解析失败期间不得启用或发布。</p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div v-else-if="activeStep === 4" class="min-h-[450px] space-y-8" data-testid="agent-prompt-case-step">
            <section>
              <div class="flex items-center justify-between">
                <div>
                  <h2 class="text-lg font-semibold">快捷提示词</h2>
                  <p class="mt-1 text-xs text-zinc-400">{{ isDailyAssistant ? '耶虎为日常办公模式，先选择分类，再维护该分类下的提示词' : '配置常用提示词，方便快捷调用' }}</p>
                </div>
                <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#171717] px-3 text-xs font-medium text-white hover:bg-black" data-testid="agent-prompt-add" @click="openAddPrompt">
                  <Plus class="h-3.5 w-3.5" />添加提示词
                </button>
              </div>
              <div v-if="isDailyAssistant" class="mt-4 flex flex-wrap items-center gap-2" data-testid="agent-prompt-categories">
                <button
                  v-for="category in promptCategoryOptions"
                  :key="category"
                  type="button"
                  class="h-7 rounded-full border px-3 text-xs transition"
                  :class="promptCategoryTab === category ? 'border-blue-400 bg-blue-50 text-blue-600' : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50'"
                  :data-testid="`agent-prompt-category-${category}`"
                  @click="promptCategoryTab = category"
                >{{ category }}</button>
                <template v-if="promptCategoryAdding">
                  <input v-model="newPromptCategory" maxlength="8" class="h-7 w-24 rounded-full border border-zinc-300 px-3 text-xs outline-none focus:border-blue-400" placeholder="分类名称" data-testid="agent-prompt-new-category" @keyup.enter="addPromptCategory" />
                  <button type="button" class="h-7 rounded-full bg-[#171717] px-3 text-xs font-medium text-white hover:bg-black" data-testid="agent-prompt-category-confirm" @click="addPromptCategory">确定</button>
                  <button type="button" class="h-7 rounded-full px-2 text-xs text-zinc-500 hover:bg-zinc-100" @click="promptCategoryAdding = false; newPromptCategory = ''">取消</button>
                </template>
                <button v-else type="button" class="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-zinc-300 px-3 text-xs text-zinc-600 hover:bg-zinc-50" data-testid="agent-prompt-add-category" @click="promptCategoryAdding = true"><Plus class="h-3 w-3" />新增分类</button>
              </div>
              <div class="mt-4 space-y-2">
                <div v-for="qp in visibleQuickPrompts" :key="qp.id" class="flex items-center justify-between rounded-lg border border-zinc-200 px-4 py-3 hover:bg-zinc-50">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-medium text-zinc-900">{{ qp.title || '未命名' }}</span>
                      <span v-if="isDailyAssistant" class="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-500">{{ qp.group }}</span>
                    </div>
                    <div class="mt-0.5 truncate text-xs text-zinc-400">{{ qp.content || '暂无内容' }}</div>
                  </div>
                  <div class="flex items-center gap-1">
                    <button type="button" class="grid h-7 w-7 place-items-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600" aria-label="编辑提示词" @click="openEditPrompt(qp.id)"><Pencil class="h-3.5 w-3.5" /></button>
                    <button type="button" class="grid h-7 w-7 place-items-center rounded text-zinc-400 hover:bg-red-50 hover:text-red-500" aria-label="删除提示词" @click="removeQuickPrompt(qp.id)"><Trash2 class="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <p v-if="!visibleQuickPrompts.length" class="py-8 text-center text-sm text-zinc-400">{{ isDailyAssistant ? '该分类下还没有提示词，点击右上角「添加提示词」新建一条' : '暂无快捷提示词，点击上方按钮添加' }}</p>
              </div>
            </section>

            <section class="border-t border-zinc-100 pt-6" data-testid="agent-case-template-step">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-lg font-semibold">案例</h2>
                  <p class="mt-1 text-xs text-zinc-400">为当前智能体单独配置案例，仅在该智能体的对话首页展示</p>
                </div>
                <div class="flex items-center gap-2">
                  <span class="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600" data-testid="agent-case-selected-count">已配置 {{ visibleCaseTemplates.length }} 个</span>
                  <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50" data-testid="agent-case-add" @click="openAddCase">
                    <Plus class="h-3.5 w-3.5" />新增案例
                  </button>
                </div>
              </div>
              <div v-if="isDailyAssistant" class="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 px-5 py-4 text-xs text-zinc-500" data-testid="agent-case-daily-note">耶虎的案例展示在日常办公首页的案例区，在此新增后会直接出现在首页。</div>
              <div class="mt-4 grid gap-3 sm:grid-cols-2">
                <div
                  v-for="item in visibleCaseTemplates"
                  :key="item.id"
                  class="group relative rounded-xl border border-zinc-200 transition hover:border-zinc-300"
                  :data-testid="`agent-case-option-${item.id}`"
                  :data-case-id="item.id"
                >
                  <div class="p-4 pr-16">
                    <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-400"><span>{{ item.tag }}</span><span>{{ item.agent }}</span></div>
                    <div class="mt-1 text-sm font-medium text-zinc-900">{{ item.title }}</div>
                    <div v-if="item.intro" class="mt-1 line-clamp-2 text-xs text-zinc-500">{{ item.intro }}</div>
                    <div class="mt-1 text-xs text-orange-600">{{ item.value }}</div>
                  </div>
                  <div class="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                    <button type="button" class="grid h-7 w-7 place-items-center rounded text-zinc-400 hover:bg-white hover:text-zinc-700" :aria-label="`编辑案例模板 ${item.title}`" @click.prevent="openEditCase(item.id)"><Pencil class="h-3.5 w-3.5" /></button>
                    <button type="button" class="grid h-7 w-7 place-items-center rounded text-zinc-400 hover:bg-red-50 hover:text-red-500" :aria-label="`删除案例模板 ${item.title}`" @click.prevent="removeCase(item.id)"><Trash2 class="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </div>
              <p v-if="!visibleCaseTemplates.length" class="py-16 text-center text-sm text-zinc-400">暂无案例，点击右上角「新增案例」为该智能体配置</p>
            </section>
          </div>

          <div v-else-if="activeStep === 5" class="min-h-[450px]">
            <div class="mb-5">
              <h2 class="text-lg font-semibold">使用说明</h2>
            </div>
            <div class="usage-form-fields space-y-6">
                <div class="space-y-6">
                  <label class="block text-sm font-medium text-zinc-700">能力标签 <b class="text-red-500">*</b>
                    <ElInputTag v-model="manualUsageSystems" data-testid="usage-field-systems" :aria-invalid="usageInvalid.systems || undefined" :class="{ 'usage-invalid': usageInvalid.systems }" :max="8" maxlength="20" :delimiter="systemTagDelimiter" clearable class="mt-2 w-full" placeholder="输入智能体能力标签，每个标签最多8字符，回车确认单个标签" aria-label="能力标签" />
                  </label>
                  <label class="block text-sm font-medium text-zinc-700">输入要求 <span class="font-normal text-zinc-400">选填</span><textarea v-model="usageForm.input" data-testid="usage-field-input" :aria-invalid="usageInvalid.input || undefined" :class="{ 'usage-invalid': usageInvalid.input }" maxlength="500" rows="3" class="mt-2 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm outline-none focus:border-blue-400" placeholder="例如：需提供商品链接、日期范围和已授权文件" /><span class="mt-1 block text-right text-xs font-normal text-zinc-400">{{ usageForm.input.length }}/500</span></label>
                  <label class="block text-sm font-medium text-zinc-700">输出形式 <span class="font-normal text-zinc-400">选填</span><textarea v-model="usageForm.output" data-testid="usage-field-output" :aria-invalid="usageInvalid.output || undefined" :class="{ 'usage-invalid': usageInvalid.output }" maxlength="500" rows="3" class="mt-2 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm outline-none focus:border-blue-400" placeholder="例如：表格、报告、清单或文件" /><span class="mt-1 block text-right text-xs font-normal text-zinc-400">{{ usageForm.output.length }}/500</span></label>
                </div>
                <label class="block text-sm font-medium text-zinc-700">使用限制 <b class="text-red-500">*</b><textarea v-model="usageForm.limits" data-testid="usage-field-limits" :aria-invalid="usageInvalid.limits || undefined" :class="{ 'usage-invalid': usageInvalid.limits }" maxlength="500" rows="5" class="mt-2 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm outline-none focus:border-blue-400" placeholder="请说明不支持的任务、查询维度、数据范围及使用限制。例如：不支持按链接维度查询数据；不支持未授权部门数据；不适用于实时库存决策。" /><span class="mt-1 block text-right text-xs font-normal text-zinc-400">{{ usageForm.limits.length }}/500</span></label>
            </div>
            <div v-if="usageError" role="alert" class="mt-3 text-xs text-red-500">{{ usageError }}</div>
          </div>
        </section>

        <footer class="fixed bottom-16 left-0 right-0 z-10 mx-auto flex min-h-20 items-center justify-between bg-white/95 px-5 backdrop-blur sm:px-8 md:bottom-0">
          <div class="mx-auto flex w-full max-w-[800px] items-center justify-between">
          <div class="flex items-center gap-3">
          </div>
          <div class="flex gap-3">
            <button v-if="activeStep > 1" type="button" class="h-10 rounded-lg border border-zinc-200 px-5 text-sm font-medium hover:bg-zinc-50" @click="activeStep--">上一步</button>
            <button v-if="activeStep < steps.length" type="button" class="h-10 rounded-lg bg-[#171717] px-5 text-sm font-medium text-white hover:bg-black" @click="nextStep">下一步：{{ steps[activeStep] }}</button>
            <button v-else type="button" class="h-10 rounded-lg bg-[#171717] px-5 text-sm font-medium text-white hover:bg-black" @click="saveAgent">保存</button>
          </div>
          </div>
        </footer>
      </main>
    </template>

    <Transition enter-active-class="transition duration-200" enter-from-class="-translate-y-2 opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div v-if="toast" class="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm shadow-xl">{{ toast }}</div>
    </Transition>
    <ResourcePermissionDialog
      v-if="permissionTarget"
      :resource-name="permissionTarget.name"
      resource-kind="智能体"
      :initial-members="permissionMembers[permissionTarget.id]"
      @close="permissionTarget = null"
      @save="savePermissions"
    />

    <!-- 快捷提示词弹窗 -->
    <Transition enter-active-class="transition duration-200" enter-from-class="opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div v-if="promptModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/30" @mousedown.self="closePromptModal">
        <div class="w-full max-w-[480px] rounded-xl border border-zinc-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
            <h3 class="text-base font-semibold">{{ promptModalMode === 'add' ? '添加' : '编辑' }}快捷提示词</h3>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100" @click="closePromptModal"><X class="h-4 w-4" /></button>
          </div>
          <div class="px-6 py-5 space-y-5">
            <label v-if="isDailyAssistant" class="block">
              <span class="text-sm font-medium">分类 <b class="text-red-500">*</b></span>
              <select v-model="promptFormGroup" data-testid="agent-prompt-field-group" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400">
                <option v-for="category in promptCategoryOptions" :key="category" :value="category">{{ category }}</option>
              </select>
            </label>
            <label class="block">
              <span class="text-sm font-medium">提示词卡片 <b class="text-red-500">*</b></span>
              <span class="relative mt-2 block">
                <input v-model="promptFormTitle" maxlength="20" class="h-10 w-full rounded-lg border border-zinc-200 px-3 pr-14 text-sm outline-none focus:border-zinc-400" placeholder="用于在列表中快速识别该提示词" />
                <small class="absolute right-3 top-3 text-zinc-300">{{ promptFormTitle.length }}/20</small>
              </span>
            </label>
            <label class="block">
              <span class="text-sm font-medium">提示词内容 <b class="text-red-500">*</b></span>
              <span class="relative mt-2 block">
                <textarea v-model="promptFormContent" maxlength="500" rows="6" class="w-full resize-none rounded-lg border border-zinc-200 p-3 pb-8 text-sm outline-none focus:border-zinc-400" placeholder="详细的提示词内容..." />
                <small class="absolute bottom-3 right-3 text-zinc-300">{{ promptFormContent.length }}/500</small>
              </span>
            </label>
          </div>
          <div class="flex items-center justify-end gap-3 border-t border-zinc-100 px-6 py-4">
            <button type="button" class="h-9 rounded-lg border border-zinc-200 px-5 text-sm font-medium hover:bg-zinc-50" @click="closePromptModal">取消</button>
            <button type="button" class="h-9 rounded-lg bg-[#171717] px-5 text-sm font-medium text-white hover:bg-black" @click="confirmPrompt">确定</button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 案例模板弹窗 -->
    <Transition enter-active-class="transition duration-200" enter-from-class="opacity-0" leave-active-class="transition duration-150" leave-to-class="opacity-0">
      <div v-if="caseModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/30" data-testid="agent-case-modal" @mousedown.self="closeCaseModal">
        <div class="w-full max-w-[560px] rounded-xl border border-zinc-200 bg-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
            <h3 class="text-base font-semibold">{{ caseModalMode === 'add' ? '新增' : '编辑' }}案例</h3>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100" aria-label="关闭案例模板弹窗" @click="closeCaseModal"><X class="h-4 w-4" /></button>
          </div>
          <div class="max-h-[62vh] space-y-4 overflow-y-auto px-6 py-5">
            <label class="block">
              <span class="text-sm font-medium">案例标题 <b class="text-red-500">*</b></span>
              <input v-model="caseForm.title" data-testid="agent-case-field-title" maxlength="50" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" placeholder="例如：大促复盘：6 家店铺一晚上出完" />
            </label>
            <label class="block">
              <span class="text-sm font-medium">案例简介</span>
              <textarea v-model="caseForm.intro" data-testid="agent-case-field-intro" maxlength="120" rows="2" class="mt-2 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm outline-none focus:border-zinc-400" placeholder="一句话说明案例做了什么，例如：一次导入 6 家店铺大促数据，按店铺输出动销结构与下一步动作" />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="text-sm font-medium">部门</span>
                <select v-model="caseForm.tag" data-testid="agent-case-field-tag" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400">
                  <option v-for="department in caseDepartmentOptions" :key="department" :value="department">{{ department }}</option>
                  <option v-if="caseForm.tag && !caseDepartmentOptions.includes(caseForm.tag)" :value="caseForm.tag">{{ caseForm.tag }}</option>
                </select>
              </label>
              <label v-if="isYehuCase" class="block">
                <span class="text-sm font-medium">细分标签</span>
                <input v-model="caseForm.subcategory" data-testid="agent-case-field-subcategory" maxlength="20" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" placeholder="例如：文案创作 / 数据分析" />
              </label>
              <label class="block">
                <span class="text-sm font-medium">业务价值</span>
                <input v-model="caseForm.value" data-testid="agent-case-field-value" maxlength="40" class="mt-2 h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" placeholder="例如：复盘从 1 天压到 40 分钟" />
              </label>
              <div class="block">
                <span class="text-sm font-medium">落地人</span>
                <div class="relative mt-2">
                  <input v-model="caseForm.user" data-testid="agent-case-field-user" maxlength="20" autocomplete="off" class="h-10 w-full rounded-lg border border-zinc-200 px-3 text-sm outline-none focus:border-zinc-400" placeholder="搜索姓名，例如：张伟（云舟）" @focus="caseUserOpen = true" @input="caseUserOpen = true" @blur="caseUserOpen = false" />
                  <div v-if="caseUserOpen && caseUserMatches.length" class="absolute left-0 right-0 top-11 z-10 overflow-hidden rounded-lg border border-zinc-200 bg-white py-1 shadow-lg" data-testid="agent-case-user-options">
                    <button v-for="name in caseUserMatches" :key="name" type="button" data-testid="agent-case-user-option" class="block w-full px-3 py-2 text-left text-sm hover:bg-zinc-50" @mousedown.prevent="pickCaseUser(name)">{{ name }}</button>
                  </div>
                </div>
              </div>
            </div>
            <label class="block">
              <span class="text-sm font-medium">提示词 <b class="text-red-500">*</b></span>
              <textarea v-model="caseForm.prompt" data-testid="agent-case-field-prompt" maxlength="500" rows="4" class="mt-2 w-full resize-none rounded-lg border border-zinc-200 p-3 text-sm outline-none focus:border-zinc-400" placeholder="填写用户可直接复用的提示词内容..." />
            </label>
            <div class="rounded-xl border border-zinc-200 p-4" data-testid="agent-case-field-uploads">
              <div class="flex items-center justify-between"><span class="text-sm font-medium">案例图片</span><span class="text-xs text-zinc-400">建议上传 16:10 图片，每个案例一张</span></div>
              <div class="mt-3 flex items-start gap-4">
                <div class="grid h-24 w-40 flex-none place-items-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-zinc-50">
                  <img v-if="caseForm.image" :src="caseForm.image.dataUrl" alt="案例图片预览" class="h-full w-full object-cover" data-testid="agent-case-image-preview" />
                  <ImageIcon v-else class="h-7 w-7 text-zinc-300" />
                </div>
                <div class="space-y-2 text-xs text-zinc-500">
                  <div class="flex flex-wrap gap-2"><button type="button" class="rounded-lg border border-zinc-200 px-3 py-1.5 hover:bg-zinc-50" :disabled="caseAssetLoading" @click="caseImageInput?.click()">{{ caseForm.image ? '更换图片' : '上传图片' }}</button><button v-if="caseForm.image" type="button" class="rounded-lg border border-zinc-200 px-3 py-1.5 text-red-500 hover:bg-red-50" @click="removeCaseImage">移除</button></div>
                  <p>支持 JPG、PNG、WebP、GIF，不超过 2MB；未上传时继续使用默认图形。</p>
                </div>
              </div>
              <input ref="caseImageInput" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden" aria-label="上传案例图片" @change="uploadCaseImage" />

              <div class="mt-5 border-t border-zinc-100 pt-4">
                <div class="flex flex-wrap items-center justify-between gap-2"><span class="text-sm font-medium">产物文件</span><button type="button" class="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs hover:bg-zinc-50" :disabled="caseAssetLoading || caseForm.artifacts.length >= 3" @click="caseArtifactInput?.click()">上传产物文件</button></div>
                <div v-if="caseForm.artifacts.length" class="mt-3 space-y-2"><div v-for="artifact in caseForm.artifacts" :key="artifact.id" class="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-xs"><FileText class="h-4 w-4 flex-none text-zinc-400" /><span class="min-w-0 flex-1 truncate">{{ artifact.name }}</span><small class="text-zinc-400">{{ Math.max(1, Math.round(artifact.size / 1024)) }} KB</small><button type="button" :aria-label="`移除产物文件${artifact.name}`" class="text-zinc-400 hover:text-red-500" @click="removeCaseArtifact(artifact.id)"><X class="h-3.5 w-3.5" /></button></div></div>
                <p v-else class="mt-2 text-xs text-zinc-400">可上传案例对应的报告、表格等文件，最多 3 个，每个不超过 1MB。</p>
                <input ref="caseArtifactInput" type="file" multiple class="hidden" aria-label="上传案例产物文件" @change="uploadCaseArtifacts" />
              </div>
              <p v-if="caseAssetLoading" class="mt-3 text-xs text-zinc-500">正在读取文件...</p>
              <p v-if="caseAssetError" class="mt-3 text-xs text-red-500" role="alert">{{ caseAssetError }}</p>
            </div>
          </div>
          <div class="flex items-center justify-end gap-3 border-t border-zinc-100 px-6 py-4">
            <button type="button" class="h-9 rounded-lg border border-zinc-200 px-5 text-sm font-medium hover:bg-zinc-50" @click="closeCaseModal">取消</button>
            <button type="button" class="h-9 rounded-lg bg-[#171717] px-5 text-sm font-medium text-white hover:bg-black" data-testid="agent-case-confirm" @click="confirmCase">确定</button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>









<style scoped>
.usage-invalid { border-color: #ef4444 !important; box-shadow: 0 0 0 1px #ef4444 !important; }
.usage-invalid:deep(.el-input-tag__wrapper) { box-shadow: 0 0 0 1px #ef4444 inset !important; }
.skill-readonly { cursor: default; user-select: text; }
.skill-readonly--missing { border-color: #fcd34d !important; }
</style>
