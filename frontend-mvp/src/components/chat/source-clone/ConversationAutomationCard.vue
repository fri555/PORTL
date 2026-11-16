<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { CalendarClock, CheckCircle2 } from 'lucide-vue-next'
import { createConversationAutomation, getAvailableAutomationSubject, listConversationAutomations, parseAutomationSchedule, type ConversationAutomationDraft } from '@/utils/conversationAutomation'
import { readPrototypeChatValue, writePrototypeChatValue } from '@/utils/prototypeChatStore'

const props = defineProps<{ request: string; sessionId: string; requestKey: string; subjectId: string; subjectName: string }>()
const emit = defineEmits<{ settled: []; 'pending-change': [pending: boolean] }>()
const stateKey = `automation-draft:${props.sessionId}:${props.requestKey}`
const saved = readPrototypeChatValue<{ draft: ConversationAutomationDraft; cancelled: boolean }>(stateKey)
const draft = reactive<ConversationAutomationDraft>(saved?.draft ?? { name: '', instruction: '', schedule: '' })
const cancelled = ref(saved?.cancelled === true)
const created = ref(listConversationAutomations().find(task => task.requestKey === props.requestKey && task.sourceSessionId === props.sessionId))
const error = ref('')
const normalizedSchedule = computed(() => parseAutomationSchedule(draft.schedule))
const validSubject = computed(() => getAvailableAutomationSubject(props.subjectId))
const complete = computed(() => !!draft.name.trim() && !!draft.instruction.trim() && !!validSubject.value && !!normalizedSchedule.value)
const pending = computed(() => !cancelled.value && !created.value)
defineExpose({ pending })
watch(pending, value => emit('pending-change', value), { immediate: true })

watch(() => props.request, (request, previous) => {
  if (!pending.value) return
  if (previous === undefined && saved?.draft) return
  const lines = request.split('\n')
  const base = lines[0]!.replace(/^(?:请|帮我)\s*/, '').replace(/^(?:创建|设置|新增)(?:一个)?(?:自动化|定时)任务[，,:：\s]*/, '').trim()
  const supplement = lines.at(-1)!.match(/^(?:执行内容|任务内容)(?:是|为|[:：])\s*(.+)/)
  if (supplement) draft.instruction = supplement[1]!.trim()
  else if (!draft.instruction) draft.instruction = base
  if (!draft.name) draft.name = draft.instruction.slice(0, 32)
  const latest = lines.at(-1)!.replace(/^(?:(?:时间|触发规则|执行时间)(?:是|为|[:：])|改为|改成|调整为|换成)\s*/, '')
  if (previous === undefined || /^(?:每天|每日|工作日|每周|每星期|每礼拜|每月)/.test(latest)) {
    const schedule = parseAutomationSchedule(latest)
    draft.schedule = schedule || (/^(?:每天|每日|工作日|每周|每星期|每礼拜|每月)/.test(latest) ? latest : '')
  }
}, { immediate: true })
watch([draft, cancelled], () => writePrototypeChatValue(stateKey, { draft: { ...draft }, cancelled: cancelled.value }), { deep: true })

function confirm() {
  if (!complete.value || !pending.value) return
  error.value = ''
  try {
    created.value = createConversationAutomation({ ...draft, schedule: normalizedSchedule.value, requestKey: props.requestKey, sourceSessionId: props.sessionId, subjectId: props.subjectId, subjectName: props.subjectName })
    emit('settled')
  } catch { error.value = '未能保存自动化任务，请检查浏览器存储后重新确认。配置仍保留在当前应用中，关闭或刷新页面可能丢失。' }
}
function cancel() { cancelled.value = true; emit('settled') }
</script>

<template>
  <section class="conversation-automation" :aria-label="created ? '自动化创建结果' : '确认自动化任务'">
    <header><CalendarClock :size="19" /><strong>{{ created ? '自动化任务已创建' : cancelled ? '已取消创建' : '确认自动化任务' }}</strong></header>
    <template v-if="created">
      <div class="automation-receipt" data-testid="automation-created" role="status"><CheckCircle2 :size="18" /><div><strong>{{ created.name }}</strong><p>{{ created.schedule }}（北京时间）</p><p>执行对象：{{ created.subjectName }}</p></div></div>
      <RouterLink class="automation-link" data-testid="view-automation" :to="{ path: '/automation', query: { taskId: created.id } }">查看自动化任务</RouterLink>
      <small class="prototype-note">评审原型，已保存配置，不触发真实定时执行。</small>
    </template>
    <p v-else-if="cancelled" class="automation-note">未创建自动化任务，原会话内容保留。</p>
    <template v-else>
      <p class="automation-note">确认执行内容和时间后创建。可修改下方配置，也可在对话中补充。</p>
      <div class="automation-fields">
        <label><span>任务名称 <em>*</em></span><input v-model="draft.name" aria-label="任务名称" /></label>
        <label><span>执行对象</span><div class="automation-subject">{{ validSubject?.name || subjectName }}</div></label>
        <label class="automation-fields__full"><span>执行内容 <em>*</em></span><textarea v-model="draft.instruction" rows="3" aria-label="执行内容" /></label>
        <label class="automation-fields__full"><span>触发规则 <em>*</em></span><input v-model="draft.schedule" aria-label="触发规则" placeholder="例如：每周一 09:00" /><small>北京时间；请填写明确的周期和时间。</small></label>
      </div>
      <p v-if="!normalizedSchedule" class="automation-missing" role="status">请补充明确的执行周期和时间，例如「每天9点」。</p>
      <p v-if="!draft.instruction.trim()" class="automation-missing" role="status">请补充执行内容，例如「执行内容是生成经营日报」。</p>
      <p v-if="!validSubject" class="automation-error" role="alert">执行对象暂不可用，请选择可用的执行对象后重新发起。</p>
      <p v-if="error" class="automation-error" role="alert">{{ error }}</p>
      <footer><button type="button" data-testid="cancel-automation" @click="cancel">取消</button><button type="button" class="automation-primary" data-testid="confirm-automation" :disabled="!complete" @click="confirm">确认创建</button></footer>
    </template>
  </section>
</template>

<style scoped>
.conversation-automation{margin:18px 0 28px;border:1px solid #e1e6ee;border-radius:12px;padding:20px 22px;background:#fff;color:#303846;font-size:13px;max-width:720px}.conversation-automation>header{display:flex;align-items:center;gap:9px;color:#2468d3;margin-bottom:14px}.conversation-automation>header strong{color:#27303b;font-size:15px}.automation-note{color:#707c8e;line-height:1.7;margin:0 0 18px}.automation-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px 20px}.automation-fields label{display:flex;flex-direction:column;gap:7px;min-width:0}.automation-fields__full{grid-column:1/-1}.automation-fields em{color:#d14c4c;font-style:normal}.automation-fields input,.automation-fields textarea{font:inherit;line-height:1.6;padding:8px 10px;border:1px solid #dce2ea;border-radius:6px;width:100%;box-sizing:border-box;color:inherit;background:#fff}.automation-fields input:focus,.automation-fields textarea:focus{outline:2px solid #b7d1fa;outline-offset:1px}.automation-fields textarea{resize:vertical}.automation-subject{padding:9px 0;color:#566277}.automation-fields small,.prototype-note{color:#8792a2;font-size:12px;line-height:1.6}.automation-missing{color:#9c702a;font-size:12px;margin:12px 0 0}.automation-error{color:#c74545;line-height:1.6}.conversation-automation footer{display:flex;justify-content:flex-end;gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid #edf0f4}.conversation-automation button{font:inherit;padding:8px 16px;border:1px solid #dce2ea;border-radius:6px;background:#fff;color:#536176;cursor:pointer}.conversation-automation .automation-primary{background:#1677ff;color:#fff;border-color:#1677ff}.conversation-automation button:disabled{opacity:.45;cursor:not-allowed}.conversation-automation button:focus-visible,.automation-link:focus-visible{outline:2px solid #85b4f6;outline-offset:3px}.automation-receipt{display:flex;align-items:flex-start;gap:10px;color:#2b9366;padding:8px 0 12px}.automation-receipt strong{color:#27303b;font-size:14px}.automation-receipt p{color:#687589;margin:6px 0;line-height:1.6}.automation-link{color:#1677ff;text-decoration:none;display:inline-block;padding:6px 0}.prototype-note{display:block;margin-top:10px}@media(max-width:600px){.automation-fields{grid-template-columns:1fr}.conversation-automation{padding:16px}}
</style>
