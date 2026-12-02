<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Download,
  X,
} from 'lucide-vue-next'
import { downloadCsv } from '@/composables/settings/insights-helpers'

type UsageModule = 'AGENT_CHAT' | 'XIAOZHI_CHAT' | 'TODO_EXTRACT'
type UsagePeriod = '今日' | '本周' | '本月' | ''
type CalibStatus = 'RECALCED' | 'REALTIME'

interface UsageRecord {
  id: string
  usageTime: string
  bizName: string
  moduleType: UsageModule
  agentName: string
  sessionName: string
  modelName: string
  inputTokens: number
  outputTokens: number
  cachedTokens: number
  costAmount: number
  calibStatus: CalibStatus
}

const open = defineModel<boolean>('open', { default: false })

const moduleOptions: Array<{ value: UsageModule; label: string }> = [
  { value: 'AGENT_CHAT', label: '智能体对话' },
  { value: 'XIAOZHI_CHAT', label: '知识中心' },
  { value: 'TODO_EXTRACT', label: '工作台' },
]
const periods: Array<Exclude<UsagePeriod, ''>> = ['今日', '本周', '本月']
const pageSize = 8
const quotaAmount = 500

function pad(value: number) {
  return String(value).padStart(2, '0')
}
function formatDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
function formatDateTime(date: Date) {
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
function dateAt(daysAgo: number, hour: number, minute: number) {
  const date = new Date()
  date.setHours(hour, minute, 0, 0)
  date.setDate(date.getDate() - daysAgo)
  return date
}
function formatMoney(value: number) {
  return `¥${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
function moduleLabel(value: UsageModule) {
  return moduleOptions.find((option) => option.value === value)?.label ?? value
}

// 本地模拟数据：仅用于前端原型演示，不请求线上接口，也不代表真实账户用量。
const mockTemplates: Array<
  Omit<UsageRecord, 'id' | 'usageTime'> & { daysAgo: number; hour: number; minute: number }
> = [
  {
    daysAgo: 0,
    hour: 9,
    minute: 12,
    bizName: '分析本周商品销售趋势',
    moduleType: 'AGENT_CHAT',
    agentName: '销售分析助手',
    sessionName: '双十一销售复盘',
    modelName: 'Qwen3-Max',
    inputTokens: 1280,
    outputTokens: 640,
    cachedTokens: 320,
    costAmount: 0.32,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 0,
    hour: 8,
    minute: 46,
    bizName: '生成直播脚本',
    moduleType: 'AGENT_CHAT',
    agentName: '直播策划助手',
    sessionName: '今日直播筹备',
    modelName: 'Qwen3-Max',
    inputTokens: 960,
    outputTokens: 1120,
    cachedTokens: 0,
    costAmount: 0.41,
    calibStatus: 'REALTIME',
  },
  {
    daysAgo: 0,
    hour: 8,
    minute: 21,
    bizName: '总结客户访谈纪要',
    moduleType: 'AGENT_CHAT',
    agentName: '会议纪要助手',
    sessionName: '重点客户访谈',
    modelName: 'DeepSeek-V3',
    inputTokens: 2240,
    outputTokens: 380,
    cachedTokens: 1024,
    costAmount: 0.18,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 0,
    hour: 7,
    minute: 55,
    bizName: '检索商品上架规范',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '商品规范查询',
    modelName: 'Qwen3-Embedding',
    inputTokens: 420,
    outputTokens: 260,
    cachedTokens: 180,
    costAmount: 0.08,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 0,
    hour: 7,
    minute: 38,
    bizName: '查询退换货处理流程',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '售后流程确认',
    modelName: 'Qwen3-Embedding',
    inputTokens: 380,
    outputTokens: 210,
    cachedTokens: 160,
    costAmount: 0.06,
    calibStatus: 'REALTIME',
  },
  {
    daysAgo: 0,
    hour: 7,
    minute: 10,
    bizName: '提取会议待办事项',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '晨会任务整理',
    modelName: 'Qwen3-32B',
    inputTokens: 1680,
    outputTokens: 290,
    cachedTokens: 640,
    costAmount: 0.12,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 1,
    hour: 18,
    minute: 24,
    bizName: '撰写新品推广文案',
    moduleType: 'AGENT_CHAT',
    agentName: '内容创作助手',
    sessionName: '新品上市传播',
    modelName: 'Qwen3-Max',
    inputTokens: 760,
    outputTokens: 1380,
    cachedTokens: 0,
    costAmount: 0.46,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 1,
    hour: 16,
    minute: 5,
    bizName: '解读渠道投放数据',
    moduleType: 'AGENT_CHAT',
    agentName: '销售分析助手',
    sessionName: '渠道投放周报',
    modelName: 'DeepSeek-V3',
    inputTokens: 1920,
    outputTokens: 720,
    cachedTokens: 480,
    costAmount: 0.24,
    calibStatus: 'REALTIME',
  },
  {
    daysAgo: 1,
    hour: 14,
    minute: 42,
    bizName: '查找设计素材使用规范',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '设计规范检索',
    modelName: 'Qwen3-Embedding',
    inputTokens: 350,
    outputTokens: 190,
    cachedTokens: 150,
    costAmount: 0.05,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 1,
    hour: 11,
    minute: 30,
    bizName: '整理项目风险清单',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '项目风险跟踪',
    modelName: 'Qwen3-32B',
    inputTokens: 1450,
    outputTokens: 330,
    cachedTokens: 520,
    costAmount: 0.13,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 4,
    hour: 19,
    minute: 8,
    bizName: '生成周报数据摘要',
    moduleType: 'AGENT_CHAT',
    agentName: '销售分析助手',
    sessionName: '运营周报',
    modelName: 'Qwen3-Max',
    inputTokens: 2100,
    outputTokens: 810,
    cachedTokens: 760,
    costAmount: 0.29,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 4,
    hour: 15,
    minute: 36,
    bizName: '优化客服应答话术',
    moduleType: 'AGENT_CHAT',
    agentName: '客服助手',
    sessionName: '售后话术优化',
    modelName: 'DeepSeek-V3',
    inputTokens: 880,
    outputTokens: 920,
    cachedTokens: 0,
    costAmount: 0.31,
    calibStatus: 'REALTIME',
  },
  {
    daysAgo: 4,
    hour: 13,
    minute: 12,
    bizName: '检索品牌视觉基础规范',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '品牌规范确认',
    modelName: 'Qwen3-Embedding',
    inputTokens: 460,
    outputTokens: 240,
    cachedTokens: 200,
    costAmount: 0.07,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 4,
    hour: 10,
    minute: 18,
    bizName: '拆分需求任务',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '版本需求拆解',
    modelName: 'Qwen3-32B',
    inputTokens: 1820,
    outputTokens: 460,
    cachedTokens: 680,
    costAmount: 0.16,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 10,
    hour: 17,
    minute: 40,
    bizName: '对比竞品活动策略',
    moduleType: 'AGENT_CHAT',
    agentName: '内容创作助手',
    sessionName: '竞品活动研究',
    modelName: 'Qwen3-Max',
    inputTokens: 1580,
    outputTokens: 1260,
    cachedTokens: 320,
    costAmount: 0.43,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 10,
    hour: 14,
    minute: 16,
    bizName: '查询合同审批规则',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '合同流程咨询',
    modelName: 'Qwen3-Embedding',
    inputTokens: 520,
    outputTokens: 280,
    cachedTokens: 220,
    costAmount: 0.08,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 10,
    hour: 9,
    minute: 48,
    bizName: '汇总巡检问题',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '店铺巡检',
    modelName: 'Qwen3-32B',
    inputTokens: 1320,
    outputTokens: 350,
    cachedTokens: 460,
    costAmount: 0.14,
    calibStatus: 'REALTIME',
  },
  {
    daysAgo: 20,
    hour: 16,
    minute: 22,
    bizName: '生成会员触达建议',
    moduleType: 'AGENT_CHAT',
    agentName: '销售分析助手',
    sessionName: '会员运营策略',
    modelName: 'DeepSeek-V3',
    inputTokens: 1740,
    outputTokens: 680,
    cachedTokens: 540,
    costAmount: 0.25,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 20,
    hour: 11,
    minute: 3,
    bizName: '检索素材版权要求',
    moduleType: 'XIAOZHI_CHAT',
    agentName: '知识中心',
    sessionName: '素材版权确认',
    modelName: 'Qwen3-Embedding',
    inputTokens: 390,
    outputTokens: 170,
    cachedTokens: 140,
    costAmount: 0.05,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 20,
    hour: 8,
    minute: 52,
    bizName: '生成本周任务计划',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '个人计划',
    modelName: 'Qwen3-32B',
    inputTokens: 720,
    outputTokens: 410,
    cachedTokens: 260,
    costAmount: 0.11,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 40,
    hour: 15,
    minute: 10,
    bizName: '起草活动复盘报告',
    moduleType: 'AGENT_CHAT',
    agentName: '内容创作助手',
    sessionName: '活动复盘',
    modelName: 'Qwen3-Max',
    inputTokens: 2050,
    outputTokens: 1480,
    cachedTokens: 420,
    costAmount: 0.49,
    calibStatus: 'RECALCED',
  },
  {
    daysAgo: 40,
    hour: 10,
    minute: 35,
    bizName: '整理历史会议待办',
    moduleType: 'TODO_EXTRACT',
    agentName: '工作台',
    sessionName: '历史任务归档',
    modelName: 'Qwen3-32B',
    inputTokens: 1680,
    outputTokens: 290,
    cachedTokens: 580,
    costAmount: 0.12,
    calibStatus: 'REALTIME',
  },
]

const localMockRecords: UsageRecord[] = mockTemplates
  .map(({ daysAgo, hour, minute, ...record }, index) => ({
    ...record,
    id: `local-mock-usage-${index + 1}`,
    usageTime: formatDateTime(dateAt(Math.min(daysAgo, new Date().getDate() - 1), hour, minute)),
  }))
  .sort((a, b) => b.usageTime.localeCompare(a.usageTime))

const today = formatDate(new Date())
const monthStart = `${today.slice(0, 7)}-01`
const startDate = ref(monthStart)
const endDate = ref(today)
const period = ref<UsagePeriod>('本月')
const selectedModule = ref<UsageModule | undefined>()
const moduleMenuOpen = ref(false)
const page = ref(1)
const selectedRecord = ref<UsageRecord | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const detailCloseButton = ref<HTMLButtonElement | null>(null)
let returnFocus: HTMLElement | null = null

const dateError = computed(() =>
  Boolean(startDate.value && endDate.value && startDate.value > endDate.value),
)
const filteredRecords = computed(() =>
  localMockRecords.filter((record) => {
    const date = record.usageTime.slice(0, 10)
    return (
      (!selectedModule.value || record.moduleType === selectedModule.value) &&
      (!startDate.value || date >= startDate.value) &&
      (!endDate.value || date <= endDate.value)
    )
  }),
)
const pageCount = computed(() => Math.max(1, Math.ceil(filteredRecords.value.length / pageSize)))
const pageRecords = computed(() =>
  filteredRecords.value.slice((page.value - 1) * pageSize, page.value * pageSize),
)
watch(pageCount, (count) => {
  page.value = Math.min(page.value, count)
})

const summary = computed(() => {
  const prefix = today.slice(0, 7)
  const monthlyCost = localMockRecords
    .filter((record) => record.usageTime.startsWith(prefix))
    .reduce((sum, record) => sum + record.costAmount, 0)
  return [
    { label: '个人额度', value: formatMoney(quotaAmount), help: '当前有效的个人月度额度' },
    {
      label: '金额消耗',
      value: formatMoney(monthlyCost),
      help: '本月实际金额消耗（不随明细日期筛选变化）',
    },
    { label: '剩余额度', value: formatMoney(Math.max(0, quotaAmount - monthlyCost)), help: '' },
  ]
})

function choosePeriod(value: Exclude<UsagePeriod, ''>) {
  period.value = value
  const now = new Date()
  const start = new Date(now)
  if (value === '本周') start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  if (value === '本月') start.setDate(1)
  startDate.value = formatDate(start)
  endDate.value = formatDate(now)
  page.value = 1
}
function useCustomRange() {
  period.value = ''
  page.value = 1
}
function selectModule(value: UsageModule | undefined) {
  selectedModule.value = value
  moduleMenuOpen.value = false
  page.value = 1
}
function goToPage(value: number) {
  page.value = Math.max(1, Math.min(value, pageCount.value))
}
function openDetail(record: UsageRecord) {
  selectedRecord.value = record
  void nextTick(() => detailCloseButton.value?.focus())
}
function closeDetail() {
  selectedRecord.value = null
  void nextTick(() => closeButton.value?.focus())
}
function closeDialog() {
  open.value = false
}
function onDocumentClick(event: MouseEvent) {
  if (!(event.target as Element | null)?.closest('.my-usage__module-filter'))
    moduleMenuOpen.value = false
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (selectedRecord.value) closeDetail()
  else if (moduleMenuOpen.value) moduleMenuOpen.value = false
  else if (open.value) closeDialog()
}
function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`
}
function exportLocalCsv() {
  if (!filteredRecords.value.length || dateError.value) return
  const header = '时间,请求,模块,智能体,金额消耗'
  const rows = filteredRecords.value.map((record) =>
    [
      record.usageTime,
      record.bizName,
      moduleLabel(record.moduleType),
      record.agentName,
      record.costAmount.toFixed(2),
    ]
      .map(csvCell)
      .join(','),
  )
  downloadCsv('我的用量-本地模拟数据.csv', ['本地模拟数据', header, ...rows])
}

watch(open, async (value) => {
  if (value) {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    choosePeriod('本月')
    selectedModule.value = undefined
    selectedRecord.value = null
    moduleMenuOpen.value = false
    page.value = 1
    document.body.style.overflow = 'hidden'
    await nextTick()
    closeButton.value?.focus()
  } else {
    document.body.style.overflow = ''
    selectedRecord.value = null
    moduleMenuOpen.value = false
    returnFocus?.focus()
  }
})

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="my-usage-overlay" @click.self="closeDialog">
      <section
        data-testid="my-usage-dialog"
        class="my-usage"
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-usage-title"
      >
        <header class="my-usage__header">
          <h2 id="my-usage-title" class="my-usage__title">我的用量</h2>
          <button
            ref="closeButton"
            type="button"
            class="my-usage__icon-button"
            aria-label="关闭"
            @click="closeDialog"
          >
            <X :size="20" />
          </button>
        </header>

        <div class="my-usage__body">
          <div class="my-usage__filters">
            <div class="my-usage__period" role="group" aria-label="用量时间范围">
              <button
                v-for="item in periods"
                :key="item"
                type="button"
                :aria-pressed="period === item"
                @click="choosePeriod(item)"
              >
                {{ item }}
              </button>
            </div>
            <div class="my-usage__date-range">
              <input
                v-model="startDate"
                type="date"
                aria-label="开始日期"
                @change="useCustomRange"
              />
              <span>—</span>
              <input v-model="endDate" type="date" aria-label="结束日期" @change="useCustomRange" />
            </div>
            <button
              type="button"
              class="my-usage__download"
              :disabled="!filteredRecords.length || dateError"
              @click="exportLocalCsv"
            >
              <Download :size="16" />下载
            </button>
          </div>

          <p v-if="dateError" class="my-usage__error" role="alert">开始日期不能晚于结束日期</p>

          <section class="my-usage__summary" aria-label="消耗明细">
            <h3>
              <span>消耗明细</span>
              <span class="my-usage__mock-label">本地模拟数据</span>
            </h3>
            <div class="my-usage__metrics">
              <div v-for="metric in summary" :key="metric.label">
                <div class="my-usage__metric-label">
                  <span>{{ metric.label }}</span>
                  <button
                    v-if="metric.help"
                    type="button"
                    class="my-usage__help"
                    :aria-label="`${metric.label}说明`"
                    :title="metric.help"
                  >
                    <CircleHelp :size="16" />
                  </button>
                </div>
                <strong
                  ><span class="my-usage__currency">¥</span>{{ metric.value.slice(1) }}</strong
                >
              </div>
            </div>
          </section>

          <div class="my-usage__table-container">
            <div class="my-usage__table-scroll">
              <table class="my-usage__table" aria-label="我的用量明细">
                <colgroup>
                  <col class="my-usage__time-col" />
                  <col />
                  <col class="my-usage__module-col" />
                  <col class="my-usage__agent-col" />
                  <col class="my-usage__amount-col" />
                </colgroup>
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>请求</th>
                    <th>
                      <div class="my-usage__module-filter">
                        <button
                          type="button"
                          class="my-usage__module"
                          aria-label="筛选用量模块"
                          :aria-expanded="moduleMenuOpen"
                          aria-haspopup="menu"
                          @click.stop="moduleMenuOpen = !moduleMenuOpen"
                        >
                          {{ selectedModule ? moduleLabel(selectedModule) : '模块'
                          }}<ChevronDown :size="12" />
                        </button>
                        <div
                          v-if="moduleMenuOpen"
                          class="my-usage__module-menu"
                          role="menu"
                          aria-label="用量模块"
                        >
                          <button type="button" role="menuitem" @click="selectModule(undefined)">
                            全部模块<Check
                              v-if="!selectedModule"
                              class="my-usage__module-check"
                              :size="16"
                            />
                          </button>
                          <button
                            v-for="option in moduleOptions"
                            :key="option.value"
                            type="button"
                            role="menuitem"
                            @click="selectModule(option.value)"
                          >
                            {{ option.label
                            }}<Check
                              v-if="selectedModule === option.value"
                              class="my-usage__module-check"
                              :size="16"
                            />
                          </button>
                        </div>
                      </div>
                    </th>
                    <th>智能体</th>
                    <th>金额消耗</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="record in pageRecords"
                    :key="record.id"
                    class="my-usage__row"
                    :data-record-id="record.id"
                    tabindex="0"
                    @click="openDetail(record)"
                    @keydown.enter="openDetail(record)"
                    @keydown.space.prevent="openDetail(record)"
                  >
                    <td :title="record.usageTime">{{ record.usageTime }}</td>
                    <td>
                      <button
                        type="button"
                        class="my-usage__request"
                        :title="record.bizName"
                        @click.stop="openDetail(record)"
                      >
                        {{ record.bizName }}
                      </button>
                    </td>
                    <td>{{ moduleLabel(record.moduleType) }}</td>
                    <td :title="record.agentName">{{ record.agentName }}</td>
                    <td>{{ formatMoney(record.costAmount) }}</td>
                  </tr>
                  <tr v-if="!pageRecords.length" class="my-usage__empty-row">
                    <td colspan="5">
                      <div class="my-usage__empty" role="status">
                        {{ dateError ? '请选择有效的日期范围' : '所选范围暂无额度消耗' }}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <footer class="my-usage__footer">
              <span>共 {{ filteredRecords.length }} 项</span>
              <div class="my-usage__pages">
                <button
                  type="button"
                  aria-label="上一页"
                  :disabled="page <= 1"
                  @click="goToPage(page - 1)"
                >
                  <ChevronLeft :size="12" />
                </button>
                <span>{{ page }}/{{ pageCount }}</span>
                <button
                  type="button"
                  aria-label="下一页"
                  :disabled="page >= pageCount"
                  @click="goToPage(page + 1)"
                >
                  <ChevronRight :size="12" />
                </button>
              </div>
            </footer>
          </div>
        </div>
      </section>
    </div>

    <div
      v-if="open && selectedRecord"
      class="my-usage-overlay my-usage-overlay--detail"
      @click.self="closeDetail"
    >
      <section
        data-testid="my-usage-detail-dialog"
        class="my-usage__detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-usage-detail-title"
      >
        <header class="my-usage__header my-usage__detail-header">
          <h2 id="my-usage-detail-title" class="my-usage__title">用量详情</h2>
          <button
            ref="detailCloseButton"
            type="button"
            class="my-usage__icon-button"
            aria-label="关闭详情"
            @click="closeDetail"
          >
            <X :size="20" />
          </button>
        </header>
        <div class="my-usage__detail-scroll">
          <dl class="my-usage__detail">
            <div class="my-usage__detail-field my-usage__detail-field--wide">
              <dt>请求</dt>
              <dd>{{ selectedRecord.bizName }}</dd>
            </div>
            <div class="my-usage__detail-field my-usage__detail-field--wide">
              <dt>会话</dt>
              <dd>{{ selectedRecord.sessionName }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>模型</dt>
              <dd>{{ selectedRecord.modelName }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>输入</dt>
              <dd>{{ selectedRecord.inputTokens.toLocaleString('en-US') }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>输出</dt>
              <dd>{{ selectedRecord.outputTokens.toLocaleString('en-US') }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>缓存 Token</dt>
              <dd>{{ selectedRecord.cachedTokens.toLocaleString('en-US') }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>金额消耗</dt>
              <dd>{{ formatMoney(selectedRecord.costAmount) }}</dd>
            </div>
            <div class="my-usage__detail-field">
              <dt>数据状态</dt>
              <dd>{{ selectedRecord.calibStatus === 'RECALCED' ? '已校准' : '实时初算' }}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.my-usage-overlay {
  position: fixed;
  inset: 0;
  z-index: 260;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(17 24 39 / 40%);
  backdrop-filter: blur(3px);
}
.my-usage-overlay--detail {
  z-index: 320;
}
.my-usage {
  display: flex;
  width: 740px;
  max-width: calc(100vw - 40px);
  height: 779px;
  max-height: calc(100vh - 40px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e5e5e5;
  border-radius: 24px;
  background: #fff;
  color: #111;
  box-shadow: 0 30px 90px rgb(15 23 42 / 28%);
  animation: my-usage-in 0.16s ease-out;
}
.my-usage__header {
  display: flex;
  min-height: 60px;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px 0 20px;
  border-bottom: 1px solid #e5e5e5;
}
.my-usage__title {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  line-height: 26px;
}
.my-usage__icon-button {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  padding: 0;
  background: transparent;
  color: #666;
  cursor: pointer;
}
.my-usage__icon-button:hover {
  background: #f4f4f7;
  color: #111;
}
.my-usage__icon-button:focus-visible,
.my-usage__period button:focus-visible,
.my-usage__download:focus-visible,
.my-usage__date-range input:focus-visible,
.my-usage__module:focus-visible,
.my-usage__module-menu button:focus-visible,
.my-usage__request:focus-visible,
.my-usage__pages button:focus-visible {
  outline: 2px solid #0066ff;
  outline-offset: 2px;
}
.my-usage__body {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  padding: 20px 32px 32px;
}
.my-usage__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.my-usage__period {
  display: flex;
  width: 188px;
  height: 32px;
  flex-shrink: 0;
  box-sizing: border-box;
  padding: 3px;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
}
.my-usage__period button {
  flex: 1;
  border: 0;
  border-radius: 5px;
  padding: 0;
  background: transparent;
  color: #666;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
}
.my-usage__period button:hover,
.my-usage__period button[aria-pressed='true'] {
  background: #f4f4f7;
  color: #111;
}
.my-usage__date-range {
  display: flex;
  width: 248px;
  height: 32px;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  padding: 0 8px;
  background: #fff;
  color: #999;
}
.my-usage__date-range input {
  width: 105px;
  min-width: 0;
  border: 0;
  padding: 0;
  background: transparent;
  color: #333;
  font: 12px inherit;
}
.my-usage__download {
  display: inline-flex;
  width: 84px;
  height: 32px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-left: auto;
  border: 1px solid #dedfe2;
  border-radius: 8px;
  padding: 0 16px;
  background: #fff;
  color: #3f3f46;
  font-size: 13px;
  cursor: pointer;
}
.my-usage__download:hover:not(:disabled) {
  background: #f7f7f8;
}
.my-usage__download:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.my-usage__error {
  margin: -8px 0 12px;
  color: #b42318;
  font-size: 12px;
  line-height: 18px;
}
.my-usage__summary {
  min-height: 126px;
  box-sizing: border-box;
  margin-bottom: 16px;
  border: 1px solid #dfe2e6;
  border-radius: 16px;
  padding: 16px;
  background: #fff;
}
.my-usage__summary h3 {
  display: flex;
  height: 22px;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 16px;
  font-size: 14px;
  font-weight: 500;
  line-height: 22px;
}
.my-usage__mock-label {
  border-radius: 999px;
  padding: 1px 7px;
  background: #f4f4f7;
  color: #888;
  font-size: 10px;
  font-weight: 400;
  line-height: 16px;
}
.my-usage__metrics {
  display: grid;
  grid-template-columns: 228px 227px minmax(0, 1fr);
}
.my-usage__metrics > div {
  min-width: 0;
}
.my-usage__metrics > div + div {
  margin-left: -16px;
  border-left: 1px solid #edeef1;
  padding-left: 16px;
}
.my-usage__metric-label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #666;
  font-size: 14px;
  line-height: 22px;
}
.my-usage__help {
  display: inline-flex;
  border: 0;
  padding: 0;
  background: transparent;
  color: #cacaca;
  cursor: help;
}
.my-usage__metrics strong {
  display: flex;
  height: 32px;
  align-items: baseline;
  gap: 2px;
  font-size: 24px;
  font-weight: 600;
  line-height: 32px;
  white-space: nowrap;
}
.my-usage__currency {
  font-size: 14px;
  font-weight: 600;
}
.my-usage__table-container {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e5e5e5;
  border-radius: 16px;
  background: #fff;
}
.my-usage__table-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
}
.my-usage__table {
  width: 100%;
  min-width: 640px;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  font-size: 12px;
  text-align: left;
}
.my-usage__time-col {
  width: 150px;
}
.my-usage__module-col {
  width: 117px;
}
.my-usage__agent-col {
  width: 136px;
}
.my-usage__amount-col {
  width: 76px;
}
.my-usage__table th {
  height: 40px;
  border-bottom: 1px solid #e5e5e5;
  padding: 0 12px;
  background: #fafafa;
  color: #71717a;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.my-usage__table td {
  height: 49px;
  overflow: hidden;
  border-bottom: 1px solid #ededee;
  padding: 0 12px;
  color: #52525b;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.my-usage__table tbody tr:last-child td {
  border-bottom: 0;
}
.my-usage__row {
  cursor: pointer;
}
.my-usage__row:hover,
.my-usage__row:focus-visible {
  background: #f7f7f9;
  outline: none;
}
.my-usage__row:focus-visible {
  outline: 1px solid #0066ff;
  outline-offset: -1px;
}
.my-usage__request {
  display: block;
  max-width: 100%;
  overflow: hidden;
  border: 0;
  padding: 0;
  background: transparent;
  color: #0066ff;
  font-size: 12px;
  line-height: 16px;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.my-usage__request:hover {
  text-decoration: underline;
}
.my-usage__module-filter {
  position: relative;
}
.my-usage__module {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: -8px;
  border: 0;
  border-radius: 8px;
  padding: 3px 8px;
  background: transparent;
  color: #888;
  font: inherit;
  cursor: pointer;
}
.my-usage__module:hover,
.my-usage__module[aria-expanded='true'] {
  background: #f4f4f7;
}
.my-usage__module[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.my-usage__module-menu {
  position: absolute;
  left: 0;
  top: 30px;
  z-index: 5;
  width: 200px;
  border: 0;
  border-radius: 12px;
  padding: 4px;
  background: #fff;
  box-shadow:
    0 6px 24px -6px rgb(0 0 0 / 8%),
    inset 0 0 0 0.5px #e5e5e5;
}
.my-usage__module-menu button {
  display: flex;
  width: 100%;
  height: 34px;
  align-items: center;
  border: 0;
  border-radius: 6px;
  padding: 0 9px;
  background: transparent;
  color: #292929;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.my-usage__module-menu button:hover {
  background: #f4f4f7;
}
.my-usage__module-check {
  margin-left: auto;
}
.my-usage__footer {
  display: flex;
  height: 40px;
  flex-shrink: 0;
  align-items: center;
  gap: 12px;
  border-top: 1px solid #e5e5e5;
  padding: 0 12px;
  color: #999;
  font-size: 12px;
}
.my-usage__footer > span {
  margin-right: auto;
}
.my-usage__pages {
  display: flex;
  align-items: center;
  gap: 4px;
}
.my-usage__pages button {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  border-radius: 6px;
  padding: 0;
  background: transparent;
  color: #666;
  cursor: pointer;
}
.my-usage__pages button:hover:not(:disabled) {
  background: #f4f4f7;
}
.my-usage__pages button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.my-usage__pages > span {
  min-width: 22px;
  color: #111;
  text-align: center;
}
.my-usage__empty-row td {
  height: 360px;
  padding: 0;
}
.my-usage__empty {
  display: grid;
  height: 100%;
  place-items: center;
  color: #999;
}
.my-usage__detail-dialog {
  display: flex;
  width: 540px;
  max-width: calc(100vw - 40px);
  height: 401px;
  max-height: calc(100vh - 40px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e5e5e5;
  border-radius: 24px;
  background: #fff;
  color: #111;
  box-shadow: 0 30px 90px rgb(15 23 42 / 28%);
  animation: my-usage-in 0.16s ease-out;
}
.my-usage__detail-header {
  height: 61px;
  min-height: 61px;
}
.my-usage__detail-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
}
.my-usage__detail {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
  margin: 0;
  padding: 20px 32px 32px;
  overflow-wrap: anywhere;
}
.my-usage__detail-field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.my-usage__detail-field--wide {
  grid-column: 1/-1;
}
.my-usage__detail dt {
  color: #999;
  font-size: 12px;
  line-height: 16px;
}
.my-usage__detail dd {
  margin: 0;
  color: #111;
  font-size: 14px;
  line-height: 22px;
  white-space: pre-wrap;
}
@keyframes my-usage-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.99);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (max-width: 600px) {
  .my-usage-overlay {
    padding: 12px;
  }
  .my-usage {
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 24px);
  }
  .my-usage__body {
    overflow: auto;
    padding: 16px;
  }
  .my-usage__date-range {
    width: 100%;
    order: 3;
  }
  .my-usage__download {
    margin-left: 0;
  }
  .my-usage__metrics {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .my-usage__metrics > div + div {
    margin-left: 0;
    border-left: 0;
    padding-left: 0;
  }
  .my-usage__summary {
    min-height: 0;
  }
  .my-usage__table-container {
    min-height: 300px;
  }
  .my-usage__detail-dialog {
    max-width: calc(100vw - 24px);
    max-height: calc(100dvh - 24px);
  }
  .my-usage__detail {
    grid-template-columns: 1fr;
    padding: 20px;
  }
  .my-usage__detail-field--wide {
    grid-column: auto;
  }
}
@media (prefers-reduced-motion: reduce) {
  .my-usage,
  .my-usage__detail-dialog {
    animation: none;
  }
}
</style>
