<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { readPrototypeChatValue, writePrototypeChatValue, type PrototypeChatMode } from '@/utils/prototypeChatStore'
import { isSessionRunning } from '@/utils/sessionRuntime'
import { useProjectsStore } from '@/stores/projects'
import { EMPTY_CUSTOM_RANGE, isEmptyRange, matchesDateRange, rangeTextOf, type CustomRange } from '@/utils/dateRange'
import { formatSessionTime, serverNow } from '@/utils/sessionTime'
import DateRangeFilter from '@/components/common/DateRangeFilter.vue'
import SessionRowMenu from '@/components/chat/source-clone/SessionRowMenu.vue'
import { getBusinessExpertAvatarUrl } from '@/mock/businessExpertAvatars'
import { dailyAssistant } from '@/mock/agents'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Folder,
  FolderPlus,
  ListFilter,
  MessageSquarePlus,
  MessagesSquare,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  SquarePen,
  Trash2,
  Users,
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
  /** pendingSessionId 非空表示「移动」子菜单里新建项目，创建后要把该任务一并移入。 */
  'new-project': [pendingSessionId: string]
  'new-session-in-project': [projectId: string]
  'rename-project': [projectId: string]
  'delete-project': [projectId: string]
  search: []
  collapse: []
  expand: []
  'open-session': [sessionId: string]
  'open-files': []
  'rename-session': [sessionId: string]
  'delete-session': [sessionId: string]
}>()

const projectsStore = useProjectsStore()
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

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
/**
 * 演示数据按「距今多久」生成：写死日期会让所有条目随时间推移统一退化成 MM-DD，
 * 相对时间档位（刚刚/分钟前/小时前/昨天/前天/天前/跨年）就永远演示不出来。
 */
function seedTimestamp(offsetMs: number): string {
  const d = new Date(serverNow().getTime() - offsetMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const capturedDaily: SourceChatSession[] = [
  { id: 'daily-default', title: '天马智擎助手 通用助手 默认智能体 已启用 20', timestamp: seedTimestamp(400 * DAY_MS), createdAt: seedTimestamp(410 * DAY_MS), mode: 'daily' },
  { id: 'daily-auth', title: '获取下我钉钉上相关信息', timestamp: seedTimestamp(35 * DAY_MS), createdAt: seedTimestamp(36 * DAY_MS), mode: 'daily' },
  { id: 'daily-document', title: '看下这个文档和附件 你觉得有什么需要优化的地方', timestamp: seedTimestamp(8 * DAY_MS), createdAt: seedTimestamp(9 * DAY_MS), mode: 'daily' },
  { id: 'daily-message', title: '给赵伟朝发消息', timestamp: seedTimestamp(5 * DAY_MS), createdAt: seedTimestamp(5 * DAY_MS + 2 * HOUR_MS), mode: 'daily' },
  { id: 'daily-calendar', title: '给我跟清晖建一个11：30的日程 但是不要提醒', timestamp: seedTimestamp(DAY_MS), createdAt: seedTimestamp(DAY_MS + 3 * HOUR_MS), mode: 'daily' },
  { id: 'daily-weekly', title: '整理本周工作安排', timestamp: seedTimestamp(26 * DAY_MS), createdAt: seedTimestamp(27 * DAY_MS), mode: 'daily' },
  { id: 'daily-summary', title: '汇总会议待办事项', timestamp: seedTimestamp(40_000), createdAt: seedTimestamp(DAY_MS + 40_000), mode: 'daily' },
]

const capturedExpert: SourceChatSession[] = [
  { id: 'expert-top-status', title: '分析下耶运动旗舰店的TOP款现状', timestamp: seedTimestamp(45 * MINUTE_MS), createdAt: seedTimestamp(2 * DAY_MS), mode: 'expert', avatar: expertAvatarForSession('expert-top-status') },
  { id: 'expert-sales-change', title: '本月销售额与上月对比如何，异常波动在哪', timestamp: seedTimestamp(3 * DAY_MS), createdAt: seedTimestamp(4 * DAY_MS), mode: 'expert', avatar: expertAvatarForSession('expert-sales-change') },
  { id: 'expert-capability', title: '你能做什么', timestamp: seedTimestamp(9 * DAY_MS), createdAt: seedTimestamp(9 * DAY_MS + 5 * HOUR_MS), mode: 'expert', avatar: expertAvatarForSession('expert-capability') },
  { id: 'expert-profit', title: '看下这个店铺的利润情况，进行分析，并给出整改建议', timestamp: seedTimestamp(6 * DAY_MS), createdAt: seedTimestamp(7 * DAY_MS), mode: 'expert', avatar: expertAvatarForSession('expert-profit') },
  { id: 'expert-time', title: '当前是什么时间', timestamp: seedTimestamp(20 * DAY_MS), createdAt: seedTimestamp(21 * DAY_MS), mode: 'expert', avatar: expertAvatarForSession('expert-time') },
  { id: 'expert-stock', title: '核对本周库存周转情况', timestamp: seedTimestamp(2 * DAY_MS), createdAt: seedTimestamp(2 * DAY_MS + 6 * HOUR_MS), mode: 'expert', avatar: expertAvatarForSession('expert-stock') },
  { id: 'expert-weekly', title: '整理经营周报', timestamp: seedTimestamp(12 * DAY_MS), createdAt: seedTimestamp(13 * DAY_MS), mode: 'expert', avatar: expertAvatarForSession('expert-weekly') },
]

/** 智能问数是第三种对话模式，与日常办公、业务专家并列，不参与项目容器。 */
const capturedQuery: SourceChatSession[] = [
  { id: 'query-brand-daily', title: '品牌中心销售日报', timestamp: seedTimestamp(2 * HOUR_MS), createdAt: seedTimestamp(DAY_MS + 2 * HOUR_MS), mode: 'query' },
  { id: 'query-gsv-compare', title: '本周各品牌 GSV 与毛利率对比', timestamp: seedTimestamp(4 * DAY_MS), createdAt: seedTimestamp(5 * DAY_MS), mode: 'query' },
  { id: 'query-stock-check', title: '库存周转与退货率排查', timestamp: seedTimestamp(18 * DAY_MS), createdAt: seedTimestamp(19 * DAY_MS), mode: 'query' },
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
// 侧栏自上而下：置顶 → 项目 → 最近（项目是组织容器，夹在置顶与最近之间）。
const pinnedGroupOpen = ref(true)
const recentGroupOpen = ref(true)
// 与线上一致：项目默认收起，置顶与最近默认展开。
const projectGroupOpen = ref(false)

// M3：多个项目可同时展开，展开态互不影响（不使用单一 expandedProjectId）。
const expandedProjectIds = ref(new Set<string>())
function toggleProject(id: string) {
  const next = new Set(expandedProjectIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedProjectIds.value = next
}
function isProjectExpanded(id: string): boolean { return expandedProjectIds.value.has(id) }
/** 新建项目后直接展开，用户能立刻看到结果并把任务移进去。 */
function expandProject(id: string) {
  projectGroupOpen.value = true
  const next = new Set(expandedProjectIds.value)
  next.add(id)
  expandedProjectIds.value = next
}
const allProjectsExpanded = computed(() => projectsStore.projectList.length > 0
  && projectsStore.projectList.every(project => expandedProjectIds.value.has(project.id)))
function toggleAllProjects() {
  expandedProjectIds.value = allProjectsExpanded.value
    ? new Set<string>()
    : new Set(projectsStore.projectList.map(project => project.id))
}
// 只从 URL 进入某个项目主页时把对应项目展开，保证左右两侧讲的是同一个项目。
watch(() => props.activeProjectId, id => { if (id) expandProject(id) }, { immediate: true })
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
  { value: 'createdAt', label: '创建时间', hint: '任务首发' },
]
const modeFilter = ref<ModeFilter>('all')
const savedSortMode = readPrototypeChatValue<SessionSortMode>('session-sort-mode')
const sortMode = ref<SessionSortMode>(
  sortModeOptions.some(option => option.value === savedSortMode) ? savedSortMode as SessionSortMode : 'updatedAt',
)
watch(sortMode, value => writePrototypeChatValue('session-sort-mode', value))
const filterMenuOpen = ref(false)
type FilterScope = 'pinned' | 'project' | 'recent'
const filterMenuScope = ref<FilterScope>('recent')
const filterSubmenu = ref<FilterSubmenu>(null)
const filterMenuPosition = ref({ top: 0, left: 0 })
const customRange = ref<CustomRange>({ ...EMPTY_CUSTOM_RANGE })
const modeFilterLabel = computed(() => modeFilterOptions.find(option => option.value === modeFilter.value)?.label ?? '全部模式')
const timeRangeLabel = computed(() => rangeTextOf(customRange.value))
const sortModeLabel = computed(() => `${sortModeOptions.find(option => option.value === sortMode.value)?.label ?? '更新时间'}倒序`)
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
// 条目被操作（置顶、重命名、删除等）后立刻按服务器基准重算，不等下一次轮询。
function refreshRelativeTime() { relativeTimeNow.value = serverNow() }
// 筛选与排序是侧栏全局展示偏好，三个分区共用同一套条件，各分区头部都提供入口。
function matchesSessionFilter(item: SourceChatSession): boolean {
  return (modeFilter.value === 'all' || item.mode === modeFilter.value) && inTimeRange(item.timestamp)
}
function bySortKeyDesc(a: SourceChatSession, b: SourceChatSession): number {
  return sortKeyOf(b).localeCompare(sortKeyOf(a)) || b.id.localeCompare(a.id)
}
const filteredSessions = computed(() => looseItems.value
  .filter(matchesSessionFilter)
  .sort((a, b) => {
    const pinDiff = Number(pinnedOrder.value.includes(b.id)) - Number(pinnedOrder.value.includes(a.id))
    if (pinDiff) return pinDiff
    return bySortKeyDesc(a, b)
  }))
const GROUP_PAGE_SIZE = 5
const sessionLimit = ref(GROUP_PAGE_SIZE)
const visibleSessions = computed(() => filteredSessions.value.slice(0, sessionLimit.value))
function showMore() { sessionLimit.value += 10 }
function collapseSessions() { sessionLimit.value = GROUP_PAGE_SIZE }
// 筛选/排序/时间范围变化会重排整张列表，三个分区的分页位置一起回到首页。
function resetGroupPaging() {
  sessionLimit.value = GROUP_PAGE_SIZE
  pinnedLimit.value = GROUP_PAGE_SIZE
  projectLimits.value = {}
}
watch(customRange, resetGroupPaging)
watch(sortMode, resetGroupPaging)
const pinnedLimit = ref(GROUP_PAGE_SIZE)
// 置顶顺序由用户手工排列，筛选只减少条目、不重排。
const filteredPinned = computed(() => pinnedItems.value.filter(matchesSessionFilter))
const visiblePinned = computed(() => filteredPinned.value.slice(0, pinnedLimit.value))
const sessionById = computed(() => new Map(allItems.value.map(item => [item.id, item] as const)))
const projectLimits = ref<Record<string, number>>({})
type SidebarProjectRef = { id: string; sessionIds: string[] }
function filteredProjectSessions(project: SidebarProjectRef) {
  return project.sessionIds
    .map(id => sessionById.value.get(id))
    .filter((item): item is SourceChatSession => !!item)
    .filter(matchesSessionFilter)
    .sort(bySortKeyDesc)
}
function visibleProjectSessions(project: SidebarProjectRef) {
  return filteredProjectSessions(project).slice(0, projectLimitOf(project.id))
}
function projectLimitOf(id: string) { return projectLimits.value[id] ?? GROUP_PAGE_SIZE }
function showMoreProject(id: string) { projectLimits.value = { ...projectLimits.value, [id]: projectLimitOf(id) + 10 } }
function collapseProject(id: string) { projectLimits.value = { ...projectLimits.value, [id]: GROUP_PAGE_SIZE } }
const cursors = computed(() => {
  const last = visibleSessions.value.at(-1)
  return { sessions: last ? Date.parse(last.timestamp.replace(' ', 'T') + '+08:00') + '_' + last.id : null }
})
const openMenuId = ref<string | null>(null)
// 同一任务会同时出现在置顶区与最近区，任务菜单状态按分区隔离。
function menuKey(scope: 'pinned' | 'all' | 'project', sessionId: string): string { return scope + ':' + sessionId }
// 项目菜单用独立状态，避免与任务菜单共用 key 造成互斥与事件冲突。
const openProjectMenuId = ref<string | null>(null)
// 菜单挂 body，坐标只在打开时按触发按钮算一次。
const menuPosition = ref({ top: 0, left: 0 })
const ROW_MENU_WIDTH = 184
const PROJECT_MENU_WIDTH = 168
function placeMenu(event: MouseEvent, width: number) {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  menuPosition.value = { top: rect.bottom + 4, left: Math.max(8, rect.right - width) }
}

function closeFilterMenu() {
  filterMenuOpen.value = false
  filterSubmenu.value = null
}

function toggleFilterMenu(event: MouseEvent, scope: FilterScope) {
  event.stopPropagation()
  openMenuId.value = null
  openProjectMenuId.value = null
  if (filterMenuOpen.value && filterMenuScope.value === scope) {
    closeFilterMenu()
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  filterMenuPosition.value = {
    top: rect.bottom + 6,
    left: Math.max(8, rect.right - 260),
  }
  filterMenuScope.value = scope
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
  resetGroupPaging()
  closeFilterMenu()
}

function selectSortMode(event: MouseEvent, value: SessionSortMode) {
  event.stopPropagation()
  sortMode.value = value
  resetGroupPaging()
  closeFilterMenu()
}

function toggleMenu(event: MouseEvent, key: string) {
  event.stopPropagation()
  closeFilterMenu()
  openProjectMenuId.value = null
  if (openMenuId.value === key) {
    openMenuId.value = null
    return
  }
  placeMenu(event, ROW_MENU_WIDTH)
  openMenuId.value = key
}

const projectMenuRef = ref<HTMLElement | null>(null)
const projectMoveOpen = ref(false)
const projectSubmenuStyle = ref<Record<string, string>>({ left: 'calc(100% + 4px)' })
/** 模板里当字符串用，避免把 string | null 传进事件处理函数。 */
const activeProjectMenuId = computed(() => openProjectMenuId.value ?? '')
function toggleProjectMenu(event: MouseEvent, projectId: string) {
  event.stopPropagation()
  closeFilterMenu()
  openMenuId.value = null
  if (openProjectMenuId.value === projectId) {
    openProjectMenuId.value = null
    return
  }
  placeMenu(event, PROJECT_MENU_WIDTH)
  projectMoveOpen.value = false
  openProjectMenuId.value = projectId
}
function toggleProjectMove() {
  projectMoveOpen.value = !projectMoveOpen.value
  if (!projectMoveOpen.value) return
  const rect = projectMenuRef.value?.getBoundingClientRect()
  const overflows = rect ? rect.right + 4 + PROJECT_MENU_WIDTH > window.innerWidth - 8 : false
  projectSubmenuStyle.value = overflows ? { right: 'calc(100% + 4px)' } : { left: 'calc(100% + 4px)' }
}
function projectIndexOf(projectId: string): number {
  return projectsStore.projectList.findIndex(project => project.id === projectId)
}
function canMoveProject(projectId: string, direction: 'up' | 'down' | 'top' | 'bottom'): boolean {
  const index = projectIndexOf(projectId)
  const last = projectsStore.projectList.length - 1
  if (index < 0) return false
  if (direction === 'up' || direction === 'top') return index > 0
  return index < last
}
function moveProject(projectId: string, direction: 'up' | 'down' | 'top' | 'bottom') {
  projectsStore.moveProject(projectId, direction)
  closeMenu()
}

function runProjectMenuAction(event: MouseEvent, action: 'rename-project' | 'delete-project', projectId: string) {
  event.stopPropagation()
  if (action === 'rename-project') emit('rename-project', projectId)
  else emit('delete-project', projectId)
  openProjectMenuId.value = null
}

function createProjectFromMenu(sessionId: string) {
  closeMenu()
  emit('new-project', sessionId)
}

function projectOf(sessionId: string): string { return projectsStore.projectOfSession(sessionId)?.id ?? '' }

function runMenuAction(action: 'rename-session' | 'delete-session', sessionId: string) {
  if (action === 'rename-session') emit('rename-session', sessionId)
  else emit('delete-session', sessionId)
  closeMenu()
  refreshRelativeTime()
}

function togglePin(sessionId: string) {
  pinnedOrder.value = pinnedOrder.value.includes(sessionId)
    ? pinnedOrder.value.filter(id => id !== sessionId)
    : [sessionId, ...pinnedOrder.value]
  closeMenu()
  refreshRelativeTime()
}

/** 归属变更只动任务归属，不动任务内容；移动后两侧列表由 store 响应式刷新。 */
function moveSessionTo(sessionId: string, projectId: string) {
  if (projectId) projectsStore.addSessionToProject(sessionId, projectId)
  else projectsStore.removeSessionFromProject(sessionId)
  closeMenu()
  refreshRelativeTime()
}

function closeMenu() {
  openMenuId.value = null
  openProjectMenuId.value = null
  projectMoveOpen.value = false
  closeFilterMenu()
}
function removeSession(id:string) { removedIds.value.add(id); pinnedOrder.value=pinnedOrder.value.filter(item=>item!==id); refreshRelativeTime() }
defineExpose({ removeSession, cursors, expandProject })

onMounted(() => {
  hasHeaderActions.value = Boolean(document.getElementById('app-sidebar-actions'))
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: true }))
  document.addEventListener('click', closeMenu)
  // 浮层坐标只在打开时算一次，窗口尺寸一变就和触发按钮脱开，直接收起最稳妥。
  window.addEventListener('resize', closeMenu)
  // 前台定时轮询：每 60 秒重算一次相对时间（规则区间 30 秒～1 分钟）。
  relativeTimeTimer = window.setInterval(() => { relativeTimeNow.value = serverNow() }, 60_000)
})
onBeforeUnmount(() => {
  if (hasHeaderActions.value) window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: false }))
  document.removeEventListener('click', closeMenu)
  window.removeEventListener('resize', closeMenu)
  window.clearInterval(relativeTimeTimer)
})
</script>

<template>
  <aside class="source-chat-sidebar" data-testid="source-chat-sidebar" aria-label="任务侧边栏">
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
        <MessageSquarePlus :size="16" :stroke-width="1.8" /><span>对话任务</span>
      </button>
      <button type="button" class="source-chat-sidebar__nav-row" :class="{ 'source-chat-sidebar__nav-row--active': activeResource === 'files' }" :aria-current="activeResource === 'files' ? 'page' : undefined" @click="emit('open-files')">
        <Folder :size="16" :stroke-width="1.8" /><span>任务文件</span>
      </button>
      <button type="button" class="source-chat-sidebar__nav-row" :class="{ 'source-chat-sidebar__nav-row--active': activeResource === 'experts' }" :aria-current="activeResource === 'experts' ? 'page' : undefined" @click="router?.push('/agent-square')">
        <Users :size="16" :stroke-width="1.8" /><span>专家广场</span>
      </button>
    </nav>

    <div class="source-chat-sidebar__scroll">
      <section v-if="pinnedItems.length" :style="{ order: 1 }" class="source-chat-sidebar__section pinned-group" data-testid="pinned-group">
        <div class="source-chat-sidebar__heading" id="pinned-session-heading">
          <button class="group-toggle" :aria-label="pinnedGroupOpen ? '收起置顶' : '展开置顶'" :aria-expanded="pinnedGroupOpen" @click="pinnedGroupOpen = !pinnedGroupOpen">
            <span>置顶</span><span class="pinned-count">{{ filteredPinned.length }}</span>
            <ChevronDown :size="12" :class="{ closed: !pinnedGroupOpen }" />
          </button>
          <button class="session-filter-trigger" :class="{ 'is-active': filterActive }" type="button" aria-label="筛选任务" data-testid="session-filter-trigger-pinned" :aria-pressed="filterActive" :aria-expanded="filterMenuOpen && filterMenuScope === 'pinned'" :title="`筛选任务：${filterSummary}`" @click="toggleFilterMenu($event, 'pinned')">
            <ListFilter :size="15" :stroke-width="1.8" />
          </button>
        </div>
        <div v-if="pinnedGroupOpen" class="source-chat-sidebar__list">
          <article
            v-for="session in visiblePinned"
            :key="session.id"
            class="source-chat-sidebar__session"
            :class="{ 'source-chat-sidebar__session--active': session.id === activeSessionId }"
            :data-testid="'pinned-session-' + session.id"
          >
            <button class="source-chat-sidebar__session-main" type="button" :title="session.title" @click="emit('open-session', session.id)">
              <span class="source-chat-sidebar__session-copy">
                <strong class="source-chat-sidebar__session-title">
                  <span class="source-chat-sidebar__session-name">{{ session.title }}</span>
                  <span v-if="isSessionRunning(session.id)" class="source-chat-sidebar__running" title="执行中" :data-testid="'session-running-' + session.id"></span>
                </strong>
                <time :datetime="sortKeyOf(session)" :title="sortKeyOf(session)">{{ formatSessionTime(sortKeyOf(session), relativeTimeNow) }}</time>
              </span>
            </button>
            <button class="source-chat-sidebar__more" type="button" aria-label="更多操作" @click="toggleMenu($event, menuKey('pinned', session.id))">
              <MoreHorizontal :size="17" />
            </button>
            <SessionRowMenu
              v-if="openMenuId === menuKey('pinned', session.id)"
              :folders="projectsStore.projectList"
              :current-project-id="projectOf(session.id)"
              :position="menuPosition"
              pinned
              @pin="togglePin(session.id)"
              @rename="runMenuAction('rename-session', session.id)"
              @remove="runMenuAction('delete-session', session.id)"
              @move-to="moveSessionTo(session.id, $event)"
              @create-project="createProjectFromMenu(session.id)"
            />
          </article>
        </div>
        <p v-if="pinnedGroupOpen && !filteredPinned.length" class="group-empty">没有符合条件的置顶任务</p>
        <div v-if="pinnedGroupOpen && filteredPinned.length > GROUP_PAGE_SIZE" class="group-pagination">
          <button v-if="visiblePinned.length < filteredPinned.length" @click="pinnedLimit += 10">查看更多（{{ filteredPinned.length - visiblePinned.length }}）</button>
          <button v-else-if="pinnedLimit > GROUP_PAGE_SIZE" @click="pinnedLimit = GROUP_PAGE_SIZE">收起</button>
        </div>
      </section>

      <section :style="{ order: 2 }" class="source-chat-sidebar__section" data-testid="project-group">
        <div class="source-chat-sidebar__heading" id="project-session-heading">
          <button class="group-toggle" :aria-label="projectGroupOpen ? '收起项目' : '展开项目'" :aria-expanded="projectGroupOpen" @click="projectGroupOpen = !projectGroupOpen">
            <span>项目</span><span class="pinned-count">{{ projectsStore.projectList.length }}</span>
            <ChevronDown :size="12" :class="{ closed: !projectGroupOpen }" />
          </button>
          <button
            class="group-add"
            type="button"
            :title="allProjectsExpanded ? '全部收起' : '全部展开'"
            :aria-label="allProjectsExpanded ? '全部收起' : '全部展开'"
            data-testid="project-expand-all"
            @click="toggleAllProjects"
          >
            <ChevronsUp v-if="allProjectsExpanded" :size="15" :stroke-width="1.8" />
            <ChevronsDown v-else :size="15" :stroke-width="1.8" />
          </button>
          <button class="group-add" type="button" title="新建项目" aria-label="新建项目" data-testid="new-project-entry" @click="emit('new-project', '')">
            <FolderPlus :size="16" :stroke-width="1.8" />
          </button>
          <button class="session-filter-trigger" :class="{ 'is-active': filterActive }" type="button" aria-label="筛选任务" data-testid="session-filter-trigger-project" :aria-pressed="filterActive" :aria-expanded="filterMenuOpen && filterMenuScope === 'project'" :title="`筛选任务：${filterSummary}`" @click="toggleFilterMenu($event, 'project')">
            <ListFilter :size="15" :stroke-width="1.8" />
          </button>
        </div>
        <div v-if="projectGroupOpen" class="source-chat-sidebar__list project-list">
          <article
            v-for="project in projectsStore.projectList"
            :key="project.id"
            class="project-card"
            :class="{ 'project-card--active': project.id === activeProjectId }"
            :data-testid="'project-' + project.id"
          >
            <div class="project-card__row">
              <button
                class="project-card__main"
                type="button"
                :title="project.name"
                :aria-expanded="isProjectExpanded(project.id)"
                data-testid="project-card-toggle"
                @click="toggleProject(project.id)"
              >
                <Folder :size="16" />
                <strong class="project-card__name">{{ project.name }}</strong>
                <ChevronDown :size="12" :class="{ closed: !isProjectExpanded(project.id) }" />
              </button>
              <button
                class="project-card__add"
                type="button"
                :title="`在「${project.name}」中新建任务`"
                :aria-label="`在「${project.name}」中新建任务`"
                :data-testid="'project-new-session-' + project.id"
                @click="emit('new-session-in-project', project.id)"
              >
                <MessageSquarePlus :size="16" :stroke-width="1.8" />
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
            <div v-if="isProjectExpanded(project.id)" class="project-card__sessions">
              <div
                v-for="session in visibleProjectSessions(project)"
                :key="session.id"
                class="project-card__session-row"
                :data-testid="'project-session-' + session.id"
              >
                <button class="project-card__session" type="button" :title="session.title" @click="emit('open-session', session.id)">
                  <strong class="project-card__session-title">
                    <span class="project-card__session-name">{{ session.title }}</span>
                    <span v-if="isSessionRunning(session.id)" class="project-card__status" title="执行中" :data-testid="'project-session-running-' + session.id"></span>
                  </strong>
                  <time :datetime="sortKeyOf(session)" :title="sortKeyOf(session)">{{ formatSessionTime(sortKeyOf(session), relativeTimeNow) }}</time>
                </button>
                <button
                  class="project-card__session-more"
                  type="button"
                  aria-label="更多操作"
                  :data-testid="'project-row-menu-' + session.id"
                  @click="toggleMenu($event, menuKey('project', session.id))"
                >
                  <MoreHorizontal :size="15" />
                </button>
                <SessionRowMenu
                  v-if="openMenuId === menuKey('project', session.id)"
                  :folders="projectsStore.projectList"
                  :current-project-id="project.id"
                  :position="menuPosition"
                  :pinned="pinnedOrder.includes(session.id)"
                  @pin="togglePin(session.id)"
                  @rename="runMenuAction('rename-session', session.id)"
                  @remove="runMenuAction('delete-session', session.id)"
                  @move-to="moveSessionTo(session.id, $event)"
                  @create-project="createProjectFromMenu(session.id)"
                />
              </div>
              <button v-if="filteredProjectSessions(project).length > projectLimitOf(project.id)" class="project-card__page" type="button" @click="showMoreProject(project.id)">查看更多（{{ filteredProjectSessions(project).length - projectLimitOf(project.id) }}）</button>
              <button v-else-if="projectLimitOf(project.id) > GROUP_PAGE_SIZE" class="project-card__page" type="button" @click="collapseProject(project.id)">收起</button>
              <p v-if="!project.sessionIds.length" class="project-card__empty" data-testid="project-empty-folder">暂无任务</p>
              <p v-else-if="!filteredProjectSessions(project).length" class="group-empty">没有符合条件的任务</p>
            </div>
          </article>
          <p v-if="!projectsStore.projectList.length" class="sidebar-empty" data-testid="project-empty-group">还没有项目，点「新建项目」创建</p>
        </div>
        <Teleport to="body">
          <div
            v-if="activeProjectMenuId"
            ref="projectMenuRef"
            class="project-card__menu"
            :style="{ top: menuPosition.top + 'px', left: menuPosition.left + 'px' }"
            role="menu"
            :data-testid="'project-menu-' + activeProjectMenuId"
            @click.stop
          >
            <button role="menuitem" data-testid="project-rename-entry" @click="runProjectMenuAction($event, 'rename-project', activeProjectMenuId)"><Pencil :size="14" />重命名</button>
            <button
              role="menuitem"
              data-testid="project-move-entry"
              aria-haspopup="menu"
              :aria-expanded="projectMoveOpen"
              @click="toggleProjectMove"
            >
              <Folder :size="14" />移动<ChevronRight :size="13" class="project-card__menu-arrow" />
            </button>
            <span class="project-card__menu-sep" role="presentation"></span>
            <button class="project-card__delete" role="menuitem" data-testid="project-delete-entry" @click="runProjectMenuAction($event, 'delete-project', activeProjectMenuId)"><Trash2 :size="14" />删除</button>

            <div v-if="projectMoveOpen" class="project-card__submenu" :style="projectSubmenuStyle" role="menu" data-testid="project-move-submenu">
              <button type="button" role="menuitem" data-testid="project-move-top" :disabled="!canMoveProject(activeProjectMenuId, 'top')" @click="moveProject(activeProjectMenuId, 'top')"><ChevronsUp :size="14" />移至顶部</button>
              <button type="button" role="menuitem" data-testid="project-move-up" :disabled="!canMoveProject(activeProjectMenuId, 'up')" @click="moveProject(activeProjectMenuId, 'up')"><ArrowUp :size="14" />上移</button>
              <button type="button" role="menuitem" data-testid="project-move-down" :disabled="!canMoveProject(activeProjectMenuId, 'down')" @click="moveProject(activeProjectMenuId, 'down')"><ArrowDown :size="14" />下移</button>
              <button type="button" role="menuitem" data-testid="project-move-bottom" :disabled="!canMoveProject(activeProjectMenuId, 'bottom')" @click="moveProject(activeProjectMenuId, 'bottom')"><ChevronsDown :size="14" />移至底部</button>
            </div>
          </div>
        </Teleport>
      </section>

      <section :style="{ order: 3 }" class="source-chat-sidebar__section" data-testid="all-sessions-group" aria-labelledby="daily-session-heading">
        <div class="source-chat-sidebar__heading" id="all-session-heading">
          <!-- 兼容旧版「日常办公」分组的锚点 id，模式分组合并进「最近」 -->
          <button class="group-toggle" :aria-label="recentGroupOpen ? '收起最近' : '展开最近'" :aria-expanded="recentGroupOpen" @click="recentGroupOpen = !recentGroupOpen">
            <span id="daily-session-heading">最近</span><span class="pinned-count">{{ filteredSessions.length }}</span>
            <ChevronDown :size="12" :class="{ closed: !recentGroupOpen }" />
          </button>
          <button
            class="session-filter-trigger"
            :class="{ 'is-active': filterActive }"
            type="button"
            aria-label="筛选任务"
            data-testid="session-filter-trigger-recent"
            :aria-pressed="filterActive"
            :aria-expanded="filterMenuOpen && filterMenuScope === 'recent'"
            :title="`筛选任务：${filterSummary}`"
            @click="toggleFilterMenu($event, 'recent')"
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
            aria-label="任务筛选"
            @click.stop
          >
            <button type="button" aria-label="选择任务模式" :aria-expanded="filterSubmenu === 'mode'" @click="toggleFilterSubmenu($event, 'mode')">
              <MessagesSquare :size="15" />
              <span><strong>任务模式</strong><small>{{ modeFilterLabel }}</small></span>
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
              <span><strong>排序方式</strong><small>{{ sortModeLabel }}</small></span>
              <ChevronRight :size="14" />
            </button>

            <div
              v-if="filterSubmenu === 'mode'"
              class="session-filter-submenu session-filter-submenu--mode"
              role="menu"
              aria-label="选择任务模式"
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
        <div v-if="recentGroupOpen" class="source-chat-sidebar__list">
          <article
            v-for="session in visibleSessions"
            :key="session.id"
            class="source-chat-sidebar__session"
            :class="{ 'source-chat-sidebar__session--active': session.id === activeSessionId }"
            :data-testid="'session-' + session.id"
          >
            <button class="source-chat-sidebar__session-main" type="button" :title="session.title" @click="emit('open-session', session.id)">
              <span class="source-chat-sidebar__session-copy">
                <strong class="source-chat-sidebar__session-title">
                  <span class="source-chat-sidebar__session-name">{{ session.title }}</span>
                  <span v-if="isSessionRunning(session.id)" class="source-chat-sidebar__running" title="执行中" :data-testid="'session-running-' + session.id"></span>
                </strong>
                <time :datetime="sortKeyOf(session)" :title="sortKeyOf(session)">{{ formatSessionTime(sortKeyOf(session), relativeTimeNow) }}</time>
              </span>
            </button>
            <button class="source-chat-sidebar__more" type="button" aria-label="更多操作" @click="toggleMenu($event, menuKey('all', session.id))">
              <MoreHorizontal :size="17" />
            </button>
            <SessionRowMenu
              v-if="openMenuId === menuKey('all', session.id)"
              :folders="projectsStore.projectList"
              :current-project-id="projectOf(session.id)"
              :position="menuPosition"
              :pinned="pinnedOrder.includes(session.id)"
              @pin="togglePin(session.id)"
              @rename="runMenuAction('rename-session', session.id)"
              @remove="runMenuAction('delete-session', session.id)"
              @move-to="moveSessionTo(session.id, $event)"
              @create-project="createProjectFromMenu(session.id)"
            />
          </article>
          <p v-if="!visibleSessions.length" class="sidebar-empty">没有符合条件的任务，调整模式或时间范围再看看</p>
        </div>
        <div v-if="recentGroupOpen" class="group-pagination">
          <button v-if="visibleSessions.length < filteredSessions.length" @click="showMore">查看更多（{{ filteredSessions.length - visibleSessions.length }}）</button>
          <button v-else-if="sessionLimit > GROUP_PAGE_SIZE" @click="collapseSessions">收起</button>
        </div>
      </section>
    </div>
  </aside>
</template>

<style scoped>
/* 行规格对齐 Figma「对话列表标题状态」：246×36、圆角 8、左右内边距 12、图标 16、标题 14/22 #111、尾图标 12、间距 10。 */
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
  font-family: var(--figma-font-family);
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
  padding: 8px 0 16px;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
}

.source-chat-sidebar__scroll::-webkit-scrollbar {
  display: none;
}

.source-chat-sidebar__section + .source-chat-sidebar__section {
  margin-top: 4px;
}

.source-chat-sidebar__heading {
  display: flex;
  width: 246px;
  height: 26px;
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
  border-radius: 8px;
  color: #8a9099;
  background: transparent;
  cursor: pointer;
}

.group-add:hover {
  color: #111111;
  background: #eef0f3;
}

.source-chat-sidebar__list {
  padding: 0 12px;
}

.source-chat-sidebar__session {
  position: relative;
  width: 246px;
  height: 36px;
  margin: 0;
  border-radius: 8px;
  transition: background-color 0.15s ease;
}

.source-chat-sidebar__session:hover,
.source-chat-sidebar__session--active {
  background: #f1f2f4;
}

.source-chat-sidebar__session-main {
  display: flex;
  width: 100%;
  height: 36px;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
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
  gap: 10px;
}

.source-chat-sidebar__session-title{display:flex;min-width:0;flex:1;align-items:center;gap:6px;overflow:hidden;color:#111;font-size:14px;font-weight:400;line-height:22px;white-space:nowrap;text-overflow:ellipsis}
.source-chat-sidebar__session-name{overflow:hidden;min-width:0;text-overflow:ellipsis;white-space:nowrap}
.source-chat-sidebar__session-copy time{display:inline-flex;max-width:96px;flex:0 0 auto;align-items:center;overflow:hidden;color:#999;font-size:12px;font-weight:400;line-height:20px;white-space:nowrap;text-overflow:ellipsis;transition:opacity 0.15s ease}
.source-chat-sidebar__running{width:6px;height:6px;flex:0 0 6px;border-radius:50%;background:#0066ff;box-shadow:0 0 0 3px rgba(0,102,255,.1)}

.source-chat-sidebar__more {
  position: absolute;
  z-index: 2;
  top: 8px;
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
  background: #f1f2f4;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s ease, background-color 0.15s ease;
}

/* 悬浮出「更多」时隐藏右侧时间，避免两个元素叠在同一位置。 */
.source-chat-sidebar__session:hover .source-chat-sidebar__session-copy time,
.source-chat-sidebar__session:focus-within .source-chat-sidebar__session-copy time { opacity: 0; }

.source-chat-sidebar__session:hover .source-chat-sidebar__more,
.source-chat-sidebar__session:focus-within .source-chat-sidebar__more,
.source-chat-sidebar__more:focus-visible { opacity: 1; }

.source-chat-sidebar__more:hover {
  background: #e6e8eb;
}

@media (max-width: 640px) {
  .source-chat-sidebar {
    width: min(270px, calc(100vw - 44px));
    flex-basis: min(270px, calc(100vw - 44px));
    background: #f9fafb;
    box-shadow: 4px 0 22px rgba(0, 0, 0, 0.12);
  }
}
.pinned-count{font-size:10px;color:#a0a5ad}.pinned-group{order:1;margin-bottom:0}.source-chat-sidebar__section[data-testid="project-group"]{order:2}.source-chat-sidebar__section[data-testid="all-sessions-group"]{order:3}
.source-chat-sidebar__heading{position:sticky;top:0;z-index:3;background:#f9fafb;min-height:26px}.source-chat-sidebar__section{position:relative}.group-toggle{display:flex;align-items:center;gap:5px;width:100%;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;padding:2px 0}.group-toggle svg.closed{transform:rotate(-90deg)}.group-pagination{display:flex;gap:14px;padding:4px 18px}.group-pagination button{border:0;background:transparent;color:#87909f;font-size:11px;cursor:pointer}
/* 项目区：扁平项目行 + 缩进任务，无卡片描边。 */
.project-list { display: grid; grid-template-columns: minmax(0, 1fr); }
.project-card { position: relative; min-width: 0; }
.project-card__row { display: flex; align-items: center; }
.project-card__main { display: flex; min-width: 0; flex: 1; align-items: center; gap: 10px; height: 36px; padding: 7px 12px; border: 0; border-radius: 8px; color: #111; background: transparent; cursor: pointer; text-align: left; }
.project-card__main:hover { background: #f1f2f4; }
.project-card--active > .project-card__row .project-card__main { color: #0066ff; background: #f1f7ff; }
.project-card--active > .project-card__row .project-card__main > svg:first-child { color: #0066ff; }
.project-card__name { overflow: hidden; min-width: 0; flex: 1; font-size: 14px; font-weight: 400; line-height: 22px; text-overflow: ellipsis; white-space: nowrap; }
.project-card__main > svg:first-child { flex: 0 0 16px; color: #6c7a8c; }
.project-card__main > svg:last-child { flex: 0 0 12px; color: #9aa0a8; transition: transform 0.15s ease; }
.project-card__add { display: grid; width: 26px; height: 26px; flex: 0 0 26px; place-items: center; border: 0; border-radius: 8px; color: #6b7280; background: #f0f1f3; cursor: pointer; }
.project-card__add:hover { color: #111; background: #e5e7eb; }
.project-card__more { display: grid; width: 22px; height: 22px; flex: 0 0 22px; margin-right: 8px; place-items: center; border: 0; border-radius: 6px; color: #8a9099; background: transparent; opacity: 0; cursor: pointer; transition: opacity 0.15s ease, background-color 0.15s ease; }
.project-card:hover .project-card__more,
.project-card:focus-within .project-card__more,
.project-card__more:focus-visible { opacity: 1; }
.project-card__more:hover { color: #333; background: #e9ebef; }
.project-card__menu { position: fixed; z-index: 1200; width: 168px; padding: 5px; border: 1px solid #ededed; border-radius: 10px; background: #fff; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14); }
.project-card__menu button,
.project-card__submenu button { display: flex; width: 100%; height: 32px; align-items: center; gap: 9px; padding: 0 9px; border: 0; border-radius: 7px; color: #333; background: #fff; font-size: 13px; text-align: left; white-space: nowrap; cursor: pointer; }
.project-card__menu button:hover,
.project-card__submenu button:hover { background: #f5f6f7; }
.project-card__menu button[disabled] { color: #b6bbc2; cursor: not-allowed; }
.project-card__menu button[disabled]:hover { background: #fff; }
.project-card__menu-arrow { margin-left: auto; color: #9aa0a8; }
.project-card__menu .project-card__delete { color: #dc2626; }
.project-card__menu .project-card__delete:hover { background: #fdf2f2; }
.project-card__menu-sep { display: block; height: 1px; margin: 3px 6px; background: #eef0f3; }
.project-card__submenu { position: absolute; top: 0; width: 168px; padding: 5px; border: 1px solid #ededed; border-radius: 10px; background: #fff; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14); }
.project-card__sessions { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; padding: 0 12px 4px 30px; }
.project-card__session-row { position: relative; display: flex; min-width: 0; align-items: center; }
.project-card__session { display: flex; width: 100%; height: 36px; align-items: center; gap: 10px; padding: 7px 12px; border: 0; border-radius: 8px; color: #111; background: transparent; font-size: 14px; line-height: 22px; text-align: left; cursor: pointer; }
.project-card__session:hover { background: #f1f2f4; }
.project-card__sessions .project-card__session { flex: 1; min-width: 0; width: auto; }
.project-card__session-more { position: absolute; top: 8px; right: 6px; display: grid; width: 20px; height: 20px; place-items: center; border: 0; border-radius: 6px; color: #8a9099; background: #f1f2f4; opacity: 0; cursor: pointer; transition: opacity 0.15s ease, background-color 0.15s ease; }
.project-card__session-row:hover .project-card__session-more,
.project-card__session-row:focus-within .project-card__session-more,
.project-card__session-more:focus-visible { opacity: 1; }
.project-card__session-more:hover { color: #333; background: #e6e8eb; }
/* 悬浮出「更多」时隐藏右侧时间，与置顶/最近任务同一口径。 */
.project-card__session-row:hover .project-card__session time,
.project-card__session-row:focus-within .project-card__session time { opacity: 0; }
.project-card__session strong { display: flex; overflow: hidden; min-width: 0; flex: 1; align-items: center; gap: 5px; font-weight: 400; white-space: nowrap; }
.project-card__session-name { overflow: hidden; min-width: 0; flex: 0 1 auto; text-overflow: ellipsis; white-space: nowrap; }
.project-card__session time { flex: 0 0 auto; color: #999; font-size: 12px; transition: opacity 0.15s ease; }
.project-card__status { width: 6px; height: 6px; flex: 0 0 6px; border-radius: 50%; background: #0066ff; }
.project-card__sessions .project-card__page { height: 24px; border: 0; background: transparent; color: #87909f; font-size: 11px; text-align: left; cursor: pointer; }
.project-card__sessions .project-card__page:hover { color: #222; }
.project-card__sessions p, .sidebar-empty { margin: 6px 0; color: #a0a5ad; font-size: 11px; line-height: 18px; }
.group-empty { margin: 2px 12px 6px; color: #a0a5ad; font-size: 11px; line-height: 18px; }
.sidebar-empty { padding: 24px 12px; text-align: center; color: #999; font-size: 12px; line-height: 20px; }
.session-filter-trigger { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border: 0; border-radius: 8px; color: #8a9099; background: transparent; cursor: pointer; }
.session-filter-trigger:hover, .session-filter-trigger[aria-expanded="true"] { color: #111111; background: #eef0f3; }
.session-filter-trigger.is-active { color: #0066ff; background: #eaf3ff; }
.session-filter-popover { position: fixed; z-index: 1200; min-width: 178px; padding: 6px; border: 1px solid #eaeaea; border-radius: 8px; background: #fff; box-shadow: 0 10px 28px rgba(31, 35, 41, 0.14); }
.session-filter-popover > button { display: grid; width: 100%; min-height: 42px; grid-template-columns: 18px minmax(0, 1fr) 14px; align-items: center; gap: 8px; padding: 6px 8px; border: 0; border-radius: 6px; color: #31363f; background: transparent; text-align: left; cursor: pointer; }
.session-filter-popover > button:hover, .session-filter-popover > button[aria-expanded="true"] { background: #f3f4f6; }
.session-filter-popover > button > svg:first-child { color: #6b7280; }
.session-filter-popover > button > span { display: flex; min-width: 0; flex-direction: column; gap: 1px; }
.session-filter-popover > button strong { font-size: 12px; font-weight: 500; line-height: 17px; }
.session-filter-popover > button small { overflow: hidden; color: #9298a1; font-size: 10px; line-height: 14px; text-overflow: ellipsis; white-space: nowrap; }
.session-filter-popover > button > svg:last-child { color: #a1a6ad; }
.session-filter-submenu { position: absolute; left: calc(100% + 6px); width: 152px; padding: 6px; border: 1px solid #eaeaea; border-radius: 8px; background: #fff; box-shadow: 0 10px 28px rgba(31, 35, 41, 0.14); }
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
.session-filter-submenu > button[aria-checked="true"] { color: #0066ff; background: #f2f7ff; }
/* 排序是中性偏好不是筛选条件，选中态用 #111 + #f7f7f9，避免和蓝色激活混淆。 */
.session-filter-submenu--sort > button[aria-checked="true"] { color: #111; background: #f7f7f9; }
.session-filter-submenu > button em { margin-left: auto; color: #a1a6ad; font-size: 10px; font-style: normal; }
.session-filter-check { display: grid; width: 14px; flex: 0 0 14px; place-items: center; }
</style>
