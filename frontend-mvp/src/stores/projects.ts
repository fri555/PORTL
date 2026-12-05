import { computed, reactive, ref, watch, type UnwrapNestedRefs } from 'vue'

/** 项目是组织容器：一个项目挂多个对话，这些对话共用同一批文件。本期共享范围只限本人。 */
export interface Project {
  id: string
  name: string
  sessionIds: string[]
  createdAt: string
  updatedAt: string
  /** 项目提示词：仅对项目内新建会话生效，拼接在智能体系统提示词之后。本期不设前端长度上限，只展示字符计数。 */
  systemPrompt?: string
  /** 手动顺序位：用户移动过项目后写入，项目区按该值升序；未移动过的项目没有该字段。 */
  sortOrder?: number
}

export type ArtifactScope = 'session' | 'project'
export type ArtifactKind = 'HTML' | 'XLSX' | 'PDF' | 'PPTX' | 'PNG' | 'LINK'
/** 项目资源池的三类入口：文件 / 图片 / 云端资源。历史数据可能没有该字段，缺省按 file 处理。 */
export type ProjectResourceCategory = 'file' | 'image' | 'cloud'

const ARTIFACT_KINDS: readonly ArtifactKind[] = ['HTML', 'XLSX', 'PDF', 'PPTX', 'PNG', 'LINK']
const RESOURCE_CATEGORIES: readonly ProjectResourceCategory[] = ['file', 'image', 'cloud']

export interface ArtifactFile {
  id: string
  name: string
  size: string
  kind: ArtifactKind
  scope: ArtifactScope
  sessionId?: string
  projectId?: string
  /** 资源池归类，仅 scope='project' 时使用；缺省视为 'file' */
  category?: ProjectResourceCategory
  /**
   * 引用型云端资源（B4）：指向知识中心已有文档，引用不复制。
   * 条目只记录「指哪份文档」，文档的当前落点与同步状态仍由知识中心来源映射唯一决定。
   */
  refKbId?: string
  refItemId?: string
  createdAt: string
  /** 预览内容（原型模拟），失效时为空 */
  preview?: string
  /** 报告型预览模板；有值时由产物栏生成完整报告版式，不把大段 HTML 写进本地存储 */
  template?: 'brand-daily'
  available?: boolean
}

/** 会话创建时固化的提示词快照：只有「项目内新建」的会话才有，移入的存量会话不会被追加。 */
export interface SessionPromptSnapshot {
  projectId: string
  systemPrompt: string
  createdAt: string
}

const STORAGE_KEY = 'tianma.prototype.projects.v1'

/** R1：项目文件夹名称 trim 后非空、不超过 20 字符、同层级不重名。 */
export const PROJECT_NAME_MAX_LENGTH = 20
export type ProjectNameIssue = 'empty' | 'too_long' | 'duplicate' | 'not_found'
export interface ProjectNameValidation {
  ok: boolean
  reason?: ProjectNameIssue
}
export interface ProjectCreateResult extends ProjectNameValidation {
  project?: Project
}

/** 错误提示的唯一来源：视图层不再各自拼一套文案。 */
export const PROJECT_NAME_ISSUE_LABEL: Record<ProjectNameIssue, string> = {
  empty: '请输入项目名称。',
  too_long: `项目名称最多 ${PROJECT_NAME_MAX_LENGTH} 个字符。`,
  duplicate: '已有同名项目，请更换名称。',
  not_found: '项目不存在或已被删除，请刷新后重试。',
}

/** 按码点计数，避免 emoji 被算成 2 个字符。 */
export function projectNameLength(name: string): number {
  return Array.from(name.trim()).length
}

/**
 * 名称校验：siblingNames 传同层级（项目之间）的其他项目名称，重名判定为 trim 后逐字符相同。
 * 不忽略大小写——按裁决「逐字符完全相同即重名」。
 */
export function validateProjectName(rawName: string, siblingNames: string[]): ProjectNameValidation {
  const name = rawName.trim()
  if (!name) return { ok: false, reason: 'empty' }
  if (projectNameLength(name) > PROJECT_NAME_MAX_LENGTH) return { ok: false, reason: 'too_long' }
  if (siblingNames.some(other => other.trim() === name)) return { ok: false, reason: 'duplicate' }
  return { ok: true }
}

/** 项目区顺序：用户手动移动过就按手动顺序（sortOrder 升序），否则按更新时间倒序。 */
export type ProjectMoveDirection = 'up' | 'down' | 'top' | 'bottom'

/** R7：拼接顺序固定＝智能体原系统提示词 → 项目提示词，带清晰分隔、互不覆盖。 */export const PROJECT_PROMPT_SECTION_TITLE = '项目补充提示词'
export function composeSessionSystemPrompt(agentSystemPrompt: string | undefined, projectSystemPrompt: string | undefined): string {
  const base = (agentSystemPrompt ?? '').trim()
  const project = (projectSystemPrompt ?? '').trim()
  const section = `## ${PROJECT_PROMPT_SECTION_TITLE}\n${project}`
  if (!project) return base
  if (!base) return section
  return `${base}\n\n${section}`
}

/**
 * 资源池条目 id 的模块级单调序列：批量入池是在同一个同步循环里连续调用 addFileToProject，
 * 只靠 Date.now() 会落进同一毫秒产生重复 id，删除时按 id 过滤会一次带走多条（静默数据丢失）。
 * 时间基 + 单调序列不依赖时钟分辨率；已持久化的旧条目 id 由 load() 原样保留，不会被重新生成。
 */
let artifactFileIdSequence = 0

function nextArtifactFileId(existing: readonly ArtifactFile[]): string {
  let id: string
  do {
    artifactFileIdSequence += 1
    id = `file-${Date.now().toString(36)}-${artifactFileIdSequence.toString(36)}`
  } while (existing.some(file => file.id === id))
  return id
}

let projectIdSequence = 0

/** 与 nextArtifactFileId 同理：连续快速新建会落进同一毫秒，纯时间基 id 会撞车。 */
function nextProjectId(existing: readonly Project[]): string {
  let id: string
  do {
    projectIdSequence += 1
    id = `project-${Date.now().toString(36)}-${projectIdSequence.toString(36)}`
  } while (existing.some(project => project.id === id))
  return id
}

function nowText(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function seedProjects(): Project[] {
  return [
    { id: 'project-top-products', name: '耶运动旗舰店经营分析', sessionIds: ['expert-top-status', 'expert-sales-change'], createdAt: '2026-08-26 09:12', updatedAt: '2026-08-27 13:10', systemPrompt: '输出结论前先说明数据口径与时间范围；涉及金额的结论统一保留两位小数，并给出可复核的来源。' },
    { id: 'project-weekly', name: '本周经营周报整理', sessionIds: ['daily-weekly', 'daily-summary'], createdAt: '2026-08-22 09:00', updatedAt: '2026-08-23 10:00' },
  ]
}

interface PersistedState {
  projects: Project[]
  files: ArtifactFile[]
  promptSnapshots?: Record<string, SessionPromptSnapshot>
}

/** 旧版本持久化数据没有 systemPrompt / sortOrder 等字段，逐字段兜底后再进 state。 */
function normalizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<Project>
  if (typeof item.id !== 'string' || typeof item.name !== 'string') return null
  return {
    id: item.id,
    name: item.name,
    sessionIds: Array.isArray(item.sessionIds) ? item.sessionIds.filter(id => typeof id === 'string') : [],
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowText(),
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowText(),
    systemPrompt: typeof item.systemPrompt === 'string' ? item.systemPrompt : undefined,
    sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : undefined,
  }
}

function normalizeSnapshots(raw: unknown): Record<string, SessionPromptSnapshot> {
  if (!raw || typeof raw !== 'object') return {}
  const result: Record<string, SessionPromptSnapshot> = {}
  Object.entries(raw as Record<string, unknown>).forEach(([sessionId, value]) => {
    const item = value as Partial<SessionPromptSnapshot> | null
    if (typeof sessionId !== 'string' || !item || typeof item.projectId !== 'string' || typeof item.systemPrompt !== 'string') return
    result[sessionId] = { projectId: item.projectId, systemPrompt: item.systemPrompt, createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowText() }
  })
  return result
}

function seedFiles(): ArtifactFile[] {
  return [
    { id: 'proj-top-xlsx', name: '天猫耶运动旗舰店_重点货号_20260819-20260825.xlsx', size: '42.0 KB', kind: 'XLSX', scope: 'project', projectId: 'project-top-products', createdAt: '2026-08-26 11:13', preview: '重点货号明细｜共 32 个 SKU｜按销售额倒序', available: true },
    { id: 'proj-top-html', name: 'TOP款现状分析报告.html', size: '293.6 KB', kind: 'HTML', scope: 'project', projectId: 'project-top-products', createdAt: '2026-08-26 11:13', preview: '<h2>TOP款经营分析</h2><p>共 32 个重点货号，头部 5 款贡献 61% 销售额。</p><p>建议关注退货率异常的 3 款。</p>', available: true },
    { id: 'proj-top-sales', name: '本月销售额环比拆解.xlsx', size: '96.8 KB', kind: 'XLSX', scope: 'project', projectId: 'project-top-products', createdAt: '2026-08-26 15:43', preview: '环比拆解｜流量 -3.2%｜转化 +1.1%｜客单价 -0.8%', available: true },
    { id: 'proj-week-pdf', name: '经营周报_第34周.pdf', size: '575.6 KB', kind: 'PDF', scope: 'project', projectId: 'project-weekly', createdAt: '2026-08-23 09:30', preview: '经营周报 第34周｜本周要点：库存周转、活动复盘、下周计划', available: true },
    { id: 'proj-week-doc', name: '会议待办汇总.md', size: '12.4 KB', kind: 'HTML', scope: 'project', projectId: 'project-weekly', createdAt: '2026-08-22 09:00', preview: '<h3>会议待办汇总</h3><ul><li>补齐库存周转口径</li><li>确认活动排期</li></ul>', available: true },
    { id: 'session-top-report', name: 'TOP款分析结论.pdf', size: '328.1 KB', kind: 'PDF', scope: 'session', sessionId: 'expert-top-status', createdAt: '2026-08-27 13:10', preview: 'TOP款分析结论｜头部集中度高｜建议优化长尾曝光', available: true },
    { id: 'session-top-table', name: 'TOP款明细.xlsx', size: '42.0 KB', kind: 'XLSX', scope: 'session', sessionId: 'expert-top-status', createdAt: '2026-08-27 13:10', preview: 'TOP款明细｜32 行', available: true },
    { id: 'session-default-html', name: '日程与待办汇总.html', size: '36.6 KB', kind: 'HTML', scope: 'session', sessionId: 'daily-default', createdAt: '2026-08-27 13:23', preview: '<h3>今日日程与待办</h3><p>已汇总授权范围内的 4 条日程与 6 条待办。</p>', available: true },
    { id: 'session-default-xlsx', name: '待办清单.xlsx', size: '18.2 KB', kind: 'XLSX', scope: 'session', sessionId: 'daily-default', createdAt: '2026-08-27 13:23', preview: '待办清单｜6 条', available: true },
    { id: 'session-query-brand-report', name: '2026-11-11 品牌中心销售日报.html', size: '293.6 KB', kind: 'HTML', scope: 'session', sessionId: 'query-brand-daily', createdAt: '2026-11-12 08:25', template: 'brand-daily', available: true },
    { id: 'session-query-brand-report-ko', name: '2026-11-11 브랜드센터 매출 일보.html', size: '291.2 KB', kind: 'HTML', scope: 'session', sessionId: 'query-brand-daily', createdAt: '2026-11-12 08:25', template: 'brand-daily', available: true },
    { id: 'proj-query-weekly-report', name: '11 月经营指标周报.html', size: '186.4 KB', kind: 'HTML', scope: 'project', projectId: 'project-weekly', createdAt: '2026-11-10 17:20', template: 'brand-daily', available: true },
    { id: 'proj-top-image', name: 'TOP款主图对照.png', size: '812.4 KB', kind: 'PNG', scope: 'project', projectId: 'project-top-products', category: 'image', createdAt: '2026-08-26 16:05', preview: '主图对照｜左：现主图 右：候选替换图', available: true },
    { id: 'proj-top-cloud', name: '耶运动旗舰店·钉钉经营台账', size: '—', kind: 'LINK', scope: 'project', projectId: 'project-top-products', category: 'cloud', createdAt: '2026-08-27 09:40', preview: 'https://alidocs.dingtalk.com/i/nodes/prototype-top-products', available: true },
    { id: 'session-broken', name: '历史对比草稿.pdf', size: '—', kind: 'PDF', scope: 'session', sessionId: 'daily-default', createdAt: '2026-08-26 10:00', available: false },
  ]
}

/**
 * 持久化条目向后兼容：早期数据没有 refKbId / refItemId（引用字段为本期新增），
 * 缺省即「非引用型条目」，不做失效判定；其余字段按类型校验后原样保留，不丢数据。
 */
export function normalizeProjectFile(raw: unknown): ArtifactFile | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<ArtifactFile>
  if (typeof item.id !== 'string' || typeof item.name !== 'string') return null
  return {
    id: item.id,
    name: item.name,
    size: typeof item.size === 'string' ? item.size : '—',
    kind: item.kind && ARTIFACT_KINDS.includes(item.kind) ? item.kind : 'HTML',
    scope: item.scope === 'project' ? 'project' : 'session',
    sessionId: typeof item.sessionId === 'string' ? item.sessionId : undefined,
    projectId: typeof item.projectId === 'string' ? item.projectId : undefined,
    category: item.category && RESOURCE_CATEGORIES.includes(item.category) ? item.category : undefined,
    refKbId: typeof item.refKbId === 'string' ? item.refKbId : undefined,
    refItemId: typeof item.refItemId === 'string' ? item.refItemId : undefined,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowText(),
    preview: typeof item.preview === 'string' ? item.preview : undefined,
    template: item.template === 'brand-daily' ? 'brand-daily' : undefined,
    available: typeof item.available === 'boolean' ? item.available : undefined,
  }
}

function load(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { projects: seedProjects(), files: seedFiles(), promptSnapshots: {} }
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects.map(normalizeProject).filter((item): item is Project => !!item) : seedProjects(),
      files: Array.isArray(parsed.files) ? parsed.files.map(normalizeProjectFile).filter((item): item is ArtifactFile => !!item) : seedFiles(),
      promptSnapshots: normalizeSnapshots(parsed.promptSnapshots),
    }
  } catch {
    return { projects: seedProjects(), files: seedFiles(), promptSnapshots: {} }
  }
}

function createProjectsStore() {
  const initial = load()
  const projects = ref<Project[]>(initial.projects)
  const files = ref<ArtifactFile[]>(initial.files)
  const promptSnapshots = ref<Record<string, SessionPromptSnapshot>>(initial.promptSnapshots ?? {})
  const activeProjectId = ref('')

  watch([projects, files, promptSnapshots], () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects: projects.value, files: files.value, promptSnapshots: promptSnapshots.value })) } catch { /* 原型内存态 */ }
  }, { deep: true })

  const projectList = computed(() => {
    const manual = projects.value.some(project => typeof project.sortOrder === 'number')
    if (manual) {
      return [...projects.value].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || b.id.localeCompare(a.id))
    }
    return [...projects.value].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id))
  })

  /**
   * 手动移动项目：先把当前展示顺序固化成 sortOrder，再把目标项目挪到新位置。
   * 移动不算项目活跃信号，不刷新 updatedAt；一旦手动排过序，项目区就以手动顺序为准。
   */
  function moveProject(id: string, direction: ProjectMoveDirection) {
    const ordered = projectList.value
      .map(project => projects.value.find(item => item.id === project.id))
      .filter((item): item is Project => !!item)
    const index = ordered.findIndex(project => project.id === id)
    if (index < 0) return
    const [moved] = ordered.splice(index, 1)
    if (!moved) return
    const target = direction === 'up' ? Math.max(0, index - 1)
      : direction === 'down' ? Math.min(ordered.length, index + 1)
      : direction === 'top' ? 0
      : ordered.length
    ordered.splice(target, 0, moved)
    ordered.forEach((project, position) => { project.sortOrder = position })
  }

  function projectOfSession(sessionId: string): Project | undefined {
    return projects.value.find(project => project.sessionIds.includes(sessionId))
  }

  function sessionFiles(sessionId: string): ArtifactFile[] {
    return files.value.filter(file => file.scope === 'session' && file.sessionId === sessionId)
  }

  function projectSharedFiles(projectId: string): ArtifactFile[] {
    return files.value.filter(file => file.scope === 'project' && file.projectId === projectId)
  }

  function artifactsForSession(sessionId: string): { session: ArtifactFile[]; project: ArtifactFile[]; projectName: string } {
    const project = projectOfSession(sessionId)
    return {
      session: sessionFiles(sessionId),
      project: project ? projectSharedFiles(project.id) : [],
      projectName: project?.name ?? '',
    }
  }

  /** 同层级重名判定范围：除自身以外的全部项目。 */
  function validateName(rawName: string, excludeProjectId?: string): ProjectNameValidation {
    const siblingNames = projects.value.filter(item => item.id !== excludeProjectId).map(item => item.name)
    return validateProjectName(rawName, siblingNames)
  }

  /** R1：不再在空值时静默回落「未命名项目」，校验不通过直接返回原因。 */
  function createProject(name: string): ProjectCreateResult {
    const check = validateName(name)
    if (!check.ok) return check
    const project: Project = {
      id: nextProjectId(projects.value),
      name: name.trim(),
      sessionIds: [],
      createdAt: nowText(),
      updatedAt: nowText(),
    }
    projects.value = [project, ...projects.value]
    activeProjectId.value = project.id
    return { ok: true, project }
  }

  function renameProject(id: string, name: string): ProjectNameValidation {
    const project = projects.value.find(item => item.id === id)
    if (!project) return { ok: false, reason: 'not_found' }
    const check = validateName(name, id)
    if (!check.ok) return check
    project.name = name.trim()
    project.updatedAt = nowText()
    return { ok: true }
  }

  /**
   * R8：项目提示词只落库与计数，本期不设前端长度上限。
   * 不刷新 updatedAt（修复高危副作用）：侧栏项目卡片按 updatedAt 倒序排列，
   * 编辑提示词期间逐字符写该字段会让卡片每击一键就跳动重排；提示词编辑不算项目活跃信号，
   * 活跃信号仍由改名、会话移入移出、资源池增删维护。
   */
  function setProjectSystemPrompt(id: string, systemPrompt: string) {
    const project = projects.value.find(item => item.id === id)
    if (!project) return
    project.systemPrompt = systemPrompt
  }

  /**
   * R4：删除项目 = 项目分组、项目提示词（含已固化的会话提示词快照）与资源池文件一并清除；
   * 项目内会话保留，归属随项目分组消失而清空，即移回侧栏「最近会话」。不设回收站、不提供撤销。
   */
  function removeProject(id: string) {
    projects.value = projects.value.filter(item => item.id !== id)
    files.value = files.value.filter(file => !(file.scope === 'project' && file.projectId === id))
    promptSnapshots.value = Object.fromEntries(
      Object.entries(promptSnapshots.value).filter(([, snapshot]) => snapshot.projectId !== id),
    )
    if (activeProjectId.value === id) activeProjectId.value = ''
  }

  /** R6：会话移入/移出只变更归属，不动会话历史消息，也不把会话内文件灌进资源池。 */
  function addSessionToProject(sessionId: string, projectId: string) {
    projects.value.forEach(project => {
      project.sessionIds = project.sessionIds.filter(id => id !== sessionId)
    })
    const target = projects.value.find(project => project.id === projectId)
    if (!target) return
    target.sessionIds = [...target.sessionIds, sessionId]
    target.updatedAt = nowText()
  }

  function removeSessionFromProject(sessionId: string) {
    projects.value.forEach(project => {
      if (project.sessionIds.includes(sessionId)) {
        project.sessionIds = project.sessionIds.filter(id => id !== sessionId)
        project.updatedAt = nowText()
      }
    })
  }

  function addFileToProject(projectId: string, file: Omit<ArtifactFile, 'id' | 'scope' | 'projectId' | 'createdAt'>) {
    files.value = [{
      ...file,
      id: nextArtifactFileId(files.value),
      scope: 'project',
      projectId,
      createdAt: nowText(),
      available: file.available ?? true,
    }, ...files.value]
    const project = projects.value.find(item => item.id === projectId)
    if (project) project.updatedAt = nowText()
  }

  /** R9：资源池内条目删除不弹二次确认，调用方直接删。 */
  function removeProjectFile(fileId: string) {
    files.value = files.value.filter(file => !(file.scope === 'project' && file.id === fileId))
  }

  /** R7：仅「项目内新建会话」写入快照；移入与存量会话永远没有快照。 */
  function putSessionPromptSnapshot(sessionId: string, projectId: string, systemPrompt: string) {
    if (!sessionId || !projectId || !systemPrompt.trim()) return
    promptSnapshots.value = { ...promptSnapshots.value, [sessionId]: { projectId, systemPrompt, createdAt: nowText() } }
  }

  function sessionPromptSnapshot(sessionId: string): SessionPromptSnapshot | undefined {
    return promptSnapshots.value[sessionId]
  }

  function defaultSessionArtifacts(sessionId: string) {
    if (sessionFiles(sessionId).length) return
    files.value = [
      { id: `session-${sessionId}-html`, name: '本次会话分析结果.html', size: '36.6 KB', kind: 'HTML', scope: 'session', sessionId, createdAt: nowText(), preview: '<h3>本次会话分析结果</h3><p>原型演示产物，可切换标签连续查看。</p>', available: true },
      { id: `session-${sessionId}-report`, name: '2026-11-11 品牌中心销售日报.html', size: '293.6 KB', kind: 'HTML', scope: 'session', sessionId, createdAt: '2026-11-12 08:25', template: 'brand-daily', available: true },
      { id: `session-${sessionId}-xlsx`, name: '本次会话数据明细.xlsx', size: '24.8 KB', kind: 'XLSX', scope: 'session', sessionId, createdAt: nowText(), preview: '本次会话数据明细｜原型演示产物', available: true },
      ...files.value,
    ]
  }

  return {
    projects, files, activeProjectId, projectList, promptSnapshots,
    projectOfSession, sessionFiles, projectSharedFiles, artifactsForSession,
    validateName, createProject, renameProject, removeProject, setProjectSystemPrompt, moveProject,
    addSessionToProject, removeSessionFromProject, addFileToProject, removeProjectFile,
    putSessionPromptSnapshot, sessionPromptSnapshot, defaultSessionArtifacts,
  }
}

type ProjectsStore = UnwrapNestedRefs<ReturnType<typeof createProjectsStore>>
let projectsInstance: ProjectsStore | null = null
/** 模块级单例：原型在无 Pinia 的测试环境里也能渲染。 */
export function useProjectsStore(): ProjectsStore {
  if (!projectsInstance) projectsInstance = reactive(createProjectsStore())
  return projectsInstance
}
