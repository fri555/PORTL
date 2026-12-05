<script setup lang="ts">
import { ref } from 'vue'
import { Check, ChevronRight, Folder, MessagesSquare, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-vue-next'

/** 任务行「更多」菜单：重命名 / 置顶 / 移动（级联）/ 删除。 */
const props = withDefaults(defineProps<{
  folders: ReadonlyArray<{ id: string; name: string }>
  /** 任务当前归属的项目 id；空串表示仍在最近。 */
  currentProjectId?: string
  pinned?: boolean
  /** 菜单挂在 body 上的固定坐标，由触发按钮的位置算出，避免被侧栏滚动容器裁掉。 */
  position?: { top: number; left: number }
}>(), {
  currentProjectId: '',
  pinned: false,
  position: () => ({ top: 0, left: 0 }),
})

const emit = defineEmits<{
  pin: []
  rename: []
  remove: []
  /** projectId 为空串表示移出到最近。 */
  'move-to': [projectId: string]
  'create-project': []
}>()

const menuRef = ref<HTMLElement | null>(null)
const moveOpen = ref(false)
const submenuStyle = ref<Record<string, string>>({ left: 'calc(100% + 4px)' })

function toggleMove() {
  moveOpen.value = !moveOpen.value
  if (!moveOpen.value) return
  const rect = menuRef.value?.getBoundingClientRect()
  const overflows = rect ? rect.right + 4 + 176 > window.innerWidth - 8 : false
  submenuStyle.value = overflows ? { right: 'calc(100% + 4px)' } : { left: 'calc(100% + 4px)' }
}
</script>

<template>
  <Teleport to="body">
    <div
      ref="menuRef"
      class="source-chat-sidebar__menu"
      :style="{ top: props.position.top + 'px', left: props.position.left + 'px' }"
      role="menu"
      data-testid="session-row-menu"
      @click.stop
    >
      <button role="menuitem" data-testid="session-rename-entry" @click="emit('rename')"><Pencil :size="14" />重命名</button>
      <button role="menuitem" data-testid="session-pin-entry" @click="emit('pin')">
        <component :is="props.pinned ? PinOff : Pin" :size="14" />{{ props.pinned ? '取消置顶' : '置顶' }}
      </button>
      <button
        role="menuitem"
        data-testid="session-move-entry"
        aria-haspopup="menu"
        :aria-expanded="moveOpen"
        @click="toggleMove"
      >
        <Folder :size="14" />移动<ChevronRight :size="13" class="source-chat-sidebar__menu-arrow" />
      </button>
      <span class="source-chat-sidebar__menu-sep" role="presentation"></span>
      <button class="source-chat-sidebar__menu-delete" role="menuitem" data-testid="session-delete-entry" @click="emit('remove')"><Trash2 :size="14" />删除</button>

      <div v-if="moveOpen" class="source-chat-sidebar__submenu" :style="submenuStyle" role="menu" data-testid="session-move-submenu">
        <button
          v-for="folder in props.folders"
          :key="folder.id"
          type="button"
          role="menuitemradio"
          :aria-checked="folder.id === props.currentProjectId"
          :data-testid="'move-folder-' + folder.id"
          @click="emit('move-to', folder.id)"
        >
          <span class="source-chat-sidebar__menu-check"><Check v-if="folder.id === props.currentProjectId" :size="12" /></span>
          <span class="source-chat-sidebar__menu-name">{{ folder.name }}</span>
        </button>
        <button v-if="props.currentProjectId" type="button" role="menuitem" data-testid="move-recent" @click="emit('move-to', '')"><MessagesSquare :size="14" />最近</button>
        <span class="source-chat-sidebar__menu-sep" role="presentation"></span>
        <button type="button" role="menuitem" data-testid="move-create-project" @click="emit('create-project')"><Plus :size="14" />新建项目</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.source-chat-sidebar__menu {
  position: fixed;
  z-index: 1200;
  width: 184px;
  padding: 5px;
  border: 1px solid #ededed;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
}

.source-chat-sidebar__menu button,
.source-chat-sidebar__submenu button {
  display: flex;
  width: 100%;
  height: 32px;
  align-items: center;
  gap: 9px;
  padding: 0 9px;
  border: 0;
  border-radius: 7px;
  color: #333;
  background: transparent;
  font-size: 13px;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}

.source-chat-sidebar__menu button:hover,
.source-chat-sidebar__submenu button:hover { background: #f5f6f7; }

.source-chat-sidebar__menu-arrow { margin-left: auto; color: #9aa0a8; }

.source-chat-sidebar__menu-delete { color: #dc2626; }
.source-chat-sidebar__menu-delete:hover { background: #fdf2f2; }

.source-chat-sidebar__menu-sep {
  display: block;
  height: 1px;
  margin: 3px 6px;
  background: #eef0f3;
}

.source-chat-sidebar__submenu {
  position: absolute;
  top: 0;
  width: 176px;
  padding: 5px;
  border: 1px solid #ededed;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.14);
}

.source-chat-sidebar__menu-check {
  display: grid;
  width: 14px;
  flex: 0 0 14px;
  place-items: center;
  color: #0066ff;
}

.source-chat-sidebar__menu-name {
  overflow: hidden;
  min-width: 0;
  flex: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-chat-sidebar__submenu button[aria-checked='true'] { color: #111; background: #f7f7f9; }
</style>
