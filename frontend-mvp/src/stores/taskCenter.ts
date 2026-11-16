import { computed, reactive, ref, watch, type UnwrapNestedRefs } from 'vue'
import { EMPTY_CUSTOM_RANGE, matchesRange, type CustomRange, type QuickRange } from '@/utils/dateRange'
import { readPrototypeChatValue, writePrototypeChatValue } from '@/utils/prototypeChatStore'

/** 全局任务中心：商品作业系统文件下载 + 平台内部智能体会话任务。 */
export type TaskStatus = 'queued' | 'running' | 'success' | 'failed' | 'terminated'

export interface GlobalTask {
  id: string
  name: string
  type: string
  sourceModule: string
  sourceLabel: string
  sourcePath: string
  sourceAvailable: boolean
  status: TaskStatus
  progress?: number
  failureReason?: string
  artifactName?: string
  artifactSize?: string
  artifactExpiresAt?: string
  createdAt: string
  updatedAt: string
  deleted?: boolean
}

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  queued: '排队中',
  running: '执行中',
  success: '成功',
  failed: '失败',
  terminated: '已终止',
}

const STORAGE_KEY = 'tianma.prototype.task-center.v1'
const DOWNLOAD_TYPE = '商品作业系统文件下载'
const SOURCE_MODULE = '商品作业系统'

function nowText(offsetMs = 0): string {
  const d = new Date(Date.now() + offsetMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function isoText(offsetMs = 0): string {
  return new Date(Date.now() + offsetMs).toISOString()
}

function seedTasks(): GlobalTask[] {
  const h = 3600_000
  const d = 24 * h
  return [
    {
      id: 'task-download-running', name: '8月商品全量出价明细导出', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 出价数据', sourcePath: '/portals', sourceAvailable: true,
      status: 'running', progress: 62, createdAt: nowText(-12 * 60_000), updatedAt: nowText(-40_000),
    },
    {
      id: 'task-download-queued', name: '双店透出率周报数据包', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 透出率报表', sourcePath: '/portals', sourceAvailable: true,
      status: 'queued', createdAt: nowText(-4 * 60_000), updatedAt: nowText(-4 * 60_000),
    },
    {
      id: 'task-download-success', name: 'SKU 价格异动清单（近30天）', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 价格监控', sourcePath: '/portals', sourceAvailable: true,
      status: 'success', artifactName: 'SKU价格异动清单_近30天.xlsx', artifactSize: '186.4 KB',
      artifactExpiresAt: isoText(26 * d), createdAt: nowText(-2 * h), updatedAt: nowText(-2 * h + 90_000),
    },
    {
      id: 'task-download-success-2', name: '店铺重点货号销售汇总', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 销售汇总', sourcePath: '/portals', sourceAvailable: true,
      status: 'success', artifactName: '店铺重点货号销售汇总.xlsx', artifactSize: '42.0 KB',
      artifactExpiresAt: isoText(27 * d), createdAt: nowText(-3 * d), updatedAt: nowText(-3 * d),
    },
    {
      id: 'task-download-expired', name: '618 活动商品库存快照', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 库存快照', sourcePath: '/portals', sourceAvailable: true,
      status: 'success', artifactName: '618活动商品库存快照.xlsx', artifactSize: '512.0 KB',
      artifactExpiresAt: isoText(-2 * d), createdAt: nowText(-33 * d), updatedAt: nowText(-33 * d),
    },
    {
      id: 'task-download-failed', name: '竞品价格抓取结果导出', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 竞品价格', sourcePath: '/portals', sourceAvailable: true,
      status: 'failed', failureReason: '源数据拉取超时，请在来源页面重新发起', createdAt: nowText(-6 * h), updatedAt: nowText(-5 * h),
    },
    {
      id: 'task-download-terminated', name: '清鸿叶店铺商品主图批量下载', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 商品素材', sourcePath: '/portals', sourceAvailable: true,
      status: 'terminated', createdAt: nowText(-2 * d), updatedAt: nowText(-2 * d + 10 * 60_000),
    },
    {
      id: 'task-terminate-fail', name: '全量商品类目映射表生成', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 类目映射', sourcePath: '/portals', sourceAvailable: true,
      status: 'running', progress: 18, createdAt: nowText(-8 * 60_000), updatedAt: nowText(-60_000),
    },
    {
      id: 'task-source-gone', name: '骏凡店铺历史出价归档', type: DOWNLOAD_TYPE,
      sourceModule: SOURCE_MODULE, sourceLabel: '商品作业系统 · 历史归档', sourcePath: '/portals', sourceAvailable: false,
      status: 'success', artifactName: '骏凡历史出价归档.xlsx', artifactSize: '88.2 KB',
      artifactExpiresAt: isoText(20 * d), createdAt: nowText(-5 * d), updatedAt: nowText(-5 * d),
    },
  ]
}

function load(): GlobalTask[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return seedTasks()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return seedTasks()
    return parsed.filter((item): item is GlobalTask =>
      !!item && typeof item === 'object' && typeof (item as GlobalTask).id === 'string'
      && typeof (item as GlobalTask).status === 'string',
    ).map(item => ({ ...item, status: item.status === ('cancelled' as TaskStatus) ? 'terminated' : item.status }))
  } catch {
    return seedTasks()
  }
}

export type TaskFilter = {
  type: string
  status: TaskStatus | 'all'
  period: QuickRange
  customRange: CustomRange
}

function createTaskCenterStore() {
  const tasks = ref<GlobalTask[]>(load())
  const open = ref(false)
  const filter = ref<TaskFilter>({ type: 'all', status: 'all', period: 'all', customRange: { ...EMPTY_CUSTOM_RANGE } })

  watch(tasks, value => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)) } catch { /* 原型内存态 */ }
  }, { deep: true })

  const visibleTasks = computed(() => tasks.value.filter(task => task.deleted !== true))
  const pendingCount = computed(() => visibleTasks.value.filter(t => t.status === 'queued' || t.status === 'running').length)
  const failedCount = computed(() => visibleTasks.value.filter(t => t.status === 'failed').length)
  const badgeCount = computed(() => pendingCount.value + failedCount.value)

  const filteredTasks = computed(() => visibleTasks.value
    .filter(task => filter.value.type === 'all' || task.type === filter.value.type)
    .filter(task => filter.value.status === 'all' || task.status === filter.value.status)
    .filter(task => matchesRange(task.createdAt, filter.value.period, filter.value.customRange))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)))

  const taskTypes = computed(() => [...new Set(visibleTasks.value.map(task => task.type))])

  function resetFilter() {
    filter.value = { type: 'all', status: 'all', period: 'all', customRange: { ...EMPTY_CUSTOM_RANGE } }
  }

  function artifactExpired(task: GlobalTask): boolean {
    if (!task.artifactExpiresAt) return true
    const stamp = Date.parse(task.artifactExpiresAt)
    return !Number.isFinite(stamp) || stamp <= Date.now()
  }

  function canDeleteTask(task: GlobalTask): boolean {
    return true
  }

  function terminateSessionPrototype(task: GlobalTask) {
    const sessionId = task.id.replace(/^session-task:/, '')
    const snapshot = readPrototypeChatValue<Record<string, unknown>>('plan:' + sessionId)
    writePrototypeChatValue('plan:' + sessionId, {
      ...(snapshot ?? {}),
      status: 'cancelled',
      finishedAt: Date.now(),
      terminatedByTaskCenter: true,
    })
    window.dispatchEvent(new CustomEvent('tianma:session-terminated', { detail: { sessionId } }))
  }

  /** 执行中任务先真实终止；终止失败或结果未知时保留记录。 */
  function terminate(taskId: string): { ok: boolean; reason?: string } {
    const task = tasks.value.find(item => item.id === taskId)
    if (!task) return { ok: false, reason: '任务不存在' }
    if (task.status === 'queued' || task.status === 'running') {
      // 原型模拟来源模块未响应终止请求的场景
      if (task.id === 'task-terminate-fail') return { ok: false, reason: '终止失败，任务记录已保留' }
      if (task.type === SESSION_TASK_TYPE) terminateSessionPrototype(task)
      task.status = 'terminated'
      task.updatedAt = nowText()
      return { ok: true }
    }
    return { ok: true }
  }

  function removeTask(taskId: string): { ok: boolean; reason?: string } {
    const result = terminate(taskId)
    if (!result.ok) return result
    const task = tasks.value.find(item => item.id === taskId)
    if (!task) return { ok: false, reason: '任务不存在' }
    task.deleted = true
    task.updatedAt = nowText()
    return { ok: true }
  }

  function downloadArtifact(task: GlobalTask): { ok: boolean; reason?: string } {
    if (task.status !== 'success' || !task.artifactName) return { ok: false, reason: '当前任务没有可下载产物' }
    if (artifactExpired(task)) return { ok: false, reason: '产物已过期，请重新发起任务' }
    const body = `${task.artifactName}\n来源：${task.sourceLabel}\n任务：${task.name}\n本地原型演示文件`
    const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = task.artifactName.replace(/\.[^.]+$/, '.txt')
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return { ok: true }
  }

  // ── M6 联动：智能体并行会话登记为全局任务 ──────────────────────────────
  const SESSION_TASK_TYPE = '智能体会话任务'
  const SESSION_TASK_SOURCE = '首页对话'
  function sessionTaskId(sessionId: string) { return `session-task:${sessionId}` }

  /** 会话开始（或重新开始）执行时登记/复位一条运行中的会话任务。 */
  function registerSessionTask(input: { sessionId: string; name: string; startedAt: number }) {
    const id = sessionTaskId(input.sessionId)
    const existing = tasks.value.find(item => item.id === id)
    if (existing) {
      existing.status = 'running'
      existing.progress = 0
      existing.failureReason = undefined
      existing.deleted = false
      existing.updatedAt = nowText()
      return
    }
    tasks.value.unshift({
      id,
      name: input.name,
      type: SESSION_TASK_TYPE,
      sourceModule: SESSION_TASK_SOURCE,
      sourceLabel: `${SESSION_TASK_SOURCE} · 智能体执行`,
      sourcePath: `/chat/${input.sessionId}`,
      sourceAvailable: true,
      status: 'running',
      progress: 0,
      createdAt: nowText(),
      updatedAt: nowText(),
    })
  }

  /** 会话执行结束（完成/停止/失败）时更新对应会话任务状态。 */
  function finishSessionTask(sessionId: string, status: 'success' | 'terminated' | 'failed', reason?: string) {
    const task = tasks.value.find(item => item.id === sessionTaskId(sessionId))
    if (!task || ['success', 'failed', 'terminated'].includes(task.status)) return
    task.status = status
    task.progress = undefined
    task.failureReason = status === 'failed' ? (reason ?? '会话执行失败') : undefined
    task.updatedAt = nowText()
  }

  return {
    tasks, open, filter, visibleTasks, filteredTasks, taskTypes,
    pendingCount, failedCount, badgeCount,
    resetFilter, artifactExpired, canDeleteTask, terminate, removeTask, downloadArtifact,
    registerSessionTask, finishSessionTask,
  }
}

type TaskCenterStore = UnwrapNestedRefs<ReturnType<typeof createTaskCenterStore>>
let instance: TaskCenterStore | null = null
/** 模块级单例：原型在无 Pinia 的测试环境里也能渲染。 */
export function useTaskCenterStore(): TaskCenterStore {
  if (!instance) instance = reactive(createTaskCenterStore())
  return instance
}
