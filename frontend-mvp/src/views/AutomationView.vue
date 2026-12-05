<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, CircleAlert, Clock3, History, LayoutTemplate, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Play, Plus, Search, Trash2, Workflow, X } from 'lucide-vue-next'
import { useModuleSidebar } from '@/composables/useModuleSidebar'
import { executionNotice, type ExecutionNoticeInput } from '@/utils/executionNotice'
import { readPrototypeChatValue, writePrototypeChatValue } from '@/utils/prototypeChatStore'
import { createConversationAutomation, listConversationAutomations, updateConversationAutomationInstruction } from '@/utils/conversationAutomation'

const route = useRoute()
const router = useRouter()
const { isMobile, sidebarOpen, closeMobileSidebar } = useModuleSidebar()
const hasHeaderActions = ref(false)
const automationNavItems = [
  { accessKey: 'automation-manage', label: '自动化', path: '/automation/automation-manage', icon: Workflow },
  { accessKey: 'automation-run-records', label: '运行记录', path: '/automation/run-records', icon: History },
  { accessKey: 'automation-template-manage', label: '模板管理', path: '/automation/template-manage', icon: LayoutTemplate },
]
const activePath = computed(() => route.path === '/automation' ? automationNavItems[0]!.path : route.path)
const activePanel = computed(() => activePath.value.endsWith('/run-records') ? 'runs' : activePath.value.endsWith('/template-manage') ? 'templates' : 'manage')
function navigateAutomation(path: string) {
  closeMobileSidebar()
  void router.push(path)
}
onMounted(() => {
  hasHeaderActions.value = Boolean(document.getElementById('app-sidebar-actions'))
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: true }))
})
onBeforeUnmount(() => {
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: false }))
})
function closeRunDetail() { router.replace(activePanel.value === 'runs' ? activePath.value : '/automation') }
const conversationTasks = ref(listConversationAutomations())

interface AutomationMeta {
  enabled: boolean
  scene: string
  description: string
  executionCount: number
  error?: string
}
const sceneOptions = ['自动生成智能体任务', '自动生成待办任务'] as const
const defaultMeta: Record<string, AutomationMeta> = {
  'agent-inspection': { enabled: true, scene: '自动生成智能体任务', description: '每日检查核心经营指标，识别异常并生成巡检结论。', executionCount: 128 },
  'todo-report': { enabled: false, scene: '自动生成待办任务', description: '汇总当日工作内容，生成日报并提醒相关人员提交。', executionCount: 36, error: '任务被创建人手动停止，本次运行中止' },
}
const storedMeta = readPrototypeChatValue<Record<string, AutomationMeta>>('automation-manage-records')
const taskMeta = ref<Record<string, AutomationMeta>>(storedMeta && typeof storedMeta === 'object' ? storedMeta : {})
watch(taskMeta, value => writePrototypeChatValue('automation-manage-records', value), { deep: true })
const storedDeletedIds = readPrototypeChatValue<unknown>('automation-manage-deleted')
const deletedTaskIds = ref<string[]>(Array.isArray(storedDeletedIds) ? storedDeletedIds.filter((id): id is string => typeof id === 'string') : [])
watch(deletedTaskIds, value => writePrototypeChatValue('automation-manage-deleted', value), { deep: true })

const tasks = computed(() => [
  { id: 'agent-inspection', name: '每日数据巡检', kind: 'agent' as const, subject: '数据巡检 Agent', schedule: '每天 09:00' },
  { id: 'todo-report', name: '每日日报推送', kind: 'todo' as const, subject: '提交日报', schedule: '每天 18:00' },
  ...conversationTasks.value.map(task => ({ id: task.id, name: task.name, kind: 'agent' as const, subject: task.subjectName, schedule: task.schedule })),
].filter(task => !deletedTaskIds.value.includes(task.id)).map(task => {
  const fallback: AutomationMeta = { enabled: true, scene: task.kind === 'agent' ? '自动生成智能体任务' : '自动生成待办任务', description: task.kind === 'agent' ? '按计划执行任务，并在运行结束后推送结果。' : '按计划生成并提交待办任务。', executionCount: 0 }
  return { ...task, ...(taskMeta.value[task.id] ?? defaultMeta[task.id] ?? fallback) }
}))

const selectedTask = ref(tasks.value[0]!.id)
watch(() => route.query.taskId, id => {
  if (typeof id === 'string' && tasks.value.some(task => task.id === id)) selectedTask.value = id
}, { immediate: true })
watch(tasks, value => { if (!value.some(task => task.id === selectedTask.value)) selectedTask.value = value[0]?.id ?? '' })
const task = computed(() => tasks.value.find(item => item.id === selectedTask.value) ?? tasks.value[0]!)
const selectedConversationTask = computed(() => conversationTasks.value.find(item => item.id === selectedTask.value))

const sceneFilter = ref('全部场景')
const statusFilter = ref('全部状态')
const searchQuery = ref('')
const filteredTasks = computed(() => tasks.value.filter(item => {
  const matchesScene = sceneFilter.value === '全部场景' || item.scene === sceneFilter.value
  const matchesStatus = statusFilter.value === '全部状态'
    || (statusFilter.value === '已启用' && item.enabled && !item.error)
    || (statusFilter.value === '已禁用' && !item.enabled && !item.error)
    || (statusFilter.value === '异常' && !!item.error)
  const keyword = searchQuery.value.trim().toLocaleLowerCase()
  const matchesSearch = !keyword || [item.name, item.description, item.subject].some(value => value.toLocaleLowerCase().includes(keyword))
  return matchesScene && matchesStatus && matchesSearch
}))
const openMenuId = ref<string | null>(null)
const deleteCandidate = ref<{ id: string; name: string } | null>(null)
function toggleTaskMenu(id: string) { openMenuId.value = openMenuId.value === id ? null : id }
function setTaskEnabled(id: string, enabled: boolean) {
  const current = tasks.value.find(item => item.id === id)
  if (!current) return
  taskMeta.value[id] = { enabled, scene: current.scene, description: current.description, executionCount: current.executionCount, ...(enabled ? {} : { error: '任务被创建人手动停止，本次运行中止' }) }
  openMenuId.value = null
}
async function executeTask(id: string) {
  await selectTask(id, false)
  openMenuId.value = null
  start()
}
function requestDelete(id: string) {
  const current = tasks.value.find(item => item.id === id)
  deleteCandidate.value = current ? { id, name: current.name } : null
  openMenuId.value = null
}
function confirmDelete() {
  if (!deleteCandidate.value) return
  deletedTaskIds.value = [...new Set([...deletedTaskIds.value, deleteCandidate.value.id])]
  delete taskMeta.value[deleteCandidate.value.id]
  deleteCandidate.value = null
}
async function selectTask(id: string, syncRoute = true) {
  selectedTask.value = id
  openMenuId.value = null
  if (syncRoute) await router.replace({ path: '/automation', query: { taskId: id } })
}
const settingsPanel = ref<HTMLElement | null>(null)
async function editTask(id: string) {
  await selectTask(id)
  await nextTick()
  settingsPanel.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
}

const createDialog = ref<'blank' | 'template' | null>(null)
const createError = ref('')
const createForm = ref({ name: '', instruction: '', schedule: '', scene: '自动生成智能体任务' as string })
const templates = [
  { id: 'daily-report', name: '每日经营日报', scene: '自动生成智能体任务', schedule: '每天 09:00', description: '汇总昨日经营数据，输出关键指标、异常与今日行动。', instruction: '汇总昨日经营数据，按指标完成情况、异常原因、重点商品和下一步动作生成经营日报。' },
  { id: 'weekly-report', name: '每周工作周报', scene: '自动生成智能体任务', schedule: '每周五 18:00', description: '整理本周工作记录，生成结构化周报。', instruction: '根据本周工作记录生成周报，包含本周完成、关键数据、问题风险和下周计划。' },
  { id: 'todo-reminder', name: '每日待办提醒', scene: '自动生成待办任务', schedule: '工作日 09:30', description: '整理待办清单，并按优先级提醒执行人。', instruction: '汇总我的待办事项，按紧急程度排序并生成今日提醒清单。' },
]
function openCreate(kind: 'blank' | 'template') {
  createError.value = ''
  createForm.value = { name: '', instruction: '', schedule: '', scene: '自动生成智能体任务' }
  createDialog.value = kind
}
function useTemplate(template: typeof templates[number]) {
  createForm.value = { name: template.name, instruction: template.instruction, schedule: template.schedule, scene: template.scene }
  createError.value = ''
  createDialog.value = 'blank'
}
function submitCreate() {
  createError.value = ''
  try {
    const created = createConversationAutomation({
      requestKey: `manual-${crypto.randomUUID()}`,
      name: createForm.value.name,
      instruction: createForm.value.instruction,
      schedule: createForm.value.schedule,
      subjectId: 'assistant',
      subjectName: '天马小马',
      sourceSessionId: 'automation-manage',
    })
    taskMeta.value[created.id] = { enabled: true, scene: createForm.value.scene, description: createForm.value.instruction, executionCount: 0 }
    conversationTasks.value = listConversationAutomations()
    createDialog.value = null
    void selectTask(created.id)
  } catch (error) {
    createError.value = error instanceof Error ? error.message : '新建失败，请检查填写内容'
  }
}

const promptDraft = ref('')
const promptEditor = ref<HTMLTextAreaElement | null>(null)
const promptSaved = ref(false)
function resizePrompt(target: HTMLTextAreaElement | null = promptEditor.value) {
  if (!target) return
  target.style.height = 'auto'
  const height = Math.min(320, Math.max(96, target.scrollHeight))
  target.style.height = `${height}px`
  target.style.overflowY = target.scrollHeight > 320 ? 'auto' : 'hidden'
}
watch(selectedConversationTask, value => {
  promptDraft.value = value?.instruction ?? ''
  promptSaved.value = false
  nextTick(() => resizePrompt())
}, { immediate: true })
function savePrompt() {
  const selected = selectedConversationTask.value
  if (!selected) return
  const updated = updateConversationAutomationInstruction(selected.id, promptDraft.value)
  if (!updated) return
  conversationTasks.value = listConversationAutomations()
  promptDraft.value = updated.instruction
  promptSaved.value = true
  nextTick(() => resizePrompt())
}

const modes = ref<Record<string, 'default' | 'autonomous'>>(readPrototypeChatValue('automation-permissions') || {})
const mode = computed({
  get: () => modes.value[selectedTask.value] || 'default',
  set: (value: 'default' | 'autonomous') => { modes.value[selectedTask.value] = value; writePrototypeChatValue('automation-permissions', modes.value) },
})
type Run = ExecutionNoticeInput & { permission: 'default' | 'autonomous'; notificationsEnabled?: boolean }
const initial: Run[] = [
  { taskId: 'agent-inspection', runId: 'run-agent-1012', kind: 'agent', taskName: '每日数据巡检', subjectName: '数据巡检 Agent', executedAt: '2026-10-12 09:00:00', state: 'success', conversationId: 'expert-automation-result', permission: 'autonomous' },
  { taskId: 'todo-report', runId: 'run-todo-1012', kind: 'todo', taskName: '每日日报推送', subjectName: '提交日报', executedAt: '2026-10-12 09:00:00', state: 'abnormal', reason: '钉钉授权已失效，请重新授权后重试。', permission: 'default' },
  { taskId: 'agent-inspection', runId: 'run-agent-waiting', kind: 'agent', taskName: '每日数据巡检', subjectName: '数据巡检 Agent', executedAt: '2026-10-12 10:00:00', state: 'waiting', reason: '需要补充必填的统计日期。', conversationId: 'expert-automation-required', interruptionId: 'required-date', permission: 'autonomous' },
]
const storedRuns = readPrototypeChatValue<Run[]>('automation-runs')
const runs = ref<Run[]>(Array.isArray(storedRuns) ? storedRuns : initial)
watch(runs, value => writePrototypeChatValue('automation-runs', value), { deep: true })
const reminderSettings = ref<Record<string, { enabled: boolean; seconds: number }>>(readPrototypeChatValue('automation-reminders') || {})
const reminder = computed(() => reminderSettings.value[selectedTask.value] ||= { enabled: true, seconds: 60 })
watch(reminderSettings, value => { if (Object.values(value).every(item => Number.isInteger(item.seconds) && item.seconds > 0)) writePrototypeChatValue('automation-reminders', value) }, { deep: true })
for (const run of initial.filter(item => item.kind === 'agent')) {
  if (!readPrototypeChatValue('plan:' + run.conversationId)) writePrototypeChatValue('plan:' + run.conversationId, { status: run.state === 'success' ? 'done' : 'awaiting_clarification', startedAt: new Date(run.executedAt.replace(' ', 'T') + '+08:00').getTime(), finishedAt: run.state === 'success' ? new Date(run.executedAt.replace(' ', 'T') + '+08:00').getTime() + 1800 : null, attempt: 1, clarifications: run.state === 'waiting' ? [{ id: 'date', label: '统计日期', required: true, value: '' }] : [] })
}
const current = computed(() => runs.value.find(item => item.runId === route.query.runId))
const notice = computed(() => current.value ? executionNotice(current.value) : null)
const missingRecord = computed(() => !!route.query.runId && !current.value)
const label = (state: string) => ({ success: '成功', abnormal: '异常', waiting: '待处理', running: '执行中' }[state] || state)
function open(run: Run) { router.replace({ path: activePanel.value === 'runs' ? activePath.value : '/automation', query: { runId: run.runId } }) }
function retry() { if (!current.value || current.value.state !== 'abnormal') return; selectedTask.value = current.value.taskId; start() }
function start() {
  if (!task.value || !Number.isInteger(reminder.value.seconds) || reminder.value.seconds < 1) return
  const id = 'run-' + crypto.randomUUID()
  const run: Run = { taskId: task.value.id, runId: id, kind: task.value.kind, taskName: task.value.name, subjectName: task.value.subject, executedAt: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Shanghai' }), state: 'waiting', reason: mode.value === 'default' ? '等待确认执行计划。' : '等待本人完成钉钉 DWS 授权。', conversationId: task.value.kind === 'agent' ? 'expert-' + id : undefined, interruptionId: 'initial', permission: mode.value, notificationsEnabled: reminder.value.enabled }
  runs.value.unshift(run)
  const previousMeta = taskMeta.value[task.value.id] ?? { enabled: task.value.enabled, scene: task.value.scene, description: task.value.description, executionCount: task.value.executionCount }
  taskMeta.value[task.value.id] = { ...previousMeta, executionCount: previousMeta.executionCount + 1 }
  open(run)
}
</script>

<template>
  <div class="automation-layout" :class="{ 'automation-layout--collapsed': !sidebarOpen }">
    <aside class="automation-layout__sidebar" aria-label="自动化导航" :aria-hidden="!sidebarOpen" :inert="!sidebarOpen">
      <Teleport to="#app-sidebar-actions" :disabled="!hasHeaderActions">
        <button class="automation-layout__collapse" type="button" :aria-label="sidebarOpen ? '收起侧边栏' : '展开侧边栏'" :aria-expanded="sidebarOpen" @click="sidebarOpen = !sidebarOpen">
          <PanelLeftClose v-if="sidebarOpen" :size="16" /><PanelLeftOpen v-else :size="16" />
        </button>
      </Teleport>
      <nav class="automation-layout__menu" aria-label="自动化菜单">
        <button v-for="item in automationNavItems" :key="item.accessKey" type="button" class="automation-layout__nav-item" :class="{ 'automation-layout__nav-item--active': activePath === item.path }" :data-testid="'automation-nav-' + item.accessKey" @click="navigateAutomation(item.path)">
          <component :is="item.icon" :size="16" /><span class="automation-layout__label">{{ item.label }}</span>
        </button>
      </nav>
    </aside>
    <main class="automation-layout__main">
      <section v-if="activePanel === 'manage'" class="automation-page">
    <section class="auto-manage__body">
      <div class="auto-manage__fixed">
        <header class="auto-manage__header">
          <div class="auto-manage__title-group">
            <h1 class="auto-manage__title">自动化管理</h1>
            <p class="auto-manage__subtitle">按计划自动执行任务，也可随时手动触发</p>
          </div>
          <div class="auto-manage__actions">
            <button type="button" class="auto-manage__blank" data-testid="automation-create-blank" @click="openCreate('blank')"><Plus :size="16" />空白新建</button>
            <button type="button" class="auto-manage__create" data-testid="automation-create-template" @click="openCreate('template')"><LayoutTemplate :size="16" />从模版新建</button>
          </div>
        </header>

        <div class="auto-manage__filters">
          <label class="auto-manage__filter"><span class="todo-filter__label">场景</span><select v-model="sceneFilter" class="settings-filter-select" aria-label="场景筛选" data-testid="automation-scene-filter"><option>全部场景</option><option v-for="scene in sceneOptions" :key="scene">{{ scene }}</option></select></label>
          <label class="auto-manage__filter"><span class="todo-filter__label">状态</span><select v-model="statusFilter" class="settings-filter-select" aria-label="状态筛选" data-testid="automation-status-filter"><option>全部状态</option><option>已启用</option><option>已禁用</option><option>异常</option></select></label>
          <label class="auto-manage__search-field"><span class="todo-filter__label">搜索</span><span class="auto-manage__search-wrap"><Search :size="16" /><input v-model="searchQuery" class="auto-manage__search" type="search" placeholder="搜索" aria-label="搜索自动化任务" data-testid="automation-search" /></span></label>
        </div>

        <section class="auto-manage__section" aria-label="自动化任务列表">
          <div class="auto-manage__card-grid">
            <article v-for="item in filteredTasks" :key="item.id" class="auto-manage__card" :data-testid="'automation-task-card-' + item.id" @click="editTask(item.id)">
              <div>
                <div class="auto-manage__state-row">
                  <button type="button" class="auto-manage__switch" role="switch" :aria-checked="item.enabled" :aria-label="`${item.enabled ? '停用' : '启用'}${item.name}`" title="开启/关闭" @click.stop="setTaskEnabled(item.id, !item.enabled)"><span /></button>
                  <span v-if="item.error" class="auto-manage__error-message" :title="item.error"><CircleAlert :size="14" /><span>{{ item.error }}</span></span>
                </div>
                <div class="auto-manage__card-head">
                  <div class="auto-manage__card-title-wrap">
                    <div class="auto-manage__card-title-line"><span class="auto-manage__card-title" :title="item.name">{{ item.name }}</span><span class="auto-manage__scene-tag">{{ item.scene }}</span></div>
                    <span class="auto-manage__card-desc" :title="item.description">{{ item.description }}</span>
                  </div>
                </div>
              </div>
              <div class="auto-manage__card-line" />
              <div class="auto-manage__card-foot">
                <div class="auto-manage__foot-left"><span class="auto-manage__schedule"><Clock3 :size="16" /><span>{{ item.schedule }}</span></span><span class="auto-manage__foot-divider" /><span class="auto-manage__execution-count">执行 {{ item.executionCount }} 次</span></div>
                <div class="auto-manage__ops" @click.stop><button type="button" class="auto-manage__more" aria-label="更多操作" :aria-expanded="openMenuId === item.id" @click="toggleTaskMenu(item.id)"><MoreHorizontal :size="12" /></button><div v-if="openMenuId === item.id" class="auto-manage__menu" role="menu"><button type="button" role="menuitem" @click="executeTask(item.id)"><Play :size="16" />执行</button><button type="button" role="menuitem" @click="editTask(item.id)"><Pencil :size="16" />编辑</button><button type="button" role="menuitem" class="auto-manage__menu-danger" @click="requestDelete(item.id)"><Trash2 :size="16" />删除</button></div></div>
              </div>
            </article>
            <div v-if="!filteredTasks.length" class="auto-manage__empty"><Search :size="22" /><strong>没有匹配的自动化任务</strong><span>调整场景、状态或搜索关键词后重试。</span><button type="button" @click="sceneFilter = '全部场景'; statusFilter = '全部状态'; searchQuery = ''">清空筛选</button></div>
          </div>
        </section>
      </div>
    </section>

    <section ref="settingsPanel" class="task-settings" id="automation-settings">
      <div class="section-heading"><div><h2>任务设置</h2><p>保留本地原型能力：权限控制、提示词编辑、运行示例与提醒设置。</p></div><span class="demo">本地原型</span></div>
      <div class="setting-row"><label>任务 <select v-model="selectedTask" aria-label="任务"><option v-for="item in tasks" :key="item.id" :value="item.id">{{ item.name }}</option></select></label><label>权限控制 <select v-model="mode" data-testid="automation-permission"><option value="default">默认权限</option><option value="autonomous">自主执行</option></select></label><button class="primary" @click="start"><Play :size="14" />运行示例</button></div>
      <div v-if="selectedConversationTask" class="conversation-task-config" data-testid="selected-automation-config">
        <strong>{{ selectedConversationTask.schedule }}（北京时间）</strong>
        <label class="automation-prompt-field"><span>任务提示词</span><textarea ref="promptEditor" v-model="promptDraft" data-testid="automation-prompt-editor" rows="4" @input="resizePrompt($event.target as HTMLTextAreaElement)" /></label>
        <div class="automation-prompt-actions"><button type="button" data-testid="save-automation-prompt" :disabled="!promptDraft.trim()" @click="savePrompt">保存提示词</button><span v-if="promptSaved" role="status">已保存</span><RouterLink v-if="selectedConversationTask.sourceSessionId !== 'automation-manage'" :to="'/chat/' + encodeURIComponent(selectedConversationTask.sourceSessionId)">返回创建会话</RouterLink></div>
      </div>
      <p>{{ mode === 'default' ? '需求澄清、计划确认和审批授权按现有流程处理。' : '自动执行计划、跳过非必填澄清并同意可代办的执行审批；必填信息、不可代办审批及本人账号授权仍需处理。' }}</p>
      <div class="reminder-options"><label><input v-model="reminder.enabled" type="checkbox" />钉钉提醒</label><label>无进展时长 <input v-model.number="reminder.seconds" type="number" min="1" step="1" aria-label="无进展提醒时长" /> 秒</label><span v-if="!Number.isInteger(reminder.seconds) || reminder.seconds < 1" role="alert">请输入正整数秒数</span></div><div class="notification-hint"><Bell :size="15" />中断时提醒，运行结束后推送成功或失败结果</div>
    </section>

    <section v-if="conversationTasks.length" class="conversation-task-list" data-testid="conversation-automation-list"><details><summary>任务列表（本地扩展）</summary><table><thead><tr><th>任务名称</th><th>执行对象</th><th>触发规则</th><th>操作</th></tr></thead><tbody><tr v-for="item in tasks" :key="item.id"><td>{{ item.name }}</td><td>{{ item.subject }}</td><td>{{ conversationTasks.find(conversationTask => conversationTask.id === item.id)?.schedule || '示例任务' }}</td><td><button @click="selectTask(item.id)">查看任务</button></td></tr></tbody></table></details></section>
    <section class="run-list"><h2>运行记录</h2><table><thead><tr><th>任务名称</th><th>任务类型</th><th>执行时间</th><th>权限控制</th><th>执行状态</th><th>异常/中断原因</th><th>操作</th></tr></thead><tbody><tr v-for="run in runs" :key="run.runId"><td>{{ run.taskName }}</td><td>{{ run.kind === 'agent' ? '智能体任务' : '待办任务' }}</td><td>{{ run.executedAt }}</td><td>{{ run.permission === 'default' ? '默认权限' : '自主执行' }}</td><td><span class="status" :class="run.state">{{ label(run.state) }}</span></td><td>{{ run.reason || '—' }}</td><td><button @click="open(run)">查看详情</button></td></tr></tbody></table></section>

      </section>

      <section v-else-if="activePanel === 'runs'" class="automation-page automation-runs-page">
        <header class="automation-page-heading"><div><h1>运行记录</h1><p>查看每次任务的执行状态、异常原因与通知预览。</p></div></header>
        <section class="run-list"><table><thead><tr><th>任务名称</th><th>任务类型</th><th>执行时间</th><th>权限控制</th><th>执行状态</th><th>异常/中断原因</th><th>操作</th></tr></thead><tbody><tr v-for="run in runs" :key="run.runId"><td>{{ run.taskName }}</td><td>{{ run.kind === 'agent' ? '智能体任务' : '待办任务' }}</td><td>{{ run.executedAt }}</td><td>{{ run.permission === 'default' ? '默认权限' : '自主执行' }}</td><td><span class="status" :class="run.state">{{ label(run.state) }}</span></td><td>{{ run.reason || '—' }}</td><td><button @click="open(run)">查看详情</button></td></tr></tbody></table></section>
      </section>

      <section v-else class="automation-page automation-templates-page">
        <header class="automation-page-heading"><div><h1>模板管理</h1><p>选择预置模板快速创建自动化任务。</p></div><button type="button" class="auto-manage__create" @click="openCreate('blank')"><Plus :size="16" />空白新建</button></header>
        <div class="template-grid">
          <button v-for="template in templates" :key="template.id" type="button" class="template-card" @click="useTemplate(template)"><span>{{ template.scene }}</span><strong>{{ template.name }}</strong><p>{{ template.description }}</p><small>{{ template.schedule }}</small></button>
        </div>
      </section>

    <div v-if="current || missingRecord" class="detail-mask" @click.self="closeRunDetail"><section class="run-detail" role="dialog" aria-label="运行记录详情"><header><h2>运行记录详情</h2><button aria-label="关闭详情" @click="closeRunDetail"><X :size="18" /></button></header><p v-if="missingRecord">记录不存在或无权访问。</p><template v-if="current && notice"><dl><dt>运行 ID</dt><dd>{{ current.runId }}</dd><dt>任务名称</dt><dd>{{ current.taskName }}</dd><dt>执行状态</dt><dd><span class="status" :class="current.state">{{ label(current.state) }}</span></dd><template v-if="current.reason"><dt>{{ current.state === 'abnormal' ? '异常原因' : '中断原因' }}</dt><dd>{{ current.reason }}</dd></template></dl><button v-if="current.state === 'abnormal'" class="primary" @click="retry">重试任务</button><h3>钉钉通知预览</h3><p v-if="current.notificationsEnabled === false">本次运行已关闭钉钉提醒。</p><article v-else class="notice-card"><strong>{{ notice.title }}</strong><p v-for="line in notice.lines" :key="line">{{ line }}</p><a v-if="notice.href" :href="notice.href">查看详情</a><span v-else>记录暂不可用</span></article><small class="demo">原型展示通知内容，尚未发送真实消息。</small></template></section></div>

    <div v-if="deleteCandidate" class="detail-mask" @click.self="deleteCandidate = null">
      <section class="auto-delete" role="dialog" aria-modal="true" aria-labelledby="automation-delete-title">
        <div class="auto-delete__title-row" id="automation-delete-title"><CircleAlert :size="20" class="auto-delete__title-icon" /><span class="auto-delete__title">删除自动化？</span></div>
        <p class="auto-delete__msg">确认删除「{{ deleteCandidate.name }}」。删除后不可恢复。</p>
        <footer class="auto-delete__footer"><button type="button" class="auto-delete__cancel" @click="deleteCandidate = null">取消</button><button type="button" class="auto-delete__confirm" data-testid="confirm-delete-automation" @click="confirmDelete">删除</button></footer>
      </section>
    </div>

    <div v-if="createDialog" class="detail-mask" @click.self="createDialog = null">
      <section v-if="createDialog === 'template'" class="create-dialog template-dialog" role="dialog" aria-label="从模版新建">
        <header><div><h2>从模版新建</h2><p>选择模板后自动填入任务信息，可在下一步修改。</p></div><button aria-label="关闭新建模板" @click="createDialog = null"><X :size="18" /></button></header>
        <div class="template-grid"><button v-for="template in templates" :key="template.id" type="button" class="template-card" @click="useTemplate(template)"><span>{{ template.scene }}</span><strong>{{ template.name }}</strong><p>{{ template.description }}</p><small>{{ template.schedule }}</small></button></div>
      </section>
      <section v-else class="create-dialog" role="dialog" aria-label="空白新建自动化任务">
        <header><div><h2>空白新建</h2><p>创建本地原型任务，不会在线上执行。</p></div><button aria-label="关闭新建任务" @click="createDialog = null"><X :size="18" /></button></header>
        <form @submit.prevent="submitCreate">
          <label>任务名称<input v-model="createForm.name" maxlength="40" placeholder="请输入任务名称" aria-label="新任务名称" /></label>
          <label>场景<select v-model="createForm.scene" aria-label="新任务场景"><option v-for="scene in sceneOptions" :key="scene">{{ scene }}</option></select></label>
          <label>触发规则<input v-model="createForm.schedule" placeholder="如：每天 09:00" aria-label="新任务触发规则" /></label>
          <label>执行内容<textarea v-model="createForm.instruction" rows="5" placeholder="描述需要自动执行的任务" aria-label="新任务执行内容" /></label>
          <p v-if="createError" class="create-error" role="alert">{{ createError }}</p>
          <footer><button type="button" @click="createDialog = null">取消</button><button type="submit" class="primary">创建任务</button></footer>
        </form>
      </section>
    </div>
    </main>
  </div>
</template>

<style scoped>
.automation-layout{display:flex;width:100%;height:100%;min-height:0;background:#f9fafb}.automation-layout__sidebar{width:270px;height:100%;flex:0 0 270px;box-sizing:border-box;overflow:hidden;padding:14px 12px;background:#f9fafb;transition:width .18s ease,flex-basis .18s ease,visibility .18s}.automation-layout__sidebar[aria-hidden=true]{width:0;flex-basis:0;visibility:hidden}.automation-layout__menu{display:flex;min-height:0;flex-direction:column;gap:2px}.automation-layout__nav-item{display:flex;align-items:center;gap:8px;width:100%;height:36px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:#111;font-size:14px;line-height:22px;text-align:left;cursor:pointer}.automation-layout__nav-item>svg{flex-shrink:0}.automation-layout__nav-item--active{background:#edeef1;font-weight:500}@media(hover:hover){.automation-layout__nav-item:hover:not(.automation-layout__nav-item--active){background:#edeef1}}.automation-layout__collapse{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex-shrink:0;padding:0;border:0;border-radius:8px;background:transparent;color:#111;cursor:pointer}@media(hover:hover){.automation-layout__collapse:hover{background:#edeef1}}.automation-layout__main{display:flex;flex:1;min-width:0;min-height:0;flex-direction:column;margin:0 8px 8px 0;overflow:hidden;border:1px solid #edeef1;border-radius:12px;background:#fff}.automation-layout--collapsed .automation-layout__main{margin-left:8px}.automation-page{box-sizing:border-box;height:100%;overflow:auto;padding:0 0 32px;background:#fff;color:#111}.automation-page-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:24px 32px 8px}.automation-page-heading h1{margin:0;font-size:16px;font-weight:500;line-height:24px}.automation-page-heading p{margin:4px 0 0;color:#666;font-size:12px;line-height:20px}.automation-templates-page .template-grid{padding:16px 32px 32px}.automation-runs-page .run-list{margin-top:16px}.auto-manage__body{display:flex;padding:16px 32px 0;color:#111;font-size:14px;line-height:21px}.auto-manage__fixed{width:100%;max-width:1440px;margin:0 auto}.auto-manage__header{display:flex;align-items:center;gap:16px;min-height:32px;margin:0 0 12px}.auto-manage__title-group{display:flex;align-items:center;gap:8px;min-width:0;margin-right:auto}.auto-manage__title{font-size:16px;font-weight:500;line-height:24px;margin:0;white-space:nowrap}.auto-manage__subtitle{font-size:12px;color:#666;line-height:20px;margin:0}.auto-manage__actions{display:flex;gap:12px;height:32px;margin-left:auto}.auto-manage__blank,.auto-manage__create{display:flex;align-items:center;justify-content:center;gap:8px;height:32px;padding:5px 16px;border-radius:8px;font-size:14px;line-height:22px;cursor:pointer;white-space:nowrap}.auto-manage__blank{border:1px solid #d3d3d3;background:#fff;color:#111}.auto-manage__create{border:1px solid #111;background:#111;color:#fff}.auto-manage__filters{display:flex;align-items:flex-end;gap:12px;min-height:62px;margin:0 0 16px}.auto-manage__filter{display:flex;flex-direction:column;gap:8px;min-height:62px}.auto-manage__filter>.settings-filter-select{width:200px}.todo-filter__label{font-size:14px;line-height:22px;color:#111}.settings-filter-select{height:32px;padding:5px 28px 5px 12px;border:1px solid #eaeaea;border-radius:8px;background:#fff;color:#111;font-size:14px;line-height:20px;cursor:pointer}.auto-manage__search-field{display:flex;flex-direction:column;gap:8px}.auto-manage__search-wrap{position:relative;display:block;width:200px;flex:none;height:32px}.auto-manage__search-wrap svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#999;pointer-events:none}.auto-manage__search{box-sizing:border-box;width:100%;height:32px;padding:5px 12px 5px 36px;border:1px solid #eaeaea;border-radius:8px;background:#fff;color:#111;font-size:14px;line-height:22px;outline:0}.auto-manage__search:focus,.auto-manage__search:focus-visible{border-color:#111;box-shadow:none;outline:none}.auto-manage__card-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:0 0 2px}.auto-manage__card{position:relative;display:flex;flex-direction:column;height:168px;min-height:168px;box-sizing:border-box;padding:16px 16px 12px;border:1px solid #f1f1f1;border-radius:16px;background:#fff;box-shadow:rgba(0,0,0,.03) 0 4px 16px 0;transition:border-color .2s,background-color .2s}.auto-manage__card:hover{border-color:#ddd;background:#f7f7f9}.auto-manage__card.is-selected{border-color:#d9d9d9}.auto-manage__card-head{display:flex;align-items:flex-start;gap:12px;height:64px;min-height:64px;min-width:0;margin:0 0 12px}.auto-manage__state-row{display:flex;align-items:center;gap:12px;min-height:20px;min-width:0;margin:0 0 12px}.auto-manage__switch{position:relative;width:32px;height:18px;flex:0 0 32px;border:0;border-radius:999px;padding:0;background:#d9d9d9;cursor:pointer;transition:background .2s}.auto-manage__switch span{position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0002;transition:transform .2s}.auto-manage__switch[aria-checked=true]{background:#111}.auto-manage__switch[aria-checked=true] span{transform:translateX(14px)}.auto-manage__card-title-wrap{display:flex;flex:1;flex-direction:column;min-width:0}.auto-manage__card-title-line{display:flex;align-items:center;gap:8px;min-width:0}.auto-manage__card-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:500;line-height:24px;color:#111}.auto-manage__scene-tag{padding:2px 4px;border-radius:4px;background:#edf5ff;color:#3370ff;font-size:10px;font-weight:500;line-height:15px;white-space:nowrap}.auto-manage__card-desc{display:-webkit-box;margin:0;overflow:hidden;color:#999;font-size:12px;line-height:20px;-webkit-line-clamp:2;-webkit-box-orient:vertical}.auto-manage__card-line{margin:0 0 12px;border-top:1px dashed #eaeaea}.auto-manage__card-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;height:20px;min-height:20px;margin-top:auto}.auto-manage__foot-left{display:flex;align-items:center;gap:12px;min-width:0}.auto-manage__schedule,.auto-manage__execution-count{display:inline-flex;align-items:center;gap:8px;color:#666;font-size:12px;line-height:20px}.auto-manage__schedule{flex:1;min-width:0;overflow:hidden;white-space:nowrap}.auto-manage__schedule>svg{flex-shrink:0;color:#999}.auto-manage__schedule>span{overflow:hidden;text-overflow:ellipsis}.auto-manage__foot-divider{width:1px;height:12px;background:#e5e5e5}.auto-manage__ops{position:relative}.auto-manage__more{display:flex;align-items:center;justify-content:center;width:20px;height:20px;border:0;border-radius:6px;padding:0;background:transparent;color:#666;cursor:pointer}.auto-manage__more:hover{background:#f5f5f5}.auto-manage__menu{position:absolute;right:0;top:26px;z-index:5;width:150px;padding:4px;border:1px solid #eee;border-radius:8px;background:#fff;box-shadow:0 8px 24px #00000014}.auto-manage__menu button{display:flex;align-items:center;gap:8px;width:100%;height:34px;border:0;border-radius:5px;padding:0 9px;background:transparent;color:#333;font-size:13px;text-align:left;cursor:pointer}.auto-manage__menu button:hover{background:#f5f5f5}.auto-manage__menu button.auto-manage__menu-danger{color:#f63434}.auto-manage__error-message{display:flex;align-items:center;gap:6px;min-width:0;overflow:hidden;color:#ff3c3c;font-size:12px;line-height:20px;white-space:nowrap}.auto-manage__error-message>svg{flex-shrink:0}.auto-manage__error-message>span{overflow:hidden;text-overflow:ellipsis}.auto-manage__empty{display:flex;min-height:220px;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:1px dashed #ddd;border-radius:16px;background:#fff;color:#999}.auto-manage__empty strong{color:#333;font-size:14px;font-weight:500}.auto-manage__empty span,.auto-manage__empty button{font-size:12px}.auto-manage__empty button{margin-top:4px;border:0;background:transparent;color:#111;text-decoration:underline;cursor:pointer}
.task-settings,.run-list{background:#fff;border:1px solid #e8ebef;border-radius:12px;padding:24px;margin:22px 32px}.section-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:20px}.section-heading p{font-size:13px;color:#8a929f;margin-top:8px}.task-settings h2,.run-list h2{font-size:16px;margin:0 0 20px}.section-heading h2{margin-bottom:0}.demo{font-size:12px;color:#8f98a5}.setting-row{display:flex;gap:24px;align-items:center;flex-wrap:wrap}.setting-row label{display:flex;align-items:center;gap:12px;font-size:13px}select{border:1px solid #dce1e7;border-radius: 8px;padding:8px 12px;min-width:160px;background:white;color:#39424f;font:inherit}button{border:0;background:transparent;color:#1677ff;cursor:pointer;font:inherit;font-size:12px}.primary{display:inline-flex;gap:6px;align-items:center;justify-content:center;background:#111;color:#fff;padding:9px 14px;border-radius: 8px;font-size:14px}.primary:hover{background:#333}.conversation-task-config{margin:20px 0 16px;padding:16px 0;border-top:1px solid #edf0f4;border-bottom:1px solid #edf0f4;font-size:13px;color:#536176}.conversation-task-config strong{color:#3b4656;font-weight:500}.automation-prompt-field{display:block;margin-top:14px}.automation-prompt-field span{display:block;margin-bottom:7px;color:#687487}.automation-prompt-field textarea{display:block;box-sizing:border-box;width:100%;min-height:96px;max-height:320px;resize:none;border:1px solid #dce1e7;border-radius:8px;padding:10px 12px;color:#3b4656;font:inherit;line-height:1.7}.automation-prompt-actions{display:flex;align-items:center;gap:14px;margin-top:10px}.automation-prompt-actions button{border-radius:6px;background:#f2f2f2;color:#111;padding:7px 12px}.automation-prompt-actions button:disabled{cursor:not-allowed;opacity:.45}.automation-prompt-actions span{color:#279364}.conversation-task-config a{margin-left:auto;color:#1677ff;text-decoration:none}.task-settings>p{font-size:13px;color:#8a929f;margin-top:8px}.reminder-options{display:flex;align-items:center;gap:24px;font-size:12px;margin-top:20px;color:#697687;flex-wrap:wrap}.reminder-options label{display:flex;align-items:center;gap:6px}.reminder-options input[type=number]{width:72px;border:1px solid #dce1e7;border-radius:5px;padding:5px}.notification-hint{display:flex;align-items:center;gap:8px;font-size:12px;color:#8a929f;margin-top:20px}.conversation-task-list{margin:0 32px 22px;color:#536176}.conversation-task-list summary{cursor:pointer;font-size:13px}.conversation-task-list table{margin-top:14px}.run-list{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:12px}th{background:#fafbfc;color:#7e8794;font-weight:500}td,th{padding:15px 10px;border-bottom:1px solid #eef0f3;white-space:nowrap}.status{padding:3px 9px;border-radius:5px;background:#f0f2f5;color:#687487;white-space:nowrap}.status.success{background:#edf9f3;color:#279364}.status.abnormal{background:#fff1f0;color:#d65555}.status.waiting{background:#fff8e8;color:#b88726}.automation-page button:focus-visible,.automation-page a:focus-visible,.automation-page textarea:focus-visible,.automation-page input:focus-visible,.automation-page select:focus-visible{outline:2px solid #85b4f6;outline-offset:2px}
.detail-mask{position:fixed;inset:0;background:#17243a44;z-index:100;display:grid;place-items:center;padding:20px}.auto-delete{box-sizing:border-box;width:480px;max-width:calc(100vw - 48px);padding:16px 24px 20px;border:.5px solid #eaeaea;border-radius:12px;background:#fff;box-shadow:0 6px 24px #00000014;overflow:hidden}.auto-delete__title-row{display:flex;align-items:center;gap:8px}.auto-delete__title-icon{flex-shrink:0;color:#111}.auto-delete__title{font-size:16px;font-weight:500;line-height:24px;color:#111}.auto-delete__msg{margin:8px 0 0;font-size:14px;line-height:22px;color:#999}.auto-delete__footer{display:flex;justify-content:flex-end;align-items:center;gap:12px;padding:20px 0 0}.auto-delete__cancel,.auto-delete__confirm{width:60px;height:32px;margin:0;padding:0;border-radius:8px;font-size:14px;font-weight:400;line-height:22px;cursor:pointer}.auto-delete__cancel{border:1px solid #d3d3d3;background:#fff;color:#111}.auto-delete__confirm{border:0;background:#f63434;color:#fff}.auto-delete__confirm:hover{background:#ff6a6a}.run-detail,.create-dialog{background:#fff;border-radius:14px;padding:26px;width:560px;max-width:100%;max-height:90vh;overflow:auto;box-shadow:0 16px 60px #15213722}.run-detail header,.create-dialog header{display:flex;justify-content:space-between;gap:16px}.run-detail header h2,.create-dialog h2{margin:0;font-size:18px}.run-detail dl{display:grid;grid-template-columns:84px 1fr;gap:15px;font-size:13px;margin-top:26px}.run-detail dt{color:#89929e}.run-detail dd{margin:0}.notice-card{border:1px solid #e3e8ee;border-radius:10px;background:#fafbfd;padding:20px;margin-bottom:12px}.notice-card strong{display:block;margin-bottom:16px;font-size:15px}.notice-card p{font-size:13px;line-height:1.6;margin:5px 0}.notice-card a{display:block;border-top:1px solid #e3e8ee;margin-top:17px;padding-top:12px;color:#1677ff;font-size:13px}.run-detail h3{font-size:14px;margin:28px 0 12px}.create-dialog header p{font-size:12px;color:#8a929f;margin:6px 0 0}.create-dialog header>button{border:0;background:transparent;color:#666;cursor:pointer}.create-dialog form{display:flex;flex-direction:column;gap:16px;margin-top:24px}.create-dialog form label{display:flex;flex-direction:column;gap:7px;font-size:13px;color:#536176}.create-dialog form input,.create-dialog form select,.create-dialog form textarea{box-sizing:border-box;width:100%;border:1px solid #dce1e7;border-radius:8px;padding:9px 11px;background:#fff;color:#27303b;font:inherit;outline:0}.create-dialog form textarea{resize:vertical}.create-dialog form input:focus,.create-dialog form select:focus,.create-dialog form textarea:focus{border-color:#b7b7b7;box-shadow:0 0 0 3px rgba(17,17,17,.06)}.create-dialog form footer{display:flex;justify-content:flex-end;gap:12px;margin-top:4px}.create-dialog form footer button:first-child{border:1px solid #dce1e7;border-radius: 8px;background:#fff;color:#333;padding:8px 16px}.create-error{margin:0;color:#d65555;font-size:12px}.template-dialog{width:720px}.template-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:24px}.template-card{display:flex;min-height:170px;flex-direction:column;align-items:flex-start;border:1px solid #eee;border-radius:12px;padding:16px;background:#fff;color:#111;text-align:left;cursor:pointer}.template-card:hover{border-color:#ccc;background:#fafafa}.template-card span{padding:2px 5px;border-radius:4px;background:#edf5ff;color:#3370ff;font-size:10px}.template-card strong{margin-top:12px;font-size:14px;font-weight:500}.template-card p{margin:8px 0 12px;color:#999;font-size:12px;line-height:20px}.template-card small{margin-top:auto;color:#666;font-size:12px}
@media(max-width:1439px){.auto-manage__card-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:1023px){.auto-manage__card-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:760px){.auto-manage__body{padding:16px 16px 0}.auto-manage__header{align-items:flex-start;flex-direction:column;gap:12px}.auto-manage__title-group{align-items:flex-start;flex-direction:column;gap:0}.auto-manage__actions{width:100%;margin-left:0}.auto-manage__actions button{flex:1}.auto-manage__filters{align-items:stretch;flex-wrap:wrap}.auto-manage__filter{flex:1;min-width:120px}.auto-manage__search-wrap{width:100%;margin-left:0}.auto-manage__card{padding:14px}.auto-manage__card-title-wrap{align-items:flex-start;flex-direction:column;gap:2px}.task-settings,.run-list{margin:16px;padding:18px}.conversation-task-list{margin:0 16px 16px}.template-grid{grid-template-columns:1fr}.setting-row{align-items:stretch;flex-direction:column;gap:14px}.setting-row label{justify-content:space-between}.setting-row select{flex:1}.run-detail,.create-dialog{padding:20px}.automation-layout{flex-direction:column}.automation-layout__sidebar{width:100%;height:auto;flex:0 0 auto;padding:8px}.automation-layout__sidebar[aria-hidden=true]{display:none}.automation-layout__menu{flex-direction:row;gap:2px;overflow-x:auto}.automation-layout__nav-item{width:auto;flex-shrink:0}.automation-layout__main{margin:0 8px 8px}.automation-page-heading{padding:20px 16px 8px}.automation-templates-page .template-grid{padding:16px}}
</style>
