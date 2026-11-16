import { readPrototypeChatValue, writePrototypeChatValue } from './prototypeChatStore'
import { dailyAssistant } from '@/mock/agents'
import { expertAgents } from './expertPrototypeStore'
import { isExpertAvailable } from '@/composables/useExpertCatalog'

/** Local review data only. Real scheduling remains the automation service's responsibility. */
export interface ConversationAutomationTask {
  id: string
  requestKey: string
  name: string
  instruction: string
  schedule: string
  subjectId: string
  subjectName: string
  sourceSessionId: string
  createdAt: string
}
export interface ConversationAutomationDraft {
  name: string
  instruction: string
  schedule: string
}

export function isAutomationRequest(text: string): boolean {
  const request = text.trim().replace(/^(?:(?:请你|请|帮我|麻烦|为我)\s*)+/, '')
  if (/^(?:不要|不需要|不用|别|取消|如何|怎么|介绍)/.test(request) || /[？?]|(?:吗|么|会怎样|的情况)[。！!]*$/.test(request)) return false
  return /^(?:(?:创建|设置|新增).*(?:自动化|定时任务)|(?:将|把).*(?:设为|设成|定为).*(?:自动化|定时任务))/.test(request)
    || /^(?:每天|每日|工作日|每周|每星期|每礼拜|每月).*(?:生成|汇总|检查|巡检|分析|推送|发送|提醒|整理|执行)/.test(request)
}

/** Unresolved or ambiguous input stays empty; no inferred default execution time. */
export function parseAutomationSchedule(text: string): string {
  if (/左右|大概|或者|或|稍后|北京时间以外|东京|纽约|伦敦|UTC|GMT/i.test(text)) return ''
  const times = [...text.matchAll(/(?:(凌晨|早上|上午|中午|下午|晚上)\s*)?(\d{1,2})\s*(?:[：:](\d{1,2})|点(?:(半)|(\d{1,2})分?)?)/g)]
  if (times.length !== 1) return ''
  const time = times[0]!
  let hour = Number(time[2])
  const minute = time[4] ? 30 : Number(time[3] ?? time[5] ?? 0)
  if (hour > 23 || minute > 59) return ''
  if (time[1]) {
    if (hour < 1 || hour > 12) return ''
    if (/早上|上午/.test(time[1]) && hour === 12) return ''
    if (time[1] === '晚上' && hour === 12) hour = 0
    else if (/下午|晚上/.test(time[1]) && hour < 12) hour += 12
    if (time[1] === '凌晨' && hour === 12) hour = 0
    if (time[1] === '中午' && hour < 11) return ''
  }
  const clock = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  const weekday = text.match(/每(?:周|星期|礼拜)\s*([一二三四五六日天1-7])/)
  const monthly = text.match(/每月\s*(\d{1,2})\s*[日号]/)
  const cadences = [...text.matchAll(/每天|每日|工作日|每(?:周|星期|礼拜)\s*[一二三四五六日天1-7]|每月\s*\d{1,2}\s*[日号]/g)]
  if (cadences.length !== 1) return ''
  const cadence = cadences[0]!
  if (cadence.index! + cadence[0].length > time.index!) return ''
  // Unsupported ranges or multiple dates must not silently become a single date.
  if (!/^[\s的于在]*$/.test(text.slice(cadence.index! + cadence[0].length, time.index))) return ''
  if (/工作日/.test(text)) return `工作日 ${clock}`
  if (weekday) {
    const day = '1234567'.includes(weekday[1]!) ? '一二三四五六日'[Number(weekday[1]) - 1] : weekday[1] === '天' ? '日' : weekday[1]
    return `每周${day} ${clock}`
  }
  if (monthly) {
    const day = Number(monthly[1])
    return day >= 1 && day <= 31 ? `每月${day}日 ${clock}` : ''
  }
  if (/每天|每日/.test(text)) return `每天 ${clock}`
  return ''
}

export function getAvailableAutomationSubject(id: string): { id: string; name: string } | null {
  if (id === dailyAssistant.id || id === 'assistant') return dailyAssistant
  return expertAgents.find(agent => agent.id === id && isExpertAvailable(agent)) ?? null
}

export function listConversationAutomations(): ConversationAutomationTask[] {
  const value = readPrototypeChatValue<unknown>('conversation-automations')
  if (!Array.isArray(value)) return []
  return value.filter((item): item is ConversationAutomationTask => !!item && typeof item === 'object'
    && ['id', 'requestKey', 'name', 'instruction', 'schedule', 'subjectId', 'subjectName', 'sourceSessionId', 'createdAt']
      .every(key => typeof item[key] === 'string'))
}

export function createConversationAutomation(input: Omit<ConversationAutomationTask, 'id' | 'createdAt'>): ConversationAutomationTask {
  const tasks = listConversationAutomations()
  const existing = tasks.find(task => task.requestKey === input.requestKey && task.sourceSessionId === input.sourceSessionId)
  if (existing) return existing
  const schedule = parseAutomationSchedule(input.schedule)
  const subject = getAvailableAutomationSubject(input.subjectId)
  if (!input.name.trim() || !input.instruction.trim() || !subject || !schedule) throw new Error('请补齐任务名称、执行内容、有效执行对象和明确的触发规则')
  const task: ConversationAutomationTask = { ...input, name: input.name.trim(), instruction: input.instruction.trim(), schedule, subjectId: subject.id, subjectName: subject.name, id: 'automation-' + crypto.randomUUID(), createdAt: new Date().toISOString() }
  writePrototypeChatValue('conversation-automations', [task, ...tasks], { strict: true })
  return task
}

export function updateConversationAutomationInstruction(id: string, instruction: string): ConversationAutomationTask | null {
  const nextInstruction = instruction.trim()
  if (!nextInstruction) return null
  const tasks = listConversationAutomations()
  const index = tasks.findIndex(task => task.id === id)
  if (index < 0) return null
  const updated = { ...tasks[index]!, instruction: nextInstruction }
  tasks.splice(index, 1, updated)
  writePrototypeChatValue('conversation-automations', tasks, { strict: true })
  return updated
}
