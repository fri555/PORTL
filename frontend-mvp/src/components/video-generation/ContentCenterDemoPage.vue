<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { AlertCircle, ChevronLeft, ChevronRight, Plus, RefreshCw, Search, X } from 'lucide-vue-next'
import {
  contentCenterDemoModules,
  contentCenterDemoStatuses,
  type ContentCenterDemoItem,
  type ContentCenterDemoStatus,
} from '@/mock/content-center-demo'

type DemoState = 'success' | 'empty' | 'error'

const props = withDefaults(defineProps<{
  moduleKey: string
  title?: string
  description?: string
  primaryAction?: string
  initialState?: string
}>(), {
  title: '',
  description: '',
  primaryAction: '',
  initialState: 'success',
})

const config = computed(() => contentCenterDemoModules[props.moduleKey] ?? contentCenterDemoModules.home!)
const storageKey = computed(() => `tianma-content-center-demo-v1:${props.moduleKey}`)
const pageTitle = computed(() => props.title || config.value.title)
const pageDescription = computed(() => props.description || config.value.description)
const actionLabel = computed(() => props.primaryAction || config.value.primaryAction)

function isDemoItem(value: unknown): value is ContentCenterDemoItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<ContentCenterDemoItem>
  return typeof item.id === 'string' && typeof item.name === 'string' && typeof item.category === 'string'
    && contentCenterDemoStatuses.includes(item.status as ContentCenterDemoStatus)
    && typeof item.owner === 'string' && typeof item.updatedAt === 'string' && typeof item.metric === 'string'
    && typeof item.description === 'string' && Array.isArray(item.tags)
}

function readExtraItems(): ContentCenterDemoItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey.value) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isDemoItem) : []
  } catch {
    return []
  }
}

const items = ref<ContentCenterDemoItem[]>([
  ...config.value.items.map(item => ({ ...item, tags: [...item.tags] })),
  ...readExtraItems(),
])
const previewState = ref<DemoState>(['empty', 'error'].includes(props.initialState) ? props.initialState as DemoState : 'success')
const loading = ref(false)
const keyword = ref('')
const statusFilter = ref('全部状态')
const categoryFilter = ref('全部类别')
const page = ref(1)
const pageSize = 6
const selected = ref<ContentCenterDemoItem | null>(null)
const createOpen = ref(false)
const formError = ref('')
const notice = ref('')
let loadingTimer: ReturnType<typeof setTimeout> | undefined
let retryTimer: ReturnType<typeof setTimeout> | undefined

const categories = computed(() => [...new Set(items.value.map(item => item.category))])
const filteredItems = computed(() => {
  const query = keyword.value.trim().toLocaleLowerCase()
  return items.value.filter(item => {
    const matchesKeyword = !query || [item.name, item.description, item.owner, ...item.tags]
      .some(value => value.toLocaleLowerCase().includes(query))
    const matchesStatus = statusFilter.value === '全部状态' || item.status === statusFilter.value
    const matchesCategory = categoryFilter.value === '全部类别' || item.category === categoryFilter.value
    return matchesKeyword && matchesStatus && matchesCategory
  })
})
const pageCount = computed(() => Math.max(1, Math.ceil(filteredItems.value.length / pageSize)))
const visibleItems = computed(() => filteredItems.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const hasAbnormal = computed(() => items.value.some(item => item.status === '异常'))
const showingNoResults = computed(() => previewState.value === 'success' && items.value.length > 0 && filteredItems.value.length === 0)

watch([keyword, statusFilter, categoryFilter], () => { page.value = 1 })
watch(pageCount, value => { page.value = Math.min(page.value, value) })

function reload() {
  if (loadingTimer) clearTimeout(loadingTimer)
  loading.value = true
  loadingTimer = setTimeout(() => {
    loading.value = false
    previewState.value = 'success'
  }, 450)
}

function changePreviewState(event: Event) {
  const value = (event.target as HTMLSelectElement).value as DemoState
  if (value === 'success') reload()
  else previewState.value = value
}

function resetFilters() {
  keyword.value = ''
  statusFilter.value = '全部状态'
  categoryFilter.value = '全部类别'
  page.value = 1
}

function retry() {
  previewState.value = 'success'
  reload()
}

function openCreate() {
  formError.value = ''
  notice.value = ''
  createOpen.value = true
}

const createForm = reactive({ name: '', category: '', description: '' })

function submitCreate() {
  const name = createForm.name.trim()
  if (!name) {
    formError.value = '请输入名称'
    return
  }
  const created: ContentCenterDemoItem = {
    id: `${props.moduleKey}-local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    category: createForm.category.trim() || '未分类',
    status: '待处理',
    owner: '当前用户',
    updatedAt: new Date().toLocaleString('sv-SE'),
    metric: '新建待处理',
    description: createForm.description.trim() || '暂无描述',
    tags: ['本地新建'],
  }
  const extras = [created, ...readExtraItems()]
  try {
    localStorage.setItem(storageKey.value, JSON.stringify(extras))
  } catch {
    formError.value = '本地存储空间不足，请清理浏览器数据后重试'
    return
  }
  items.value = [created, ...items.value]
  previewState.value = 'success'
  createOpen.value = false
  createForm.name = ''
  createForm.category = ''
  createForm.description = ''
  notice.value = `已创建“${name}”，状态为待处理`
  page.value = 1
}

function statusClass(status: ContentCenterDemoStatus) {
  return {
    正常: 'is-normal',
    进行中: 'is-running',
    已完成: 'is-done',
    待处理: 'is-pending',
    异常: 'is-error',
  }[status]
}

function retrySelected() {
  if (!selected.value || selected.value.status !== '异常') return
  const target = selected.value
  target.status = '进行中'
  target.metric = '重试中'
  selected.value = null
  notice.value = `已发起“${target.name}”的本地演示重试`
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => {
    const current = items.value.find(item => item.id === target.id)
    if (!current) return
    current.status = '已完成'
    current.metric = '重试成功'
    current.updatedAt = new Date().toLocaleString('sv-SE')
    notice.value = `“${current.name}”重试成功`
  }, 800)
}

function closeDetail(event: MouseEvent) {
  if (event.target === event.currentTarget) selected.value = null
}

onBeforeUnmount(() => {
  if (loadingTimer) clearTimeout(loadingTimer)
  if (retryTimer) clearTimeout(retryTimer)
})
</script>

<template>
  <section class="content-demo" :data-module="moduleKey">
    <header class="content-demo__header">
      <div>
        <div class="content-demo__title-line">
          <h1 data-testid="content-demo-title">{{ pageTitle }}</h1>
          <span class="content-demo__badge">原型演示</span>
        </div>
        <p>{{ pageDescription }}</p>
      </div>
      <div class="content-demo__header-actions">
        <label class="content-demo__state-picker">
          <span>演示状态</span>
          <select data-testid="content-demo-state" :value="previewState" @change="changePreviewState">
            <option value="success">正常数据</option>
            <option value="empty">空数据</option>
            <option value="error">加载失败</option>
          </select>
        </label>
        <button type="button" class="content-demo__button content-demo__button--ghost" data-testid="content-demo-refresh" @click="reload">
          <RefreshCw :size="15" />刷新
        </button>
        <button type="button" class="content-demo__button content-demo__button--primary" data-testid="content-demo-create" @click="openCreate">
          <Plus :size="15" />{{ actionLabel }}
        </button>
      </div>
    </header>

    <div class="content-demo__body">
      <div class="content-demo__metrics">
        <article v-for="metric in config.metrics" :key="metric.label" class="content-demo__metric">
          <span>{{ metric.label }}</span>
          <strong>{{ metric.value }}</strong>
          <small>{{ metric.hint }}</small>
        </article>
      </div>

      <div v-if="notice" class="content-demo__notice" role="status">
        <span>{{ notice }}</span>
        <button type="button" aria-label="关闭提示" @click="notice = ''"><X :size="14" /></button>
      </div>

      <div v-if="loading" class="content-demo__skeleton" data-testid="content-demo-loading" aria-label="加载中">
        <div v-for="row in 6" :key="row" class="content-demo__skeleton-row">
          <i /><i /><i /><i /><i />
        </div>
      </div>

      <div v-else-if="previewState === 'error'" class="content-demo__state" data-testid="content-demo-error" role="alert">
        <span class="content-demo__state-icon content-demo__state-icon--error"><AlertCircle :size="26" /></span>
        <h2>数据加载失败</h2>
        <p>网络连接异常或服务暂时不可用，请稍后重试。</p>
        <button type="button" class="content-demo__button content-demo__button--primary" @click="retry">重新加载</button>
      </div>

      <div v-else-if="previewState === 'empty'" class="content-demo__state" data-testid="content-demo-empty">
        <span class="content-demo__state-icon"><Plus :size="26" /></span>
        <h2>暂无{{ pageTitle }}数据</h2>
        <p>点击“{{ actionLabel }}”创建第一条数据，开始体验完整流程。</p>
        <button type="button" class="content-demo__button content-demo__button--primary" @click="openCreate">{{ actionLabel }}</button>
      </div>

      <template v-else>
        <div v-if="hasAbnormal" class="content-demo__partial" role="status">
          <AlertCircle :size="15" />
          <span>部分数据更新失败，异常记录已保留，可在列表中查看原因并重试。</span>
        </div>

        <div class="content-demo__toolbar">
          <label class="content-demo__search">
            <Search :size="16" />
            <input v-model="keyword" type="search" aria-label="搜索演示数据" placeholder="搜索名称、负责人或标签" data-testid="content-demo-search" />
          </label>
          <select v-model="statusFilter" aria-label="状态筛选" data-testid="content-demo-status-filter">
            <option>全部状态</option>
            <option v-for="status in contentCenterDemoStatuses" :key="status">{{ status }}</option>
          </select>
          <select v-model="categoryFilter" aria-label="分类筛选" data-testid="content-demo-category-filter">
            <option>全部类别</option>
            <option v-for="category in categories" :key="category">{{ category }}</option>
          </select>
          <span class="content-demo__count">共 {{ filteredItems.length }} 条</span>
        </div>

        <div v-if="showingNoResults" class="content-demo__state content-demo__state--compact" data-testid="content-demo-no-results">
          <span class="content-demo__state-icon"><Search :size="24" /></span>
          <h2>未找到匹配数据</h2>
          <p>请调整搜索关键词或筛选条件后重试。</p>
          <button type="button" class="content-demo__button content-demo__button--ghost" @click="resetFilters">清空筛选</button>
        </div>

        <div v-else class="content-demo__table-wrap">
          <table class="content-demo__table">
            <thead>
              <tr>
                <th>名称</th>
                <th>分类</th>
                <th>状态</th>
                <th>负责人</th>
                <th>更新时间</th>
                <th>关键指标</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in visibleItems" :key="item.id" :data-testid="'content-demo-row-' + item.id" @click="selected = item">
                <td>
                  <strong>{{ item.name }}</strong>
                  <span class="content-demo__description">{{ item.description }}</span>
                </td>
                <td>{{ item.category }}</td>
                <td><span class="content-demo__status" :class="statusClass(item.status)">{{ item.status }}</span></td>
                <td>{{ item.owner }}</td>
                <td>{{ item.updatedAt }}</td>
                <td>{{ item.metric }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer v-if="!showingNoResults" class="content-demo__pagination">
          <span>第 {{ page }} / {{ pageCount }} 页</span>
          <div>
            <button type="button" aria-label="上一页" :disabled="page <= 1" @click="page -= 1"><ChevronLeft :size="16" /></button>
            <button type="button" aria-label="下一页" :disabled="page >= pageCount" @click="page += 1"><ChevronRight :size="16" /></button>
          </div>
        </footer>
      </template>
    </div>

    <div v-if="selected" class="content-demo__drawer-mask" @click="closeDetail">
      <aside class="content-demo__drawer" role="dialog" aria-label="演示数据详情" @click.stop>
        <header>
          <div>
            <span class="content-demo__badge">原型演示</span>
            <h2>{{ selected.name }}</h2>
          </div>
          <button type="button" aria-label="关闭详情" @click="selected = null"><X :size="18" /></button>
        </header>
        <div class="content-demo__drawer-body">
          <p class="content-demo__detail-description">{{ selected.description }}</p>
          <dl>
            <div><dt>分类</dt><dd>{{ selected.category }}</dd></div>
            <div><dt>状态</dt><dd><span class="content-demo__status" :class="statusClass(selected.status)">{{ selected.status }}</span></dd></div>
            <div><dt>负责人</dt><dd>{{ selected.owner }}</dd></div>
            <div><dt>更新时间</dt><dd>{{ selected.updatedAt }}</dd></div>
            <div><dt>关键指标</dt><dd>{{ selected.metric }}</dd></div>
            <div><dt>标签</dt><dd>{{ selected.tags.join('、') || '—' }}</dd></div>
          </dl>
          <div v-if="selected.status === '异常'" class="content-demo__detail-error">
            <AlertCircle :size="16" />
            <span>该记录为异常演示数据，用于展示错误说明与重试入口。</span>
          </div>
        </div>
        <footer>
          <button type="button" class="content-demo__button content-demo__button--ghost" @click="selected = null">关闭</button>
          <button v-if="selected.status === '异常'" type="button" class="content-demo__button content-demo__button--primary" @click="retrySelected">重试</button>
        </footer>
      </aside>
    </div>

    <div v-if="createOpen" class="content-demo__modal-mask" @click.self="createOpen = false">
      <section class="content-demo__modal" role="dialog" aria-label="新建演示数据" @click.stop>
        <header>
          <h2>{{ actionLabel }}</h2>
          <button type="button" aria-label="关闭新建弹窗" @click="createOpen = false"><X :size="18" /></button>
        </header>
        <form @submit.prevent="submitCreate">
          <label>
            <span>名称 <em>*</em></span>
            <input v-model="createForm.name" maxlength="40" placeholder="请输入名称" data-testid="content-demo-create-name" />
          </label>
          <label>
            <span>分类</span>
            <input v-model="createForm.category" maxlength="20" placeholder="请输入分类，默认未分类" />
          </label>
          <label>
            <span>描述</span>
            <textarea v-model="createForm.description" rows="4" maxlength="200" placeholder="请输入描述" />
          </label>
          <p v-if="formError" class="content-demo__form-error" role="alert">{{ formError }}</p>
          <footer>
            <button type="button" class="content-demo__button content-demo__button--ghost" @click="createOpen = false">取消</button>
            <button type="submit" class="content-demo__button content-demo__button--primary" data-testid="content-demo-create-submit">创建</button>
          </footer>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped>
.content-demo{display:flex;flex:1;min-height:0;flex-direction:column;background:#fff;color:#111;font-family:system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
.content-demo__header{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;padding:24px 28px 20px;border-bottom:1px solid #f0f0f0}
.content-demo__title-line{display:flex;align-items:center;gap:10px}.content-demo__title-line h1{margin:0;font-size:20px;font-weight:500;line-height:28px}.content-demo__header p{margin:6px 0 0;color:#777;font-size:13px;line-height:20px}.content-demo__badge{display:inline-flex;align-items:center;height:20px;padding:0 6px;border-radius:4px;background:#fff6df;color:#946200;font-size:11px;line-height:20px;white-space:nowrap}
.content-demo__header-actions{display:flex;align-items:center;gap:8px;flex-shrink:0}.content-demo__state-picker{display:flex;align-items:center;gap:6px;color:#777;font-size:12px}.content-demo__state-picker select{height:32px;padding:0 24px 0 8px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#333;font:inherit}
.content-demo__button{display:inline-flex;height:34px;align-items:center;justify-content:center;gap:6px;padding:0 13px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#333;font:inherit;font-size:13px;cursor:pointer;transition:background .15s,border-color .15s}.content-demo__button:hover{background:#f7f7f8}.content-demo__button--primary{border-color:#111;background:#111;color:#fff}.content-demo__button--primary:hover{background:#333}.content-demo__button:disabled{opacity:.45;cursor:not-allowed}
.content-demo__body{flex:1;min-height:0;overflow:auto;padding:20px 28px 24px}.content-demo__metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.content-demo__metric{display:flex;min-height:104px;flex-direction:column;justify-content:center;padding:16px 18px;border:1px solid #ededed;border-radius:10px;background:linear-gradient(135deg,#fafafa,#fff)}.content-demo__metric span{color:#777;font-size:12px}.content-demo__metric strong{margin-top:6px;font-size:24px;font-weight:600;line-height:32px}.content-demo__metric small{margin-top:4px;color:#999;font-size:11px}
.content-demo__notice,.content-demo__partial{display:flex;align-items:center;gap:8px;margin-top:14px;padding:10px 12px;border:1px solid #d9ecff;border-radius:8px;background:#f3f8ff;color:#245c9c;font-size:12px;line-height:18px}.content-demo__notice button{margin-left:auto;display:grid;place-items:center;border:0;background:transparent;color:inherit;cursor:pointer}.content-demo__partial{border-color:#fff0cf;background:#fff9eb;color:#8a6116}
.content-demo__toolbar{display:flex;align-items:center;gap:10px;margin:18px 0 12px}.content-demo__search{display:flex;width:320px;height:34px;align-items:center;gap:8px;padding:0 10px;border:1px solid #dfe2e6;border-radius:7px;color:#999}.content-demo__search:focus-within{border-color:#111}.content-demo__search input{width:100%;border:0;outline:0;color:#111;font:inherit;font-size:13px}.content-demo__toolbar select{height:34px;padding:0 26px 0 10px;border:1px solid #dfe2e6;border-radius:7px;background:#fff;color:#333;font:inherit;font-size:13px}.content-demo__count{margin-left:auto;color:#999;font-size:12px}
.content-demo__table-wrap{overflow:auto;border:1px solid #ededed;border-radius:10px}.content-demo__table{width:100%;border-collapse:collapse;font-size:13px;white-space:nowrap}.content-demo__table th{height:42px;padding:0 14px;background:#fafafa;color:#777;font-weight:500;text-align:left}.content-demo__table td{height:64px;padding:10px 14px;border-top:1px solid #f0f0f0;color:#555;vertical-align:middle}.content-demo__table tbody tr{cursor:pointer}.content-demo__table tbody tr:hover{background:#fafafa}.content-demo__table td:first-child{min-width:260px;white-space:normal}.content-demo__table td strong{display:block;color:#111;font-weight:500}.content-demo__description{display:block;max-width:360px;margin-top:4px;overflow:hidden;color:#999;font-size:11px;line-height:16px;text-overflow:ellipsis;white-space:nowrap}
.content-demo__status{display:inline-flex;height:22px;align-items:center;padding:0 7px;border-radius:4px;font-size:11px}.content-demo__status.is-normal{background:#eef8f0;color:#278344}.content-demo__status.is-running{background:#eef4ff;color:#2d63b8}.content-demo__status.is-done{background:#f1f2f4;color:#555}.content-demo__status.is-pending{background:#fff6df;color:#946200}.content-demo__status.is-error{background:#fff0ef;color:#c9382f}
.content-demo__pagination{display:flex;align-items:center;justify-content:flex-end;gap:12px;padding-top:14px;color:#888;font-size:12px}.content-demo__pagination div{display:flex;gap:6px}.content-demo__pagination button{display:grid;width:30px;height:30px;place-items:center;border:1px solid #dfe2e6;border-radius:6px;background:#fff;color:#333;cursor:pointer}.content-demo__pagination button:disabled{opacity:.35;cursor:not-allowed}
.content-demo__state{display:flex;min-height:360px;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center}.content-demo__state--compact{min-height:280px}.content-demo__state-icon{display:grid;width:52px;height:52px;place-items:center;border-radius:14px;background:#f4f4f5;color:#777}.content-demo__state-icon--error{background:#fff0ef;color:#c9382f}.content-demo__state h2{margin:4px 0 0;font-size:16px;font-weight:500}.content-demo__state p{margin:0 0 6px;color:#888;font-size:13px}
.content-demo__skeleton{padding-top:18px}.content-demo__skeleton-row{display:grid;grid-template-columns:2.2fr .8fr .7fr .7fr 1fr 1fr;gap:18px;align-items:center;height:64px;border-bottom:1px solid #f2f2f2}.content-demo__skeleton-row i{display:block;height:12px;border-radius:4px;background:linear-gradient(90deg,#f1f1f1 25%,#f8f8f8 50%,#f1f1f1 75%);background-size:200% 100%;animation:content-demo-shimmer 1.2s infinite}@keyframes content-demo-shimmer{to{background-position:-200% 0}}
.content-demo__drawer-mask,.content-demo__modal-mask{position:fixed;inset:0;z-index:80;display:flex;justify-content:flex-end;background:rgba(0,0,0,.28)}.content-demo__drawer{width:420px;max-width:92vw;height:100%;display:flex;flex-direction:column;background:#fff;box-shadow:-8px 0 30px rgba(0,0,0,.08)}.content-demo__drawer>header{display:flex;align-items:flex-start;justify-content:space-between;padding:22px 22px 18px;border-bottom:1px solid #eee}.content-demo__drawer h2{margin:8px 0 0;font-size:18px;font-weight:500;line-height:26px}.content-demo__drawer header button,.content-demo__modal header button{display:grid;width:30px;height:30px;place-items:center;border:0;border-radius:6px;background:transparent;color:#666;cursor:pointer}.content-demo__drawer header button:hover,.content-demo__modal header button:hover{background:#f3f3f3}.content-demo__drawer-body{flex:1;overflow:auto;padding:20px 22px}.content-demo__detail-description{margin:0 0 20px;color:#666;font-size:13px;line-height:22px}.content-demo__drawer dl{margin:0}.content-demo__drawer dl>div{display:grid;grid-template-columns:96px 1fr;gap:12px;padding:12px 0;border-bottom:1px solid #f2f2f2;font-size:13px}.content-demo__drawer dt{color:#999}.content-demo__drawer dd{margin:0;color:#333}.content-demo__detail-error{display:flex;gap:8px;margin-top:18px;padding:10px 12px;border-radius:8px;background:#fff5f4;color:#b33b33;font-size:12px;line-height:18px}.content-demo__drawer>footer{display:flex;justify-content:flex-end;gap:8px;padding:14px 22px;border-top:1px solid #eee}
.content-demo__modal-mask{align-items:center;justify-content:center}.content-demo__modal{width:460px;max-width:92vw;border-radius:12px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.16)}.content-demo__modal>header{display:flex;align-items:center;justify-content:space-between;padding:18px 20px;border-bottom:1px solid #eee}.content-demo__modal h2{margin:0;font-size:16px;font-weight:500}.content-demo__modal form{display:flex;flex-direction:column;gap:14px;padding:20px}.content-demo__modal label{display:flex;flex-direction:column;gap:6px;color:#555;font-size:12px}.content-demo__modal label em{color:#d33;font-style:normal}.content-demo__modal input,.content-demo__modal textarea{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #dfe2e6;border-radius:7px;outline:0;color:#111;font:inherit;font-size:13px}.content-demo__modal input:focus,.content-demo__modal textarea:focus{border-color:#111}.content-demo__modal form footer{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}.content-demo__form-error{margin:0;color:#c9382f;font-size:12px}
@media(max-width:1100px){.content-demo__metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.content-demo__header{flex-direction:column}.content-demo__header-actions{width:100%;flex-wrap:wrap}.content-demo__state-picker{margin-right:auto}}
@media(max-width:720px){.content-demo__header{padding:18px 16px}.content-demo__body{padding:16px}.content-demo__metrics{grid-template-columns:1fr 1fr;gap:8px}.content-demo__metric{min-height:92px;padding:12px}.content-demo__metric strong{font-size:20px}.content-demo__toolbar{flex-wrap:wrap}.content-demo__search{width:100%}.content-demo__count{margin-left:0}.content-demo__skeleton-row{grid-template-columns:2fr 1fr 1fr}}
@media(prefers-reduced-motion:reduce){.content-demo__skeleton-row i{animation:none}.content-demo__button{transition:none}}
</style>
