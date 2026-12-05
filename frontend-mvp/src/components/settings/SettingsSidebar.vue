<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { Activity, Bot, Cable, ChartNoAxesCombined, ChevronLeft, ChevronRight, CircleDollarSign, Cpu, FileClock, Wrench } from 'lucide-vue-next'
import { isSystemAdministrator } from '@/composables/settings/quota-access'
import { useModuleSidebar } from '@/composables/useModuleSidebar'

const props = defineProps<{ userId?: string | null }>()
const route = useRoute()
const { isMobile, sidebarOpen, closeMobileSidebar } = useModuleSidebar()
const collapsed = ref(false)
const fullItems = [
  { label: '智能体管理', to: '/settings/agents', icon: Bot }, { label: '模型管理', to: '/settings/models', icon: Cpu },
  { label: '技能', to: '/settings/skills', icon: Wrench }, { label: '连接器', to: '/settings/connectors', icon: Cable },
  { label: '日志管理', to: '/settings/audit', icon: FileClock }, { label: '用量额度', to: '/settings/usage', icon: CircleDollarSign },
  { label: '运营看板', to: '/settings/operations', icon: ChartNoAxesCombined }, { label: '智能体监控', to: '/settings/monitor', icon: Activity },
]
const items = computed(() => isSystemAdministrator(props.userId) ? fullItems : fullItems.filter(item => item.to === '/settings/usage'))
</script>

<template>
  <button v-if="isMobile && sidebarOpen && !collapsed" type="button" class="sidebar-backdrop" aria-label="关闭侧边栏" @click="closeMobileSidebar" />
  <button v-if="sidebarOpen && collapsed && !isMobile" type="button" class="settings-navigation__restore" aria-label="展开设置导航" aria-expanded="false" data-testid="settings-sidebar-collapse" @click="collapsed = false"><ChevronRight :size="16" /></button>
  <aside v-if="sidebarOpen" class="settings-navigation" :class="{ 'settings-navigation--collapsed': collapsed }" data-testid="settings-sidebar">
    <div v-if="!collapsed" class="settings-navigation__toolbar">
      <button type="button" class="settings-navigation__collapse" aria-label="收起设置导航" :aria-expanded="true" data-testid="settings-sidebar-collapse" @click="collapsed = true"><ChevronLeft :size="16" /></button>
    </div>
    <nav aria-label="设置导航">
      <RouterLink v-for="item in items" :key="item.to" :to="item.to" :aria-current="route.path === item.to ? 'page' : undefined" :class="{ active: route.path === item.to }" @click="closeMobileSidebar">
        <component :is="item.icon" :size="16"/><span>{{ item.label }}</span>
      </RouterLink>
    </nav>
  </aside>
</template>

<style scoped>
.settings-navigation{position:relative;display:flex;width:270px;flex:0 0 270px;flex-direction:column;gap:12px;padding:14px 12px;background:#fff;transition:width .2s ease,flex-basis .2s ease,opacity .2s ease}.settings-navigation--collapsed{width:0;flex-basis:0;padding-right:0;padding-left:0;opacity:0;pointer-events:none}.settings-navigation__toolbar{display:flex;height:32px;flex:0 0 32px;align-items:center;justify-content:flex-end}.settings-navigation__collapse{display:grid;width:32px;height:32px;place-items:center;border:0;border-radius:8px;background:transparent;color:#111;cursor:pointer}.settings-navigation__collapse:hover{background:#edeef1}.settings-navigation__restore{position:absolute;left:0;top:56px;z-index:25;display:grid;width:32px;height:32px;place-items:center;border:1px solid #eaeaea;border-radius:8px;background:#fff;color:#111;box-shadow:0 2px 8px rgba(0,0,0,.06);cursor:pointer}.settings-navigation__restore:hover{background:#edeef1}.settings-navigation nav{display:flex;flex-direction:column;gap:2px;white-space:nowrap}.settings-navigation a{display:flex;height:36px;align-items:center;gap:8px;border-radius:8px;padding:7px 12px;color:#111;font-size:14px;font-weight:400;line-height:22px;text-decoration:none}.settings-navigation a:hover{background:#edeef1}.settings-navigation a.active{background:#edeef1;font-weight:500;color:#111}.sidebar-backdrop{position:fixed;inset:56px 0 0;z-index:199;border:0;background:rgba(0,0,0,.45);backdrop-filter:blur(1.5px)}@media(max-width:720px){.settings-navigation{position:fixed;left:0;top:56px;bottom:0;z-index:200;width:min(270px,80vw);overflow-y:auto;box-shadow:4px 0 24px rgba(0,0,0,.15)}.settings-navigation--collapsed{width:min(270px,80vw);transform:translateX(-100%);opacity:0;pointer-events:none}.settings-navigation--collapsed .settings-navigation__toolbar{position:static;justify-content:flex-end;pointer-events:none}}
</style>
