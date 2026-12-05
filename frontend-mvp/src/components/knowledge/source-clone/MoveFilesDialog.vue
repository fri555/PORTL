<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, BookOpen, Check, ChevronRight, Folder, X } from 'lucide-vue-next'
import type {
  MoveAnalysis,
  MoveRequest,
  MoveSelection,
  MoveTargetOption,
} from '@/composables/useKnowledgeMove'

const props = defineProps<{
  targets: MoveTargetOption[]
  selections: MoveSelection[]
  analyze: () => MoveAnalysis
}>()

const emit = defineEmits<{
  close: []
  confirm: [request: MoveRequest]
}>()

const targetId = ref('')
/** 目录树默认全展开：深层位置按口径「可见但置灰」，收起后由用户主动展开。 */
const collapsed = ref<string[]>([])

interface TargetRow {
  target: MoveTargetOption
  expandable: boolean
}

/** moveTargets 为深度优先前序，节点有子级当且仅当后一项更深。 */
const rows = computed<TargetRow[]>(() =>
  props.targets.map((target, index) => {
    const next = props.targets[index + 1]
    return { target, expandable: Boolean(next && next.depth > target.depth) }
  }),
)

const visibleRows = computed<TargetRow[]>(() => {
  const visible: TargetRow[] = []
  let hiddenBelow = -1
  for (const row of rows.value) {
    if (hiddenBelow >= 0 && row.target.depth > hiddenBelow) continue
    hiddenBelow = -1
    visible.push(row)
    if (row.expandable && collapsed.value.includes(row.target.id)) hiddenBelow = row.target.depth
  }
  return visible
})

function toggle(id: string) {
  collapsed.value = collapsed.value.includes(id)
    ? collapsed.value.filter((item) => item !== id)
    : [...collapsed.value, id]
}

/** 目标树已由 moveTargets 限定为与所选文件同库；仅同库、一层、可写的目标可选。 */
const availableTargets = computed(() => props.targets)
const hasSelectableTargets = computed(() => props.targets.some((target) => target.selectable))
const analysis = computed(() => props.analyze())
const canSubmit = computed(() => Boolean(targetId.value) && !analysis.value.blockedCrossKb)

function spaceLabel(space: MoveTargetOption['space']): string {
  return space === 'personal' ? '个人空间' : '公共空间'
}

function chooseTarget(target: MoveTargetOption) {
  if (!target.selectable) return
  targetId.value = target.id
}

function submit() {
  if (!canSubmit.value) return
  emit('confirm', { targetId: targetId.value })
}
</script>

<template>
  <Teleport to="body">
    <div class="dialog-overlay" @mousedown.self="emit('close')">
      <section
        class="dialog-surface"
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-files-title"
        data-testid="move-files-dialog"
      >
        <header class="dialog-header">
          <h2 id="move-files-title">移动文件</h2>
          <button class="icon-button" type="button" aria-label="关闭移动弹窗" @click="emit('close')"><X :size="19" /></button>
        </header>

        <div class="move-body">
          <p class="move-section-title">选择目标位置<small>已选 {{ selections.length }} 项</small></p>
          <div v-if="analysis.blockedCrossKb" class="move-warning cross-kb-block" data-testid="move-cross-kb-block">
            <p class="warning-title"><AlertTriangle :size="16" />本期不支持跨知识库移动</p>
            <p class="block-reason">{{ analysis.blockedCrossKbReason }}</p>
          </div>
          <div v-else class="target-list" role="tree" aria-label="可写入的目标位置">
            <div
              v-for="row in visibleRows"
              :key="row.target.id"
              class="target-row"
              :class="{ 'is-active': targetId === row.target.id, 'is-disabled': !row.target.selectable }"
              role="treeitem"
              :aria-level="row.target.depth + 1"
              :aria-selected="targetId === row.target.id"
              :aria-expanded="row.expandable ? !collapsed.includes(row.target.id) : undefined"
              :style="{ paddingLeft: `${8 + row.target.depth * 26}px` }"
            >
              <button
                v-if="row.expandable"
                type="button"
                class="target-expand"
                :aria-label="(collapsed.includes(row.target.id) ? '展开' : '收起') + row.target.name"
                @click="toggle(row.target.id)"
              >
                <ChevronRight :size="13" :class="{ expanded: !collapsed.includes(row.target.id) }" />
              </button>
              <span v-else class="target-spacer" />
              <button
                type="button"
                class="target-choice"
                :disabled="!row.target.selectable"
                :data-testid="`move-target-${row.target.id}`"
                :aria-label="`移动至${row.target.path}`"
                @click="chooseTarget(row.target)"
              >
                <BookOpen v-if="row.target.kind === 'kb'" :size="15" class="kb-icon" />
                <Folder v-else :size="16" class="target-icon" />
                <span class="target-name">{{ row.target.name }}</span>
                <span v-if="!row.target.selectable && row.target.unavailableReason" class="target-reason">{{ row.target.unavailableReason }}</span>
                <span v-else class="space-tag" :class="row.target.space">{{ spaceLabel(row.target.space) }}</span>
                <Check v-if="targetId === row.target.id" :size="15" class="target-check" />
              </button>
            </div>
            <p v-if="!availableTargets.length" class="target-empty">同知识库内暂无可选目标位置</p>
            <p v-else-if="!hasSelectableTargets" class="target-empty">同知识库内暂无你有写入权的一层目标位置</p>
          </div>
          <p class="move-hint">本期仅支持文件移动，且只能移动到同一知识库的库根或一层文件夹；知识库与文件夹不支持移动，更深层级可见但置灰（本期不支持更深层级）。</p>
          <footer class="dialog-footer">
            <button class="button secondary" type="button" @click="emit('close')">取消</button>
            <button class="button primary" type="button" :disabled="!canSubmit" @click="submit">确认移动</button>
          </footer>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 500;
  display: grid;
  place-items: center;
  padding: 12px;
  background: rgba(0, 0, 0, 0.4);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: #111;
}
.dialog-surface {
  width: min(520px, calc(100vw - 24px));
  max-height: calc(100vh - 24px);
  overflow: auto;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.18);
}
.dialog-header {
  display: flex;
  min-height: 66px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
}
.dialog-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 26px;
}
.icon-button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #777;
  cursor: pointer;
}
.icon-button:hover {
  background: #f6f6f7;
  color: #111;
}
.move-body {
  padding: 0 24px 24px;
}
.move-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 500;
}
.move-section-title small {
  color: #888;
  font-size: 12px;
  font-weight: 400;
}
.target-list {
  max-height: 300px;
  overflow: auto;
  border: 1px solid #e7e9ed;
  border-radius: 9px;
  padding: 6px 0;
}
.target-row {
  display: flex;
  min-height: 38px;
  align-items: center;
  padding-right: 10px;
}
.target-row:hover {
  background: #f6f7f8;
}
.target-row.is-active {
  background: #f0f5ff;
}
.target-row.is-disabled:hover {
  background: transparent;
}
.target-expand,
.target-spacer {
  display: grid;
  width: 20px;
  height: 26px;
  flex: none;
  place-items: center;
  border: 0;
  background: transparent;
  color: #a0a7b0;
  cursor: pointer;
}
.target-expand svg.expanded {
  transform: rotate(90deg);
}
.target-choice {
  display: flex;
  min-width: 0;
  min-height: 38px;
  flex: 1;
  align-items: center;
  gap: 9px;
  border: 0;
  background: transparent;
  padding: 0 6px;
  color: #222;
  font: 13px/20px inherit;
  text-align: left;
  cursor: pointer;
}
.target-choice:disabled {
  color: #b0b0b0;
  cursor: not-allowed;
}
.target-reason {
  flex: none;
  color: #a8640a;
  font-size: 11px;
}
.block-reason {
  margin: 8px 0 0;
  color: #7a622f;
  font-size: 12px;
  line-height: 20px;
}
.kb-icon {
  flex: none;
  color: #1677ff;
}
.target-icon {
  flex: none;
  color: #d89614;
}
.target-name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.space-tag {
  flex: none;
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 11px;
  line-height: 18px;
}
.space-tag.public {
  background: #eaf3ff;
  color: #1677ff;
}
.space-tag.personal {
  background: #eef8f1;
  color: #2f8a5b;
}
.target-check {
  flex: none;
  color: #1677ff;
}
.target-empty {
  padding: 24px 12px;
  color: #999;
  font-size: 13px;
  text-align: center;
}
.move-hint {
  margin: 10px 0 0;
  color: #8a94a6;
  font-size: 12px;
  line-height: 18px;
}
.move-warning {
  margin-top: 16px;
  border: 1px solid #f4d9a6;
  border-radius: 9px;
  background: #fffaf0;
  padding: 12px 14px;
}
.warning-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: #a8640a;
  font-size: 13px;
  font-weight: 600;
}
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}
.button {
  height: 34px;
  min-width: 72px;
  border-radius: 7px;
  padding: 0 16px;
  font-size: 14px;
  line-height: 32px;
  cursor: pointer;
}
.button.secondary {
  border: 1px solid #d9dce1;
  background: #fff;
  color: #4e5969;
}
.button.primary {
  border: 1px solid #111;
  background: #111;
  color: #fff;
}
.button.primary:hover {
  background: #292929;
}
.button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
