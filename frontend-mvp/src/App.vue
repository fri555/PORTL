<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Toaster, toast } from 'vue-sonner'
import { ensureDemoVideoTasks, listVideoTasks, startPrototypeVideoQueue } from '@/composables/useVideoPrototype'
import AppHeader from '@/components/common/AppHeader.vue'
import TaskCenterFloat from '@/components/task-center/TaskCenterFloat.vue'
import { useAppStore } from '@/stores/app'

const route = useRoute()
const appStore = useAppStore()
const router = useRouter()
let stopQueue: (() => void) | undefined
function completed(event: Event) {
  const task = listVideoTasks().find(item => item.id === (event as CustomEvent<string>).detail)
  if (!task || (route.query.id === task.id && route.query.view === 'processing')) return
  toast.success(`${task.name}已完成`, { action: { label: '查看结果', onClick: () => router.push({ path: `/video-gen/${task.operator}`, query: { view: 'result', id: task.id, from: 'capability-square' } }) } })
}
onMounted(() => { ensureDemoVideoTasks(); window.addEventListener('tianma:video-task-completed', completed); stopQueue = startPrototypeVideoQueue() })
onBeforeUnmount(() => { window.removeEventListener('tianma:video-task-completed', completed); stopQueue?.() })
const showLayout = computed(() => !route.path.startsWith('/auth'))
</script>

<template>
  <Toaster richColors closeButton position="top-right" />
  <div v-if="showLayout" class="app-shell">
    <AppHeader />
    <main class="app-body">
      <router-view />
    </main>
    <TaskCenterFloat v-if="appStore.user" />
  </div>
  <router-view v-else />
</template>
