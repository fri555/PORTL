<script setup lang="ts">
/**
 * 字体分类级联选择器 —— 把「字体大类 + 分类小类」两个下拉合并为单个两列弹层选择器。
 *
 * 层级口径（与 useFontLibrary 的 topCategories / subCategories 单一数据源一致）：
 * - 中文字体 → 六个子分类（可只选大类=筛该大类全部，也可下钻到具体子分类）；
 * - 英文字体 → 无子分类（只到一级，点大类即完成选择并收起面板）。
 *
 * 值模型用二元组 [top, sub] 表达，两个使用点（工具栏筛选、上传表单）语义略有差异，靠 props 切换：
 * - allowAll=true（筛选器）：额外提供「全部」项，选中即回到 [ '', '' ]（不筛）；未选时触发器展示占位即「全部大类」。
 * - allowAll=false（上传表单）：无「全部」项，默认不选中 [ '', '' ]，必填校验交由父组件在提交时判定。
 *
 * 独立 SFC 的理由：AssetLibrary.vue 的 <style> 被 VideoGenerationView.spec.ts 以 ?raw 部分锁定，
 * 新增样式放在这里就不触碰那份 CSS 契约，同时供工具栏与上传弹窗两处复用、避免层级表达分叉。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { Check, ChevronDown, ChevronRight } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  /** 已选路径 [大类, 子分类]；['',''] 表示未选/全部 */
  modelValue: [string, string]
  /** 一级大类列表（来自 useFontLibrary.topCategories） */
  topCategories: readonly string[]
  /** 取指定大类下的子分类（来自 useFontLibrary.subCategories） */
  getSubCategories: (top: string) => readonly string[]
  /** 是否提供「全部」项并允许只选大类即完成筛选 */
  allowAll?: boolean
  /** 未选时触发器占位文案 */
  placeholder?: string
  /** 「全部」项文案 */
  allLabel?: string
  /** 无障碍标签 */
  ariaLabel?: string
  /** data-testid 前缀，保证两处使用点的测试标识稳定且互不冲突 */
  testId: string
  /** 禁用 */
  disabled?: boolean
}>(), {
  allowAll: false,
  placeholder: '请选择分类',
  allLabel: '全部',
  ariaLabel: '字体分类',
  disabled: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: [string, string]] }>()

const open = ref(false)
/** 面板展开时右列展示哪个大类的子分类：随选中或悬停的大类切换。 */
const expandedTop = ref<string>('')
const triggerRef = ref<HTMLElement | null>(null)

const displayLabel = computed(() => {
  const [top, sub] = props.modelValue
  if (!top) return props.placeholder
  return sub ? `${top} › ${sub}` : top
})

const currentSubOptions = computed<string[]>(() =>
  expandedTop.value ? [...props.getSubCategories(expandedTop.value)] : [],
)
const showSubColumn = computed(() => currentSubOptions.value.length > 0)

function hasSubs(top: string) {
  return props.getSubCategories(top).length > 0
}

function toggle() {
  if (props.disabled) return
  open.value = !open.value
}

function close() {
  open.value = false
  nextTick(() => triggerRef.value?.focus())
}

/** 打开面板时把右列同步到当前已选大类，保证回显层级正确。 */
watch(open, (value) => {
  if (value) expandedTop.value = props.modelValue[0] || props.topCategories[0] || ''
})

/**
 * 选择大类：同时清掉上一大类的子分类残留。
 * 允许只选大类即完成（筛该大类全部 / 英文字体无子分类），有子分类时保持展开供下钻。
 */
function selectTop(top: string) {
  expandedTop.value = top
  emit('update:modelValue', [top, ''])
  if (!hasSubs(top)) close()
}

function selectSub(sub: string) {
  emit('update:modelValue', [expandedTop.value, sub])
  close()
}

function selectAll() {
  emit('update:modelValue', ['', ''])
  close()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close()
  }
}

defineExpose({ open })
</script>

<template>
  <div
    class="fc-cascader"
    :class="{ 'is-open': open, 'is-disabled': disabled }"
    :data-testid="`${testId}-root`"
    @keydown="onKeydown"
  >
    <button
      ref="triggerRef"
      type="button"
      class="fc-trigger"
      :data-testid="`${testId}-trigger`"
      :aria-label="ariaLabel"
      :aria-expanded="open"
      aria-haspopup="listbox"
      :disabled="disabled"
      @click="toggle"
    >
      <span class="fc-trigger-text" :class="{ 'is-placeholder': !modelValue[0] }">{{ displayLabel }}</span>
      <ChevronDown :size="15" class="fc-trigger-icon" :class="{ 'is-open': open }" />
    </button>

    <template v-if="open">
      <div class="fc-backdrop" :data-testid="`${testId}-backdrop`" @click="close"></div>
      <div class="fc-panel" :data-testid="`${testId}-panel`" role="listbox" :aria-label="ariaLabel">
        <div class="fc-col fc-col--top">
          <button
            v-if="allowAll"
            type="button"
            class="fc-option"
            :class="{ 'is-selected': modelValue[0] === '' }"
            :data-testid="`${testId}-all`"
            role="option"
            :aria-selected="modelValue[0] === ''"
            @click="selectAll"
          >
            <span class="fc-option-text">{{ allLabel }}</span>
            <Check v-if="modelValue[0] === ''" :size="14" class="fc-option-check" />
          </button>
          <button
            v-for="top in topCategories"
            :key="top"
            type="button"
            class="fc-option"
            :class="{ 'is-selected': modelValue[0] === top, 'is-expanded': expandedTop === top }"
            :data-testid="`${testId}-top`"
            role="option"
            :aria-selected="modelValue[0] === top"
            @mouseenter="expandedTop = top"
            @click="selectTop(top)"
          >
            <span class="fc-option-text">{{ top }}</span>
            <Check v-if="modelValue[0] === top && !hasSubs(top)" :size="14" class="fc-option-check" />
            <ChevronRight v-else-if="hasSubs(top)" :size="14" class="fc-option-arrow" />
          </button>
        </div>

        <div v-if="showSubColumn" class="fc-col fc-col--sub">
          <button
            v-for="sub in currentSubOptions"
            :key="sub"
            type="button"
            class="fc-option"
            :class="{ 'is-selected': modelValue[0] === expandedTop && modelValue[1] === sub }"
            :data-testid="`${testId}-sub`"
            role="option"
            :aria-selected="modelValue[0] === expandedTop && modelValue[1] === sub"
            @click="selectSub(sub)"
          >
            <span class="fc-option-text">{{ sub }}</span>
            <Check
              v-if="modelValue[0] === expandedTop && modelValue[1] === sub"
              :size="14"
              class="fc-option-check"
            />
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 线上 aiwork Token：控件高 32px、圆角 8px、描边 #dfe2e6、主色 #111；弹层为白底细描边 + 轻投影。 */
.fc-cascader { position: relative; display: inline-flex; min-width: 0; }
.fc-cascader.is-disabled { opacity: .6; }

.fc-trigger {
  display: inline-flex;
  width: 100%;
  min-width: 168px;
  height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  background: #fff;
  padding: 0 12px;
  color: #111;
  font-size: 14px;
  cursor: pointer;
  text-align: left;
  transition: border-color .12s, box-shadow .12s;
}
.fc-trigger:hover:not(:disabled) { border-color: #c9ccd1; }
.fc-trigger:focus-visible { outline: none; border-color: #111; box-shadow: 0 0 0 2px rgba(17, 17, 17, .08); }
.fc-trigger-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fc-trigger-text.is-placeholder { color: #999; }
.fc-trigger-icon { flex: 0 0 auto; color: #737373; transition: transform .16s; }
.fc-trigger-icon.is-open { transform: rotate(180deg); }

/* 透明背板：承接面板外的点击以收起，沿用项目「点击遮罩关闭」弹层范式但不压暗页面。 */
.fc-backdrop { position: fixed; inset: 0; z-index: 40; }

.fc-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 50;
  display: flex;
  overflow: hidden;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 12px 32px -12px rgba(0, 0, 0, .18);
}
.fc-col { display: flex; flex-direction: column; overflow: auto; max-height: 264px; padding: 4px; }
.fc-col--top { min-width: 132px; }
.fc-col--sub { min-width: 132px; border-left: 1px solid #f0f1f3; }

.fc-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  padding: 7px 10px;
  color: #111;
  font-size: 14px;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
}
.fc-option:hover { background: #f5f5f5; }
.fc-option.is-selected { color: #111; font-weight: 600; background: #f7f7f9; }
.fc-option-text { overflow: hidden; text-overflow: ellipsis; }
.fc-option-check { flex: 0 0 auto; color: #111; }
.fc-option-arrow { flex: 0 0 auto; color: #999; }
</style>
