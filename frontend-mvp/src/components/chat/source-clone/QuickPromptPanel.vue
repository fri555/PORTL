<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { X } from 'lucide-vue-next'
import {
  quickPromptGroupOptions,
  quickPromptLimit,
  type DailyQuickPrompt,
  type QuickPromptGroup,
} from '@/utils/dailyQuickPromptStore'

const props = withDefaults(
  defineProps<{ open: boolean; prompts: DailyQuickPrompt[]; limit?: number; scopeLabel?: string }>(),
  { limit: quickPromptLimit, scopeLabel: '日常办公模式' },
)
const emit = defineEmits<{
  close: []
  created: [prompt: DailyQuickPrompt]
  updated: [prompt: DailyQuickPrompt]
  deleted: [id: string]
}>()

const draftName = ref('')
const draftGroup = ref<QuickPromptGroup>('写作')
const draftBody = ref('')
const editingId = ref<string | null>(null)
const editing = computed(() => editingId.value !== null)
const formRoot = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
let idSeq = 0

const usedCount = computed(() => props.prompts.length)
const limitPercent = computed(() => Math.min(100, (usedCount.value / props.limit) * 100))

watch(
  () => props.open,
  (open) => {
    if (!open) resetForm()
  },
)

function resetForm() {
  draftName.value = ''
  draftGroup.value = '写作'
  draftBody.value = ''
  editingId.value = null
}

function startEdit(item: DailyQuickPrompt) {
  editingId.value = item.id
  draftName.value = item.name
  draftGroup.value = item.group
  draftBody.value = item.body
  void nextTick(() => {
    formRoot.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    nameInput.value?.focus()
  })
}

function save() {
  const name = draftName.value.trim()
  const body = draftBody.value.trim()
  if (!name || !body) {
    toast.error('名称和正文都要填')
    return
  }
  if (editing.value) {
    emit('updated', {
      id: editingId.value!,
      name,
      group: draftGroup.value,
      body,
    })
    toast.success(`已更新「${name}」`)
  } else {
    if (usedCount.value >= props.limit) {
      toast.error(`已达 ${props.limit} 条上限，请先删除不用的提示词`)
      return
    }
    emit('created', {
      id: `quick-${Date.now().toString(36)}-${(idSeq += 1).toString(36)}`,
      name,
      group: draftGroup.value,
      body,
    })
    toast.success(`已保存「${name}」，归入${draftGroup.value}`)
  }
  resetForm()
}

function remove(item: DailyQuickPrompt) {
  emit('deleted', item.id)
  if (editingId.value === item.id) resetForm()
  toast('已删除')
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="qp-mask" @mousedown.self="emit('close')">
      <div class="qp-dialog" role="dialog" aria-modal="true" aria-label="快捷提示词" data-testid="quick-prompt-dialog">
        <header class="qp-head">
          <div>
            <h3>快捷提示词</h3>
            <div class="qp-tags">
              <span class="qp-tag">{{ scopeLabel }}</span>
              <span class="qp-tag">上限 {{ limit }} 条</span>
            </div>
          </div>
          <button type="button" class="qp-close" aria-label="关闭" @click="emit('close')"><X :size="16" /></button>
        </header>

        <div class="qp-body">
          <div class="qp-limit">
            <span data-testid="quick-prompt-limit-text">已用 {{ usedCount }}/{{ limit }}</span>
            <span class="qp-limit__bar"><i :style="{ width: `${limitPercent}%` }" /></span>
          </div>

          <ul v-if="prompts.length" class="qp-list">
            <li v-for="item in prompts" :key="item.id" class="qp-row" :class="{ 'is-editing': editingId === item.id }" data-testid="quick-prompt-row">
              <strong>{{ item.name }}</strong>
              <span class="qp-row__group">{{ item.group }}</span>
              <button type="button" class="qp-row__edit" data-testid="quick-prompt-edit" :aria-label="`编辑提示词：${item.name}`" @click="startEdit(item)">编辑</button>
              <button type="button" class="qp-row__delete" data-testid="quick-prompt-delete" @click="remove(item)">删除</button>
            </li>
          </ul>

          <div ref="formRoot" class="qp-form">
            <div class="qp-form__title">{{ editing ? '编辑提示词' : '新建提示词' }}</div>
            <label class="qp-field">
              <span>名称 <em>*</em></span>
              <input ref="nameInput" v-model="draftName" aria-label="提示词名称" maxlength="20" placeholder="例：写一份周报" />
            </label>
            <label class="qp-field">
              <span>分类 <em>*</em></span>
              <select v-model="draftGroup" aria-label="提示词分类">
                <option v-for="group in quickPromptGroupOptions" :key="group" :value="group">{{ group }}</option>
              </select>
              <small>分类必填，用于输入框上方的分组筛选</small>
            </label>
            <label class="qp-field">
              <span>提示词正文 <em>*</em></span>
              <textarea
                v-model="draftBody"
                aria-label="提示词正文"
                placeholder="例：根据我上传的数据，写一份本周经营周报，包含动销、库存、异常三项"
              />
            </label>
          </div>
        </div>

        <footer class="qp-foot">
          <button type="button" class="qp-btn qp-btn--primary" data-testid="quick-prompt-save" @click="save">{{ editing ? '保存修改' : '保存提示词' }}</button>
          <button v-if="editing" type="button" class="qp-btn qp-btn--ghost" data-testid="quick-prompt-cancel-edit" @click="resetForm">取消编辑</button>
          <button type="button" class="qp-btn qp-btn--ghost" @click="emit('close')">关闭</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.qp-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(16, 18, 22, 0.42);
}

.qp-dialog {
  display: flex;
  width: 100%;
  max-width: 620px;
  max-height: 86vh;
  flex-direction: column;
  overflow: hidden;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 18px 48px rgba(20, 22, 26, 0.14);
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
}

.qp-head {
  display: flex;
  flex: 0 0 auto;
  align-items: flex-start;
  gap: 10px;
  padding: 20px 22px 12px;
}

.qp-head h3 {
  margin: 0;
  color: #14161a;
  font-size: 17px;
  font-weight: 700;
}

.qp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}

.qp-tag {
  border-radius: 6px;
  padding: 3px 8px;
  background: #f7f8fa;
  color: #3d434d;
  font-size: 11px;
}

.qp-close {
  display: grid;
  width: 28px;
  height: 28px;
  margin-left: auto;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
}

.qp-close:hover {
  background: #f7f8fa;
  color: #14161a;
}

.qp-body {
  overflow-y: auto;
  padding: 0 22px;
}

.qp-limit {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
  color: #6b7280;
  font-size: 11.5px;
}

.qp-limit__bar {
  flex: 1;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: #f1f3f6;
}

.qp-limit__bar i {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: #111;
  transition: width 160ms ease;
}

.qp-list {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.qp-row {
  display: flex;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid #f1f3f6;
  padding: 10px 0;
}

.qp-row strong {
  color: #14161a;
  font-size: 13.5px;
  font-weight: 500;
}

.qp-row.is-editing strong {
  color: #e85a0c;
}

.qp-row__group {
  border-radius: 5px;
  padding: 2px 6px;
  background: #f2f2f2;
  color: #666;
  font-size: 11px;
}

.qp-row__edit,
.qp-row__delete {
  border: 0;
  border-radius: 6px;
  padding: 4px 8px;
  background: transparent;
  color: #6b7280;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.qp-row__delete {
  margin-left: auto;
}

.qp-row__edit:hover,
.qp-row__delete:hover {
  background: #f7f8fa;
  color: #14161a;
}

.qp-form {
  margin-top: 18px;
  border-top: 1px solid #f1f3f6;
  padding-top: 16px;
}

.qp-form__title {
  color: #14161a;
  font-size: 13px;
  font-weight: 600;
}

.qp-field {
  display: block;
  margin-top: 12px;
}

.qp-field > span {
  display: block;
  margin-bottom: 6px;
  color: #6b7280;
  font-size: 12px;
}

.qp-field em {
  color: #111;
  font-style: normal;
}

.qp-field input,
.qp-field select,
.qp-field textarea {
  box-sizing: border-box;
  width: 100%;
  border: 1px solid #e8eaee;
  border-radius: 10px;
  padding: 10px 12px;
  background: #fff;
  color: #14161a;
  font: inherit;
  font-size: 13.5px;
  outline: none;
}

.qp-field input:focus,
.qp-field select:focus,
.qp-field textarea:focus {
  border-color: #b7b7b7;
  box-shadow: 0 0 0 3px rgba(17, 17, 17, 0.06);
}

.qp-field textarea {
  height: 82px;
  resize: none;
}

.qp-field small {
  display: block;
  margin-top: 5px;
  color: #9aa1ac;
  font-size: 11px;
}

.qp-foot {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  border-top: 1px solid #f1f3f6;
  padding: 16px 22px 20px;
}

.qp-btn {
  border: 0;
  border-radius: 10px;
  padding: 9px 16px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.qp-btn--primary {
  background: #111;
  color: #fff;
}

.qp-btn--primary:hover {
  background: #333;
}

.qp-btn--ghost {
  border: 1px solid #e8eaee;
  background: #fff;
  color: #3d434d;
}

.qp-btn--ghost:hover {
  background: #f7f8fa;
}
</style>
