<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useModuleSidebar } from '@/composables/useModuleSidebar'
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  LayoutGrid,
  LayoutList,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Radio,
  Search,
  ShoppingBag,
  Video,
} from 'lucide-vue-next'

const searchQuery = ref('')
const { isMobile, sidebarOpen, closeMobileSidebar } = useModuleSidebar()
const hasHeaderActions = ref(false)
const merchandiseExpanded = ref(true)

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
const sectionEntries = {
  all: { label: '系统入口', names: [] as string[] },
  todos: { label: '待办管理', names: ['售后工单', '需求管理系统'] },
  todoStats: { label: '待办统计', names: [] as string[] },
  query: { label: '商品综合查询', names: ['天马运动', '大库存'] },
  replenishment: { label: '现货补货', names: ['天马运动', '新零售', '大库存'] },
  orders: { label: '期货订货', names: ['天马运动', '【自营】订单系统'] },
  catalog: { label: '商品画册', names: [] as string[] },
  download: { label: '下载中心', names: [] as string[] },
  douyin: { label: '抖音链接监控', names: [] as string[] },
  qianchuan: { label: '千川计划监控', names: [] as string[] },
  shortvideo: { label: '短视频数据', names: [] as string[] },
}
type PortalSection = keyof typeof sectionEntries
const selectedSection = ref<PortalSection>('all')

// Figma「工作台-系统入口」侧栏分组：办公 / 商品 / 直播智能工作台
// 保留既有导航契约：待办管理文案、商品综合查询、可折叠的商品作业系统子项
const officeItems = [
  { key: 'all', label: '系统入口', icon: LayoutGrid },
  { key: 'todos', label: '待办管理', icon: ClipboardCheck },
  { key: 'todoStats', label: '待办统计', icon: BarChart3 },
] as const
const goodsItems = [
  { key: 'query', label: '商品综合查询', icon: ShoppingBag },
  { key: 'catalog', label: '商品画册', icon: BookOpen },
  { key: 'download', label: '下载中心', icon: Download },
] as const
const liveItems = [
  { key: 'douyin', label: '抖音链接监控', icon: Radio },
  { key: 'qianchuan', label: '千川计划监控', icon: Video },
  { key: 'shortvideo', label: '短视频数据', icon: PlayCircle },
] as const

const sectionTitle = computed(() =>
  selectedSection.value === 'all'
    ? '系统入口'
    : `${sectionEntries[selectedSection.value].label} · 系统入口`,
)
const sectionHint = computed(() =>
  ['todos', 'todoStats'].includes(selectedSection.value)
    ? '管理并跟踪你的企业待办'
    : '选择要进入的企业系统',
)

function selectSection(section: PortalSection) {
  selectedSection.value = section
  searchQuery.value = ''
  closeMobileSidebar()
}

const dingTalkApplicationUrl =
  'dingtalk://dingtalkclient/action/openapp?app_id=-4&container_type=work_platform&corpid=dingaed79d9c350e396c35c2f4657eb6378f&ddtab=true&redirect_type=jump&redirect_url=https%3A%2F%2Faflow.dingtalk.com%2Fdingtalk%2Fmobile%2Fhomepage.htm%3Fbackcontrol%3Dfalse%26corpid%3Ddingaed79d9c350e396c35c2f4657eb6378f%26dd_progress%3Dfalse%26dd_share%3Dfalse%26ddtab%3Dtrue%26showmenu%3Dfalse%23%2Fcustom%3Fpcredirect%3Dself%26processCode%3DPROC-0E4D5BC5-026C-456D-8FEB-274184F6A3C8'
const portals = [
  {
    name: '工作台',
    tag: '常用',
    tagColor: 'bg-[#eff6ff] text-[#007fff]',
    description: '集团统一工作台',
    url: '#',
    hasAccess: true,
    iconColor: '#e14a00',
  },
  {
    name: 'AI大模型',
    tag: '项目管理',
    tagColor: 'bg-[#eff6ff] text-[#007fff]',
    description: 'AI大模型问答',
    url: '#',
    hasAccess: true,
    iconColor: '#007fff',
  },
  {
    name: '天马运动',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '一站式全渠道供应链平台',
    url: '#',
    hasAccess: false,
    iconColor: '#49c06d',
  },
  {
    name: '耶运动-视觉内容中心',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '视觉内容生产与管理',
    url: '#',
    hasAccess: false,
    iconColor: '#e14a00',
  },
  {
    name: '新零售',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '流星马新零售',
    url: '#',
    hasAccess: true,
    iconColor: '#ffb149',
  },
  {
    name: '【自营】订单系统',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '自营订单全流程管理',
    url: '#',
    hasAccess: true,
    iconColor: '#007fff',
  },
  {
    name: '第三方系统',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '第三方渠道业务管理',
    url: '#',
    hasAccess: false,
    iconColor: '#e14a00',
  },
  {
    name: '售后工单',
    tag: '综合人事',
    tagColor: 'bg-[#fbf2ff] text-[#c355ff]',
    description: '售后客服问题交流平台',
    url: '#',
    hasAccess: true,
    iconColor: '#ffb149',
  },
  {
    name: '大库存',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '零售库存查询系统',
    url: '#',
    hasAccess: false,
    iconColor: '#f1628c',
  },
  {
    name: '新运营',
    tag: '经营管理',
    tagColor: 'bg-[#f3fdc4] text-[#8dad00]',
    description: '新运营业务管理',
    url: '#',
    hasAccess: true,
    iconColor: '#49c06d',
  },
  {
    name: '需求管理系统',
    tag: '项目管理',
    tagColor: 'bg-[#eff6ff] text-[#007fff]',
    description: '业务需求提报与技术部项目管理',
    url: '#',
    hasAccess: false,
    iconColor: '#f1628c',
  },

]

const filteredPortals = computed(() => {
  const entries =
    selectedSection.value === 'all'
      ? portals
      : portals.filter((p) => sectionEntries[selectedSection.value].names.includes(p.name))
  if (!searchQuery.value.trim()) return entries
  const q = searchQuery.value.toLowerCase()
  return entries.filter(
    (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
  )
})
</script>

<template>
  <div class="flex min-h-[calc(100vh-56px)] bg-[#f9fafb] max-[720px]:flex-col">
    <button v-if="isMobile && sidebarOpen" type="button" class="sidebar-backdrop" aria-label="关闭侧边栏" @click="closeMobileSidebar" />
    <Teleport to="#app-sidebar-actions" :disabled="!hasHeaderActions">
      <button
        class="portal-sidebar__collapse"
        type="button"
        :aria-label="sidebarOpen ? '收起侧边栏' : '展开侧边栏'"
        :aria-expanded="sidebarOpen"
        @click="sidebarOpen = !sidebarOpen"
      >
        <PanelLeftClose v-if="sidebarOpen" :size="16" />
        <PanelLeftOpen v-else :size="16" />
      </button>
    </Teleport>
    <aside v-if="sidebarOpen" class="workbench-sidebar w-[246px] shrink-0 px-[12px] pt-[14px]">
      <nav aria-label="工作台" class="text-[14px] text-[#333]">
        <!-- Figma 分组标题：办公 -->
        <p class="mb-[4px] mt-0 px-[12px] text-[12px] leading-[20px] text-[#999]">办公</p>
        <div class="space-y-[2px]">
          <button
            v-for="item in officeItems"
            :key="item.key"
            type="button"
            :aria-current="selectedSection === item.key ? 'page' : undefined"
            class="flex h-[36px] w-full items-center gap-[10px] rounded-[8px] px-[12px] text-left outline-none transition-colors hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#bfc4cd]"
            :class="selectedSection === item.key ? 'bg-[#edeef1] font-medium text-[#111]' : ''"
            @click="selectSection(item.key as PortalSection)"
          >
            <component :is="item.icon" :size="16" :stroke-width="1.7" class="shrink-0 text-[#666]" />
            <span class="truncate">{{ item.label }}</span>
            <ChevronRight v-if="item.key === 'todos'" :size="14" class="ml-auto shrink-0 text-[#999]" />
          </button>
        </div>

        <!-- Figma 分组标题：商品 -->
        <p class="mb-[4px] mt-[14px] px-[12px] text-[12px] leading-[20px] text-[#999]">商品</p>
        <div class="space-y-[2px]">
          <button
            v-for="item in goodsItems"
            :key="item.key"
            type="button"
            :aria-current="selectedSection === item.key ? 'page' : undefined"
            class="flex h-[36px] w-full items-center gap-[10px] rounded-[8px] px-[12px] text-left outline-none transition-colors hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#bfc4cd]"
            :class="selectedSection === item.key ? 'bg-[#edeef1] font-medium text-[#111]' : ''"
            @click="selectSection(item.key as PortalSection)"
          >
            <component :is="item.icon" :size="16" :stroke-width="1.7" class="shrink-0 text-[#666]" />
            <span class="truncate">{{ item.label }}</span>
          </button>
          <!-- 保留既有可折叠契约：商品作业系统 / 现货补货 / 期货订货 -->
          <button
            type="button"
            aria-controls="merchandise-navigation"
            :aria-expanded="merchandiseExpanded"
            class="flex h-[36px] w-full items-center gap-[10px] rounded-[8px] px-[12px] text-left outline-none transition-colors hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#bfc4cd]"
            @click="merchandiseExpanded = !merchandiseExpanded"
          >
            <LayoutList :size="16" :stroke-width="1.7" class="shrink-0 text-[#666]" />
            <span class="flex-1">商品作业系统</span>
            <ChevronDown
              :size="14"
              class="shrink-0 text-[#999] transition-transform"
              :class="{ '-rotate-90': !merchandiseExpanded }"
            />
          </button>
          <div
            v-if="merchandiseExpanded"
            id="merchandise-navigation"
            class="ml-[20px] border-l border-[#eaeaea] pl-[12px]"
          >
            <button
              v-for="section in ['replenishment', 'orders'] as const"
              :key="section"
              type="button"
              :aria-current="selectedSection === section ? 'page' : undefined"
              class="flex h-[36px] w-full items-center rounded-[8px] px-[8px] text-left outline-none transition-colors hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#bfc4cd]"
              :class="selectedSection === section ? 'bg-[#edeef1] font-medium text-[#111]' : ''"
              @click="selectSection(section)"
            >
              {{ sectionEntries[section].label }}
            </button>
          </div>
        </div>

        <!-- Figma 分组标题：直播智能工作台 -->
        <p class="mb-[4px] mt-[14px] px-[12px] text-[12px] leading-[20px] text-[#999]">直播智能工作台</p>
        <div class="space-y-[2px]">
          <button
            v-for="item in liveItems"
            :key="item.key"
            type="button"
            :aria-current="selectedSection === item.key ? 'page' : undefined"
            class="flex h-[36px] w-full items-center gap-[10px] rounded-[8px] px-[12px] text-left outline-none transition-colors hover:bg-[#f2f2f2] focus-visible:ring-2 focus-visible:ring-[#bfc4cd]"
            :class="selectedSection === item.key ? 'bg-[#edeef1] font-medium text-[#111]' : ''"
            @click="selectSection(item.key as PortalSection)"
          >
            <component :is="item.icon" :size="16" :stroke-width="1.7" class="shrink-0 text-[#666]" />
            <span class="truncate">{{ item.label }}</span>
          </button>
        </div>
      </nav>
    </aside>

    <section
      aria-labelledby="system-portals-title"
      class="mb-[8px] mr-[8px] min-w-0 flex-1 overflow-auto rounded-[12px] border border-[#edeef1] bg-white max-md:ml-[8px]"
    >
      <div class="mx-auto w-full max-w-[1166px] px-[24px] py-[24px] max-md:px-[16px] max-md:py-[20px]">
      <div class="relative mb-[24px] flex min-h-[60px] items-start gap-4 max-md:mb-[20px] max-md:flex-col max-md:gap-[12px]">
        <div>
          <h1 id="system-portals-title" class="m-0 text-[24px] font-semibold leading-[32px] text-[#111]">
            {{ sectionTitle }}
          </h1>
          <p class="m-0 mt-[6px] text-[13px] leading-[22px] text-[#999]">{{ sectionHint }}</p>
        </div>

        <div class="absolute right-0 top-[14px] flex h-[32px] w-[300px] max-w-full items-center gap-[8px] rounded-[16px] border border-[#eaeaea] bg-white pl-[12px] pr-[10px] max-md:static max-md:w-full">
          <Search class="h-[16px] w-[16px] shrink-0 text-[#999]" />
          <input
            v-model="searchQuery"
            aria-label="搜索系统入口"
            type="search"
            placeholder="搜索系统入口"
            class="h-[22px] min-w-0 flex-1 border-0 bg-transparent p-0 text-[14px] leading-[22px] text-[#111] outline-none placeholder:text-[#bebebe]"
          />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-[16px] max-[1100px]:grid-cols-2 max-md:grid-cols-1">
        <article
          v-for="p in filteredPortals"
          :key="p.name"
          data-testid="system-portal-card"
          tabindex="0"
          class="group relative flex h-[80px] min-h-[80px] w-full items-center gap-[12px] overflow-hidden rounded-[16px] border border-[#f1f1f1] bg-white px-[16px] py-[17px] text-left outline-none transition hover:shadow-[0_24px_20px_-28px_rgba(0,0,0,0.16)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0066ff]"
        >
          <div
            class="grid h-[40px] w-[40px] shrink-0 place-items-center overflow-hidden rounded-[10px] text-[14px] font-medium leading-[22px] text-white"
            :style="{ backgroundColor: p.iconColor }"
          >
            {{ p.name.slice(0, 2) }}
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex min-w-0 max-w-full items-center gap-1">
              <span class="truncate text-[16px] font-medium leading-[24px] text-[#111]">{{ p.name }}</span>
              <span
                class="inline-flex shrink-0 items-center justify-center rounded px-[5px] py-[3px] text-[12px] leading-[12px]"
                :class="p.tagColor"
                >{{ p.tag }}</span
              >
            </div>
            <p v-if="p.description" class="mt-[4px] truncate text-[12px] leading-[20px] text-[#666]">
              {{ p.description }}
            </p>
          </div>
          <a
            v-if="p.hasAccess"
            data-testid="portal-enter"
            :href="p.url"
            class="portal-card-action absolute right-[10px] top-[16px] inline-flex h-[24px] w-[24px] items-center justify-center rounded text-[#111] opacity-0 transition hover:bg-[#f3f4f6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a8a8a] group-hover:opacity-100 group-focus:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
            :aria-label="`进入${p.name}`"
          >
            <span class="sr-only">进入</span>
            <ArrowUpRight :size="12" />
          </a>
          <a
            v-else
            data-testid="portal-apply-access"
            :href="dingTalkApplicationUrl"
            class="portal-card-action absolute right-3 top-3 inline-flex h-[24px] items-center rounded-md border border-[#111] bg-white px-[8px] text-[12px] text-[#111] opacity-0 transition hover:bg-[#f5f5f5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8a8a8a] group-hover:opacity-100 group-focus:opacity-100 group-focus-within:opacity-100 max-md:opacity-100"
            :aria-label="`申请${p.name}权限`"
            >申请</a
          >
        </article>
      </div>

      <div
        v-if="filteredPortals.length === 0"
        class="flex flex-col items-center justify-center py-[80px] text-center"
      >
        <div class="mb-[16px] grid h-[64px] w-[64px] place-items-center rounded-full bg-[#f7f7f9]">
          <Search :size="28" :stroke-width="1.5" class="text-[#bebebe]" />
        </div>
        <p class="m-0 text-[14px] leading-[22px] text-[#333]">
          {{ searchQuery.trim() ? '没有找到匹配的系统入口' : '该模块原型建设中' }}
        </p>
        <p class="m-0 mt-[6px] text-[12px] leading-[20px] text-[#999]">
          {{ searchQuery.trim() ? '试试其他关键词' : '可切换左侧「系统入口」查看全部企业系统' }}
        </p>
      </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.portal-sidebar__collapse { display:inline-flex; align-items:center; justify-content:center; width:32px; height:32px; padding:0; border:0; border-radius:8px; background:transparent; color:#111; cursor:pointer; }
.portal-sidebar__collapse:hover { background:#edeef1; }
.sidebar-backdrop{position:fixed;inset:56px 0 0;z-index:34;border:0;background:rgba(0,0,0,.2)}
@media(max-width:720px){.workbench-sidebar{position:fixed;left:0;top:56px;bottom:0;z-index:35;max-width:85vw;overflow-y:auto;background:#f8f9fb;box-shadow:8px 0 24px rgba(0,0,0,.08)}}
</style>
