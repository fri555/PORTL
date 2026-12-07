<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { MessageSquareText, Pencil, Plus, Trash2, X } from 'lucide-vue-next'
import {
  customQuickPromptLimit,
  quickPromptLimit,
  type DailyQuickPrompt,
} from '@/utils/dailyQuickPromptStore'
import { quickPromptCategories } from '@/utils/quickPromptCategoryStore'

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

const NAME_MAX = 20
const BODY_MAX = 500

const formOpen = ref(false)
const draftName = ref('')
const draftGroup = ref<string>(quickPromptCategories[0])
const draftBody = ref('')
const editingId = ref<string | null>(null)
const editing = computed(() => editingId.value !== null)
const nameInput = ref<HTMLInputElement | null>(null)
let idSeq = 0

const customCount = computed(() => props.prompts.filter((item) => item.isCustom).length)
/** 自定义提示词排在系统预置之前，两者各自保持原有顺序。 */
const orderedPrompts = computed(() => [
  ...props.prompts.filter((item) => item.isCustom),
  ...props.prompts.filter((item) => !item.isCustom),
])

watch(
  () => props.open,
  (open) => {
    if (!open) resetForm()
  },
)

function resetForm() {
  draftName.value = ''
  draftGroup.value = quickPromptCategories[0]
  draftBody.value = ''
  editingId.value = null
  formOpen.value = false
}

function openCreate() {
  resetForm()
  formOpen.value = true
  void nextTick(() => nameInput.value?.focus())
}

function startEdit(item: DailyQuickPrompt) {
  editingId.value = item.id
  draftName.value = item.name
  draftGroup.value = item.group
  draftBody.value = item.body
  formOpen.value = true
  void nextTick(() => nameInput.value?.focus())
}

function save() {
  const name = draftName.value.trim()
  const body = draftBody.value.trim()
  if (!name || !body) {
    toast.error('名称和正文都要填')
    return
  }
  if (editing.value) {
    const original = props.prompts.find((item) => item.id === editingId.value)
    emit('updated', {
      id: editingId.value!,
      name,
      group: draftGroup.value,
      body,
      isCustom: original?.isCustom,
    })
    toast.success(`已更新「${name}」`)
  } else {
    if (customCount.value >= customQuickPromptLimit) {
      toast.error(`自定义提示词已达 ${customQuickPromptLimit} 条上限，请先删除不用的提示词`)
      return
    }
    if (props.prompts.length >= props.limit) {
      toast.error(`已达 ${props.limit} 条上限，请先删除不用的提示词`)
      return
    }
    emit('created', {
      id: `quick-${Date.now().toString(36)}-${(idSeq += 1).toString(36)}`,
      name,
      group: draftGroup.value,
      body,
      isCustom: true,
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
          <h3>快捷提示词</h3>
          <span class="qp-head__sub">提示词绑定{{ scopeLabel }}，切换模式后不可见</span>
          <button type="button" class="qp-close" aria-label="关闭" @click="emit('close')"><X :size="18" /></button>
        </header>

        <div class="qp-body">
          <ul v-if="orderedPrompts.length" class="qp-list">
            <li v-for="item in orderedPrompts" :key="item.id" class="qp-row" data-testid="quick-prompt-row">
              <span class="qp-row__icon"><MessageSquareText :size="18" /></span>
              <div class="qp-row__main">
                <div class="qp-row__title">
                  <strong>{{ item.name }}</strong>
                  <span v-if="item.isCustom" class="qp-custom-tag" data-testid="quick-prompt-custom-tag">自定义</span>
                  <span class="qp-row__group">{{ item.group }}</span>
                </div>
                <p class="qp-row__body">{{ item.body }}</p>
              </div>
              <button
                type="button"
                class="qp-icon-btn"
                data-testid="quick-prompt-edit"
                :aria-label="`编辑提示词：${item.name}`"
                :title="`编辑提示词：${item.name}`"
                @click="startEdit(item)"
              >
                <Pencil :size="16" />
              </button>
              <button
                type="button"
                class="qp-icon-btn"
                data-testid="quick-prompt-delete"
                :aria-label="`删除提示词：${item.name}`"
                :title="`删除提示词：${item.name}`"
                @click="remove(item)"
              >
                <Trash2 :size="16" />
              </button>
            </li>
          </ul>
          <p v-else class="qp-empty">还没有快捷提示词，点击左下角新建</p>
        </div>

        <footer class="qp-foot">
          <button type="button" class="qp-create" data-testid="quick-prompt-create" @click="openCreate">
            <Plus :size="16" />新建提示词
          </button>
          <span class="qp-foot__count" data-testid="quick-prompt-limit-text">
            自定义 {{ customCount }}/{{ customQuickPromptLimit }}
          </span>
          <span class="qp-foot__spacer" />
          <button type="button" class="qp-btn qp-btn--ghost" @click="emit('close')">取消</button>
          <button type="button" class="qp-btn qp-btn--primary" @click="emit('close')">确定</button>
        </footer>
      </div>
    </div>

    <div v-if="open && formOpen" class="qp-mask qp-mask--form" @mousedown.self="resetForm">
      <div
        class="qp-form"
        role="dialog"
        aria-modal="true"
        :aria-label="editing ? '编辑提示词' : '新建提示词'"
        data-testid="quick-prompt-form"
      >
        <header class="qp-form__head">
          <h3>{{ editing ? '编辑提示词' : '新建提示词' }}</h3>
          <button type="button" class="qp-close" aria-label="关闭表单" @click="resetForm"><X :size="18" /></button>
        </header>

        <div class="qp-form__body">
          <label class="qp-field">
            <span class="qp-field__label">提示词名称 <em>*</em></span>
            <div class="qp-field__control">
              <input
                ref="nameInput"
                v-model="draftName"
                aria-label="提示词名称"
                :maxlength="NAME_MAX"
                placeholder="请输入提示词名称"
              />
              <span class="qp-field__counter">{{ draftName.length }}/{{ NAME_MAX }}</span>
            </div>
          </label>
          <label class="qp-field">
            <span class="qp-field__label">提示词分类 <em>*</em></span>
            <div class="qp-field__control">
              <select v-model="draftGroup" aria-label="提示词分类">
                <option v-for="group in quickPromptCategories" :key="group" :value="group">{{ group }}</option>
              </select>
            </div>
          </label>
          <label class="qp-field">
            <span class="qp-field__label">提示词内容 <em>*</em></span>
            <div class="qp-field__control qp-field__control--area">
              <textarea
                v-model="draftBody"
                aria-label="提示词正文"
                :maxlength="BODY_MAX"
                placeholder="填写用户可直接复用的提示词内容，需要用户调整的使用【】标出"
              />
              <span class="qp-field__counter">{{ draftBody.length }}/{{ BODY_MAX }}</span>
            </div>
          </label>
        </div>

        <footer class="qp-form__foot">
          <button type="button" class="qp-btn qp-btn--ghost" data-testid="quick-prompt-cancel-edit" @click="resetForm">取消</button>
          <button type="button" class="qp-btn qp-btn--primary" data-testid="quick-prompt-save" @click="save">
            {{ editing ? '保存' : '新建' }}
          </button>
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

.qp-mask--form {
  z-index: 1210;
}

.qp-dialog {
  display: flex;
  width: 100%;
  max-width: 740px;
  max-height: 84vh;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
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
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid #f0f1f3;
  padding: 18px 24px 14px;
}

.qp-head h3,
.qp-form__head h3 {
  margin: 0;
  color: #14161a;
  font-size: 16px;
  font-weight: 700;
}

.qp-head__sub {
  color: #9aa1ac;
  font-size: 12px;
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
  color: #9aa1ac;
  cursor: pointer;
}

.qp-close:hover {
  background: #f5f5f6;
  color: #14161a;
}

.qp-body {
  overflow-y: auto;
  padding: 16px 24px 4px;
}

.qp-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.qp-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  border: 1px solid #eceef1;
  border-radius: 12px;
  padding: 12px 14px;
}

.qp-row__icon {
  display: grid;
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: 10px;
  background: #f5f5f6;
  color: #8a8f98;
}

.qp-row__main {
  min-width: 0;
  flex: 1;
}

.qp-row__title {
  display: flex;
  align-items: center;
  gap: 6px;
}

.qp-row__title strong {
  overflow: hidden;
  color: #14161a;
  font-size: 14px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qp-custom-tag {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  height: 16px;
  border-radius: 4px;
  padding: 2px 4px;
  background: #fff4e7;
  color: #ee8700;
  font-size: 10px;
  font-weight: 500;
  line-height: 12px;
}

.qp-row__group {
  flex: 0 0 auto;
  border-radius: 4px;
  padding: 2px 6px;
  background: #f5f5f6;
  color: #8a8f98;
  font-size: 11px;
}

.qp-row__body {
  overflow: hidden;
  margin: 4px 0 0;
  color: #8a8f98;
  font-size: 12.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qp-icon-btn {
  display: grid;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #8a8f98;
  cursor: pointer;
}

.qp-icon-btn:hover {
  background: #f5f5f6;
  color: #14161a;
}

.qp-empty {
  margin: 24px 0;
  color: #9aa1ac;
  font-size: 13px;
  text-align: center;
}

.qp-foot {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 12px;
  border-top: 1px solid #f0f1f3;
  padding: 14px 24px 18px;
}

.qp-create {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: transparent;
  color: #1677ff;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.qp-create:hover {
  color: #0e5fd8;
}

.qp-foot__count {
  color: #9aa1ac;
  font-size: 12px;
}

.qp-foot__spacer {
  flex: 1;
}

.qp-btn {
  border: 0;
  border-radius: 10px;
  padding: 9px 18px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.qp-btn--primary {
  background: #14161a;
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

.qp-form {
  display: flex;
  width: 100%;
  max-width: 420px;
  flex-direction: column;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 18px 48px rgba(20, 22, 26, 0.18);
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
}

.qp-form__head {
  display: flex;
  align-items: center;
  padding: 18px 20px 12px;
}

.qp-form__body {
  padding: 0 20px;
}

.qp-form__foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 20px;
}

.qp-field {
  display: block;
  margin-bottom: 16px;
}

.qp-field__label {
  display: block;
  margin-bottom: 6px;
  color: #14161a;
  font-size: 13px;
  font-weight: 500;
}

.qp-field__label em {
  color: #f53f3f;
  font-style: normal;
}

.qp-field__control {
  position: relative;
}

.qp-field__control input,
.qp-field__control select,
.qp-field__control textarea {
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

.qp-field__control input {
  padding-right: 52px;
}

.qp-field__control textarea {
  height: 112px;
  padding-bottom: 24px;
  resize: none;
}

.qp-field__control input:focus,
.qp-field__control select:focus,
.qp-field__control textarea:focus {
  border-color: #b7b7b7;
  box-shadow: 0 0 0 3px rgba(20, 22, 26, 0.06);
}

.qp-field__counter {
  position: absolute;
  right: 12px;
  bottom: 10px;
  color: #b3b8c0;
  font-size: 11px;
}

.qp-field__control--area .qp-field__counter {
  bottom: 8px;
}
</style>
