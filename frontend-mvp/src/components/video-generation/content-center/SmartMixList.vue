<template>
  <div class="smix-root">
    <header class="smix-head">
      <div class="smix-head__row">
        <div class="smix-title-group">
          <h1>智能混剪</h1>
          <p>查看历史任务、成片与执行日志</p>
        </div>
        <button type="button" class="smix-create" @click="createTask">
          <Plus :size="16" />
          新建任务
        </button>
      </div>
      <div class="smix-search">
        <div class="smix-search__box">
          <Search :size="16" class="smix-search__icon" />
          <input v-model="keyword" type="text" placeholder="搜索货号" aria-label="搜索货号" @keyup.enter="applySearch" />
          <button v-if="keyword" type="button" class="smix-search__clear" aria-label="清空搜索" @click="clearSearch"><X :size="14" /></button>
        </div>
        <button type="button" class="smix-search__btn" @click="applySearch">查询</button>
      </div>
      <div class="smix-tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          role="tab"
          class="smix-tab"
          :class="{ 'smix-tab--active': statusFilter === tab.key }"
          :aria-selected="statusFilter === tab.key"
          @click="statusFilter = tab.key"
        >
          {{ tab.label }}
          <span class="smix-tab__count">{{ tab.count }}</span>
        </button>
      </div>
    </header>

    <div v-if="loading" class="smix-state">正在加载任务列表</div>
    <div v-else-if="loadError" class="smix-state smix-state--error">
      <p>任务加载失败，请检查网络后重试</p>
      <button type="button" class="smix-retry" @click="reload">重新加载</button>
    </div>
    <div v-else-if="!cards.length" class="smix-state smix-state--empty">
      <img :src="emptyIllustration" alt="" aria-hidden="true" width="80" height="80" />
      <template v-if="searched">
        <p class="smix-empty__muted">暂无搜索结果</p>
      </template>
      <template v-else>
        <p class="smix-empty__title">暂无智能混剪任务</p>
        <p class="smix-empty__desc">请点击「新建任务」按钮开始创建第一个任务</p>
        <button type="button" class="smix-create smix-empty__btn" @click="createTask"><Plus :size="16" />新建任务</button>
      </template>
    </div>
    <div v-else class="smix-cards">
      <article v-for="task in cards" :key="task.id" class="smix-card">
        <div class="smix-card__cover" :style="{ background: task.cover }">
          <span class="smix-card__initial">{{ task.goodsNo.slice(-2) }}</span>
          <template v-if="task.status === 'generating'">
            <div class="smix-card__overlay">
              <LoaderCircle :size="18" class="smix-spin" />
              <span>生成中... {{ task.progress }}%</span>
            </div>
          </template>
          <template v-else-if="task.status === 'failed'">
            <div class="smix-card__overlay">
              <AlertCircle :size="18" />
              <span>{{ task.error ?? '生成失败' }}</span>
            </div>
          </template>
          <template v-else>
            <span class="smix-card__play"><Play :size="14" /></span>
            <span class="smix-card__duration">{{ task.duration }}</span>
          </template>
        </div>
        <div class="smix-card__body">
          <div class="smix-card__row">
            <span class="smix-card__name">{{ task.goodsNo }}</span>
            <button type="button" class="smix-card__more" :aria-label="`更多操作 ${task.goodsNo}`" @click.stop="menuTask = menuTask?.id === task.id ? null : task">
              <MoreHorizontal :size="16" />
            </button>
          </div>
          <p class="smix-card__meta">
            <span>{{ task.id }}</span>
            <span class="smix-card__sep" />
            <span>{{ task.createdAt }}</span>
          </p>
          <p class="smix-card__status" :class="`smix-card__status--${task.status}`">{{ statusLabel(task) }}</p>
        </div>
        <div v-if="menuTask?.id === task.id" class="smix-menu">
          <button type="button" class="smix-menu__item smix-menu__item--danger" @click="askDelete(task)">删除</button>
        </div>
      </article>
    </div>

    <p v-if="cards.length" class="smix-load-more">已加载全部 {{ filtered.length }} 项</p>

    <div v-if="deleteTask" class="smix-mask" @click.self="deleteTask = null">
      <section class="smix-confirm" role="alertdialog" aria-label="确认删除">
        <h2>确认删除？</h2>
        <p>删除后不可恢复</p>
        <footer>
          <button type="button" class="smix-plain" @click="deleteTask = null">取消</button>
          <button type="button" class="smix-danger" @click="confirmDelete">删除</button>
        </footer>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { AlertCircle, LoaderCircle, MoreHorizontal, Play, Plus, Search, X } from 'lucide-vue-next'
import emptyIllustration from '@/assets/content-center/empty-demand.svg'
import { ElMessage } from 'element-plus'

type MixStatus = 'generating' | 'completed' | 'failed'
interface MixTask {
  id: string
  goodsNo: string
  createdAt: string
  status: MixStatus
  progress: number
  duration: string
  error?: string
  cover: string
}

const route = useRoute()
const keyword = ref('')
const searched = ref('')
const statusFilter = ref<'all' | MixStatus>('all')
const loading = ref(true)
const loadError = ref(route.query.demoState === 'error')
const menuTask = ref<MixTask | null>(null)
const deleteTask = ref<MixTask | null>(null)

const covers = [
  'linear-gradient(135deg,#e8eef8,#cdd9ea)',
  'linear-gradient(135deg,#f6ece4,#e6d2c0)',
  'linear-gradient(135deg,#e7f0ea,#cadfd2)',
  'linear-gradient(135deg,#f2eaf6,#dbcbe6)',
]
const seed: MixTask[] = [
  { id: 'MX-20261128-0131', goodsNo: 'TMFW20261001', createdAt: '2026-11-28 16:42', status: 'completed', progress: 100, duration: '00:18', cover: covers[0]! },
  { id: 'MX-20261128-0128', goodsNo: 'TMFW20261002', createdAt: '2026-11-28 15:10', status: 'completed', progress: 100, duration: '00:22', cover: covers[1]! },
  { id: 'MX-20261128-0124', goodsNo: 'TMFW20261003', createdAt: '2026-11-28 14:03', status: 'generating', progress: 45, duration: '', cover: covers[2]! },
  { id: 'MX-20261127-0119', goodsNo: 'TMFW20261004', createdAt: '2026-11-27 18:22', status: 'completed', progress: 100, duration: '00:15', cover: covers[3]! },
  { id: 'MX-20261127-0115', goodsNo: 'TMFW20261005', createdAt: '2026-11-27 17:36', status: 'failed', progress: 0, duration: '', error: '视频链接异常', cover: covers[0]! },
  { id: 'MX-20261127-0108', goodsNo: 'TMFW20261006', createdAt: '2026-11-27 11:48', status: 'completed', progress: 100, duration: '00:20', cover: covers[1]! },
  { id: 'MX-20261126-0097', goodsNo: 'TMFW20261007', createdAt: '2026-11-26 16:09', status: 'generating', progress: 72, duration: '', cover: covers[2]! },
  { id: 'MX-20261126-0092', goodsNo: 'TMFW20261008', createdAt: '2026-11-26 10:25', status: 'completed', progress: 100, duration: '00:17', cover: covers[3]! },
  { id: 'MX-20261125-0084', goodsNo: 'TMFW20261009', createdAt: '2026-11-25 15:54', status: 'failed', progress: 0, duration: '', error: '生成失败', cover: covers[0]! },
  { id: 'MX-20261125-0079', goodsNo: 'TMFW20261010', createdAt: '2026-11-25 11:12', status: 'completed', progress: 100, duration: '00:19', cover: covers[1]! },
]
const tasks = ref<MixTask[]>(route.query.demoState === 'empty' ? [] : seed)

const filtered = computed(() => {
  let list = tasks.value
  if (statusFilter.value !== 'all') list = list.filter((task) => task.status === statusFilter.value)
  const q = searched.value.trim().toLowerCase()
  if (q) list = list.filter((task) => task.goodsNo.toLowerCase().includes(q))
  return list
})
const cards = computed(() => filtered.value)
const tabs = computed(() => [
  { key: 'all' as const, label: '全部', count: tasks.value.length },
  { key: 'generating' as const, label: '生成中', count: tasks.value.filter((t) => t.status === 'generating').length },
  { key: 'completed' as const, label: '已完成', count: tasks.value.filter((t) => t.status === 'completed').length },
  { key: 'failed' as const, label: '失败', count: tasks.value.filter((t) => t.status === 'failed').length },
])

const statusLabel = (task: MixTask) =>
  task.status === 'generating' ? `生成中 ${task.progress}%` : task.status === 'completed' ? '已完成' : '生成失败'

function applySearch() {
  searched.value = keyword.value.trim()
  menuTask.value = null
}
function clearSearch() {
  keyword.value = ''
  searched.value = ''
}
function reload() {
  loadError.value = false
  loading.value = true
  window.setTimeout(() => {
    loading.value = false
    if (route.query.demoState === 'error') loadError.value = true
  }, 300)
}
function askDelete(task: MixTask) {
  menuTask.value = null
  deleteTask.value = task
}
function confirmDelete() {
  if (!deleteTask.value) return
  const id = deleteTask.value.id
  tasks.value = tasks.value.filter((task) => task.id !== id)
  deleteTask.value = null
  ElMessage.success('已删除')
}
function createTask() {
  ElMessage.info('原型演示：新建任务入口')
}
onMounted(() => {
  window.setTimeout(() => {
    loading.value = false
    if (route.query.demoState === 'error') loadError.value = true
  }, route.query.demoState === 'error' ? 0 : 260)
})
</script>

<style scoped>
.smix-root{height:100%;overflow-y:auto;padding:0 32px 16px;display:flex;flex-direction:column;gap:16px;background:#fff;box-sizing:border-box}
.smix-head{position:sticky;top:0;z-index:2;display:flex;flex-direction:column;gap:16px;padding-top:16px;flex-shrink:0;background:#fff}
.smix-head__row{height:32px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-shrink:0}
.smix-title-group{display:flex;align-items:center;gap:12px;min-width:0;flex:1}
.smix-title-group h1{margin:0;font-size:16px;font-weight:500;line-height:24px;color:#111;white-space:nowrap;flex-shrink:0}
.smix-title-group p{margin:0;font-size:12px;line-height:20px;color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.smix-create{display:inline-flex;align-items:center;justify-content:center;height:32px;gap:8px;padding:5px 16px;border:0;border-radius:8px;background:#111;color:#fff;font-size:14px;line-height:22px;flex-shrink:0;cursor:pointer}
.smix-create:hover{background:#333}
.smix-search{display:flex;align-items:center;gap:12px}
.smix-search__box{position:relative;width:240px}
.smix-search__box input{width:100%;height:32px;border:1px solid #eaeaea;border-radius:8px;padding:0 24px 0 24px;font-size:14px;line-height:22px;color:#111;outline:none;box-sizing:border-box}
.smix-search__box input::placeholder{color:#bebebe}
.smix-search__icon{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#999;z-index:1}
.smix-search__clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;background:transparent;color:#999;cursor:pointer}
.smix-search__btn{height:32px;padding:5px 16px;border:0;border-radius:8px;background:#111;color:#fff;font-size:14px;cursor:pointer}
.smix-tabs{display:flex;align-items:center;gap:8px;padding-bottom:8px}
.smix-tab{display:inline-flex;align-items:center;gap:4px;height:28px;padding:3px 12px;border:0;border-radius:8px;background:transparent;font-size:14px;line-height:22px;color:#666;cursor:pointer;white-space:nowrap}
.smix-tab:hover{background:#fafafa}
.smix-tab--active{background:#fafafa;color:#111;font-weight:500}
.smix-tab__count{font-size:12px;line-height:20px;color:#999}
.smix-tab--active .smix-tab__count{color:#666}
.smix-cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:start;column-gap:16px;row-gap:20px}
@media(max-width:1439px){.smix-cards{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1023px){.smix-cards{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:767px){.smix-cards{grid-template-columns:repeat(2,minmax(0,1fr))}}
.smix-card{position:relative;display:flex;flex-direction:column;gap:12px;min-width:0}
.smix-card__cover{position:relative;width:100%;aspect-ratio:303 / 170;border-radius:12px;background:#fafafa;overflow:hidden;border:1px solid #f1f1f1;box-sizing:border-box}
.smix-card__initial{position:absolute;left:12px;top:10px;font-size:28px;font-weight:600;color:rgba(17,17,17,.16)}
.smix-card__overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:rgba(255,255,255,.72);font-size:12px;line-height:20px;color:#666;text-align:center;padding:0 8px}
.smix-card__play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;background:rgba(17,17,17,.6);color:#fff}
.smix-card__duration{position:absolute;right:8px;bottom:8px;display:inline-flex;align-items:center;height:24px;padding:5px 6px;border-radius:4px;background:#111;color:#fff;font-size:12px;line-height:14px;box-sizing:border-box}
.smix-card__body{display:flex;flex-direction:column;gap:4px;min-width:0}
.smix-card__row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0}
.smix-card__name{min-width:0;font-size:14px;font-weight:500;line-height:22px;color:#111;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.smix-card__more{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:none;color:#666;cursor:pointer}
.smix-card__more:hover{background:#f3f4f6}
.smix-card__meta{display:flex;align-items:center;gap:12px;margin:0;min-width:0;font-size:12px;line-height:20px;color:#999;white-space:nowrap}
.smix-card__sep{flex-shrink:0;width:1px;height:12px;background:#eaeaea}
.smix-card__status{margin:0;font-size:12px;line-height:20px;color:#999}
.smix-card__status--generating{color:#007fff}
.smix-card__status--completed{color:#49c06d}
.smix-card__status--failed{color:#ff3c3c}
.smix-menu{position:absolute;right:0;top:calc(100% - 52px);z-index:5;min-width:96px;padding:4px;border:1px solid #eaeaea;border-radius:8px;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.08)}
.smix-menu__item{display:flex;width:100%;align-items:center;height:32px;padding:0 10px;border:0;border-radius:6px;background:transparent;font-size:14px;cursor:pointer}
.smix-menu__item:hover{background:#fafafa}
.smix-menu__item--danger{color:#ff3c3c}
.smix-state{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:24px 0;color:#999;font-size:14px}
.smix-state--error p{margin:0}
.smix-retry{height:32px;margin-top:12px;padding:0 16px;border:1px solid #eaeaea;border-radius:8px;background:#fff;font-size:14px;cursor:pointer}
.smix-state--empty img{display:block;width:80px;height:80px}
.smix-empty__muted{margin:4px 0 0;font-size:14px;line-height:22px;color:#999;text-align:center}
.smix-empty__title{margin:4px 0 0;font-size:14px;font-weight:500;line-height:22px;color:#111}
.smix-empty__desc{margin:0;font-size:12px;line-height:20px;color:#999}
.smix-empty__btn{margin-top:16px}
.smix-load-more{margin:0;padding-top:12px;display:flex;align-items:center;justify-content:center;font-size:12px;line-height:20px;color:#999}
.smix-spin{animation:smix-rotate 1s linear infinite}
@keyframes smix-rotate{to{transform:rotate(360deg)}}
.smix-mask{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.28)}
.smix-confirm{width:320px;padding:24px;border-radius:12px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.16)}
.smix-confirm h2{margin:0;font-size:16px;font-weight:500;line-height:24px;color:#111}
.smix-confirm p{margin:8px 0 0;font-size:14px;line-height:22px;color:#666}
.smix-confirm footer{display:flex;justify-content:flex-end;gap:8px;margin-top:24px}
.smix-plain,.smix-danger{height:32px;padding:0 16px;border-radius:8px;font-size:14px;cursor:pointer}
.smix-plain{border:1px solid #eaeaea;background:#fff;color:#111}
.smix-danger{border:0;background:#111;color:#fff}
</style>
