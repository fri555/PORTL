<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  Upload,
  X,
} from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import emptyIllustration from '@/assets/content-center/empty-demand.svg'

type TaskStatus = 'IN_PROGRESS' | 'COMPLETED'

interface ShortVideoTask {
  id: string
  demandNo: string
  goodsNo: string
  categoryL1Name: string
  categoryL2Name: string
  transferDate: string
  videoCount: number
  submitterName: string
  handlerName: string
  createTime: string
  status: TaskStatus
}

interface TaskSummary {
  taskCount: number
  inProgressCount: number
  completedCount: number
  videoCount: number
}

interface TaskForm {
  demandNo: string
  goodsNo: string
  categoryL1Name: string
  categoryL2Name: string
  transferDate: string
  submitterName: string
  handlerName: string
}

const PAGE_SIZE = 10

const route = useRoute()

const rows = ref<ShortVideoTask[]>([])
const total = ref(0)
const loading = ref(true)
const loadError = ref('')
const loaded = ref(false)

const statusFilter = ref<'' | TaskStatus>('')
const statusMenuOpen = ref(false)
const createdRange = ref<[string, string] | null>(null)
const goodsKeyword = ref('')
const page = ref(1)
const activeDateField = ref<'start' | 'end'>('start')
const rangeDraft = ref({ start: '', end: '' })

const detailTask = ref<ShortVideoTask | null>(null)
const uploadTask = ref<ShortVideoTask | null>(null)
const uploadFiles = ref<File[]>([])
const uploadInput = ref<HTMLInputElement | null>(null)
const endTask = ref<ShortVideoTask | null>(null)
const formOpen = ref(false)
const formMode = ref<'create' | 'copy'>('create')
const formError = ref('')
const form = ref<TaskForm>(emptyForm())
let requestVersion = 0

const statusOptions: Array<{ value: '' | TaskStatus; label: string }> = [
  { value: '', label: '全部状态' },
  { value: 'IN_PROGRESS', label: '拍摄中' },
  { value: 'COMPLETED', label: '已完成' },
]

const seed: ShortVideoTask[] = [
  { id: 'sv-1', demandNo: 'XQ-20261128-0041', goodsNo: 'TMFW20261001', categoryL1Name: '服装', categoryL2Name: '羽绒服', transferDate: '2026-11-20', videoCount: 8, submitterName: '小鹿', handlerName: '阿哲', createTime: '2026-11-30 10:26:00', status: 'IN_PROGRESS' },
  { id: 'sv-2', demandNo: 'XQ-20261128-0040', goodsNo: 'TMFW20261008', categoryL1Name: '鞋类', categoryL2Name: '徒步鞋', transferDate: '2026-11-21', videoCount: 12, submitterName: '晓雯', handlerName: '多多', createTime: '2026-11-30 10:12:00', status: 'IN_PROGRESS' },
  { id: 'sv-3', demandNo: 'XQ-20261127-0036', goodsNo: 'TMFW20260921', categoryL1Name: '服装', categoryL2Name: '卫衣', transferDate: '2026-11-19', videoCount: 6, submitterName: '多多', handlerName: '晓雯', createTime: '2026-11-30 09:48:00', status: 'COMPLETED' },
  { id: 'sv-4', demandNo: 'XQ-20261127-0032', goodsNo: 'TMFW20261015', categoryL1Name: '服装', categoryL2Name: '冲锋衣', transferDate: '2026-11-18', videoCount: 15, submitterName: '阿哲', handlerName: '小鹿', createTime: '2026-11-30 09:30:00', status: 'COMPLETED' },
  { id: 'sv-5', demandNo: 'XQ-20261126-0029', goodsNo: 'TMFW20260886', categoryL1Name: '配件', categoryL2Name: '背包', transferDate: '2026-11-17', videoCount: 4, submitterName: '小鹿', handlerName: '阿哲', createTime: '2026-11-30 09:05:00', status: 'IN_PROGRESS' },
  { id: 'sv-6', demandNo: 'XQ-20261126-0025', goodsNo: 'TMFW20260932', categoryL1Name: '服装', categoryL2Name: '软壳裤', transferDate: '2026-11-16', videoCount: 9, submitterName: '晓雯', handlerName: '多多', createTime: '2026-11-29 18:42:00', status: 'COMPLETED' },
  { id: 'sv-7', demandNo: 'XQ-20261125-0018', goodsNo: 'TMFW20261033', categoryL1Name: '鞋类', categoryL2Name: '越野跑鞋', transferDate: '2026-11-15', videoCount: 7, submitterName: '多多', handlerName: '晓雯', createTime: '2026-11-29 17:20:00', status: 'IN_PROGRESS' },
  { id: 'sv-8', demandNo: 'XQ-20261125-0014', goodsNo: 'TMFW20260752', categoryL1Name: '服装', categoryL2Name: '抓绒衣', transferDate: '2026-11-14', videoCount: 3, submitterName: '阿哲', handlerName: '小鹿', createTime: '2026-11-29 16:05:00', status: 'COMPLETED' },
  { id: 'sv-9', demandNo: 'XQ-20261124-0011', goodsNo: 'TMFW20261047', categoryL1Name: '配件', categoryL2Name: '帽子', transferDate: '2026-11-13', videoCount: 5, submitterName: '小鹿', handlerName: '多多', createTime: '2026-11-29 15:38:00', status: 'IN_PROGRESS' },
  { id: 'sv-10', demandNo: 'XQ-20261124-0008', goodsNo: 'TMFW20260811', categoryL1Name: '鞋类', categoryL2Name: '营地鞋', transferDate: '2026-11-12', videoCount: 10, submitterName: '晓雯', handlerName: '阿哲', createTime: '2026-11-29 14:12:00', status: 'COMPLETED' },
  { id: 'sv-11', demandNo: 'XQ-20261123-0006', goodsNo: 'TMFW20261064', categoryL1Name: '服装', categoryL2Name: '羽绒马甲', transferDate: '2026-11-11', videoCount: 2, submitterName: '多多', handlerName: '晓雯', createTime: '2026-11-29 11:08:00', status: 'IN_PROGRESS' },
  { id: 'sv-12', demandNo: 'XQ-20261122-0004', goodsNo: 'TMFW20260693', categoryL1Name: '配件', categoryL2Name: '手套', transferDate: '2026-11-10', videoCount: 6, submitterName: '阿哲', handlerName: '小鹿', createTime: '2026-11-28 18:20:00', status: 'COMPLETED' },
  { id: 'sv-13', demandNo: 'XQ-20261122-0002', goodsNo: 'TMFW20260995', categoryL1Name: '服装', categoryL2Name: '速干T恤', transferDate: '2026-11-09', videoCount: 11, submitterName: '小鹿', handlerName: '多多', createTime: '2026-11-28 16:42:00', status: 'IN_PROGRESS' },
]

function emptyForm(): TaskForm {
  return { demandNo: '', goodsNo: '', categoryL1Name: '', categoryL2Name: '', transferDate: '', submitterName: '', handlerName: '' }
}

function formatCategory(task: ShortVideoTask) {
  return [task.categoryL1Name, task.categoryL2Name].filter(Boolean).join(' / ') || '—'
}

function statusLabel(status: TaskStatus) {
  return status === 'COMPLETED' ? '已完成' : '拍摄中'
}

function highlightParts(value: string) {
  const keyword = goodsKeyword.value.trim()
  if (!keyword) return [{ text: value, highlight: false }]
  const index = value.toLowerCase().indexOf(keyword.toLowerCase())
  if (index < 0) return [{ text: value, highlight: false }]
  return [
    { text: value.slice(0, index), highlight: false },
    { text: value.slice(index, index + keyword.length), highlight: true },
    { text: value.slice(index + keyword.length), highlight: false },
  ]
}

const filteredRows = computed(() => {
  const keyword = goodsKeyword.value.trim().toLowerCase()
  const range = createdRange.value
  return rows.value
    .filter(task => !statusFilter.value || task.status === statusFilter.value)
    .filter(task => !keyword || task.goodsNo.toLowerCase().includes(keyword))
    .filter(task => {
      if (!range) return true
      const day = task.createTime.slice(0, 10)
      return (!range[0] || day >= range[0]) && (!range[1] || day <= range[1])
    })
    .sort((a, b) => b.createTime.localeCompare(a.createTime))
})

const summary = computed<TaskSummary>(() => ({
  taskCount: rows.value.length,
  inProgressCount: rows.value.filter(task => task.status === 'IN_PROGRESS').length,
  completedCount: rows.value.filter(task => task.status === 'COMPLETED').length,
  videoCount: rows.value.reduce((sum, task) => sum + task.videoCount, 0),
}))

const totalPages = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / PAGE_SIZE)))
const visibleRows = computed(() => filteredRows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const hasFilters = computed(() => Boolean(statusFilter.value || goodsKeyword.value.trim() || createdRange.value))
const isInitialEmpty = computed(() => !loading.value && !loadError.value && rows.value.length === 0)
const isFilterEmpty = computed(() => !loading.value && !loadError.value && rows.value.length > 0 && filteredRows.value.length === 0)

const pageNumbers = computed(() => {
  const pages: number[] = []
  const last = totalPages.value
  const start = Math.max(1, Math.min(page.value - 2, last - 4))
  for (let index = start; index <= Math.min(last, start + 4); index += 1) pages.push(index)
  return pages
})

const rangeLabel = computed(() => {
  if (!createdRange.value) return ''
  return `${createdRange.value[0] || '开始日期'} - ${createdRange.value[1] || '结束日期'}`
})

const uploadHint = computed(() => uploadFiles.value.length ? `已选择 ${uploadFiles.value.length} 个视频文件` : '点击选择本地视频文件')

function load() {
  const version = ++requestVersion
  loading.value = true
  loadError.value = ''
  window.setTimeout(() => {
    if (version !== requestVersion) return
    const demoState = String(route.query.demoState ?? '')
    if (demoState === 'error') {
      rows.value = []
      total.value = 0
      loadError.value = '网络连接异常，请稍后重试'
    } else if (demoState === 'empty') {
      rows.value = []
      total.value = 0
    } else {
      rows.value = seed.map(task => ({ ...task }))
      total.value = rows.value.length
      page.value = 1
    }
    loaded.value = true
    loading.value = false
  }, 320)
}

function retry() {
  load()
}

function selectStatus(value: '' | TaskStatus) {
  statusFilter.value = value
  statusMenuOpen.value = false
  page.value = 1
}

function clearRange() {
  createdRange.value = null
  rangeDraft.value = { start: '', end: '' }
  activeDateField.value = 'start'
  page.value = 1
}

function confirmRange() {
  const start = rangeDraft.value.start
  const end = rangeDraft.value.end
  if (!start && !end) {
    createdRange.value = null
  } else if (start && end && start > end) {
    createdRange.value = [end, start]
  } else {
    createdRange.value = [start, end]
  }
  page.value = 1
}

function onGoodsSearch() {
  page.value = 1
}

function openCreate() {
  formMode.value = 'create'
  form.value = emptyForm()
  formError.value = ''
  formOpen.value = true
}

function openCopy(task: ShortVideoTask) {
  formMode.value = 'copy'
  form.value = {
    demandNo: task.demandNo,
    goodsNo: task.goodsNo,
    categoryL1Name: task.categoryL1Name,
    categoryL2Name: task.categoryL2Name,
    transferDate: task.transferDate,
    submitterName: task.submitterName,
    handlerName: task.handlerName,
  }
  formError.value = ''
  formOpen.value = true
}

function submitForm() {
  if (!form.value.demandNo.trim()) {
    formError.value = '请输入需求编号'
    return
  }
  if (!form.value.goodsNo.trim()) {
    formError.value = '请输入货号'
    return
  }
  if (!form.value.transferDate) {
    formError.value = '请选择转款时间'
    return
  }
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  const createTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:00`
  const task: ShortVideoTask = {
    id: `sv-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    demandNo: form.value.demandNo.trim(),
    goodsNo: form.value.goodsNo.trim(),
    categoryL1Name: form.value.categoryL1Name.trim(),
    categoryL2Name: form.value.categoryL2Name.trim(),
    transferDate: form.value.transferDate,
    videoCount: 0,
    submitterName: form.value.submitterName.trim() || '当前用户',
    handlerName: form.value.handlerName.trim() || '待分配',
    createTime,
    status: 'IN_PROGRESS',
  }
  rows.value = [task, ...rows.value]
  total.value = rows.value.length
  formOpen.value = false
  page.value = 1
  ElMessage.success(formMode.value === 'copy' ? '任务已复制，视频数量从 0 开始累计' : '任务已创建')
}

function openUpload(task: ShortVideoTask) {
  uploadTask.value = task
  uploadFiles.value = []
}

function pickUploadFiles(event: Event) {
  const input = event.target as HTMLInputElement
  uploadFiles.value = Array.from(input.files ?? [])
}

function confirmUpload() {
  if (!uploadTask.value) {
    ElMessage.error('缺少需求单信息')
    return
  }
  if (!uploadFiles.value.length) {
    ElMessage.error('请选择要上传的视频文件')
    return
  }
  uploadTask.value.videoCount += uploadFiles.value.length
  uploadTask.value.status = 'IN_PROGRESS'
  const count = uploadFiles.value.length
  uploadTask.value = null
  uploadFiles.value = []
  ElMessage.success(`已上传 ${count} 条视频`)
}

function askEnd(task: ShortVideoTask) {
  endTask.value = task
}

function confirmEnd() {
  if (!endTask.value) return
  endTask.value.status = 'COMPLETED'
  endTask.value = null
  ElMessage.success('任务已结束')
}

function switchPage(next: number) {
  if (next < 1 || next > totalPages.value) return
  page.value = next
}

onMounted(load)
</script>

<template>
  <section class="svd-list" data-testid="short-video-task-view">
    <header class="svd-toolbar">
      <div class="svd-toolbar__row">
        <h1>短视频任务</h1>
        <button v-if="!isInitialEmpty" type="button" class="svd-btn svd-btn--primary" data-testid="short-video-create" @click="openCreate">
          <span class="svd-btn__plus">+</span>新建任务
        </button>
      </div>
      <div v-if="!isInitialEmpty" class="svd-toolbar__filter">
        <label class="svd-field">
          <span class="svd-field__label">状态</span>
          <div class="svd-status">
            <button type="button" class="svd-status__trigger" :class="{ 'is-open': statusMenuOpen }" aria-label="状态筛选" @click="statusMenuOpen = !statusMenuOpen">
              <span>{{ statusOptions.find(item => item.value === statusFilter)?.label ?? '全部状态' }}</span>
              <ChevronDown :size="12" class="svd-status__chevron" :class="{ 'is-open': statusMenuOpen }" />
            </button>
            <div v-if="statusMenuOpen" class="svd-status__menu" role="listbox">
              <button
                v-for="option in statusOptions"
                :key="option.value || 'all'"
                type="button"
                class="svd-status__option"
                :class="{ 'is-selected': statusFilter === option.value }"
                @click="selectStatus(option.value)"
              >
                <span>{{ option.label }}</span>
                <Check v-if="statusFilter === option.value" :size="16" />
              </button>
            </div>
          </div>
        </label>
        <label class="svd-field svd-field--date">
          <span class="svd-field__label">创建时间</span>
          <div class="svd-range" :class="{ 'is-open': activeDateField === 'start' || activeDateField === 'end' }">
            <Calendar :size="14" class="svd-range__icon" />
            <input
              v-model="rangeDraft.start"
              type="text"
              inputmode="numeric"
              placeholder="开始日期"
              aria-label="开始日期"
              class="svd-range__input"
              @focus="activeDateField = 'start'"
              @change="confirmRange"
            />
            <span class="svd-range__sep">-</span>
            <input
              v-model="rangeDraft.end"
              type="text"
              inputmode="numeric"
              placeholder="结束日期"
              aria-label="结束日期"
              class="svd-range__input"
              @focus="activeDateField = 'end'"
              @change="confirmRange"
            />
            <button v-if="createdRange || rangeDraft.start || rangeDraft.end" type="button" class="svd-range__clear" aria-label="清空创建时间" @click.stop="clearRange">
              <X :size="14" />
            </button>
          </div>
        </label>
        <label class="svd-field">
          <span class="svd-field__label">搜索</span>
          <span class="svd-search">
            <Search :size="16" class="svd-search__icon" />
            <input v-model="goodsKeyword" type="search" placeholder="搜索货号..." aria-label="搜索货号" @input="onGoodsSearch" />
          </span>
        </label>
      </div>
    </header>

    <div v-if="loading" class="svd-stats" aria-busy="true">
      <div v-for="index in 4" :key="index" class="svd-stats__card">
        <span class="svd-skeleton svd-skeleton--label" />
        <span class="svd-skeleton svd-skeleton--value" />
      </div>
    </div>

    <div v-if="loadError" class="svd-failure" role="alert">
      <AlertCircle :size="22" />
      <p>{{ loadError }}</p>
      <button type="button" class="svd-btn" @click="retry">重新加载</button>
    </div>

    <template v-else-if="!loading">
      <div v-if="isInitialEmpty" class="svd-empty">
        <img :src="emptyIllustration" alt="" class="svd-empty__img" />
        <p class="svd-empty__title">暂无短视频任务</p>
        <p class="svd-empty__desc">请点击「新建任务」按钮开始创建第一个任务</p>
        <button type="button" class="svd-btn svd-btn--primary svd-empty__btn" @click="openCreate">
          <span class="svd-btn__plus">+</span>新建任务
        </button>
      </div>

      <template v-else>
        <div class="svd-stats">
          <div class="svd-stats__card"><span class="svd-stats__label">任务数</span><span class="svd-stats__value">{{ summary.taskCount }}个</span></div>
          <div class="svd-stats__card"><span class="svd-stats__label">拍摄中任务</span><span class="svd-stats__value">{{ summary.inProgressCount }}个</span></div>
          <div class="svd-stats__card"><span class="svd-stats__label">已完成任务</span><span class="svd-stats__value">{{ summary.completedCount }}个</span></div>
          <div class="svd-stats__card"><span class="svd-stats__label">提交视频数</span><span class="svd-stats__value">{{ summary.videoCount }}条</span></div>
        </div>

        <div v-if="isFilterEmpty" class="svd-empty svd-empty--filter">
          <img :src="emptyIllustration" alt="" class="svd-empty__img" />
          <p class="svd-empty__search-text">暂无搜索结果</p>
        </div>

        <div v-else class="svd-table-wrap">
          <div class="svd-table-scroll">
            <table class="svd-table">
              <colgroup>
                <col style="width:184px" /><col style="width:132px" /><col style="width:148px" /><col style="width:132px" />
                <col style="width:132px" /><col style="width:148px" /><col style="width:148px" /><col style="width:196px" />
                <col style="width:104px" /><col style="width:236px" />
              </colgroup>
              <thead>
                <tr>
                  <th>需求编号</th><th>货号</th><th>品类</th><th>转款时间</th><th>累计视频数量</th>
                  <th>提交人</th><th>处理人</th><th>创建时间</th><th>状态</th><th class="svd-table__actions-head">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="task in visibleRows" :key="task.id" class="svd-table__row">
                  <td :title="task.demandNo"><span class="svd-cell">{{ task.demandNo }}</span></td>
                  <td :title="task.goodsNo">
                    <span class="svd-cell"><template v-for="(part, index) in highlightParts(task.goodsNo)" :key="index"><span :class="{ 'svd-hit': part.highlight }">{{ part.text }}</span></template></span>
                  </td>
                  <td :title="formatCategory(task)"><span class="svd-cell">{{ formatCategory(task) }}</span></td>
                  <td>{{ task.transferDate || '—' }}</td>
                  <td>{{ task.videoCount }} 条</td>
                  <td :title="task.submitterName"><span class="svd-cell">{{ task.submitterName || '—' }}</span></td>
                  <td :title="task.handlerName"><span class="svd-cell">{{ task.handlerName || '—' }}</span></td>
                  <td>{{ task.createTime }}</td>
                  <td>
                    <span class="svd-status-cell" :class="task.status === 'COMPLETED' ? 'is-completed' : 'is-running'">
                      <i class="svd-dot" />{{ statusLabel(task.status) }}
                    </span>
                  </td>
                  <td class="svd-table__actions">
                    <div class="svd-actions">
                      <button type="button" class="svd-actions__btn" @click="detailTask = task">详情</button>
                      <button type="button" class="svd-actions__btn is-primary" @click="openCopy(task)">复制</button>
                      <button type="button" class="svd-actions__btn is-primary" @click="openUpload(task)">上传视频</button>
                      <button v-if="task.status === 'IN_PROGRESS'" type="button" class="svd-actions__btn is-danger" @click="askEnd(task)">结束</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <footer v-if="!isFilterEmpty" class="svd-pager">
          <span class="svd-pager__total">共 {{ filteredRows.length }} 条</span>
          <div class="svd-pager__bar">
            <button type="button" class="svd-pager__btn" aria-label="上一页" :disabled="page <= 1" @click="switchPage(page - 1)"><ChevronLeft :size="16" /></button>
            <button
              v-for="number in pageNumbers"
              :key="number"
              type="button"
              class="svd-pager__num"
              :class="{ 'is-current': number === page }"
              @click="switchPage(number)"
            >{{ number }}</button>
            <button type="button" class="svd-pager__btn" aria-label="下一页" :disabled="page >= totalPages" @click="switchPage(page + 1)"><ChevronRight :size="16" /></button>
          </div>
        </footer>
      </template>
    </template>

    <div v-if="detailTask" class="svd-mask svd-mask--drawer" @click.self="detailTask = null">
      <aside class="svd-drawer" role="dialog" aria-label="短视频任务详情">
        <header>
          <div><h2>{{ detailTask.demandNo }}</h2><p>{{ detailTask.goodsNo }} · {{ formatCategory(detailTask) }}</p></div>
          <button type="button" aria-label="关闭详情" @click="detailTask = null"><X :size="18" /></button>
        </header>
        <div class="svd-drawer__body">
          <dl>
            <div><dt>状态</dt><dd><span class="svd-status-cell" :class="detailTask.status === 'COMPLETED' ? 'is-completed' : 'is-running'"><i class="svd-dot" />{{ statusLabel(detailTask.status) }}</span></dd></div>
            <div><dt>转款时间</dt><dd>{{ detailTask.transferDate || '—' }}</dd></div>
            <div><dt>累计视频数量</dt><dd>{{ detailTask.videoCount }} 条</dd></div>
            <div><dt>提交人</dt><dd>{{ detailTask.submitterName || '—' }}</dd></div>
            <div><dt>处理人</dt><dd>{{ detailTask.handlerName || '—' }}</dd></div>
            <div><dt>创建时间</dt><dd>{{ detailTask.createTime }}</dd></div>
          </dl>
          <h3>视频列表</h3>
          <ul v-if="detailTask.videoCount" class="svd-video-list">
            <li v-for="index in Math.min(detailTask.videoCount, 5)" :key="index">
              <span>{{ detailTask.goodsNo }}-V{{ index }}.mp4</span>
              <small>已提交</small>
            </li>
          </ul>
          <p v-else class="svd-video-empty">暂未上传视频</p>
        </div>
        <footer>
          <button type="button" class="svd-btn" @click="detailTask = null">关闭</button>
          <button type="button" class="svd-btn svd-btn--primary" @click="openCopy(detailTask); detailTask = null">复制任务</button>
        </footer>
      </aside>
    </div>

    <div v-if="uploadTask" class="svd-mask" @click.self="uploadTask = null">
      <section class="svd-modal" role="dialog" aria-label="上传视频">
        <header><h2>上传视频</h2><button type="button" aria-label="关闭上传弹窗" @click="uploadTask = null"><X :size="18" /></button></header>
        <div class="svd-modal__body">
          <p class="svd-modal__hint">{{ uploadTask.demandNo }} · {{ uploadTask.goodsNo }}</p>
          <button type="button" class="svd-upload" @click="uploadInput?.click()">
            <Upload :size="20" />
            <span>{{ uploadHint }}</span>
          </button>
          <input ref="uploadInput" type="file" accept="video/*" multiple hidden @change="pickUploadFiles" />
          <ul v-if="uploadFiles.length" class="svd-upload__files">
            <li v-for="file in uploadFiles" :key="file.name">{{ file.name }}</li>
          </ul>
        </div>
        <footer>
          <button type="button" class="svd-btn" @click="uploadTask = null">取消</button>
          <button type="button" class="svd-btn svd-btn--primary" @click="confirmUpload">确认上传</button>
        </footer>
      </section>
    </div>

    <div v-if="endTask" class="svd-mask" @click.self="endTask = null">
      <section class="svd-modal svd-modal--confirm" role="alertdialog" aria-label="结束任务">
        <header><h2>结束任务</h2><button type="button" aria-label="关闭结束任务弹窗" @click="endTask = null"><X :size="18" /></button></header>
        <div class="svd-modal__body"><p class="svd-confirm-text">确认结束？结束后将停止该货号的视频上传</p></div>
        <footer>
          <button type="button" class="svd-btn" @click="endTask = null">取消</button>
          <button type="button" class="svd-btn svd-btn--danger" @click="confirmEnd">确认结束</button>
        </footer>
      </section>
    </div>

    <div v-if="formOpen" class="svd-mask" @click.self="formOpen = false">
      <section class="svd-modal" role="dialog" aria-label="新建任务">
        <header><h2>{{ formMode === 'copy' ? '复制任务' : '新建任务' }}</h2><button type="button" aria-label="关闭新建任务弹窗" @click="formOpen = false"><X :size="18" /></button></header>
        <form class="svd-modal__body svd-form" @submit.prevent="submitForm">
          <label><span>需求编号 <em>*</em></span><input v-model="form.demandNo" maxlength="40" placeholder="请输入需求编号" /></label>
          <label><span>货号 <em>*</em></span><input v-model="form.goodsNo" maxlength="40" placeholder="请输入货号" /></label>
          <div class="svd-form__row">
            <label><span>品类（一级）</span><input v-model="form.categoryL1Name" maxlength="20" placeholder="如：服装" /></label>
            <label><span>品类（二级）</span><input v-model="form.categoryL2Name" maxlength="20" placeholder="如：羽绒服" /></label>
          </div>
          <div class="svd-form__row">
            <label><span>转款时间 <em>*</em></span><input v-model="form.transferDate" type="date" /></label>
            <label><span>提交人</span><input v-model="form.submitterName" maxlength="20" placeholder="请输入提交人" /></label>
          </div>
          <label><span>处理人</span><input v-model="form.handlerName" maxlength="20" placeholder="请输入处理人" /></label>
          <p v-if="formError" class="svd-form__error" role="alert">{{ formError }}</p>
          <footer>
            <button type="button" class="svd-btn" @click="formOpen = false">取消</button>
            <button type="submit" class="svd-btn svd-btn--primary">{{ formMode === 'copy' ? '复制' : '创建' }}</button>
          </footer>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped>
.svd-list{display:flex;flex-direction:column;width:100%;height:100%;min-height:0;padding:19px 24px 16px;box-sizing:border-box;overflow:hidden;color:#111;font-size:14px;line-height:22px;font-family:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
.svd-toolbar{flex-shrink:0}
.svd-toolbar__row{display:flex;align-items:center;justify-content:space-between;height:24px}
.svd-toolbar__row h1{margin:0;font-size:16px;font-weight:500;line-height:24px;color:#111}
.svd-toolbar__filter{display:flex;align-items:flex-start;gap:12px;margin-top:16px}
.svd-field{display:flex;flex-direction:column;gap:8px}
.svd-field__label{font-size:14px;line-height:22px;color:#111}
.svd-field--date{width:248px}
.svd-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:32px;padding:0 16px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;cursor:pointer;white-space:nowrap}
.svd-btn:hover{background:#f7f7f8}
.svd-btn--primary{border-color:#111;background:#111;color:#fff}
.svd-btn--primary:hover{background:#333}
.svd-btn--danger{border-color:#d33;background:#fff;color:#d33}
.svd-btn--danger:hover{background:#fff5f4}
.svd-btn__plus{font-size:16px;line-height:1}
.svd-status{position:relative;width:160px}
.svd-status__trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:8px;width:100%;height:32px;padding:5px 12px;box-sizing:border-box;border:1px solid #eaeaea;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;cursor:pointer}
.svd-status__trigger.is-open{border-color:#111}
.svd-status__chevron{transition:transform .15s}
.svd-status__chevron.is-open{transform:rotate(180deg)}
.svd-status__menu{position:absolute;top:36px;left:0;z-index:20;display:flex;flex-direction:column;width:160px;padding:4px;border:1px solid #eaeaea;border-radius:8px;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.08)}
.svd-status__option{display:flex;align-items:center;justify-content:space-between;height:36px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:#111;font:inherit;font-size:14px;cursor:pointer}
.svd-status__option:hover{background:#f4f4f5}
.svd-status__option.is-selected{font-weight:500}
.svd-range{display:flex;align-items:center;gap:4px;height:32px;padding:0 10px;border:1px solid #eaeaea;border-radius:8px;background:#fff;box-sizing:border-box}
.svd-range:focus-within{border-color:#111}
.svd-range__icon{flex-shrink:0;color:#bebebe}
.svd-range__input{min-width:0;width:86px;padding:0;border:0;outline:0;background:transparent;color:#111;font:inherit;font-size:13px}
.svd-range__input::placeholder{color:#bebebe}
.svd-range__sep{color:#bebebe}
.svd-range__clear{display:grid;place-items:center;width:16px;height:16px;flex-shrink:0;padding:0;border:0;background:transparent;color:#999;cursor:pointer}
.svd-range__clear:hover{color:#111}
.svd-search{display:flex;align-items:center;gap:8px;width:240px;height:32px;padding:5px 12px;box-sizing:border-box;border:1px solid #eaeaea;border-radius:8px;background:#fff}
.svd-search:focus-within{border-color:#111}
.svd-search__icon{flex-shrink:0;color:#bebebe}
.svd-search input{flex:1;min-width:0;padding:0;border:0;outline:0;background:transparent;color:#111;font:inherit;font-size:14px}
.svd-search input::placeholder{color:#bebebe}
.svd-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));max-width:1260px;gap:12px;flex-shrink:0;margin-top:16px}
.svd-stats__card{display:flex;flex-direction:column;height:78px;padding:16px;box-sizing:border-box;border:1px solid #eaeaea;border-radius:12px;background:#fff}
.svd-stats__label{font-size:12px;font-weight:500;line-height:20px;color:#666}
.svd-stats__value{margin-top:0;font-size:24px;font-weight:400;line-height:32px;color:#111}
.svd-skeleton{display:block;border-radius:4px;background:linear-gradient(90deg,#f0f0f0 25%,#f7f7f7,#f0f0f0 75%);background-size:200% 100%;animation:svd-shimmer 1.2s ease-in-out infinite}
.svd-skeleton--label{width:56px;height:20px}
.svd-skeleton--value{width:88px;height:24px;margin-top:6px}
@keyframes svd-shimmer{0%{background-position:100% 0}to{background-position:-100% 0}}
.svd-table-wrap{display:flex;flex:1;min-height:0;flex-direction:column;margin-top:16px;border:1px solid #eaeaea;border-radius:8px;overflow:hidden;background:#fff}
.svd-table-scroll{flex:1;min-height:0;overflow:auto}
.svd-table{width:100%;min-width:1560px;border-collapse:separate;border-spacing:0;table-layout:fixed;white-space:nowrap}
.svd-table th{position:sticky;top:0;z-index:2;height:40px;padding:0 20px;border-bottom:1px solid #eaeaea;background:#fafafa;font-size:14px;font-weight:500;line-height:22px;color:#666;text-align:left}
.svd-table td{height:57px;padding:0 20px;border-bottom:1px solid #eaeaea;font-size:14px;line-height:22px;color:#111;vertical-align:middle}
.svd-table tbody tr:last-child td{border-bottom:none}
.svd-table tbody tr:hover td,.svd-table tbody tr:hover .svd-table__actions{background:#fafafa}
.svd-cell{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.svd-hit{color:#007fff}
.svd-status-cell{display:inline-flex;align-items:center;font-size:14px}
.svd-dot{width:6px;height:6px;margin-right:8px;border-radius:50%;background:#007fff}
.svd-status-cell.is-completed .svd-dot{background:#00a870}
.svd-status-cell.is-completed{color:#00a870}
.svd-table__actions-head,.svd-table__actions{position:sticky;right:0;z-index:1;background:#fff}
.svd-table__actions-head{z-index:3;background:#fafafa}
.svd-table__actions{box-shadow:-12px 0 12px rgba(0,0,0,.04)}
.svd-actions{display:flex;align-items:center;gap:16px}
.svd-actions__btn{padding:0;border:0;background:transparent;font:inherit;font-size:14px;line-height:22px;color:#666;cursor:pointer;white-space:nowrap;transition:color .15s}
.svd-actions__btn:hover{color:#111}
.svd-actions__btn.is-primary{color:#007fff}
.svd-actions__btn.is-primary:hover{color:#005fcc}
.svd-actions__btn.is-danger{color:#d33}
.svd-actions__btn.is-danger:hover{color:#a12a2a}
.svd-pager{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;height:32px;margin-top:16px}
.svd-pager__total{font-size:14px;line-height:22px;color:#999}
.svd-pager__bar{display:flex;align-items:center;gap:8px}
.svd-pager__btn,.svd-pager__num{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid #d3d3d3;border-radius:8px;background:#fff;color:#111;font:inherit;font-size:14px;cursor:pointer;box-sizing:border-box}
.svd-pager__btn:disabled{opacity:.5;cursor:not-allowed}
.svd-pager__btn:not(:disabled):hover,.svd-pager__num:hover{border-color:#111}
.svd-pager__num.is-current{border-color:#111;font-weight:500}
.svd-empty{display:flex;flex:1;min-height:0;flex-direction:column;align-items:center;justify-content:flex-start;margin-top:16px;padding-top:289px;box-sizing:border-box;text-align:center}
.svd-empty--filter{padding-top:120px}
.svd-empty__img{width:80px;height:80px;margin-bottom:4px}
.svd-empty__title{margin:0;font-size:14px;font-weight:500;line-height:22px;color:#111}
.svd-empty__desc{margin:0;font-size:12px;line-height:20px;color:#999}
.svd-empty__search-text{margin:0;font-size:14px;line-height:22px;color:#999}
.svd-empty__btn{margin-top:16px}
.svd-failure{display:flex;flex:1;min-height:0;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:#666}
.svd-failure p{margin:0}
.svd-mask{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.28)}
.svd-mask--drawer{justify-content:flex-end;align-items:stretch}
.svd-drawer{display:flex;width:420px;max-width:92vw;height:100%;flex-direction:column;background:#fff;box-shadow:-8px 0 30px rgba(0,0,0,.08)}
.svd-drawer>header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:22px 22px 18px;border-bottom:1px solid #eee}
.svd-drawer h2{margin:0;font-size:18px;font-weight:500;line-height:26px}
.svd-drawer header p{margin:6px 0 0;color:#999;font-size:12px;line-height:20px}
.svd-drawer header button,.svd-modal header button{display:grid;width:30px;height:30px;place-items:center;flex-shrink:0;border:0;border-radius:6px;background:transparent;color:#666;cursor:pointer}
.svd-drawer header button:hover,.svd-modal header button:hover{background:#f3f3f3}
.svd-drawer__body{flex:1;overflow:auto;padding:20px 22px}
.svd-drawer dl{margin:0}
.svd-drawer dl>div{display:grid;grid-template-columns:100px 1fr;gap:12px;padding:12px 0;border-bottom:1px solid #f2f2f2;font-size:13px}
.svd-drawer dt{color:#999}
.svd-drawer dd{margin:0;color:#333}
.svd-drawer h3{margin:22px 0 10px;font-size:14px;font-weight:500}
.svd-video-list{margin:0;padding:0;list-style:none;border:1px solid #eee;border-radius:8px}
.svd-video-list li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-bottom:1px solid #f2f2f2;font-size:13px}
.svd-video-list li:last-child{border-bottom:none}
.svd-video-list small{color:#999}
.svd-video-empty{margin:0;color:#999;font-size:13px}
.svd-drawer>footer{display:flex;justify-content:flex-end;gap:8px;padding:14px 22px;border-top:1px solid #eee}
.svd-modal{width:460px;max-width:92vw;border-radius:12px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.16)}
.svd-modal--confirm{width:400px}
.svd-modal>header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px;border-bottom:1px solid #eee}
.svd-modal h2{margin:0;font-size:16px;font-weight:500}
.svd-modal__body{display:flex;flex-direction:column;gap:12px;padding:20px}
.svd-modal__hint{margin:0;color:#999;font-size:12px;line-height:20px}
.svd-confirm-text{margin:0;color:#333;font-size:14px;line-height:22px}
.svd-upload{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:120px;border:1px dashed #d9dce1;border-radius:8px;background:#fafafa;color:#666;font:inherit;font-size:13px;cursor:pointer}
.svd-upload:hover{border-color:#111;color:#111}
.svd-upload__files{max-height:140px;overflow:auto;margin:0;padding:0;list-style:none;font-size:12px;color:#666}
.svd-upload__files li{padding:6px 0;border-bottom:1px solid #f2f2f2}
.svd-modal>footer,.svd-form footer{display:flex;justify-content:flex-end;gap:8px;padding:0 20px 20px}
.svd-form{display:flex;flex-direction:column;gap:14px;padding:20px}
.svd-form footer{padding:4px 0 0}
.svd-form label{display:flex;flex-direction:column;gap:6px;color:#555;font-size:12px}
.svd-form label em{color:#d33;font-style:normal}
.svd-form input{width:100%;height:34px;box-sizing:border-box;padding:0 10px;border:1px solid #dfe2e6;border-radius:7px;outline:0;color:#111;font:inherit;font-size:13px;background:#fff}
.svd-form input:focus{border-color:#111}
.svd-form__row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.svd-form__error{margin:0;color:#d33;font-size:12px}
@media(max-width:1100px){.svd-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.svd-toolbar__filter{flex-wrap:wrap}}
@media(max-width:720px){.svd-list{padding:16px}.svd-toolbar__row{height:auto}.svd-field--date{width:100%}.svd-range{width:100%}.svd-status,.svd-search{width:100%}.svd-stats{grid-template-columns:1fr 1fr}.svd-form__row{grid-template-columns:1fr}.svd-empty{padding-top:80px}}
@media(prefers-reduced-motion:reduce){.svd-skeleton{animation:none}}
</style>
