<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowRight,
  BookOpen,
  FileText,
  FileSpreadsheet,
  Presentation,
  Image,
  File,
  ChevronDown,
  CheckCircle2,
  MessageSquareText,
  MessageCircle,
  Search,
  X,
} from 'lucide-vue-next'
import { isExpertAvailable } from '@/composables/useExpertCatalog'
import { FIXED_USAGE_NOTICE, usageFormFromContent } from '@/utils/agentUsage'
import { ElDialog, ElMessageBox, ElNotification } from 'element-plus'
import { homeDraft } from '@/composables/useHomeDraft'
import ExpertSystemTags from '@/components/expert/ExpertSystemTags.vue'
import { expertDateLabel, expertFileFormats, expertKnowledgeEntries, expertMatchesSearch, expertSystemTags } from '@/utils/expertPresentation'
import SourceChatSidebar from '@/components/chat/source-clone/SourceChatSidebar.vue'
import { listPrototypeChatSessions } from '@/utils/prototypeChatStore'
import { expertAgents as agents } from '@/utils/expertPrototypeStore'
import type { Agent, AgentCategory } from '@/types/agent'
import { AGENT_CATEGORY_META } from '@/types/agent'

const route = useRoute()
const router = useRouter()
const sidebarOpen = ref(route.query.sidebar !== '0')
const localSessions = ref(listPrototypeChatSessions())
const additionalSessions = computed(() => localSessions.value.filter(item => item.createdLocally).map(item => ({ id: item.id, title: item.prompt, timestamp: item.timestamp, mode: item.mode })))
function openChatAction(action: 'new' | 'search' | 'session' | 'share' | 'rename' | 'delete', id = '') {
  if (action === 'new') homeDraft.value = ''
  const query: Record<string, string> = { sidebar: sidebarOpen.value ? '1' : '0' }
  if (action === 'search' || action === 'rename' || action === 'delete') query.action = action
  if (action === 'rename' || action === 'delete') query.target = id
  if (action === 'share') query.share = '1'
  router.push({ path: id ? '/chat/' + id : '/chat', query })
}
function headerAction(event: Event) {
  const action = (event as CustomEvent<'new' | 'search' | 'toggle-sidebar'>).detail
  if (action === 'toggle-sidebar') sidebarOpen.value = !sidebarOpen.value
  else if (action === 'new' || action === 'search') openChatAction(action)
}
onMounted(() => {
  window.addEventListener('tianma:chat-action', headerAction)
})
onBeforeUnmount(() => window.removeEventListener('tianma:chat-action', headerAction))
const searchQuery = ref('')

async function applyPermission(agent: Agent) {
  try {
    await ElMessageBox.confirm(
      '此智能体权限暂未向你开放，确认向负责人发送申请吗',
      '申请权限',
      {
        confirmButtonText: '确认',
        cancelButtonText: '取消',
        type: 'info',
      },
    )

    // 模拟发送消息给负责人
    await new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        if (Math.random() > 0.1) {
          resolve()
        } else {
          reject(new Error('发送失败'))
        }
      }, 1500)
    })

    ElNotification({
      title: '申请已发送',
      message: `已发送权限申请给负责人 ${agent.developerName || '负责人'}，请与负责人进行沟通说明`,
      type: 'success',
    })
  } catch (err: any) {
    if (err !== 'cancel') {
      ElNotification({
        title: '发送失败',
        message: '消息发送失败，请稍后重试',
        type: 'error',
      })
    }
  }
}
const activeCategory = ref<AgentCategory | 'all'>('all')

const detailAgent = ref<Agent | null>(route.query.detail === '1' ? (agents[0] ?? null) : null)

const categoryOrder: AgentCategory[] = [
  'finance_admin',
  'supply_chain',
  'marketing',
  'tech_dev',
  'customer_service',
  'retail_ops',
]
const categoryTabs = computed(() => [
  { key: 'all' as const, label: '全部' },
  ...categoryOrder.map((key) => ({ key, label: AGENT_CATEGORY_META[key].label })),
])
const publishedAgents = computed(() =>
  agents.filter((item) => item.isPublished && item.reviewStatus === 'approved'),
)
const filteredAgents = computed(() => {
  let list = [...publishedAgents.value]
  if (activeCategory.value !== 'all')
    list = list.filter((item) => item.category === activeCategory.value)
  list = list.filter(item => expertMatchesSearch(item, searchQuery.value))
  list.sort((a, b) => a.id.localeCompare(b.id))
  return list
})

// 部门→业务线映射
const DEPT_TO_BUSINESS: Record<string, string> = {
  '平台部': 'tech_dev',
  '线下业务部': 'retail_ops',
  '商品专卖店': 'customer_service',
  '品牌中心': 'customer_service',
  '商品运营中心': 'supply_chain',
  '线上B2C': 'customer_service',
  '直播部': 'marketing',
}

// 当前用户部门（mock）
const currentUserDepartment = ref('品牌中心')

// 可用专家列表（有权限）
const availableAgents = computed(() => {
  return filteredAgents.value.filter(a => a.usePermission !== false)
})

// 无权限专家列表
const unauthorizedAgents = computed(() => {
  return filteredAgents.value.filter(a => a.usePermission === false)
})

const expertGroups = computed(() =>
  [
    { key: 'available', title: '可用', items: availableAgents.value },
    { key: 'more', title: '更多', items: unauthorizedAgents.value },
  ].filter(group => group.items.length > 0),
)
function ownerName(agent: Agent) {
  return agent.developerName?.trim() || '—'
}
function ownerDepartments(agent: Agent) {
  return agent.useDepartments?.filter(Boolean).join(' / ') || '—'
}
function categoryColor(category: AgentCategory) {
  return AGENT_CATEGORY_META[category]?.color ?? '#5b6b82'
}

async function useAgent(agent: Agent, prompt = '') {
  const current = agents.find(item => item.id === agent.id)
  if (!current || !isExpertAvailable(current)) return
  if (prompt) homeDraft.value = prompt
  router.push({
    path: '/chat',
    query: { mode: 'expert', agent: agent.id, sidebar: sidebarOpen.value ? '1' : '0', ...(prompt ? { prompt } : {}) },
  })
}
const knowledgeExpanded = ref(false)
watch(() => detailAgent.value?.id, () => { knowledgeExpanded.value = false })
const useDepartments = computed(() => [...new Set(detailAgent.value?.useDepartments?.map(value => value.trim()).filter(Boolean) ?? [])])
const quickStarts = computed(() => detailAgent.value?.quickCommands.filter(value => value.trim()) ?? [])
const detailUsage = computed(() => usageFormFromContent(detailAgent.value?.usageInstructions || ''))
const fileFormats = computed(() => detailAgent.value ? expertFileFormats(detailAgent.value) : undefined)
const knowledgeEntries = computed(() => detailAgent.value ? expertKnowledgeEntries(detailAgent.value) : [])
const visibleKnowledgeEntries = computed(() => knowledgeExpanded.value ? knowledgeEntries.value : knowledgeEntries.value.slice(0, 3))
function fileFormatInfo(format: string) {
  const lower = format.toLowerCase()
  if (['pdf'].includes(lower)) return { icon: FileText, color: '#ef4444' }
  if (['doc', 'docx'].includes(lower)) return { icon: FileText, color: '#3b82f6' }
  if (['xls', 'xlsx', 'csv'].includes(lower)) return { icon: FileSpreadsheet, color: '#10b981' }
  if (['ppt', 'pptx'].includes(lower)) return { icon: Presentation, color: '#f97316' }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(lower)) return { icon: Image, color: '#8b5cf6' }
  return { icon: File, color: '#9ca3af' }
}
</script>

<template>
  <main class="expert-workspace">
    <SourceChatSidebar
      v-show="sidebarOpen"
      :additional-sessions="additionalSessions"
      @collapse="sidebarOpen = false"
      @expand="sidebarOpen = true"
      @new-chat="openChatAction('new')"
      @search="openChatAction('search')"
      @open-session="id => openChatAction('session', id)"
      @open-files="router.push('/files')"
      @share-session="id => openChatAction('share', id)"
      @rename-session="id => openChatAction('rename', id)"
      @delete-session="id => openChatAction('delete', id)"
    />
    <section class="expert-market">
      <div class="expert-sticky-header">
        <header class="market-header">
          <h1>专家中心</h1>
          <label class="market-search"><Search class="search-icon" :size="16" /><input v-model="searchQuery" aria-label="搜索专家" placeholder="搜索名称和简介" maxlength="50" /><button v-if="searchQuery" aria-label="清空搜索" @click="searchQuery = ''"><X :size="14" /></button></label>
        </header>
        <div class="market-filters">
          <button
            v-for="tab in categoryTabs"
            :key="tab.key"
            :aria-pressed="activeCategory === tab.key"
            :class="{ active: activeCategory === tab.key }"
            @click="activeCategory = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>
      <div class="market-body">
        <section v-for="group in expertGroups" :key="group.key" class="expert-group">
          <h2 class="section-title">{{ group.title }}</h2>
          <div class="agent-grid">
            <article
              v-for="agent in group.items"
              :key="agent.id"
              class="agent-card"
              tabindex="0"
              role="button"
              :aria-label="'查看' + agent.name + '详情'"
              @keydown.enter.self="detailAgent = agent"
              @keydown.space.self.prevent="detailAgent = agent"
              @click="detailAgent = agent"
            >
              <div class="card-top">
                <button type="button" class="card-heading" aria-label="使用说明" :title="agent.name" @click.stop="detailAgent = agent">
                  <span class="agent-avatar card-avatar" :style="{ background: categoryColor(agent.category) }">
                    <img v-if="agent.avatarUrl" :src="agent.avatarUrl" alt="" />
                    <span v-else>{{ agent.name.slice(0, 1) }}</span>
                  </span>
                  <span class="card-identity">
                    <strong>{{ agent.name }}</strong>
                    <span class="card-meta">
                      <span>负责人 {{ ownerName(agent) }}</span>
                      <span>部门 {{ ownerDepartments(agent) }}</span>
                    </span>
                  </span>
                </button>
                <button v-if="agent.usePermission !== false" data-testid="expert-primary-action" class="card-chat" aria-label="去对话" title="去对话" @click.stop="useAgent(agent)">
                  <MessageCircle :size="16" />
                </button>
                <button v-else data-testid="expert-primary-action" class="card-apply" @click.stop="applyPermission(agent)">申请</button>
              </div>
              <p class="card-desc" :title="agent.description?.trim() || '暂无介绍'">{{ agent.description?.trim() || '暂无介绍' }}</p>
              <div class="card-tags" @click.stop><ExpertSystemTags :tags="expertSystemTags(agent)" /></div>
            </article>
          </div>
        </section>
        <div v-if="!expertGroups.length" class="empty">
          <Search :size="28" />
          <h3>{{ searchQuery.trim() || activeCategory !== 'all' ? '暂无匹配的专家' : '暂无可展示的专家' }}</h3>
          <p>试试其他关键词，或清空筛选查看全部专家。</p>
          <button v-if="searchQuery.trim() || activeCategory !== 'all'" @click="searchQuery = ''; activeCategory = 'all'">清空筛选</button>
        </div>
      </div>
    </section>

    <ElDialog
      :model-value="!!detailAgent"
      title="专家详情"
      width="min(820px, calc(100vw - 40px))"
      :show-close="false"
      :close-on-click-modal="false"
      align-center
      append-to-body
      class="expert-detail-dialog"
      @closed="detailAgent = null"
      @close="detailAgent = null"
    >
      <div v-if="detailAgent" class="dialog-content">
        <section class="expert-modal">
          <header class="modal-hero" :style="{ '--accent': categoryColor(detailAgent.category) }">
            <button class="modal-close" aria-label="关闭" @click="detailAgent = null">
              <X :size="19" />
            </button>
            <div
              class="agent-avatar large"
              :style="{ background: categoryColor(detailAgent.category) }"
            >
              <img v-if="detailAgent.avatarUrl" :src="detailAgent.avatarUrl" alt="" /><span v-else>{{ detailAgent.name.slice(0, 1) }}</span>
            </div>
            <div>
              <h2>{{ detailAgent.name }} <CheckCircle2 :size="17" /></h2>
              <div class="modal-meta"></div>
            </div>
          </header>
          <div class="modal-body usage-body">
            <section class="usage-section basic-section" data-testid="expert-basic-info">
              <h3>基本信息</h3>
              <div class="detail-label">简介</div>
              <p class="detail-description">{{ detailAgent.description?.trim() || '默认智能体' }}</p>
              <dl class="basic-grid">
                <div><dt>使用部门</dt><dd class="department-tags" data-testid="expert-use-departments"><span v-for="department in useDepartments" :key="department" class="department-tag">{{ department }}</span><template v-if="!useDepartments.length">未提供</template></dd></div>
                <div><dt>负责人</dt><dd>{{ detailAgent.developerName?.trim() || '未提供' }}</dd></div>
                <div><dt>上线时间</dt><dd>{{ expertDateLabel(detailAgent.firstPublishedAt) }}</dd></div>
                <div><dt>更新时间</dt><dd>{{ expertDateLabel(detailAgent.publishedAt) }}</dd></div>
              </dl>
            </section>
            <section class="usage-section">
              <h3>能力范围</h3>
              <div class="detail-label">接入系统</div>
              <ExpertSystemTags :tags="expertSystemTags(detailAgent)" detail />
              <dl class="usage-fields range-fields">
                <div v-if="detailUsage.input" class="usage-field"><dt>输入要求</dt><dd>{{ detailUsage.input }}</dd></div>
                <div v-if="detailUsage.output" class="usage-field"><dt>输出形式</dt><dd>{{ detailUsage.output }}</dd></div>
              </dl>
              <div class="capability-heading">支持文件格式</div>
              <div v-if="fileFormats?.length" class="format-list" data-testid="expert-file-formats">
                <div v-for="format in fileFormats" :key="format" class="file-format">
                  <component :is="fileFormatInfo(format).icon" :size="23" :stroke-width="1.5" :color="fileFormatInfo(format).color" /><span :style="{ color: fileFormatInfo(format).color }">{{ format }}</span>
                </div>
              </div>
              <p v-else class="detail-empty">{{ fileFormats === undefined ? '未提供' : '未配置' }}</p>
            </section>
            <section class="usage-section">
              <h3>知识边界</h3>
              <div class="capability-heading knowledge-heading">知识内容<span v-if="knowledgeEntries.length">{{ knowledgeEntries.length }} 项</span></div>
              <div v-if="knowledgeEntries.length" class="knowledge-list" :class="{ expanded: knowledgeExpanded }" data-testid="expert-knowledge-content">
                <article v-for="item in visibleKnowledgeEntries" :key="item.id" class="knowledge-entry" data-testid="knowledge-entry" :data-kind="item.kind">
                  <component :is="item.kind === 'library' ? BookOpen : FileText" :size="18" />
                  <div><strong :title="item.name">{{ item.name }}</strong><span>{{ item.ownerName || '所有人' }} · 上传时间 {{ expertDateLabel(item.lastUploadedAt || item.lastSuccessfulSyncAt) }}</span></div>
                </article>
              </div>
              <p v-else class="detail-empty">未引用知识内容</p>
              <button v-if="knowledgeEntries.length > 3" class="knowledge-expand" data-testid="knowledge-expand" :aria-expanded="knowledgeExpanded" @click="knowledgeExpanded = !knowledgeExpanded">{{ knowledgeExpanded ? '收起' : '查看其余 ' + (knowledgeEntries.length - 3) + ' 项' }}<ChevronDown :size="14" :class="{ rotated: knowledgeExpanded }" /></button>

            </section>
            <section class="usage-section" data-testid="expert-boundary">
              <h3>使用约束</h3>
              <div class="constraint-subsection"><div class="constraint-subtitle">能力边界</div><p class="detail-text">{{ detailUsage.limits || '暂未配置' }}</p></div>
              <div class="constraint-subsection"><div class="constraint-subtitle">注意事项</div><p class="detail-text">{{ FIXED_USAGE_NOTICE }}</p></div>
            </section>
            <section v-if="quickStarts.length" class="usage-section"><h3><MessageSquareText :size="16" />快捷开始</h3><div class="prompt-list"><button v-for="(command, index) in quickStarts" :key="index" :title="command" :disabled="!isExpertAvailable(detailAgent)" @click="useAgent(detailAgent, command)">{{ detailAgent.quickPromptDefinitions?.find(item => item.content === command)?.title || command }}<ArrowRight :size="14" /></button></div></section>
          </div>
          <footer class="modal-footer">
            <div>
              <button
                v-if="detailAgent.usePermission !== false"
                class="primary"
                @click="useAgent(detailAgent)"
              >
                立即使用<ArrowRight :size="15" />
              </button>
              <button
                v-else
                class="primary"
                @click="applyPermission(detailAgent)"
              >
                申请<ArrowRight :size="15" />
              </button>
            </div>
          </footer>
        </section>
      </div>
    </ElDialog>
  </main>
</template>

<style scoped>
.expert-workspace { display:flex; height:100%; min-height:0; min-width:0; overflow:hidden; background:#f9fafb; }
.expert-market { display:flex; min-width:0; flex:1; flex-direction:column; margin:0 8px 8px 0; overflow:hidden; border:1px solid #edeef1; border-radius:12px; background:#fff; color:#111; }
.expert-sticky-header { flex-shrink:0; padding:15px 31px 0; background:#fff; }
.market-header { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:12px; }
.market-header h1 { margin:0; flex-shrink:0; white-space:nowrap; font-size:16px; font-weight:500; line-height:24px; color:#111; }
.market-search { position:relative; display:flex; width:240px; max-width:50%; height:32px; align-items:center; border:1px solid #dfe2e6; border-radius:8px; background:#fff; color:#999; transition:border-color .15s; }
.market-search:focus-within { border-color:#111; }
.market-search .search-icon { position:absolute; left:12px; pointer-events:none; }
.market-search input { min-width:0; flex:1; height:100%; padding:0 12px 0 36px; border:0; outline:0; background:transparent; color:#111; font:14px/22px inherit; }
.market-search input::placeholder { color:#bebebe; }
.market-search button { display:grid; margin-right:8px; padding:2px; border:0; border-radius:4px; background:transparent; color:#999; cursor:pointer; }
.market-filters { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
.market-filters button { height:28px; padding:0 12px; border:0; border-radius:6px; background:transparent; color:#666; font:14px inherit; font-weight:400; cursor:pointer; transition:background-color .12s; }
.market-filters button:hover { background:#f6f6f6; }
.market-filters button.active { background:#f5f5f5; color:#111; font-weight:500; }
.market-body { flex:1; min-height:0; overflow-y:auto; padding:0 31px 16px; }
.expert-group + .expert-group { margin-top:24px; }
.section-title { margin:0 0 12px; font-size:14px; font-weight:500; line-height:22px; color:#111; }
.agent-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
.agent-card { min-width:0; padding:15px; border:1px solid #f1f1f1; border-radius:16px; background:#fff; box-shadow:0 3px 16px #f8f8f8; cursor:pointer; transition:box-shadow .15s; }
.agent-card:hover,.agent-card:focus-within { box-shadow:0 6px 24px -6px rgba(0,0,0,.08); }
.card-top { display:flex; align-items:center; gap:12px; }
.card-heading { display:flex; min-width:0; flex:1; align-items:center; gap:12px; padding:0; border:0; background:transparent; color:#111; text-align:left; cursor:pointer; }
.agent-avatar { display:grid; flex-shrink:0; place-items:center; overflow:hidden; color:#fff; font-size:18px; font-weight:600; }
.agent-avatar img { width:100%; height:100%; object-fit:cover; }
.agent-avatar.card-avatar { width:48px; height:48px; border-radius:12px; }
.card-identity { display:flex; min-width:0; flex-direction:column; gap:4px; }
.card-identity strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; font-weight:500; line-height:22px; }
.card-meta { display:flex; min-width:0; color:#999; font-size:12px; line-height:20px; }
.card-meta > span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.card-meta > span + span { margin-left:12px; padding-left:12px; border-left:1px solid #eaeaea; }
.card-chat { display:inline-flex; flex-shrink:0; width:32px; height:32px; align-items:center; justify-content:center; padding:0; border:0; border-radius:8px; background:transparent; color:#666; cursor:pointer; }
.card-chat:hover { background:#f6f6f6; color:#111; }
.card-apply { flex-shrink:0; height:24px; padding:0 8px; border:1px solid #d3d3d3; border-radius:8px; background:#fff; color:#111; font:12px inherit; font-weight:400; cursor:pointer; }
.card-apply:hover { background:#f6f6f6; }
.card-desc { display:-webkit-box; height:40px; margin:8px 0; overflow:hidden; color:#666; font-size:12px; line-height:20px; overflow-wrap:anywhere; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
.card-tags { display:flex; flex-wrap:wrap; gap:4px; }
.empty { display:flex; min-height:260px; flex-direction:column; align-items:center; justify-content:center; color:#999; }
.empty h3 { margin:10px 0 4px; color:#111; font-size:14px; font-weight:500; }
.empty p { margin:0; font-size:12px; }
.empty button { margin-top:10px; border:0; background:transparent; color:#0066ff; font-size:12px; cursor:pointer; }
.dialog-content { color:#202631; font-family:system-ui,-apple-system,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif; }
.expert-modal { display:flex; width:100%; max-height:min(82vh,850px); flex-direction:column; overflow:hidden; background:#fff; border-radius:16px; }
.modal-hero { position:relative; display:flex; flex:0 0 auto; align-items:center; gap:15px; border-bottom:1px solid #e9edf1; padding:23px 28px; background:#fbfcfe; }
.modal-close { position:absolute; top:13px; right:13px; display:grid; width:30px; height:30px; place-items:center; border:0; border-radius:8px; background:transparent; color:#697484; cursor:pointer; }
.agent-avatar.large { width:58px; height:58px; border-radius:15px; font-size:19px; }
.modal-hero>div:last-child { min-width:0; flex:1; padding-right:10px; }
.modal-hero span { color:#6f7d8e; font-size:11px; }
.modal-hero .agent-avatar span { color:#fff; font-size:19px; }
.modal-hero h2 { display:flex; align-items:center; gap:6px; margin:4px 0 6px; font-size:18px; }
.modal-hero h2 svg { color:#3483d5; }
.modal-hero p { margin:0; color:#687687; font-size:12px; line-height:1.65; }
.modal-meta { display:flex; flex-wrap:wrap; gap:14px; margin-top:10px; }
.modal-meta span { display:flex; align-items:center; gap:4px; }

.modal-body { min-height:0; flex:1; overflow-y:auto; padding:22px 28px; }
.usage-intro { display:flex; align-items:center; gap:8px; color:#344256; margin-bottom:18px; }
.usage-intro span { margin-left:auto; color:#8a94a3; font-size:12px; }
.usage-section { margin-bottom:16px; border:1px solid #e8ebf0; border-radius:10px; padding:16px; background:#fff; }
.usage-section:last-child { margin-bottom:0; }
.usage-section h3 { display:flex; gap:9px; align-items:center; margin:0 0 12px; font-size:14px; font-weight:600; }
.usage-section h3>span { font-size:11px; color:#6f8196; background:#f1f5f9; border-radius:5px; padding:3px 5px; }
.usage-fields { display:grid; gap:10px; margin:0; }
.usage-field { display:grid; grid-template-columns:118px minmax(0,1fr); gap:12px; align-items:start; border-top:1px solid #f0f2f5; padding-top:10px; }
.usage-field:first-child { border-top:0; padding-top:0; }
.usage-field dt { color:#7d8794; font-size:12px; }
.usage-field dd { margin:0; white-space:pre-wrap; overflow-wrap:anywhere; color:#344256; font-size:13px; line-height:1.65; }
.usage-field.full dd { grid-column:1/-1; }
.usage-empty { color:#8a94a3; font-size:13px; }
.prompt-list { display:grid; gap:7px; }
.prompt-list button { display:flex; align-items:center; justify-content:space-between; border:1px solid #e4e8ed; border-radius:9px; background:#fff; padding:10px 11px; color:#465365; font:12px inherit; text-align:left; cursor:pointer; }
.modal-footer { display:flex; flex:0 0 auto; align-items:center; justify-content:flex-end; border-top:1px solid #e8ebef; padding:15px 28px; background:#fff; box-shadow:0 -4px 14px rgba(25,39,56,.04); }
.modal-footer button { display:inline-flex; align-items:center; gap:6px; border-radius:9px; padding:9px 14px; font:12px inherit; cursor:pointer; }

.modal-footer .primary { border:1px solid #176fd1; background:#1677e8; color:#fff; }
.modal-meta .unavailable { color:#85909e; }

.detail-description { margin:0 0 16px; white-space:pre-wrap; overflow-wrap:anywhere; color:#566476; font-size:13px; line-height:1.7; }
.basic-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px 26px; margin:0; }
.basic-grid > div { min-width:0; display:flex; flex-direction:column; gap:5px; }
.department-tags { display:flex; flex-wrap:wrap; gap:5px; }
.department-tag { padding:3px 7px; background:#f0f4f9; color:#657a91; border-radius:5px; font-size:11px; }
.basic-grid dt,.detail-label,.capability-heading { color:#8a94a3; font-size:12px; }
.basic-grid dd { margin:0; color:#354458; font-size:13px; line-height:1.6; overflow-wrap:anywhere; }
.detail-label { margin-bottom:8px; }
.range-fields { margin-top:15px; }
.capability-heading { margin:16px 0 9px; }
.capability-heading:first-of-type { margin-top:0; }
.format-list { display:flex; flex-wrap:wrap; gap:8px; }
.file-format { display:flex; min-width:46px; height:59px; box-sizing:border-box; flex-direction:column; gap:5px; align-items:center; justify-content:center; border:1px solid #e7ebf0; border-radius:8px; color:#6d7f98; background:#f8fafc; }
.file-format span { font-size:9px; font-weight:600; letter-spacing:.2px; }
.format-pdf { color:#d66363; background:#fff8f8; border-color:#f2e7e7; }
.format-doc,.format-docx { color:#447cc1; background:#f6f9ff; border-color:#e5ebf5; }
.format-xls,.format-xlsx,.format-csv { color:#459578; background:#f4faf7; border-color:#e2eee8; }
.format-pptx { color:#c9894c; background:#fff9f3; border-color:#f0e6da; }
.capability-cards { display:grid; grid-template-columns:1fr 1fr; gap:9px; }
.capability-card { display:flex; gap:10px; align-items:flex-start; min-width:0; border:1px solid #e5eaf0; border-radius:9px; padding:12px; background:#fbfcfe; }
.capability-icon { display:grid; flex:0 0 32px; height:32px; place-items:center; border-radius:8px; color:#67778b; background:#edf1f6; }
.capability-icon-tool { color:#7c6fa0; background:#f3f0fa; }
.capability-card > div { min-width:0; flex:1; }
.capability-card strong { display:block; color:#364458; font-size:12px; line-height:1.55; overflow-wrap:anywhere; }
.capability-badge { display:inline-block; max-width:100%; margin-top:5px; padding:2px 5px; border-radius:3px; background:#eaf2ff; color:#487ccb; font-size:9px; overflow-wrap:anywhere; }
.capability-card p { margin:7px 0 0; color:#8190a1; font-size:11px; line-height:1.6; overflow-wrap:anywhere; }
.detail-empty { margin:0; color:#929cab; font-size:12px; }
.knowledge-heading { display:flex; align-items:center; justify-content:space-between; }
.knowledge-heading span { font-size:11px; color:#9aa3b0; }
.knowledge-list { display:grid; gap:7px; }
.knowledge-list.expanded { max-height:240px; overflow-y:auto; padding-right:5px; }
.knowledge-entry { display:flex; gap:10px; align-items:center; min-width:0; padding:10px 11px; border:1px solid #e9edf2; border-radius:8px; background:#fbfcfe; }
.knowledge-entry svg { flex-shrink:0; color:#8193aa; }
.knowledge-entry > div { min-width:0; flex:1; display:flex; flex-direction:column; gap:5px; }
.knowledge-entry strong { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; color:#4f5c6c; font-size:12px; font-weight:500; }
.knowledge-entry span { color:#8e99a9; font-size:10px; }
.knowledge-expand { display:flex; align-items:center; gap:5px; border:0; padding:8px 0 0; background:transparent; color:#4d80be; font:12px inherit; cursor:pointer; }
.knowledge-expand .rotated { transform:rotate(180deg); }
.internet-status { display:flex; gap:7px; align-items:center; margin-top:15px; padding-top:12px; border-top:1px solid #edf0f4; color:#718197; font-size:12px; }
.internet-pill { margin-left:auto; padding:3px 8px; border-radius:12px; background:#f0f2f5; color:#8d98a7; font-size:11px; }
.internet-pill.enabled { background:#e9f5ef; color:#4b9674; }
.detail-text { margin:0; color:#5d6a7b; font-size:12px; white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.75; }
.constraint-subsection { margin-bottom:14px; }
.constraint-subsection:last-child { margin-bottom:0; }
.constraint-subtitle { color:#6f7d8e; font-size:12px; font-weight:600; margin-bottom:6px; padding-left:8px; border-left:3px solid #1677e8; }
.usage-notice-text { margin-top:8px; padding-top:8px; border-top:1px dashed #e5e7eb; color:#8b95a3; font-size:11px; }
.usage-notice { background:#fafbfd; }
@media (max-width:620px) { .basic-grid,.capability-cards { grid-template-columns:1fr; } }
button:disabled { opacity:.45; cursor:not-allowed; }
.agent-card:focus-visible,button:focus-visible { outline:2px solid #1677ff; outline-offset:3px; }
@media (max-width:1024px) { .agent-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (max-width:900px) { .expert-sticky-header { padding:15px 16px 0; } .market-body { padding:0 16px 16px; } }
@media (max-width:767px) { .agent-grid { grid-template-columns:minmax(0,1fr); } .card-meta { flex-direction:column; } .card-meta > span + span { margin-left:0; padding-left:0; border-left:0; } }
@media (max-width:620px) { .market-header { flex-wrap:wrap; } .market-search { width:100%; max-width:100%; flex-basis:100%; } .usage-field { grid-template-columns:1fr; gap:4px; } .usage-intro span { display:none; } }
@media (prefers-reduced-motion:reduce) { .agent-card { transition:none; } }
</style>
<style>
.expert-detail-dialog.el-dialog { padding:0; border-radius:16px; overflow:hidden; }
.expert-detail-dialog .el-dialog__header { display:none; }
.expert-detail-dialog .el-dialog__body { padding:0; }
@media (prefers-reduced-motion:reduce) { .expert-detail-dialog,.el-overlay { transition:none!important; animation:none!important; } }
</style>
