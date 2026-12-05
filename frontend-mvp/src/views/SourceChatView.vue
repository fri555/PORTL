<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, nextTick, watch } from 'vue'
import { useRoute, useRouter, isNavigationFailure } from 'vue-router'
import { ElMessage } from 'element-plus'
import { copyTextWithTimeout } from '@/utils/copyText'
import { homeDraft } from '@/composables/useHomeDraft'
import { recordExpertSuccessfulSend, expertRecentUserId } from '@/utils/expertSendRecent'
import { X } from 'lucide-vue-next'
import SourceChatSidebar from '@/components/chat/source-clone/SourceChatSidebar.vue'
import SourceChatHome from '@/components/chat/source-clone/SourceChatHome.vue'
import SourceChatDetail from '@/components/chat/source-clone/SourceChatDetail.vue'
import ProjectDetailPanel from '@/components/chat/source-clone/ProjectDetailPanel.vue'
import ConversationSearchDialog from '@/components/chat/source-clone/ConversationSearchDialog.vue'
import {
  PROJECT_NAME_ISSUE_LABEL,
  PROJECT_NAME_MAX_LENGTH,
  composeSessionSystemPrompt,
  projectNameLength,
  useProjectsStore,
  type ProjectNameIssue,
} from '@/stores/projects'
import { useAIChat } from '@/composables/useAIChat'
import { getHistoricalExpert } from '@/utils/expertPrototypeStore'
import { listPrototypeChatSessions, rememberPrototypeChatSession, removePrototypeChatSession, type PrototypeChatSession, type PrototypeChatMode } from '@/utils/prototypeChatStore'

const route = useRoute()
const sidebar = ref<InstanceType<typeof SourceChatSidebar> | null>(null)
const router = useRouter()
const sidebarOpen = ref(route.query.sidebar === '1' || (route.query.sidebar !== '0' && typeof window !== 'undefined' && window.innerWidth > 900))
const shareOpen = ref(route.query.share === '1' || route.query.copyFallback === '1')
const copyFallbackOpen = ref(route.query.copyFallback === '1')
const searchOpen = ref(false)
const suppressSidebarSelection = ref(false)
const renameSessionId = ref('')
const renameValue = ref('')
const deleteSessionId = ref('')
const activeMode = ref<PrototypeChatMode>('daily')
const activeExpertId = ref('')
const sessionId = computed(() => String(route.params.sessionId ?? ''))
const projectId = computed(() => String(route.query.project ?? ''))
const isProjectView = computed(() => Boolean(projectId.value))
const isDetail = computed(() => Boolean(sessionId.value))
const projectsStore = useProjectsStore()
/** 新建与重命名共用一个表单弹窗：R1 的校验规则直接取 store 返回结果，视图层不重复实现。 */
const projectFormOpen = ref(false)
const projectFormMode = ref<'create' | 'rename'>('create')
const projectFormId = ref('')
/** 从任务「移动 › 新建项目」进来时记下任务 id，项目建好后要把它一并移入。 */
const pendingMoveSessionId = ref('')
const projectNameDraft = ref('')
const projectNameTouched = ref(false)
const projectNameChars = computed(() => projectNameLength(projectNameDraft.value))
const projectNameIssue = computed<ProjectNameIssue | ''>(() => {
  const check = projectsStore.validateName(projectNameDraft.value, projectFormId.value || undefined)
  return check.ok ? '' : check.reason ?? 'empty'
})
const projectNameError = computed(() => (projectNameIssue.value ? PROJECT_NAME_ISSUE_LABEL[projectNameIssue.value] : ''))
const projectFormValid = computed(() => !projectNameIssue.value)
const projectFormSubtitle = computed(() => {
  if (projectFormMode.value === 'rename') return `名称最多 ${PROJECT_NAME_MAX_LENGTH} 个字符，不能与已有项目重名。`
  return pendingMoveSessionId.value ? '创建后会把所选任务移入该项目。' : '把相关任务归到同一个项目，方便找回和继续。'
})
const deleteProjectTarget = ref('')
/** 删除确认弹窗只需会话数量；N 为 0 时该行仍显示。 */
const deleteProjectStats = computed(() => {
  const project = projectsStore.projects.find(item => item.id === deleteProjectTarget.value)
  return {
    sessions: project?.sessionIds.length ?? 0,
  }
})
const currentSession = ref<PrototypeChatSession | null>(null)
const localSessions = ref(listPrototypeChatSessions())
const currentApprovalMode = computed(() => currentSession.value?.approvalMode ?? 'default')
function nowLabel() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date())
}
watch(() => [sessionId.value, route.query.agent, route.query.prompt, route.query.approvalMode], () => {
  if (!sessionId.value) {
    currentSession.value = null
    activeMode.value = 'daily'
    activeExpertId.value = ''
    return
  }
  currentSession.value = rememberPrototypeChatSession({
    id: sessionId.value,
    approvalMode: route.query.approvalMode === 'autonomous' ? 'autonomous' : 'default',
    agentId: String(route.query.agent ?? ''),
    prompt: String(route.query.prompt ?? ''),
    mode: /expert|bswjqns/.test(sessionId.value) ? 'expert' : 'daily',
    timestamp: nowLabel(),
    createdLocally: false,
  })
  // 键空间口径：提示词快照 key ＝界面会话 id（路由 /chat/:sessionId）。重新打开项目内新建的会话时，
  // 用同一 id 找回 useAIChat 会话并置为当前，发消息路径才能继续命中快照（刷新/切换会话后不断链）。
  if (projectsStore.sessionPromptSnapshot(sessionId.value)) useAIChat().ensureConversation(sessionId.value)
  localSessions.value = listPrototypeChatSessions()
}, { immediate: true })

function openSession(id: string) {
  shareOpen.value = false
  suppressSidebarSelection.value = false
  router.push(`/chat/${id}`)
}
const homeSendPending = ref(false)
async function handleHomeSend(prompt: string, approvalMode: 'default' | 'autonomous') {
  if (homeSendPending.value) return
  homeSendPending.value = true
  const expert = activeMode.value === 'expert' && !!activeExpertId.value
  const prefix = expert ? 'expert-plan' : /钉钉|待办|日程|消息/.test(prompt) ? 'dws-action' : 'daily-auth'
  const id = prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)
  const sentExpertId = expert ? activeExpertId.value : ''
  const sentUserId = expertRecentUserId()
  try {
    rememberPrototypeChatSession({
      id, prompt, approvalMode, agentId: sentExpertId,
      mode: activeMode.value, timestamp: nowLabel(), createdLocally: true,
    })
    localSessions.value = listPrototypeChatSessions()
    const failure = await router.push({ path: '/chat/' + id })
    if (isNavigationFailure(failure) || router.currentRoute.value.path !== '/chat/' + id) {
      removePrototypeChatSession(id)
      localSessions.value = listPrototypeChatSessions()
      if (!homeDraft.value) homeDraft.value = prompt
      return
    }
    if (sentExpertId) recordExpertSuccessfulSend(sentExpertId, sentUserId)
  } catch {
    removePrototypeChatSession(id)
    localSessions.value = listPrototypeChatSessions()
    if (!homeDraft.value) homeDraft.value = prompt
    ElMessage.error('发送未成功，请重试')
  } finally { homeSendPending.value = false }
}
function newChat() {
  homeDraft.value = ''
  shareOpen.value = false
  router.push('/chat')
}
function openFiles() {
  router.push('/files')
}
function openNewProject(pendingSessionId = '') {
  projectFormMode.value = 'create'
  projectFormId.value = ''
  pendingMoveSessionId.value = pendingSessionId
  projectNameDraft.value = ''
  projectNameTouched.value = true
  projectFormOpen.value = true
}
function openRenameProject(id: string) {
  const project = projectsStore.projects.find(item => item.id === id)
  if (!project) return
  projectFormMode.value = 'rename'
  projectFormId.value = id
  projectNameDraft.value = project.name
  projectNameTouched.value = true
  projectFormOpen.value = true
}
function closeProjectForm() {
  projectFormOpen.value = false
  projectFormId.value = ''
  pendingMoveSessionId.value = ''
  projectNameDraft.value = ''
  projectNameTouched.value = false
}
function submitProjectForm() {
  projectNameTouched.value = true
  const name = projectNameDraft.value.trim()
  if (projectFormMode.value === 'rename') {
    const result = projectsStore.renameProject(projectFormId.value, name)
    if (!result.ok) return
    closeProjectForm()
    return
  }
  const result = projectsStore.createProject(name)
  if (!result.ok || !result.project) return
  const project = result.project
  const pendingSessionId = pendingMoveSessionId.value
  closeProjectForm()
  if (pendingSessionId) projectsStore.addSessionToProject(pendingSessionId, project.id)
  // M3：新建后只在侧栏展开这个项目，不跳转项目主页。
  sidebar.value?.expandProject(project.id)
}
function closeProject() { router.push('/chat') }
/** R7：智能体原系统提示词的实际装配点——会话选了专家时取该专家已发布的 systemPrompt，否则回落到聊天配置里的默认系统提示词。 */
function resolveAgentSystemPrompt(agentId: string): string {
  const expert = agentId ? getHistoricalExpert(agentId) : null
  return expert?.systemPrompt?.trim() || useAIChat().config.value.systemPrompt.trim()
}
function newSessionInProject(id: string) {
  // 键空间唯一可信来源：sessionKey 同时作为界面会话 id（路由 /chat/:sessionId）、
  // 提示词快照 key 与发消息一侧 useAIChat 会话 id（ensureConversation 建档），三者同值。
  const sessionKey = 'project-chat-' + Date.now().toString(36)
  // 创建时的「选中专家」口径与首页发消息一致：专家 id 经 URL query.agent 带入（分享链接、专家入口都走这条路由）。
  const agentId = String(route.query.agent ?? '')
  rememberPrototypeChatSession({
    id: sessionKey, prompt: '项目内新建对话', approvalMode: 'default',
    agentId, mode: 'daily', timestamp: nowLabel(), createdLocally: true,
  })
  projectsStore.addSessionToProject(sessionKey, id)
  // 只给「项目内新建」的会话固化提示词快照；移入的存量会话没有快照，因此不会被追加，也无开关。
  const projectPrompt = projectsStore.projects.find(item => item.id === id)?.systemPrompt ?? ''
  if (projectPrompt.trim()) {
    // 装配口径：选了专家用该专家已发布的 systemPrompt，否则用默认系统提示词，再拼项目补充段。
    projectsStore.putSessionPromptSnapshot(sessionKey, id, composeSessionSystemPrompt(resolveAgentSystemPrompt(agentId), projectPrompt))
    // 接通读端：项目会话创建时即以快照 key 建立 useAIChat 会话并置为当前，
    // 发消息路径（useWorkspaceChat.handleSend / sendMessage 缺省取当前会话 id）无需外部传参就能命中。
    useAIChat().ensureConversation(sessionKey, '项目内新建对话')
  }
  localSessions.value = listPrototypeChatSessions()
  router.push(agentId ? { path: '/chat/' + sessionKey, query: { agent: agentId } } : '/chat/' + sessionKey)
}
function askDeleteProject(id: string) { deleteProjectTarget.value = id }
function confirmDeleteProject() {
  projectsStore.removeProject(deleteProjectTarget.value)
  deleteProjectTarget.value = ''
  router.push('/chat')
}
function openRename(id: string) {
  renameSessionId.value = id
  renameValue.value = id.includes('expert') ? '你能做什么' : '获取下我钉钉上相关信息'
}
function saveRename() {
  renameSessionId.value = ''
}
function confirmDelete() {
  sidebar.value?.removeSession(deleteSessionId.value)
  removePrototypeChatSession(deleteSessionId.value)
  localSessions.value = listPrototypeChatSessions()
  if (sessionId.value === deleteSessionId.value) router.push('/chat')
  deleteSessionId.value = ''
}
const copyBusy = ref(false)
let copyAttempt = 0
function closeCopyFallback() { copyAttempt++; copyBusy.value=false; copyFallbackOpen.value=false }
watch(sessionId, closeCopyFallback)
const manualLinkInput = ref<HTMLInputElement | null>(null)
const shareLink = computed(
  () =>
    new URL(
      router.resolve({
        path: sessionId.value ? `/chat/${sessionId.value}` : '/chat',
        query: sessionId.value ? {
          ...(currentSession.value?.agentId ? { agent: currentSession.value.agentId, prompt: currentSession.value.prompt } : {}),
          approvalMode: currentApprovalMode.value,
        } : {},
      }).href,
      window.location.origin,
    ).href,
)
async function copyShareLink() {
  if (copyBusy.value) return
  copyBusy.value = true
  const attempt=++copyAttempt
  try {
    await copyTextWithTimeout(shareLink.value)
    if(attempt!==copyAttempt) return
    copyFallbackOpen.value = false
    ElMessage.success('原型页面链接已复制')
  } catch {
    if(attempt!==copyAttempt) return
    copyFallbackOpen.value = true
    await nextTick()
    manualLinkInput.value?.focus()
    manualLinkInput.value?.select()
  } finally {
    if(attempt===copyAttempt) copyBusy.value = false
  }
}
function openSearchResult(id: string, messageId?: string) {
  searchOpen.value = false
  suppressSidebarSelection.value = true
  router.push({ path: `/chat/${id}`, query: messageId ? { message: messageId } : {} })
}

function handleHeaderAction(event: Event) {
  const action = (event as CustomEvent<'new' | 'search' | 'toggle-sidebar'>).detail
  if (action === 'new') newChat()
  if (action === 'search') searchOpen.value = true
  if (action === 'toggle-sidebar') sidebarOpen.value = !sidebarOpen.value
}

// Expert center forwards to the existing dialog; a URL never confirms deletion.
watch(() => [route.query.action, route.query.target, route.query.sidebar, route.query.share], () => {
  if (route.query.sidebar === '1' || route.query.sidebar === '0') sidebarOpen.value = route.query.sidebar === '1'
  if (route.query.share === '1') shareOpen.value = true
  const target = typeof route.query.target === 'string' ? route.query.target : ''
  if (route.query.action === 'search') searchOpen.value = true
  if (target && route.query.action === 'rename') openRename(target)
  if (target && route.query.action === 'delete') deleteSessionId.value = target
}, { immediate: true })

watch(sidebarOpen, isOpen => {
  window.dispatchEvent(new CustomEvent('tianma:chat-sidebar-state', { detail: !isOpen }))
}, { immediate: true })

onMounted(() => window.addEventListener('tianma:chat-action', handleHeaderAction))
onBeforeUnmount(() => {
  copyAttempt++
  window.removeEventListener('tianma:chat-action', handleHeaderAction)
  window.dispatchEvent(new CustomEvent('tianma:chat-sidebar-state', { detail: false }))
})
</script>

<template>
  <main class="source-chat-view">
    <SourceChatSidebar
      ref="sidebar"
      class="source-chat-sidebar-pane"
      v-show="sidebarOpen"
      :active-session-id="suppressSidebarSelection ? '' : sessionId"
      :active-project-id="projectId"
      :collapsed="!sidebarOpen"
      :additional-sessions="localSessions.filter(item => item.createdLocally).map(item => ({ id: item.id, title: item.prompt, timestamp: item.timestamp, mode: item.mode }))"
      @collapse="sidebarOpen = false"
      @expand="sidebarOpen = true"
      @search="searchOpen = true"
      @new-chat="newChat"
      @new-project="openNewProject"
      @new-session-in-project="newSessionInProject"
      @rename-project="openRenameProject"
      @delete-project="askDeleteProject"
      @open-session="openSession"
      @open-files="openFiles"
      @rename-session="openRename"
      @delete-session="(id) => (deleteSessionId = id)"
    />
    <section class="source-chat-main" :class="{ 'source-chat-main--full': !sidebarOpen }">
      <ProjectDetailPanel
        v-if="isProjectView"
        :key="projectId"
        :project-id="projectId"
        @close="closeProject"
        @open-session="openSession"
        @new-session="newSessionInProject"
        @delete-project="askDeleteProject"
      />
      <SourceChatHome
        v-else-if="!isDetail"
        :key="'home-' + route.fullPath"
        :initial-mode="String(route.query.mode ?? '')"
        :initial-agent-id="String(route.query.agent ?? '')"
        :initial-prompt="String(route.query.prompt ?? '')"
        :initial-approval-mode="'default'"
        @send="handleHomeSend"
        @mode-changed="
          (mode) => {
            activeMode = mode
            if (mode !== 'expert') activeExpertId = ''
          }
        "
        @expert-selected="(id) => (activeExpertId = id)"
      />
      <SourceChatDetail
        v-else
        :key="sessionId"
        :session-id="sessionId"
        :agent-id="currentSession?.agentId || ''"
        :initial-prompt="currentSession?.prompt || ''"
        :approval-mode="currentApprovalMode"
        :persist-state="!route.query.planState"
        @share="shareOpen = true"
      />
    </section>
    <div v-if="shareOpen" class="share-bar" data-testid="share-bar">
      <button type="button" :disabled="copyBusy" @click="copyShareLink">
        {{ copyBusy ? '正在复制…' : '复制链接' }}</button
      ><button type="button">发送到钉钉</button>
      <button type="button" aria-label="关闭分享" title="关闭" @click="shareOpen = false; closeCopyFallback()">×</button>
    </div>

    <Teleport to="body">
      <ConversationSearchDialog
        v-if="searchOpen"
        @close="searchOpen = false"
        @open="openSearchResult"
        @new-chat="searchOpen = false; newChat()"
      />
      <div v-if="projectFormOpen" class="chat-dialog-overlay" @mousedown.self="closeProjectForm">
        <section class="action-dialog" role="dialog" aria-modal="true" :aria-label="projectFormMode === 'rename' ? '重命名项目' : '新建项目'">
          <header>
            <strong>{{ projectFormMode === 'rename' ? '重命名项目' : '新建项目' }}</strong>
            <span class="dialog-subtitle">{{ projectFormSubtitle }}</span>
            <button type="button" aria-label="关闭" @click="closeProjectForm"><X :size="18" /></button>
          </header>
          <label class="dialog-field">
            <span>项目名称</span>
            <div class="dialog-field__control">
              <input
                v-model="projectNameDraft"
                autofocus
                :maxlength="PROJECT_NAME_MAX_LENGTH"
                placeholder="例如：耶运动旗舰店经营分析"
                aria-label="项目名称"
                :class="{ 'is-invalid': projectNameTouched && !projectFormValid }"
                :aria-invalid="projectNameTouched && !projectFormValid ? 'true' : 'false'"
                @input="projectNameTouched = true"
                @keyup.enter="submitProjectForm"
              />
              <span class="dialog-field__count" data-testid="project-name-count">{{ projectNameChars }} / {{ PROJECT_NAME_MAX_LENGTH }}</span>
            </div>
          </label>
          <p v-if="projectNameTouched && projectNameError" class="dialog-error" role="alert" data-testid="project-name-error">{{ projectNameError }}</p>
          <footer>
            <button type="button" @click="closeProjectForm">取消</button>
            <button class="primary" type="button" :disabled="!projectFormValid" data-testid="project-form-submit" @click="submitProjectForm">{{ projectFormMode === 'rename' ? '保存' : '创建' }}</button>
          </footer>
        </section>
      </div>
      <div v-if="deleteProjectTarget" class="chat-dialog-overlay" @mousedown.self="deleteProjectTarget = ''">
        <section class="action-dialog" role="alertdialog" aria-modal="true" aria-label="删除项目确认">
          <header><strong>删除项目</strong><button type="button" aria-label="关闭" @click="deleteProjectTarget = ''"><X :size="18" /></button></header>
          <p class="dialog-danger" data-testid="delete-project-desc">删除后该项目将被删除，项目内的任务将保留并移入最近。此操作不可撤销。</p>
          <p class="dialog-hint" data-testid="delete-project-count">本项目包含 {{ deleteProjectStats.sessions }} 个任务</p>
          <footer><button type="button" @click="deleteProjectTarget = ''">取消</button><button class="danger" type="button" data-testid="delete-project-confirm" @click="confirmDeleteProject">删除项目</button></footer>
        </section>
      </div>
      <div
        v-if="copyFallbackOpen"
        class="chat-dialog-overlay"
        @mousedown.self="closeCopyFallback"
      >
        <section
          class="action-dialog copy-fallback"
          role="dialog"
          aria-modal="true"
          aria-label="手动复制链接"
        >
          <header>
            <strong>浏览器未允许自动复制</strong
            ><button type="button" aria-label="关闭" @click="closeCopyFallback">
              <X :size="18" />
            </button>
          </header>
          <p>
            自动复制失败或超时，请手动复制，也可以重试。此链接仅用于打开本机原型页面；正式分享需由服务端生成可访问链接。
          </p>
          <input
            readonly
            :value="shareLink"
            ref="manualLinkInput"
            aria-label="分享链接"
            @focus="($event.target as HTMLInputElement).select()"
          />
          <footer>
            <button type="button" :disabled="copyBusy" @click="copyShareLink">重试复制</button
            ><button type="button" @click="closeCopyFallback">关闭</button>
          </footer>
        </section>
      </div>
      <div
        v-if="renameSessionId"
        class="chat-dialog-overlay"
        @mousedown.self="renameSessionId = ''"
      >
        <section class="action-dialog" role="dialog" aria-modal="true" aria-label="重命名任务">
          <header>
            <strong>重命名</strong
            ><button
              type="button"
              aria-label="关闭重命名"
              title="关闭"
              @click="renameSessionId = ''"
            >
              <X :size="18" />
            </button>
          </header>
          <input v-model="renameValue" autofocus aria-label="任务名称" />
          <footer>
            <button type="button" @click="renameSessionId = ''">取消</button
            ><button
              class="primary"
              type="button"
              :disabled="!renameValue.trim()"
              @click="saveRename"
            >
              确定
            </button>
          </footer>
        </section>
      </div>
      <div
        v-if="deleteSessionId"
        class="chat-dialog-overlay"
        @mousedown.self="deleteSessionId = ''"
      >
        <section class="action-dialog" role="alertdialog" aria-modal="true" aria-label="删除任务">
          <header>
            <strong>删除任务</strong
            ><button
              type="button"
              aria-label="关闭删除确认"
              title="关闭"
              @click="deleteSessionId = ''"
            >
              <X :size="18" />
            </button>
          </header>
          <p>删除后将无法恢复，确定删除该任务吗？</p>
          <footer>
            <button type="button" @click="deleteSessionId = ''">取消</button
            ><button class="danger" type="button" @click="confirmDelete">删除</button>
          </footer>
        </section>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
.source-chat-view {
  position: relative;
  display: flex;
  height: 100%;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  background: #f9fafb;
}
.source-chat-main {
  position: relative;
  min-width: 0;
  flex: 1;
  margin: 0 8px 8px 0;
  overflow: hidden;
  border: 1px solid #edeef1;
  border-radius: 12px;
  background: #fff;
  box-sizing: border-box;
}
.source-chat-main--full {
  width: 100%;
}
.share-bar {
  position: absolute;
  z-index: 60;
  right: 0;
  bottom: 0;
  left: 270px;
  display: flex;
  height: 76px;
  align-items: center;
  justify-content: center;
  gap: 34px;
  border-top: 1px solid #e6e6e6;
  background: #fff;
  box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.05);
}
.share-bar button {
  border: 0;
  background: transparent;
  font: 14px inherit;
  cursor: pointer;
}
.share-bar button:last-child {
  position: absolute;
  right: 28px;
  font-size: 28px;
  color: #777;
}
@media (max-width: 900px) {
  .source-chat-sidebar-pane {
    position: absolute;
    z-index: 80;
    inset: 0 auto 0 0;
  }
  .source-chat-main {
    width: 100%;
    flex: 1 1 100%;
  }
}
@media (max-width: 760px) {
  .source-chat-view {
    height: 100%;
  }
  .source-chat-main {
    margin: 0;
    border: 0;
    border-radius: 0;
  }
  .share-bar {
    left: 0;
  }
}
.chat-dialog-overlay {
  position: fixed;
  z-index: 700;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 14vh;
  background: rgba(0, 0, 0, 0.28);
  font-family: var(--figma-font-family);
}
.search-dialog,
.action-dialog {
  width: min(520px, calc(100vw - 24px));
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 18px 55px rgba(0, 0, 0, 0.2);
}
.search-dialog {
  padding: 14px;
}
.search-dialog header {
  display: flex;
  height: 42px;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid #eee;
}
.search-dialog input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  font-size: 14px;
}
.search-dialog header button,
.action-dialog header button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
}
.search-dialog p {
  margin: 16px 6px 8px;
  color: #999;
  font-size: 12px;
}
.search-dialog > button {
  display: block;
  width: 100%;
  height: 42px;
  border: 0;
  border-radius: 8px;
  background: #fff;
  padding: 0 10px;
  text-align: left;
}
.search-dialog > button:hover {
  background: #f6f6f6;
}
.action-dialog {
  width: min(420px, calc(100vw - 24px));
  padding: 20px 22px;
}
.action-dialog header {
  display: flex;
  align-items: center;
  gap: 10px;
}
.action-dialog header button {
  margin-left: auto;
}
.dialog-subtitle {
  min-width: 0;
  flex: 1;
  color: #8a9099;
  font-size: 12px;
  line-height: 18px;
}
.action-dialog input {
  box-sizing: border-box;
  width: 100%;
  height: 40px;
  margin-top: 18px;
  border: 1px solid #ddd;
  border-radius: 8px;
  padding: 0 11px;
}
.action-dialog p {
  margin: 18px 0;
  color: #555;
  font-size: 14px;
}
.action-dialog footer {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
  margin-top: 22px;
}
.action-dialog footer button {
  height: 32px;
  min-width: 68px;
  border: 1px solid #ddd;
  border-radius: 8px;
  background: #fff;
}
.action-dialog footer .primary {
  border-color: #111;
  background: #111;
  color: #fff;
}
.action-dialog footer .danger {
  border-color: #df342e;
  background: #df342e;
  color: #fff;
}

/* 项目模式弹窗 */
.dialog-field { display: grid; gap: 6px; margin: 16px 0 8px; }
.dialog-field span { color: #8a9099; font-size: 12px; }
.dialog-field__control { position: relative; }
.dialog-field__control input { margin-top: 0; padding-right: 58px; }
.dialog-field .dialog-field__count { position: absolute; top: 50%; right: 11px; transform: translateY(-50%); color: #a0a5ad; font-size: 11px; font-variant-numeric: tabular-nums; pointer-events: none; }
.dialog-field input.is-invalid { border-color: #df342e; }
.dialog-error { margin: 0 0 4px; color: #df342e; font-size: 12px; line-height: 18px; }
.dialog-danger { margin: 18px 0 8px; color: #333; font-size: 13px; line-height: 21px; }
.dialog-field input, .dialog-field select { box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px; border: 1px solid #dfe2e7; border-radius: 8px; color: #333; background: #fff; font-size: 13px; }
.dialog-hint { margin: 12px 0; color: #8a9099; font-size: 12px; line-height: 19px; }
</style>

