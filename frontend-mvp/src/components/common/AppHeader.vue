<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { BookOpen, CircleDollarSign, ListChecks, LogOut, MessageSquarePlus, PanelLeft, Plus, Search } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import { useTaskCenterStore } from '@/stores/taskCenter'
import { canOpenSettings } from '@/composables/settings/quota-access'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import MyUsageDialog from '@/components/common/MyUsageDialog.vue'

const store = useAppStore()
const taskCenter = useTaskCenterStore()
const route = useRoute()
const router = useRouter()
const mobileNavOpen = ref(false)
const personalUsageOpen = ref(false)
const chatSidebarCollapsed = ref(false)
const sidebarActionsReady = ref(false)
function syncChatSidebarState(event: Event) {
  chatSidebarCollapsed.value = Boolean((event as CustomEvent<boolean>).detail)
}
function syncSidebarActions(event: Event) {
  sidebarActionsReady.value = Boolean((event as CustomEvent<boolean>).detail)
}
onMounted(() => {
  window.addEventListener('tianma:chat-sidebar-state', syncChatSidebarState)
  window.addEventListener('tianma:sidebar-actions', syncSidebarActions)
})
onBeforeUnmount(() => {
  window.removeEventListener('tianma:chat-sidebar-state', syncChatSidebarState)
  window.removeEventListener('tianma:sidebar-actions', syncSidebarActions)
})
const sourceAvatar = `${import.meta.env.BASE_URL}assets/production-home/user-avatar.jpg`
const workbenchLogo = `${import.meta.env.BASE_URL}assets/production-home/header-logo-workbench.png`
const agentBadge = `${import.meta.env.BASE_URL}assets/production-home/header-ai-agent.svg`
const helpUrl = 'https://alidocs.dingtalk.com/i/nodes/mExel2BLV541qeQBipzYzywNWgk9rpMq'
const feedbackUrl = 'https://alidocs.dingtalk.com/i/nodes/Qnp9zOoBVBZjOMrBcPx1x1RyV1DK0g6l?iframeQuery=entrance%3Ddata%26sheetId%3DkCU7C9z%26viewId%3DSIRIor6&dontjump=true'

const navItems = computed(() => [
  { label: '天马智擎', to: '/chat', match: '/chat' },
  { label: '内容中心', to: '/video-gen/capability-square', match: '/video-gen' },
  { label: '自动化', to: '/automation', match: '/automation' },
  { label: '工作台', to: '/portals', match: '/portals' },
  { label: '数据中心', to: '/dashboards', match: '/dashboards' },
  { label: '知识中心', to: '/knowledge', match: '/knowledge' },
  ...(canOpenSettings(store.user?.id) ? [{ label: '设置', to: '/settings/agents', match: '/settings' }] : []),
])

function isActive(match: string) { return route.path === match || route.path.startsWith(`${match}/`) }
function newTask() {
  if (route.path.startsWith('/chat')) window.dispatchEvent(new CustomEvent('tianma:chat-action', { detail: 'new' }))
  else router.push('/chat')
}
function focusPageSearch() {
  if (route.path.startsWith('/chat')) { window.dispatchEvent(new CustomEvent('tianma:chat-action', { detail: 'search' })); return }
  const search = Array.from(document.querySelectorAll<HTMLInputElement>('input')).find(input => input.offsetParent !== null && (input.type === 'search' || input.placeholder.includes('搜索')))
  search?.focus()
}
function toggleModuleSidebar() {
  if (route.path.startsWith('/chat')) window.dispatchEvent(new CustomEvent('tianma:chat-action', { detail: 'toggle-sidebar' }))
  else if (route.path.startsWith('/video-gen')) window.dispatchEvent(new Event('tianma:video-sidebar'))
  else window.dispatchEvent(new Event('tianma:toggle-sidebar'))
}
function logout() { store.logout(); router.replace({ name: 'login' }) }
function openPersonalUsage() { personalUsageOpen.value = true }
</script>

<template>
  <header class="app-header">
    <div class="app-header__brand-block" :class="{ 'app-header__brand-block--collapsed': chatSidebarCollapsed }">
      <RouterLink to="/chat" data-testid="header-brand-anchor" class="app-header__brand" aria-label="天马工作台首页">
        <img :src="workbenchLogo" alt="天马工作台" class="app-header__logo" />
        <img :src="workbenchLogo" alt="" class="app-header__logo-mark" />
      </RouterLink>
      <div id="app-sidebar-actions" class="app-header__sidebar-actions"></div>
      <div v-if="!sidebarActionsReady" class="app-header__actions">
        <button type="button" class="app-header__icon-btn" aria-label="新建任务" title="新建任务" @click="newTask">
          <Plus :size="16" /><span class="sr-only">新建任务</span>
        </button>
        <button type="button" class="app-header__icon-btn" aria-label="搜索会话" title="搜索会话" @click="focusPageSearch">
          <Search :size="16" /><span class="sr-only">搜索会话</span>
        </button>
        <button type="button" class="app-header__icon-btn" aria-label="展开或收起侧边栏" title="展开或收起侧边栏" @click="toggleModuleSidebar"><PanelLeft :size="17" /></button>
      </div>
    </div>

    <nav class="app-header__nav" aria-label="主导航">
      <RouterLink v-for="item in navItems" :key="item.to" :to="item.to" class="app-header__tab" :class="{ 'app-header__tab--active': isActive(item.match) }" :aria-current="isActive(item.match) ? 'page' : undefined">
        <span class="nav-label">{{ item.label }}</span><img v-if="item.label === '天马智擎'" :src="agentBadge" alt="AI Agent" class="app-header__tab-badge" />
      </RouterLink>
    </nav>

    <div class="app-header__right">
      <a class="app-header__external-link app-header__external-link--optional" :href="helpUrl" target="_blank" rel="noopener noreferrer" aria-label="帮助手册" title="帮助手册"><BookOpen :size="17" /></a>
      <a class="app-header__external-link app-header__external-link--optional" :href="feedbackUrl" target="_blank" rel="noopener noreferrer" aria-label="我要吐槽" title="我要吐槽"><MessageSquarePlus :size="17" /></a>
      <span class="app-header__divider app-header__external-link--optional" aria-hidden="true"></span>
      <button
        v-if="store.user"
        type="button"
        class="app-header__task"
        title="任务中心"
        aria-label="打开全局任务中心"
        aria-haspopup="dialog"
        aria-controls="global-task-center-drawer"
        :aria-expanded="taskCenter.open"
        @click="taskCenter.open = true"
      >
        <ListChecks :size="17" />
        <span class="app-header__task-label max-[1279px]:hidden">任务中心</span>
        <span v-if="taskCenter.badgeCount" class="app-header__task-badge" :aria-label="`${taskCenter.pendingCount} 个进行中，${taskCenter.failedCount} 个失败任务`">{{ taskCenter.badgeCount > 99 ? '99+' : taskCenter.badgeCount }}</span>
      </button>
      <div class="app-header__user-wrap">
        <DropdownMenu>
          <DropdownMenuTrigger as-child><button data-testid="header-user-anchor" class="app-header__user" :aria-label="`${store.user?.displayName ?? '用户'} 的菜单`"><Avatar class="h-[32px] w-[32px]"><AvatarImage :src="sourceAvatar"/><AvatarFallback class="text-xs">{{ store.user?.displayName?.[0] ?? '?' }}</AvatarFallback></Avatar></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-36"><DropdownMenuItem @select="openPersonalUsage"><CircleDollarSign class="mr-2 h-4 w-4"/>我的用量</DropdownMenuItem><DropdownMenuItem class="text-destructive focus:text-destructive" @select="logout"><LogOut class="mr-2 h-4 w-4"/>退出登录</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </div>
      <button class="app-header__burger" :class="{ 'app-header__burger--active': mobileNavOpen }" aria-label="移动端导航" :aria-expanded="mobileNavOpen" @click="mobileNavOpen = !mobileNavOpen">
        <span class="app-header__burger-line"></span><span class="app-header__burger-line"></span><span class="app-header__burger-line"></span>
      </button>
    </div>
    <nav v-if="mobileNavOpen" class="app-header__mobile-nav" aria-label="移动端主导航"><RouterLink v-for="item in navItems" :key="item.to" :to="item.to" class="app-header__mobile-link" @click="mobileNavOpen = false">{{ item.label }}</RouterLink></nav>
    <MyUsageDialog v-model:open="personalUsageOpen" />
  </header>
</template>

<style scoped>
.app-header{position:relative;z-index:100;display:flex;height:56px;flex-shrink:0;align-items:center;padding:0 16px 0 24px;background:#f9fafb}
.app-header__brand-block{position:relative;display:flex;flex:0 0 246px;align-items:center;min-width:0;transition:flex-basis .2s ease}
.app-header__brand-block--collapsed{flex-basis:164px}
.app-header__brand{position:relative;display:flex;width:114px;height:24px;align-items:center;min-width:0;overflow:hidden}
.app-header__logo,.app-header__logo-mark{position:absolute;left:0;top:0;display:block;width:114px;height:24px;object-fit:contain;object-position:left center;transition:opacity .2s ease}
.app-header__logo-mark{width:456px;max-width:none;height:96px;transform:scale(.25);transform-origin:top left;opacity:0;visibility:hidden}
.app-header__brand-block--collapsed .app-header__brand{width:24px}
.app-header__brand-block--collapsed .app-header__logo{opacity:0;visibility:hidden}
.app-header__brand-block--collapsed .app-header__logo-mark{opacity:1;visibility:visible}
.app-header__sidebar-actions{position:absolute;top:50%;right:12px;display:flex;align-items:center;gap:2px;transform:translateY(-50%);transition:right .2s ease}
.app-header__brand-block--collapsed .app-header__sidebar-actions{right:24px}
.app-header__actions{position:absolute;top:50%;right:12px;display:flex;align-items:center;gap:2px;transform:translateY(-50%)}
.app-header__icon-btn{display:grid;height:32px;width:32px;flex:0 0 32px;place-items:center;border:0;border-radius:8px;padding:8px;background:transparent;color:#111;box-sizing:border-box;cursor:pointer}
.app-header__icon-btn:hover{background:#edeef1}
.app-header__icon-btn{display:grid;height:32px;width:32px;flex:0 0 32px;place-items:center;border:0;border-radius:8px;padding:8px;background:transparent;color:#111;box-sizing:border-box;cursor:pointer}
.app-header__icon-btn:hover{background:#edeef1}
.app-header__nav{display:flex;flex:1;height:32px;min-width:0;align-items:center;margin-left:32px;overflow-x:auto;scrollbar-width:none}
.app-header__nav::-webkit-scrollbar{display:none}
.app-header__tab{display:flex;height:32px;flex-shrink:0;align-items:center;margin-right:32px;color:#888;font-size:16px;font-weight:400;line-height:24px;text-decoration:none;white-space:nowrap}
.app-header__tab:hover{color:#111}
.app-header__tab--active{color:#111;font-weight:500}
.app-header__tab-badge{margin-left:4px;height:14px;width:46px}
.app-header__right{display:flex;height:42px;flex-shrink:0;align-items:center;gap:2px;margin-left:auto;padding-left:16px}
.app-header__external-link{display:grid;height:32px;width:32px;place-items:center;border:0;border-radius:8px;background:transparent;color:#666;cursor:pointer;text-decoration:none}
.app-header__external-link:hover{background:#f0f1f2;color:#111}
.app-header__divider{width:1px;height:16px;margin-left:24px;background:#e7e7e7}
.app-header__task{position:relative;display:inline-flex;height:32px;align-items:center;gap:7px;margin-left:24px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:#666;white-space:nowrap;font-size:13px;cursor:pointer}
.app-header__task:hover,.app-header__task[aria-expanded="true"]{background:#f0f1f2;color:#111}
.app-header__task-badge{display:grid;min-width:17px;height:17px;padding:0 4px;place-items:center;border-radius:9px;background:#e5484d;color:#fff;font-size:10px;font-weight:600}
.app-header__user-wrap{margin-left:16px}
.app-header__user{display:grid;height:32px;width:32px;place-items:center;overflow:hidden;border:0;border-radius:50%;padding:0;background:transparent;cursor:pointer}
.app-header__user:hover{box-shadow:0 0 0 2px #f0f1f2}
.app-header__mobile-nav{position:absolute;left:0;right:0;top:56px;border-bottom:1px solid #ededed;background:#fff;padding:12px;box-shadow:0 12px 32px rgb(0 0 0 / 8%)}
.app-header__mobile-link{display:flex;height:40px;align-items:center;border-radius:8px;padding:0 12px;font-size:14px;color:#555;text-decoration:none}
.app-header__mobile-link:hover{background:#f7f7f9}
.app-header__external-link--optional{display:none}
.app-header__burger{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:32px;height:32px;margin-left:8px;border:0;border-radius:8px;background:transparent;cursor:pointer;flex-shrink:0}
.app-header__burger:hover,.app-header__burger--active{background:#edeef1}
.app-header__burger-line{display:block;width:16px;height:1.5px;border-radius:1px;background:#111;transition:transform .2s ease,opacity .2s ease}
.app-header__burger--active .app-header__burger-line:nth-child(1){transform:translateY(5.5px) rotate(45deg)}
.app-header__burger--active .app-header__burger-line:nth-child(2){opacity:0}
.app-header__burger--active .app-header__burger-line:nth-child(3){transform:translateY(-5.5px) rotate(-45deg)}
@media(min-width:768px){.app-header__external-link--optional{display:grid}.app-header__divider.app-header__external-link--optional{display:block}}
@media(min-width:768px){.app-header__burger{display:none}}
.app-header__icon-btn:focus-visible,.app-header__tab:focus-visible,.app-header__external-link:focus-visible,.app-header__task:focus-visible{outline:2px solid #2469c8;outline-offset:2px}
@media(max-width:1439px){.app-header{padding-left:32px}.app-header__nav{margin-left:16px}.app-header__tab{margin-right:20px}}
@media(max-width:1279px){.app-header__tab{margin-right:12px}.app-header__right{padding-left:16px}.app-header__task{width:32px;justify-content:center;margin-left:16px;padding:0}.app-header__task-badge{position:absolute;top:-2px;right:-5px}}
@media(max-width:1023px){.app-header{padding:0 12px 0 16px}.app-header__nav{margin-left:12px}.app-header__tab{margin-right:16px}}
@media(max-width:767px){.app-header__nav{display:none}.app-header__brand-block{flex:0 1 auto}.app-header__actions{position:static;transform:none;margin-left:12px}.app-header__actions .app-header__icon-btn:not(:last-child){display:none}.app-header__task,.app-header__external-link--optional,.app-header__divider{display:none}.app-header__right{padding-left:0}.app-header__user-wrap{margin-left:8px}}
</style>
