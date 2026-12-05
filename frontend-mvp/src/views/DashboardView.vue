<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Calendar, ChevronDown, HelpCircle, LayoutList, PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import { useModuleSidebar } from '@/composables/useModuleSidebar'

const timePeriod = ref('本月')
const privacyMode = ref(false)
const { isMobile, sidebarOpen, closeMobileSidebar } = useModuleSidebar()
const hasHeaderActions = ref(false)

onMounted(() => {
  hasHeaderActions.value = Boolean(document.getElementById('app-sidebar-actions'))
  if (hasHeaderActions.value) {
    window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: true }))
  }
})

onBeforeUnmount(() => {
  if (hasHeaderActions.value) {
    window.dispatchEvent(new CustomEvent('tianma:sidebar-actions', { detail: false }))
  }
})

const metrics = [
  { name: '利润额', category: '利润指标', value: '-￥398.22万', yoy: '139.2%', yoyDir: 'up' as const, mom: '-29.0%', momDir: 'down' as const },
  { name: '利润率%', category: '利润指标', value: '-2.3%', yoy: '46.2%', yoyDir: 'up' as const, mom: '-37.0%', momDir: 'down' as const },
  { name: '销售额', category: '销售规模', value: '￥17446.03万', yoy: '63.8%', yoyDir: 'up' as const, mom: '12.7%', momDir: 'up' as const },
  { name: '当月目标', category: '销售规模', value: '￥26621.40万', yoy: '31.8%', yoyDir: 'up' as const, mom: '-15.7%', momDir: 'down' as const },
  { name: '完成率%', category: '销售规模', value: '65.5%', yoy: '24.3%', yoyDir: 'up' as const, mom: '33.7%', momDir: 'up' as const },
  { name: '毛利额', category: '利润指标', value: '￥3262.26万', yoy: '70.3%', yoyDir: 'up' as const, mom: '9.0%', momDir: 'up' as const },
  { name: '毛利率%', category: '利润指标', value: '18.7%', yoy: '4.0%', yoyDir: 'up' as const, mom: '-3.3%', momDir: 'down' as const },
  { name: '费用额', category: '成本控制', value: '￥3657.65万', yoy: '75.5%', yoyDir: 'up' as const, mom: '3.0%', momDir: 'up' as const },
  { name: '费用率%', category: '成本控制', value: '21.0%', yoy: '7.2%', yoyDir: 'up' as const, mom: '-8.6%', momDir: 'down' as const },
  { name: '平台费用', category: '成本控制', value: '￥1313.86万', yoy: '42.2%', yoyDir: 'up' as const, mom: '18.5%', momDir: 'up' as const },
  { name: '营销费用', category: '成本控制', value: '￥509.58万', yoy: '28.6%', yoyDir: 'up' as const, mom: '-4.2%', momDir: 'down' as const },
  { name: '其他费用', category: '成本控制', value: '￥1287.70万', yoy: '35.8%', yoyDir: 'up' as const, mom: '12.3%', momDir: 'up' as const },
  { name: '人工成本', category: '成本控制', value: '￥520.40万', yoy: '22.1%', yoyDir: 'up' as const, mom: '6.7%', momDir: 'up' as const },
  { name: '退货率%', category: '服务质量', value: '35.9%', yoy: '-15.3%', yoyDir: 'down' as const, mom: '-6.1%', momDir: 'down' as const },
  { name: '客单价', category: '销售规模', value: '￥289.36', yoy: '18.5%', yoyDir: 'up' as const, mom: '5.2%', momDir: 'up' as const },
]

const categoryColors: Record<string, string> = {
  '利润指标': 'bg-[#e6f4ff] text-[#0066ff]',
  '销售规模': 'bg-[#e6f4ff] text-[#0066ff]',
  '成本控制': 'bg-[#e6f4ff] text-[#0066ff]',
  '服务质量': 'bg-[#e6f4ff] text-[#0066ff]',
}

const timePeriods = ['今日', '昨日', '本月', '上月']
</script>

<template>
  <div class="dashboard-shell" :class="{ 'dashboard-shell--collapsed': !sidebarOpen }">
    <button v-if="isMobile && sidebarOpen" type="button" class="dashboard-sidebar-backdrop" aria-label="关闭侧边栏" @click="closeMobileSidebar" />
    <Teleport to="#app-sidebar-actions" :disabled="!hasHeaderActions">
      <button
        class="dashboard-sidebar__collapse"
        type="button"
        :aria-label="sidebarOpen ? '收起侧边栏' : '展开侧边栏'"
        :aria-expanded="sidebarOpen"
        @click="sidebarOpen = !sidebarOpen"
      >
        <PanelLeftClose v-if="sidebarOpen" :size="16" />
        <PanelLeftOpen v-else :size="16" />
      </button>
    </Teleport>
    <aside
      v-if="sidebarOpen"
      class="dashboard-sidebar"
      aria-label="数据中心导航"
    >
      <button class="dashboard-sidebar__item dashboard-sidebar__item--active" @click="closeMobileSidebar">
        <LayoutList class="h-4 w-4" />
        财务指标
      </button>
    </aside>

    <!-- 主内容区 -->
    <main class="min-w-0 flex-1 overflow-y-auto border border-[#edeef1] bg-white dashboard-main" style="padding: 15px 31px 32px;">
      <!-- 标题与动作 -->
      <div class="db-top">
        <div class="db-header">
          <h1>财务指标</h1>
          <p>关键指标概览</p>
        </div>
        <div class="db-actions">
          <div class="db-privacy">
            <span>隐私模式</span>
            <button
              type="button"
              role="switch"
              :aria-checked="privacyMode"
              style="position: relative; height: 20px; width: 40px; border-radius: 16px; transition: background 0.2s;"
              :style="{ background: privacyMode ? '#111' : '#d6d6d6' }"
              @click="privacyMode = !privacyMode"
            >
              <i
                class="absolute top-0.5 rounded-full bg-white transition-all"
                style="width: 16px; height: 16px;"
                :style="{ left: privacyMode ? '21px' : '2px' }"
              />
            </button>
          </div>
          <button class="db-config">
            <LayoutList class="h-4 w-4" />
            指标配置
          </button>
        </div>
      </div>

      <!-- 筛选栏 -->
      <div class="db-filters">
        <!-- 事业部下拉 -->
        <button class="db-select">
          全部事业部
          <ChevronDown class="h-4 w-4 text-[#999]" />
        </button>

        <!-- Tab风格时间分段控件 -->
        <div class="db-segment">
          <button
            v-for="p in timePeriods"
            :key="p"
            role="tab"
            :class="{ 'is-active': timePeriod === p }"
            @click="timePeriod = p"
          >
            {{ p }}
          </button>
        </div>

        <!-- 日期选择器 -->
        <button class="db-select db-date">
          <Calendar class="h-4 w-4 text-[#999]" />
          <span>2026-08-26</span>
        </button>
      </div>

      <!-- 指标卡片网格 -->
      <div class="metric-grid">
        <div
          v-for="m in metrics"
          :key="m.name"
          class="metric-card"
        >
          <div class="metric-face">
            <div class="metric-head">
              <div class="metric-head-left">
                <span class="metric-name">{{ m.name }}</span>
                <span class="metric-tag">{{ m.category }}</span>
              </div>
              <HelpCircle class="metric-help" />
            </div>

            <div class="metric-value">
              {{ privacyMode ? '***' : m.value }}
            </div>

            <i class="metric-line" />

            <div class="metric-trends">
              <span class="metric-trend">
                <span class="metric-label">同比</span>
                <span class="metric-val" :class="m.yoyDir === 'up' ? 'is-up' : 'is-down'">
                  {{ m.yoyDir === 'up' ? '↑' : '↓' }} {{ m.yoy }}
                </span>
              </span>
              <i class="metric-sep" />
              <span class="metric-trend">
                <span class="metric-label">环比</span>
                <span class="metric-val" :class="m.momDir === 'up' ? 'is-up' : 'is-down'">
                  {{ m.momDir === 'up' ? '↑' : '↓' }} {{ m.mom }}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.dashboard-shell { display:flex; height:calc(100vh - 56px); min-height:0; overflow:hidden; background:#f9fafb; }
.dashboard-sidebar { width:270px; height:100%; flex:0 0 270px; box-sizing:border-box; padding:14px 12px; background:#f9fafb; transition:width .18s ease,flex-basis .18s ease; }
.dashboard-main { min-height:0; margin:0 8px 8px 0; border-radius:12px; }
.dashboard-shell--collapsed .dashboard-main { margin-left:8px; }
.dashboard-sidebar__collapse { display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; padding:0; border:0; border-radius:8px; background:transparent; color:#111; cursor:pointer; }
.dashboard-sidebar__collapse:hover { background:#edeef1; }
.dashboard-sidebar__item { display:flex; align-items:center; gap:10px; width:100%; height:36px; padding:0 12px; border:0; border-radius:8px; background:transparent; color:#111; font-size:14px; line-height:22px; text-align:left; cursor:pointer; }
.dashboard-sidebar__item--active { background:#edeef1; font-weight:500; }
.dashboard-sidebar__item:hover { background:#edeef1; }
.dashboard-sidebar-backdrop { position:fixed; inset:56px 0 0; z-index:34; border:0; background:rgba(0,0,0,.2); }
@media (max-width:720px) {
  .dashboard-shell { height:calc(100vh - 56px); }
  .dashboard-sidebar { position:fixed; left:0; top:56px; bottom:0; z-index:35; width:270px; max-width:85vw; box-shadow:8px 0 24px rgba(0,0,0,.08); }
  .dashboard-main { margin:0 8px 8px; padding:16px 12px 24px !important; }
  .db-actions { width:100%; justify-content:space-between; }
}
.db-top { display:flex; align-items:center; justify-content:space-between; gap:16px; min-height:32px; flex-wrap:wrap; }
.db-header { display:flex; align-items:center; gap:12px; min-width:0; }
.db-header h1 { margin:0; font-size:16px; font-weight:500; line-height:24px; color:#111; white-space:nowrap; }
.db-header p { margin:0; font-size:12px; font-weight:400; line-height:20px; color:#666; }
.db-actions { display:inline-flex; align-items:center; gap:24px; flex-shrink:0; }
.db-privacy { display:inline-flex; align-items:center; gap:8px; user-select:none; }
.db-privacy span { color:#111; font-size:14px; font-weight:400; line-height:22px; white-space:nowrap; cursor:pointer; }
.db-config { display:inline-flex; width:112px; height:32px; flex-shrink:0; align-items:center; justify-content:center; gap:8px; padding:0 12px; border:1px solid #d3d3d3; border-radius:8px; background:#fff; color:#111; font-size:14px; font-weight:400; line-height:22px; white-space:nowrap; cursor:pointer; }
.db-config:hover { background:#f6f6f6; }
.db-filters { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:12px; }
.db-select { display:inline-flex; width:248px; height:32px; align-items:center; justify-content:space-between; gap:10px; padding:6px 12px; box-sizing:border-box; border:1px solid #eaeaea; border-radius:8px; background:#fff; color:#111; font-size:14px; line-height:22px; cursor:pointer; }
.db-select:hover { border-color:#111; }
.db-date { justify-content:flex-start; gap:8px; }
.db-date span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.db-segment { display:flex; width:248px; height:32px; align-items:center; padding:3px; box-sizing:border-box; border:1px solid #e5e5e5; border-radius:8px; background:#fff; }
.db-segment button { flex:1; height:24px; padding:0; border:0; border-radius:5px; background:transparent; color:#666; font-size:14px; font-weight:400; line-height:22px; cursor:pointer; }
.db-segment button:hover { background:#f4f4f7; }
.db-segment button.is-active { background:#f4f4f7; color:#111; font-weight:400; }
.metric-grid { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:16px; margin-top:16px; }
.metric-card { position:relative; height:122px; min-width:0; padding:4px 0 0; box-sizing:border-box; border-radius:12px; background:linear-gradient(137.96deg,#f6f6f6 0%,#fff 20%); box-shadow:inset 0 0 0 1px #eaeaea; display:flex; flex-direction:column; justify-content:flex-end; cursor:pointer; transition:box-shadow .15s ease; }
.metric-card:hover { box-shadow:inset 0 0 0 1px #eaeaea,0 24px 20px -28px #00000029; }
.metric-face { position:relative; z-index:1; flex:1; min-width:0; min-height:0; width:100%; padding:12px 16px 16px 14px; box-sizing:border-box; display:flex; flex-direction:column; align-items:flex-start; border-radius:12px; }
.metric-head { display:flex; width:100%; height:20px; align-items:center; justify-content:space-between; }
.metric-head-left { display:flex; align-items:center; gap:4px; min-width:0; padding-left:2px; flex:1; }
.metric-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#666; font-size:12px; font-weight:500; line-height:20px; }
.metric-tag { flex-shrink:0; padding:0 4px; border-radius:4px; background:#e6f4ff; color:#0066ff; font-size:10px; font-weight:500; line-height:16px; }
.metric-help { flex-shrink:0; width:16px; height:16px; color:#ccc; }
.metric-value { height:26px; padding-left:2px; color:#111; font-size:18px; font-weight:700; line-height:26px; white-space:nowrap; }
.metric-line { position:absolute; left:16px; right:16px; top:70px; border-top:1px dashed #eaeaea; pointer-events:none; }
.metric-trends { display:flex; height:20px; align-items:center; gap:8px; margin:24px 0 0; padding-left:2px; max-width:100%; }
.metric-trend { display:flex; align-items:center; gap:6px; }
.metric-label { color:#888; font-size:12px; font-weight:400; line-height:20px; white-space:nowrap; }
.metric-val { display:inline-flex; align-items:center; gap:2px; font-size:12px; font-weight:500; line-height:20px; white-space:nowrap; }
.metric-val.is-up { color:#ff3c3c; }
.metric-val.is-down { color:#0fbc31; }
.metric-sep { width:1px; height:12px; background:#e7e7e7; flex-shrink:0; }
@media (max-width:1440px) { .metric-grid { grid-template-columns:repeat(4,minmax(0,1fr)); } }
@media (max-width:1100px) { .metric-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } }
@media (max-width:820px) { .metric-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (max-width:599px) { .metric-grid { grid-template-columns:minmax(0,1fr); } .db-select,.db-segment { width:100%; } }
</style>
