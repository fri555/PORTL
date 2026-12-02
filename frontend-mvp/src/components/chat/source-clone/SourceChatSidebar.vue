<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { readPrototypeChatValue, writePrototypeChatValue, type PrototypeChatMode } from '@/utils/prototypeChatStore'
import { isSessionRunning } from '@/utils/sessionRuntime'
import { useProjectsStore } from '@/stores/projects'
import { useTaskCenterStore } from '@/stores/taskCenter'
import { EMPTY_CUSTOM_RANGE, isEmptyRange, matchesDateRange, rangeTextOf, type CustomRange } from '@/utils/dateRange'
import { formatSessionTime, serverNow } from '@/utils/sessionTime'
import DateRangeFilter from '@/components/common/DateRangeFilter.vue'
import { getBusinessExpertAvatarUrl } from '@/mock/businessExpertAvatars'
import { dailyAssistant } from '@/mock/agents'
import {
  ArrowUpDown,
  Bot,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  ListChecks,
  ListFilter,
  MessagesSquare,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Pencil,
  Plus,
  Search,
  SquarePen,
  Trash2,
} from 'lucide-vue-next'

const router = useRouter()

export interface SourceChatSession {
  id: string
  title: string
  /** 更新时间：条目展示的时间，也是「按更新时间排序」的排序键。 */
  timestamp: string
  /** 创建时间：缺省时回退到 timestamp（本地新建会话的 timestamp 即创建时间）。 */
  createdAt?: string
  mode: PrototypeChatMode
  avatar?: string
}

const props = withDefaults(defineProps<{
  activeSessionId?: string
  activeProjectId?: string
  collapsed?: boolean
  dailySessions?: SourceChatSession[]
  expertSessions?: SourceChatSession[]
  querySessions?: SourceChatSession[]
  additionalSessions?: SourceChatSession[]
}>(), {
  activeSessionId: '',
  activeProjectId: '',
  collapsed: false,
  additionalSessions: () => [],
})

const emit = defineEmits<{
  'new-chat': []
  'new-project': []
  'open-project': [projectId: string]
  'rename-project': [projectId: string]
  'delete-project': [projectId: string]
  'assign-session': [sessionId: string]
  search: []
  collapse: []
  expand: []
  'open-session': [sessionId: string]
  'open-files': []
  'rename-session': [sessionId: string]
  'share-session': [sessionId: string]
  'delete-session': [sessionId: string]
}>()

const projectsStore = useProjectsStore()
const taskCenter = useTaskCenterStore()
const hasHeaderActions = ref(false)
const activeResource = computed(() => {
  const path = router?.currentRoute?.value?.path ?? ''
  if (path.startsWith('/chat')) return 'chat'
  if (path.startsWith('/files')) return 'files'
  if (path.startsWith('/agent-square')) return 'experts'
  return ''
})

const sessionExpertIds: Record<string, string> = {
  'expert-top-status': 'biz-01',
  'expert-sales-change': 'biz-05',
  'expert-capability': 'biz-02',
  'expert-profit': 'biz-15',
  'expert-time': 'biz-13',
  'expert-stock': 'biz-06',
  'expert-weekly': 'biz-01',
}
function expertAvatarForSession(sessionId: string): string {
  const expertId = sessionExpertIds[sessionId]
  return (expertId ? getBusinessExpertAvatarUrl(expertId) : undefined) ?? dailyAssistant.avatarUrl
}

const capturedDaily: SourceChatSession[] = [
  { id: 'daily-default', title: '天马智擎助手 通用助手 默认智能体 已启用 20', timestamp: '2026-08-27 13:23', createdAt: '2026-08-18 09:12', mode: 'daily' },
  { id: 'daily-auth', title: '获取下我钉钉上相关信息', timestamp: '2026-08-27 10:41', createdAt: '2026-08-27 10:05', mode: 'daily' },
  { id: 'daily-document', title: '看下这个文档和附件 你觉得有什么需要优化的地方', timestamp: '2026-08-26 15:28', createdAt: '2026-08-19 20:41', mode: 'daily' },
  { id: 'daily-message', title: '给赵伟朝发消息', timestamp: '2026-08-25 17:34', createdAt: '2026-08-25 16:50', mode: 'daily' },
  { id: 'daily-calendar', title: '给我跟清晖建一个11：30的日程 但是不要提醒', timestamp: '2026-08-24 11:24', createdAt: '2026-08-24 11:02', mode: 'daily' },
  { id: 'daily-weekly', title: '整理本周工作安排', timestamp: '2026-08-23 10:00', createdAt: '2026-08-21 08:47', mode: 'daily' },
  { id: 'daily-summary', title: '汇总会议待办事项', timestamp: '2026-08-22 09:00', createdAt: '2026-08-22 08:30', mode: 'daily' },
]

const capturedExpert: SourceChatSession[] = [
  { id: 'expert-top-status', title: '分析下耶运动旗舰店的TOP款现状', timestamp: '2026-08-27 13:10', createdAt: '2026-08-20 14:05', mode: 'expert', avatar: expertAvatarForSession('expert-top-status') },
  { id: 'expert-sales-change', title: '本月销售额与上月对比如何，异常波动在哪', timestamp: '2026-08-26 15:43', createdAt: '2026-08-26 15:20', mode: 'expert', avatar: expertAvatarForSession('expert-sales-change') },
  { id: 'expert-capability', title: '你能做什么', timestamp: '2026-08-26 10:58', createdAt: '2026-08-26 10:55', mode: 'expert', avatar: expertAvatarForSession('expert-capability') },
  { id: 'expert-profit', title: '看下这个店铺的利润情况，进行分析，并给出整改建议', timestamp: '2026-08-25 18:22', createdAt: '2026-08-23 09:38', mode: 'expert', avatar: expertAvatarForSession('expert-profit') },
  { id: 'expert-time', title: '当前是什么时间', timestamp: '2026-08-25 14:32', createdAt: '2026-08-25 14:30', mode: 'expert', avatar: expertAvatarForSession('expert-time') },
  { id: 'expert-stock', title: '核对本周库存周转情况', timestamp: '2026-08-24 10:00', createdAt: '2026-08-24 09:41', mode: 'expert', avatar: expertAvatarForSession('expert-stock') },
  { id: 'expert-weekly', title: '整理经营周报', timestamp: '2026-08-23 09:00', createdAt: '2026-08-19 17:26', mode: 'expert', avatar: expertAvatarForSession('expert-weekly') },
]

/** 智能问数是第三种对话模式，与日常办公、业务专家并列，不参与项目容器。 */
const capturedQuery: SourceChatSession[] = [
  { id: 'query-brand-daily', title: '2026-11-11 品牌中心销售日报', timestamp: '2026-11-12 08:25', createdAt: '2026-11-12 08:02', mode: 'query' },
  { id: 'query-gsv-compare', title: '本周各品牌 GSV 与毛利率对比', timestamp: '2026-11-11 16:40', createdAt: '2026-11-09 10:18', mode: 'query' },
  { id: 'query-stock-check', title: '11 月库存周转与退货率排查', timestamp: '2026-11-10 09:15', createdAt: '2026-11-10 09:00', mode: 'query' },
]

const removedIds = ref(new Set<string>())
function combinedSessions(mode: PrototypeChatMode, captured: SourceChatSession[]) {
  const local = props.additionalSessions.filter(item => item.mode === mode)
  const localIds = new Set(local.map(item => item.id))
  return [...local, ...captured.filter(item => !localIds.has(item.id))].filter(item => !removedIds.value.has(item.id))
}
const dailyItems = computed(() => combinedSessions('daily', props.dailySessions ?? capturedDaily))
const expertItems = computed(() => combinedSessions('expert', props.expertSessions ?? capturedExpert))
const queryItems = computed(() => combinedSessions('query', props.querySessions ?? capturedQuery))
const savedPins = readPrototypeChatValue<string[]>('pinned-sessions')
const pinnedOrder = ref<string[]>(Array.isArray(savedPins) ? savedPins.filter(id => typeof id === 'string') : ['expert-top-status', 'daily-auth'])
watch(pinnedOrder, ids => writePrototypeChatValue('pinned-sessions', ids), { deep: true })
const allItems = computed(() => [...dailyItems.value, ...expertItems.value, ...queryItems.value])
const pinnedItems = computed(() => pinnedOrder.value.map(id => allItems.value.find(item => item.id === id)).filter((item): item is SourceChatSession => !!item))
watch(allItems, items => { const present = new Set(items.map(item=>item.id)); pinnedOrder.value = pinnedOrder.value.filter(id=>present.has(id)) }, { immediate: true })
// 侧栏自上而下：置顶（独立分组）→ 项目（组织容器）→ 未分组会话（按模式与时间筛选）。
const pinnedGroupOpen = ref(true)
const expandedProjectId = ref('')
const projectGroupOpen = ref(false)
function toggleProject(id: string) { expandedProjectId.value = expandedProjectId.value === id ? '' : id }
function sessionTitle(id: string): string { return allItems.value.find(item => item.id === id)?.title ?? '历史会话' }
const projectSessionIds = computed(() => new Set(projectsStore.projects.flatMap(project => project.sessionIds)))
const looseItems = computed(() => allItems.value.filter(item => !projectSessionIds.value.has(item.id)))

type ModeFilter = 'all' | PrototypeChatMode
type FilterSubmenu = 'mode' | 'time' | 'sort' | null
/** 排序方式：更新时间（默认，取 timestamp）/ 创建时间（取 createdAt）。 */
type SessionSortMode = 'updatedAt' | 'createdAt'

const modeFilterOptions: ReadonlyArray<{ value: ModeFilter; label: string }> = [
  { value: 'all', label: '全部模式' },
  { value: 'daily', label: '日常办公' },
  { value: 'expert', label: '业务专家' },
  { value: 'query', label: '智能问数' },
]
const sortModeOptions: ReadonlyArray<{ value: SessionSortMode; label: string; hint: string }> = [
  { value: 'updatedAt', label: '更新时间', hint: '默认' },
  { value: 'createdAt', label: '创建时间', hint: '会话首发' },
]
const modeFilter = ref<ModeFilter>('all')
const savedSortMode = readPrototypeChatValue<SessionSortMode>('session-sort-mode')
const sortMode = ref<SessionSortMode>(
  sortModeOptions.some(option => option.value === savedSortMode) ? savedSortMode as SessionSortMode : 'updatedAt',
)
watch(sortMode, value => writePrototypeChatValue('session-sort-mode', value))
const filterMenuOpen = ref(false)
const filterSubmenu = ref<FilterSubmenu>(null)
const filterMenuPosition = ref({ top: 0, left: 0 })
const customRange = ref<CustomRange>({ ...EMPTY_CUSTOM_RANGE })
const modeFilterLabel = computed(() => modeFilterOptions.find(option => option.value === modeFilter.value)?.label ?? '全部模式')
const timeRangeLabel = computed(() => rangeTextOf(customRange.value))
const sortModeLabel = computed(() => sortModeOptions.find(option => option.value === sortMode.value)?.label ?? '更新时间')
const filterActive = computed(() => modeFilter.value !== 'all' || !isEmptyRange(customRange.value))
const filterSummary = computed(() => `${modeFilterLabel.value}、${timeRangeLabel.value}`)
function inTimeRange(timestamp: string): boolean {
  return matchesDateRange(timestamp, customRange.value)
}
// 时间范围筛选始终看更新时间，只切换排序键；否则切到创建时间后旧筛选条件会按另一把尺子过滤，列表意外清空。
function sortKeyOf(session: SourceChatSession): string {
  return sortMode.value === 'createdAt' ? session.createdAt || session.timestamp : session.timestamp
}
// 相对时间跟随当前排序字段，并以服务端时间（含时钟偏移）为基准，前台每分钟刷新一次。
const relativeTimeNow = ref(serverNow())
let relativeTimeTimer = 0
const filteredSessions = computed(() => looseItems.value
  .filter(item => modeFilter.value === 'all' || item.mode === modeFilter.value)
  .filter(item => inTimeRange(item.timestamp))
  .sort((a, b) => {
    const pinDiff = Number(pinnedOrder.value.includes(b.id)) - Number(pinnedOrder.value.includes(a.id))
    if (pinDiff) return pinDiff
    return sortKeyOf(b).localeCompare(sortKeyOf(a)) || b.id.localeCompare(a.id)
  }))
const sessionLimit = ref(8)
const visibleSessions = computed(() => filteredSessions.value.slice(0, sessionLimit.value))
function showMore() { sessionLimit.value += 10 }
function collapseSessions() { sessionLimit.value = 8 }
// 切时间范围与切模式对称：列表条数回到首页，避免头部徽标与实际条数错位。
watch(customRange, () => { sessionLimit.value = 8 })
// 换排序键同样是重排整张列表，分页位置保留没有意义，一并复位。
watch(sortMode, () => { sessionLimit.value = 8 })
const cursors = computed(() => {
  const last = visibleSessions.value.at(-1)
  return { sessions: last ? Date.parse(last.timestamp.replace(' ', 'T') + '+08:00') + '_' + last.id : null }
})
const openMenuId = ref<string | null>(null)
// 同一会话会同时出现在置顶组与未分组会话组，会话菜单状态按分组隔离。
function menuKey(scope: 'pinned' | 'all', sessionId: string): string { return scope + ':' + sessionId }
// 项目卡片菜单用独立状态，避免与会话菜单共用 key 造成互斥与事件冲突。
const openProjectMenuId = ref<string | null>(null)

function closeFilterMenu() {
  filterMenuOpen.value = false
  filterSubmenu.value = null
}

function toggleFilterMenu(event: MouseEvent) {
  event.stopPropagation()
  openMenuId.value = null
  if (filterMenuOpen.value) {
    closeFilterMenu()
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  filterMenuPosition.value = {
    top: rect.bottom + 6,
    left: Math.max(8, rect.right - 260),
  }
  filterMenuOpen.value = true
  filterSubmenu.value = null
}

function toggleFilterSubmenu(event: MouseEvent, submenu: Exclude<FilterSubmenu, null>) {
  event.stopPropagation()
  filterSubmenu.value = filterSubmenu.value === submenu ? null : submenu
}

function selectModeFilter(event: MouseEvent, value: ModeFilter) {
  event.stopPropagation()
  modeFilter.value = value
  sessionLimit.value = 8
  closeFilterMenu()
}

function selectSortMode(event: MouseEvent, value: SessionSortMode) {
  event.stopPropagation()
  sortMode.value = value
  sessionLimit.value = 8
  closeFilterMenu()
}

function toggleMenu(event: MouseEvent, key: string) {
  event.stopPropagation()
  closeFilterMenu()
  openProjectMenuId.value = null
  openMenuId.value = openMenuId.value === key ? null : key
}

function toggleProjectMenu(event: MouseEvent, projectId: string) {
  event.stopPropagation()
  closeFilterMenu()
  openMenuId.value = null
  openProjectMenuId.value = openProjectMenuId.value === projectId ? null : projectId
}

function runProjectMenuAction(event: MouseEvent, action: 'rename-project' | 'delete-project', projectId: string) {
  event.stopPropagation()
  if (action === 'rename-project') emit('rename-project', projectId)
  else emit('delete-project', projectId)
  openProjectMenuId.value = null
}

function runMenuAction(event: MouseEvent, action: 'rename-session' | 'delete-session' | 'assign-session', sessionId: string) {
  event.stopPropagation()
  if (action === 'rename-session') emit('rename-session', sessionId)
  else if (action === 'assign-session') emit('assign-session', sessionId)
  else emit('delete-session', sessionId)
  openMenuId.value = null
}

function togglePin(event: MouseEvent, sessionId: string) {
  event.stopPropagation()
  pinnedOrder.value = pinnedOrder.value.includes(sessionId)
    ? pinnedOrder.value.filter(id => id !== sessionId)
    : [sessionId, ...pinnedOrder.value]
  openMenuId.value = null
}

function closeMenu() {
  openMenuId.value = null
  openProjectMenuId.value = null
  closeFilterMenu()
}
function removeSession(id:string) { removedIds.value.add(id); pinnedOrder.value=pinnedOrder.value.filter(item=>item!==id) }
defineExpose({ removeSession, cursors })

onMounted(() => {
  hasHeaderActions.value = Boolean(document.getElementById('app-sidebar-actions'))
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: true }))
  document.addEventListener('click', closeMenu)
  // 浮层坐标只在打开时算一次，窗口尺寸一变就和 sticky 触发按钮脱开，直接收起最稳妥。
  window.addEventListener('resize', closeFilterMenu)
  // 前台定时轮询：每 60 秒重算一次相对时间（规则区间 30 秒～1 分钟）。
  relativeTimeTimer = window.setInterval(() => { relativeTimeNow.value = serverNow() }, 60_000)
})
onBeforeUnmount(() => {
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: false }))
  document.removeEventListener('click', closeMenu)
  window.removeEventListener('resize', closeFilterMenu)
  window.clearInterval(relativeTimeTimer)
})
</script>

<template>
  <aside class="source-chat-sidebar" data-testid="source-chat-sidebar" aria-label="会话侧边栏">
    <Teleport to="#app-sidebar-actions" :disabled="!hasHeaderActions" defer>
      <div class="source-chat-sidebar__tools" :data-sidebar-collapsed="props.collapsed">
        <button class="source-chat-sidebar__icon-button" type="button" aria-label="搜索会话" title="搜索会话" @click="emit('search')">
          <Search :size="17" :stroke-width="1.8" />
        </button>
        <button class="source-chat-sidebar__icon-button" type="button" aria-label="新对话" title="新对话" @click="emit('new-chat')">
          <SquarePen :size="17" :stroke-width="1.8" />
        </button>
        <button class="source-chat-sidebar__icon-button" type="button" :aria-label="props.collapsed ? '展开侧边栏' : '折叠侧边栏'" :title="props.collapsed ? '展开侧边栏' : '折叠侧边栏'" @click="props.collapsed ? emit('expand') : emit('collapse')">
          <PanelLeftOpen v-if="props.collapsed" :size="17" :stroke-width="1.8" />
          <PanelLeftClose v-else :size="17" :stroke-width="1.8" />
        </button>
      </div>
    </Teleport>

    <nav class="source-chat-sidebar__primary-nav" data-testid="sidebar-primary-nav" aria-label="会话资源">
      <button type="button" class="source-chat-sidebar__nav-row" :class="{ 'source-chat-sidebar__nav-row--active': activeResource === 'chat' }" :aria-current="activeResource === 'chat' ? 'page' : undefined" @click="emit('new-chat')">
        <SquarePen :size="16" :stroke-width="1.8" /><span>对话</span>
      </button>
      <button type="button" class="source-chat-sidebar__nav-row" @click="taskCenter.open = true">
        <ListChecks :size="16" :stroke-width="1.8" /><span>任务</span>
      </button>
      <button type="button" class="source-chat-sidebar__nav-row" :class="{ 'source-chat-sidebar__nav-row--active': activeResource === 'files' }" :aria-current="activeResource === 'files' ? 'page' : undefined" @click="emit('open-files')">
        <FolderPlus :size="16" :stroke-width="1.8" /><span>任务文件</span>
      </button>
      <button type="button" class="source-chat-sidebar__nav-row" :class="{ 'source-chat-sidebar__nav-row--active': activeResource === 'experts' }" :aria-current="activeResource === 'experts' ? 'page' : undefined" @click="router?.push('/agent-square')">
        <Bot :size="16" :stroke-width="1.8" /><span>专家广场</span>
      </button>
    </nav>

    <div class="source-chat-sidebar__scroll">
      <section v-if="pinnedItems.length" :style="{ order: 1 }" class="source-chat-sidebar__section pinned-group" data-testid="pinned-group">
        <div class="source-chat-sidebar__heading" id="pinned-session-heading">
          <button class="group-toggle" :aria-label="pinnedGroupOpen ? '收起置顶' : '展开置顶'" :aria-expanded="pinnedGroupOpen" @click="pinnedGroupOpen = !pinnedGroupOpen">
            <span>置顶</span><span class="pinned-count">{{ pinnedItems.length }}</span>
            <ChevronDown :size="12" :class="{ closed: !pinnedGroupOpen }" />
          </button>
        </div>
        <div v-if="pinnedGroupOpen" class="source-chat-sidebar__list">
          <article
            v-for="session in pinnedItems"
            :key="session.id"
            :style="{ height: '52px' }"
            class="source-chat-sidebar__session"
            :class="{ 'source-chat-sidebar__session--active': session.id === activeSessionId }"
            :data-testid="'pinned-session-' + session.id"
          >
            <button class="source-chat-sidebar__session-main" type="button" :title="session.title" @click="emit('open-session', session.id)">
              <span class="source-chat-sidebar__session-copy">
                <strong class="source-chat-sidebar__session-title">
                  {{ session.title }}
                  <span v-if="isSessionRunning(session.id)" class="sr-only" :data-testid="'session-running-' + session.id">执行中</span>
                </strong>
                <time :datetime="sortKeyOf(session)" :title="sortKeyOf(session)">{{ formatSessionTime(sortKeyOf(session), relativeTimeNow) }}</time>
              </span>
            </button>
            <button class="source-chat-sidebar__more" type="button" aria-label="更多操作" @click="toggleMenu($event, menuKey('pinned', session.id))">
              <MoreHorizontal :size="17" />
            </button>
            <div v-if="openMenuId === menuKey('pinned', session.id)" class="source-chat-sidebar__menu" role="menu" @click.stop>
              <button role="menuitem" @click="togglePin($event, session.id)"><PinOff :size="14" />取消置顶</button>
              <button role="menuitem" @click="runMenuAction($event, 'assign-session', session.id)"><FolderPlus :size="14" />移入项目</button>
              <button role="menuitem" @click="runMenuAction($event, 'rename-session', session.id)"><Pencil :size="14" />重命名</button>
              <button class="source-chat-sidebar__delete" role="menuitem" @click="runMenuAction($event, 'delete-session', session.id)"><Trash2 :size="14" />删除</button>
            </div>
          </article>
        </div>
      </section>

      <section :style="{ order: 3 }" class="source-chat-sidebar__section" data-testid="project-group">
        <div class="source-chat-sidebar__heading" id="project-session-heading">
          <button class="group-toggle" :aria-label="projectGroupOpen ? '收起项目' : '展开项目'" :aria-expanded="projectGroupOpen" @click="projectGroupOpen = !projectGroupOpen">
            <span>项目</span><span class="pinned-count">{{ projectsStore.projectList.length }}</span>
            <ChevronDown :size="12" :class="{ closed: !projectGroupOpen }" />
          </button>
          <button class="group-add" type="button" title="新建项目" aria-label="新建项目" data-testid="new-project-entry" @click="emit('new-project')">
            <Plus :size="15" :stroke-width="1.9" />
          </button>
        </div>
        <div v-if="projectGroupOpen" class="source-chat-sidebar__list">
          <article
            v-for="project in projectsStore.projectList"
            :key="project.id"
            class="project-card"
            :class="{ 'project-card--active': project.id === activeProjectId }"
            :data-testid="'project-' + project.id"
          >
            <div class="project-card__row">
              <button class="project-card__main" type="button" :title="project.name" @click="emit('open-project', project.id)">
                <FolderPlus :size="15" />
                <span class="project-card__copy">
                  <strong>{{ project.name }}</strong>
                  <small>{{ project.sessionIds.length }} 个对话 · {{ projectsStore.projectSharedFiles(project.id).length }} 个资源</small>
                </span>
                <ChevronDown :size="12" :class="{ closed: expandedProjectId !== project.id }" @click.stop="toggleProject(project.id)" />
              </button>
              <button
                class="project-card__more"
                type="button"
                aria-label="项目更多操作"
                title="项目更多操作"
                :data-testid="'project-menu-trigger-' + project.id"
                :aria-expanded="openProjectMenuId === project.id"
                @click="toggleProjectMenu($event, project.id)"
              >
                <MoreHorizontal :size="16" />
              </button>
            </div>
            <div v-if="openProjectMenuId === project.id" class="project-card__menu" role="menu" :data-testid="'project-menu-' + project.id" @click.stop>
              <button role="menuitem" data-testid="project-rename-entry" @click="runProjectMenuAction($event, 'rename-project', project.id)"><Pencil :size="14" />重命名</button>
              <button class="project-card__delete" role="menuitem" data-testid="project-delete-entry" @click="runProjectMenuAction($event, 'delete-project', project.id)"><Trash2 :size="14" />删除</button>
            </div>
            <div v-if="expandedProjectId === project.id" class="project-card__sessions">
              <button v-for="sid in project.sessionIds" :key="sid" type="button" :title="sessionTitle(sid)" @click="emit('open-session', sid)">
                {{ sessionTitle(sid) }}
              </button>
              <p v-if="!project.sessionIds.length">还没有对话，进入项目后可新建</p>
            </div>
          </article>
          <p v-if="!projectsStore.projectList.length" class="sidebar-empty">还没有项目，点分组右侧的 + 新建</p>
        </div>
      </section>

      <section :style="{ order: 2 }" class="source-chat-sidebar__section" data-testid="all-sessions-group" aria-labelledby="daily-session-heading">
        <div class="source-chat-sidebar__heading" id="all-session-heading">
          <!-- 兼容旧版「日常办公」分组的锚点 id，模式分组已合并为未分组会话 -->
          <span id="daily-session-heading" class="group-heading-label">最近会话 <em>{{ filteredSessions.length }}</em></span>
          <button
            class="session-filter-trigger"
            :class="{ 'is-active': filterActive }"
            type="button"
            aria-label="筛选会话"
            :aria-pressed="filterActive"
            :aria-expanded="filterMenuOpen"
            :title="`筛选会话：${filterSummary}`"
            @click="toggleFilterMenu"
          >
            <ListFilter :size="15" :stroke-width="1.8" />
          </button>
        </div>
        <Teleport to="body">
          <div
            v-if="filterMenuOpen"
            class="session-filter-popover"
            :style="{ top: filterMenuPosition.top + 'px', left: filterMenuPosition.left + 'px' }"
            role="group"
            aria-label="会话筛选"
            @click.stop
          >
            <button type="button" aria-label="选择会话模式" :aria-expanded="filterSubmenu === 'mode'" @click="toggleFilterSubmenu($event, 'mode')">
              <MessagesSquare :size="15" />
              <span><strong>会话模式</strong><small>{{ modeFilterLabel }}</small></span>
              <ChevronRight :size="14" />
            </button>
            <button type="button" aria-label="选择时间范围" :aria-expanded="filterSubmenu === 'time'" @click="toggleFilterSubmenu($event, 'time')">
              <CalendarRange :size="15" />
              <span><strong>时间范围</strong><small>{{ timeRangeLabel }}</small></span>
              <ChevronRight :size="14" />
            </button>
            <span class="session-filter-sep" role="presentation"></span>
            <button
              type="button"
              class="session-filter-sort"
              :class="{ 'is-custom': sortMode !== 'updatedAt' }"
              aria-label="选择排序方式"
              :aria-expanded="filterSubmenu === 'sort'"
              data-testid="filter-sort-trigger"
              @click="toggleFilterSubmenu($event, 'sort')"
            >
              <ArrowUpDown :size="15" />
              <span><strong>排序方式</strong><small>{{ sortModeLabel }}·最新在前</small></span>
              <ChevronRight :size="14" />
            </button>

            <div
              v-if="filterSubmenu === 'mode'"
              class="session-filter-submenu session-filter-submenu--mode"
              role="menu"
              aria-label="选择会话模式"
            >
              <button
                v-for="option in modeFilterOptions"
                :key="option.value"
                type="button"
                role="menuitemradio"
                :aria-checked="modeFilter === option.value"
                @click="selectModeFilter($event, option.value)"
              >
                <span class="session-filter-check"><Check v-if="modeFilter === option.value" :size="13" /></span>
                <span>{{ option.label }}</span>
              </button>
            </div>

            <div
              v-if="filterSubmenu === 'time'"
              class="session-filter-submenu session-filter-submenu--time"
              role="group"
              aria-label="选择时间范围"
              @click.stop
            >
              <DateRangeFilter v-model="customRange" variant="compact" label="时间" />
            </div>

            <div
              v-if="filterSubmenu === 'sort'"
              class="session-filter-submenu session-filter-submenu--sort"
              role="menu"
              aria-label="选择排序方式"
              data-testid="filter-sort-menu"
            >
              <button
                v-for="option in sortModeOptions"
                :key="option.value"
                type="button"
                role="menuitemradio"
                :aria-checked="sortMode === option.value"
                :data-testid="'filter-sort-option-' + option.value"
                @click="selectSortMode($event, option.value)"
              >
                <span class="session-filter-check"><Check v-if="sortMode === option.value" :size="13" /></span>
                <span>{{ option.label }}</span>
                <em>{{ option.hint }}</em>
              </button>
            </div>
          </div>
        </Teleport>
        <div class="source-chat-sidebar__list">
          <article
            v-for="session in visibleSessions"
            :key="session.id"
            :style="{ height: '52px' }"
            class="source-chat-sidebar__session"
            :class="{ 'source-chat-sidebar__session--active': session.id === activeSessionId }"
            :data-testid="'session-' + session.id"
          >
            <button class="source-chat-sidebar__session-main" type="button" :title="session.title" @click="emit('open-session', session.id)">
              <span class="source-chat-sidebar__session-copy">
                <strong class="source-chat-sidebar__session-title">
                  {{ session.title }}
                  <span v-if="isSessionRunning(session.id)" class="sr-only" :data-testid="'session-running-' + session.id">执行中</span>
                </strong>
                <time :datetime="sortKeyOf(session)" :title="sortKeyOf(session)">{{ formatSessionTime(sortKeyOf(session), relativeTimeNow) }}</time>
              </span>
            </button>
            <button class="source-chat-sidebar__more" type="button" aria-label="更多操作" @click="toggleMenu($event, menuKey('all', session.id))">
              <MoreHorizontal :size="17" />
            </button>
            <div v-if="openMenuId === menuKey('all', session.id)" class="source-chat-sidebar__menu" role="menu" @click.stop>
              <button role="menuitem" @click="togglePin($event, session.id)">
                <component :is="pinnedOrder.includes(session.id) ? PinOff : Pin" :size="14" />{{ pinnedOrder.includes(session.id) ? '取消置顶' : '置顶' }}
              </button>
              <button role="menuitem" @click="runMenuAction($event, 'assign-session', session.id)"><FolderPlus :size="14" />移入项目</button>
              <button role="menuitem" @click="runMenuAction($event, 'rename-session', session.id)"><Pencil :size="14" />重命名</button>
              <button class="source-chat-sidebar__delete" role="menuitem" @click="runMenuAction($event, 'delete-session', session.id)"><Trash2 :size="14" />删除</button>
            </div>
          </article>
          <p v-if="!visibleSessions.length" class="sidebar-empty">没有符合条件的会话，调整模式或时间范围再看看</p>
        </div>
        <div class="group-pagination">
          <button v-if="visibleSessions.length < filteredSessions.length" @click="showMore">查看更多（{{ filteredSessions.length - visibleSessions.length }}）</button>
          <button v-else-if="sessionLimit > 8" @click="collapseSessions">收起</button>
        </div>
      </section>
    </div>
  </aside>
</template>

<style scoped>
.source-chat-sidebar {
  box-sizing: border-box;
  display: flex;
  width: 270px;
  height: 100%;
  min-height: 0;
  flex: 0 0 270px;
  flex-direction: column;
  overflow: hidden;
  background: #f9fafb;
  color: #111;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  transition: width 0.28s cubic-bezier(0.4, 0, 0.2, 1), flex-basis 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}

.source-chat-sidebar button {
  font: inherit;
}

.source-chat-sidebar__tools {
  display: flex;
  height: 32px;
  flex: 0 0 32px;
  align-items: center;
  gap: 2px;
  margin: 12px 12px 0;
}

:global(.app-header__sidebar-actions .source-chat-sidebar__tools) {
  margin: 0;
}

.source-chat-sidebar__icon-button {
  display: flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 8px;
  border: 0;
  border-radius: 8px;
  color: #111;
  background: transparent;
  cursor: pointer;
}

.source-chat-sidebar__icon-button:hover {
  background: #edeef1;
}

.source-chat-sidebar__icon-button:focus-visible,
.source-chat-sidebar__nav-row:focus-visible {
  outline: 2px solid #2469c8;
  outline-offset: 2px;
}

.source-chat-sidebar__primary-nav {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 4px 12px 0;
  padding: 0;
}

.source-chat-sidebar__nav-row {
  display: flex;
  width: 100%;
  height: 36px;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  color: #111;
  background: transparent;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  text-align: left;
  cursor: pointer;
}

.source-chat-sidebar__nav-row:hover,
.source-chat-sidebar__nav-row--active {
  background: #edeef1;
}

.source-chat-sidebar__nav-row--active {
  font-weight: 500;
}

.source-chat-sidebar__scroll {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  padding: 14px 0 24px;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
}

.source-chat-sidebar__scroll::-webkit-scrollbar {
  display: none;
}

.source-chat-sidebar__section + .source-chat-sidebar__section {
  margin-top: 8px;
}

.source-chat-sidebar__heading {
  display: flex;
  width: 246px;
  height: 36px;
  align-items: center;
  justify-content: space-between;
  margin: 0 12px;
  padding: 0 12px;
  border-radius: 12px;
  color: #888;
  font-size: 12px;
  line-height: 20px;
}

.source-chat-sidebar__heading span:last-child {
  color: #999;
  font-size: 10px;
}

.group-add {
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  border: 0;
  border-radius: 7px;
  color: #8a9099;
  background: transparent;
  cursor: pointer;
}

.group-add:hover {
  color: #1f2329;
  background: #eef0f3;
}

.source-chat-sidebar__list {
  padding: 0 12px;
}

.source-chat-sidebar__session {
  position: relative;
  width: 246px;
  height: 52px;
  margin: 0 0 2px;
  border-radius: 8px;
  transition: background-color 0.15s ease;
}

.source-chat-sidebar__session:hover,
.source-chat-sidebar__session--active {
  background: #f7f7f9;
}

.source-chat-sidebar__session-main {
  display: flex;
  width: 100%;
  height: 52px;
  align-items: center;
  padding: 0 10px;
  border: 0;
  color: #111;
  background: transparent;
  cursor: pointer;
  text-align: left;
}

.source-chat-sidebar__session-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.source-chat-sidebar__session-copy strong {
  display: block;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  color: #111;
  font-size: 14px;
  font-weight: 400;
  line-height: 22px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.source-chat-sidebar__session-copy time {
  display: inline-flex;
  max-width: 96px;
  flex: 0 0 auto;
  align-items: center;
  overflow: hidden;
  color: #999;
  font-size: 12px;
  font-weight: 400;
  line-height: 20px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.source-chat-sidebar__more {
  position: absolute;
  z-index: 2;
  top: 16px;
  right: 6px;
  display: flex;
  width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: #666;
  background: #f7f7f9;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

.source-chat-sidebar__session:hover .source-chat-sidebar__more,
.source-chat-sidebar__session:focus-within .source-chat-sidebar__more,
.source-chat-sidebar__more:focus-visible,
.source-chat-sidebar__session:has(.source-chat-sidebar__menu) .source-chat-sidebar__more {
  opacity: 1;
}

.source-chat-sidebar__more:hover {
  background: #edeef1;
}

.source-chat-sidebar__menu {
  position: absolute;
  z-index: 50;
  top: 48px;
  right: 8px;
  width: 136px;
  padding: 5px;
  border: 1px solid #ededed;
  border-radius: 9px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.source-chat-sidebar__menu button {
  display: flex;
  width: 100%;
  height: 32px;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 0;
  border-radius: 6px;
  color: #333;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
}

.source-chat-sidebar__menu button:hover {
  background: #f7f7f7;
}

.source-chat-sidebar__menu .source-chat-sidebar__delete {
  color: #dc2626;
}

@media (max-width: 640px) {
  .source-chat-sidebar {
    width: min(270px, calc(100vw - 44px));
    flex-basis: min(270px, calc(100vw - 44px));
    background: #f9fafb;
    box-shadow: 4px 0 22px rgba(0, 0, 0, 0.12);
  }
}
.pinned-count{font-size:10px;color:#a0a5ad}.pinned-group{order:1;margin-bottom:12px}.source-chat-sidebar__section[data-testid="all-sessions-group"]{order:2}.source-chat-sidebar__section[data-testid="project-group"]{order:3}
.source-chat-sidebar__heading{position:sticky;top:0;z-index:3;background:#f9fafb;min-height:36px}.source-chat-sidebar__section{position:relative}.group-toggle{display:flex;align-items:center;gap:5px;width:100%;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:4px 0}.group-toggle svg.closed{transform:rotate(-90deg)}.group-pagination{display:flex;gap:14px;padding:7px 22px}.group-pagination button{border:0;background:transparent;color:#87909f;font-size:11px;cursor:pointer}
/* 项目模式：项目容器 + 其余会话按模式/时间筛选 */
.project-card { position: relative; margin: 0 0 4px; border: 1px solid #eaeaea; border-radius: 12px; background: transparent; }
.project-card--active { border-color: #c9d8f0; background: #f1f7ff; }
.project-card__row { display: flex; align-items: center; }
.project-card__main { display: flex; min-width: 0; flex: 1; align-items: center; gap: 9px; padding: 10px; border: 0; border-radius: 12px; color: #111; background: transparent; cursor: pointer; text-align: left; }
.project-card__main:hover { background: #f7f7f9; }
.project-card__more { display: grid; width: 22px; height: 22px; flex: 0 0 22px; margin-right: 8px; place-items: center; border: 0; border-radius: 6px; color: #8a9099; background: transparent; opacity: 0; cursor: pointer; transition: opacity 0.15s ease, background-color 0.15s ease; }
.project-card:hover .project-card__more,
.project-card:focus-within .project-card__more,
.project-card__more:focus-visible,
.project-card:has(.project-card__menu) .project-card__more { opacity: 1; }
.project-card__more:hover { color: #333; background: #e9ebef; }
.project-card__menu { position: absolute; z-index: 50; top: 34px; right: 8px; width: 118px; padding: 5px; border: 1px solid #ededed; border-radius: 9px; background: #fff; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12); }
.project-card__menu button { display: flex; width: 100%; height: 30px; align-items: center; gap: 8px; padding: 0 9px; border: 0; border-radius: 6px; color: #333; background: #fff; font-size: 12px; cursor: pointer; }
.project-card__menu button:hover { background: #f7f7f7; }
.project-card__menu .project-card__delete { color: #dc2626; }
.project-card__main > svg:first-child { flex: 0 0 15px; color: #6c7a8c; }
.project-card__main > svg:last-child { flex: 0 0 12px; color: #9aa0a8; }
.project-card__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3px; }
.project-card__copy strong { overflow: hidden; font-size: 13px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.project-card__copy small { color: #9aa0a8; font-size: 10px; }
.project-card__sessions { display: grid; gap: 2px; padding: 0 8px 9px 34px; }
.project-card__sessions button { overflow: hidden; padding: 5px 7px; border: 0; border-radius: 6px; color: #5b6169; background: #f7f8fa; font-size: 11px; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.project-card__sessions button:hover { background: #eef1f6; color: #222; }
.project-card__sessions p, .sidebar-empty { margin: 6px 0; color: #a0a5ad; font-size: 11px; line-height: 18px; }
.sidebar-empty { padding: 24px 12px; text-align: center; color: #999; font-size: 12px; line-height: 20px; }
.group-heading-label { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #888; }
.group-heading-label em { color: #9aa0a8; font-size: 10px; font-style: normal; }
.session-filter-trigger { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border: 0; border-radius: 7px; color: #8a9099; background: transparent; cursor: pointer; }
.session-filter-trigger:hover, .session-filter-trigger[aria-expanded="true"] { color: #1f2329; background: #eef0f3; }
.session-filter-trigger.is-active { color: #1677ff; background: #eaf3ff; }
.session-filter-popover { position: fixed; z-index: 1200; min-width: 178px; padding: 6px; border: 1px solid #e6e8eb; border-radius: 8px; background: #fff; box-shadow: 0 10px 28px rgba(31, 35, 41, 0.14); }
.session-filter-popover > button { display: grid; width: 100%; min-height: 42px; grid-template-columns: 18px minmax(0, 1fr) 14px; align-items: center; gap: 8px; padding: 6px 8px; border: 0; border-radius: 6px; color: #31363f; background: transparent; text-align: left; cursor: pointer; }
.session-filter-popover > button:hover, .session-filter-popover > button[aria-expanded="true"] { background: #f3f4f6; }
.session-filter-popover > button > svg:first-child { color: #6b7280; }
.session-filter-popover > button > span { display: flex; min-width: 0; flex-direction: column; gap: 1px; }
.session-filter-popover > button strong { font-size: 12px; font-weight: 500; line-height: 17px; }
.session-filter-popover > button small { overflow: hidden; color: #9298a1; font-size: 10px; line-height: 14px; text-overflow: ellipsis; white-space: nowrap; }
.session-filter-popover > button > svg:last-child { color: #a1a6ad; }
.session-filter-submenu { position: absolute; left: calc(100% + 6px); width: 152px; padding: 6px; border: 1px solid #e6e8eb; border-radius: 8px; background: #fff; box-shadow: 0 10px 28px rgba(31, 35, 41, 0.14); }
.session-filter-submenu--mode { top: 0; }
.session-filter-submenu--time { top: 44px; width: auto; }
/* 偏移量跟浮层里的行高（padding 6 + min-height 42）对齐：分隔线又把排序行单独往下推了 5px。 */
.session-filter-submenu--sort { top: 91px; width: 168px; }
.session-filter-sep { display: block; height: 1px; margin: 2px 6px; background: #eef0f3; }
.session-filter-sort.is-custom { box-shadow: inset 2px 0 0 #111; }
.session-filter-sort.is-custom > svg { color: #111; }
.session-filter-sort.is-custom > span small { color: #5b6169; }
.session-filter-submenu > button { display: flex; width: 100%; height: 32px; align-items: center; gap: 7px; padding: 0 8px; border: 0; border-radius: 6px; color: #31363f; background: transparent; font-size: 12px; text-align: left; cursor: pointer; }
.session-filter-submenu > button:hover { background: #f3f4f6; }
.session-filter-submenu > button[aria-checked="true"] { color: #1677ff; background: #f2f7ff; }
/* 排序是中性偏好不是筛选条件，选中态用 #111 + #f7f7f9，避免和蓝色激活混淆。 */
.session-filter-submenu--sort > button[aria-checked="true"] { color: #111; background: #f7f7f9; }
.session-filter-submenu > button em { margin-left: auto; color: #a1a6ad; font-size: 10px; font-style: normal; }
.session-filter-check { display: grid; width: 14px; flex: 0 0 14px; place-items: center; }
</style>
