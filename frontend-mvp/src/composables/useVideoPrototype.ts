import { getCurrentScope, onScopeDispose, ref } from 'vue'
import type { VideoOperator, VideoTask } from '@/types/video-generation'

const STORAGE_KEY = 'tianma-video-prototype-v1'
const operators: VideoOperator[] = ['storyboard', 'prompt-reverse', 'image-generate', 'prompt-generate', 'video-generate', 'video-super-resolution', 'video-transfer', 'speech-synthesis', 'element-replace', 'audio-video-merge']
function isTask(value: unknown): value is VideoTask {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<VideoTask>
  return typeof item.id === 'string' && !!item.id && typeof item.name === 'string'
    && operators.includes(item.operator as VideoOperator)
    && ['draft', 'queued', 'processing', 'completed', 'failed', 'timeout'].includes(item.status ?? '')
    && typeof item.createdAt === 'string' && !!item.input && typeof item.input === 'object' && !Array.isArray(item.input)
}
export function listVideoTasks(): VideoTask[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter(isTask) : []
  } catch { return [] }
}
export function saveVideoTask(task: VideoTask): void {
  if (!isTask(task)) throw new Error('任务数据不完整')
  const tasks = listVideoTasks().filter(item => item.id !== task.id)
  localStorage.setItem(STORAGE_KEY, JSON.stringify([task, ...tasks]))
  window.dispatchEvent(new Event('tianma:video-tasks-changed'))
}
export function removeVideoTask(id: string): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(listVideoTasks().filter(item => item.id !== id)))
  window.dispatchEvent(new Event('tianma:video-tasks-changed'))
}

const DEMO_SEED_KEY = 'tianma-video-demo-seed-v3'
const LEGACY_DEMO_SEED_KEY = 'tianma-video-demo-seed-v1'
const LEGACY_DEMO_TASK_IDS = new Set([
  'demo-element-2', 'demo-element-1', 'demo-speech-1', 'demo-merge-1',
  'demo-storyboard-1', 'demo-video-1', 'demo-prompt-generate-1',
  'demo-transfer-1', 'demo-super-1', 'demo-reverse-1',
])
const demoBase = import.meta.env.BASE_URL
const demoVideo = { id: 'demo-video', name: '演示源视频', kind: 'video' as const, source: 'material' as const, url: `${demoBase}assets/video-generation/element-replace/demo-source.mp4`, poster: `${demoBase}assets/video-generation/element-replace/source-poster.png` }
const demoPersonA = { id: 'demo-person-a', name: '模特 A', kind: 'image' as const, source: 'material' as const, url: `${demoBase}assets/video-generation/element-replace/person-a.png` }
const demoPersonB = { id: 'demo-person-b', name: '模特 B', kind: 'image' as const, source: 'material' as const, url: `${demoBase}assets/video-generation/element-replace/person-b.png` }
function demoTime(minutesAgo: number) { return new Date(Date.now() - minutesAgo * 60_000).toISOString() }
function buildDemoVideoTasks(): VideoTask[] {
  const created = (minutesAgo: number) => demoTime(minutesAgo)
  return [
    { id: 'demo-element-2', operator: 'element-replace', name: '秋冬外套模特替换', status: 'completed', createdAt: created(15), startedAt: created(14), completedAt: created(12), versionGroup: 'demo-element', version: 2, input: {
      prototypeDemo: true, replacementType: 'person', sourceVideo: demoVideo, resultVideo: demoVideo, resultUsesOriginal: true,
      groups: [{ id: 'demo-group-b', description: '画面中的模特替换为白色羽绒服', references: [demoPersonB], reference: demoPersonB }],
      preservePrompt: '保持原视频的动作、镜头和背景', audioUrls: [], settings: { model: 'seedance-2.5', resolution: '720p', ratio: 'adaptive', generateAudio: true, duration: null, watermark: false, returnLastFrame: true, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-1', operator: 'element-replace', name: '秋冬外套模特替换', status: 'completed', createdAt: created(48), startedAt: created(47), completedAt: created(45), versionGroup: 'demo-element', version: 1, input: {
      prototypeDemo: true, replacementType: 'person', sourceVideo: demoVideo, resultVideo: demoVideo, resultUsesOriginal: true,
      groups: [{ id: 'demo-group-a', description: '画面中的模特替换为黑色羽绒服', references: [demoPersonA], reference: demoPersonA }],
      preservePrompt: '保持原视频的动作、镜头和背景', audioUrls: [], settings: { model: 'seedance-2.0', resolution: '720p', ratio: 'adaptive', generateAudio: true, duration: null, watermark: false, returnLastFrame: true, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-3', operator: 'element-replace', name: '香水瓶商品替换', status: 'completed', createdAt: created(82), startedAt: created(81), completedAt: created(77), input: {
      prototypeDemo: true, replacementType: 'product', sourceVideo: demoVideo, resultVideo: demoVideo, resultUsesOriginal: true,
      groups: [{ id: 'demo-group-product', description: '将桌面上的香水瓶替换为新品', references: [demoPersonA], reference: demoPersonA }],
      preservePrompt: '保持镜头运动与产品光影', audioUrls: [], settings: { model: 'seedance-2.0', resolution: '720p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: false, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-4', operator: 'element-replace', name: '耳饰模特替换', status: 'queued', createdAt: created(96), input: {
      prototypeDemo: true, replacementType: 'product', sourceVideo: demoVideo,
      groups: [{ id: 'demo-group-earring', description: '替换模特佩戴的耳饰', references: [demoPersonB], reference: demoPersonB }],
      preservePrompt: '保持人物动作与面部特征', audioUrls: [], settings: { model: 'seedance-2.5', resolution: '1080p', ratio: 'adaptive', generateAudio: true, duration: null, watermark: false, returnLastFrame: true, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-5', operator: 'element-replace', name: '口红产品场景替换', status: 'processing', createdAt: created(110), startedAt: created(109), input: {
      prototypeDemo: true, replacementType: 'background', sourceVideo: demoVideo,
      groups: [{ id: 'demo-group-lipstick', description: '将口红背景替换为粉色影棚', references: [demoPersonA], reference: demoPersonA }],
      preservePrompt: '保持产品外观与镜头节奏', audioUrls: [], settings: { model: 'seedance-2.5', resolution: '1080p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: false, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-6', operator: 'element-replace', name: '运动鞋商品替换', status: 'failed', createdAt: created(128), startedAt: created(127), input: {
      prototypeDemo: true, replacementType: 'product', sourceVideo: demoVideo, failureReason: '商品边缘识别不完整，请补充更清晰的正面商品图后重试。',
      groups: [{ id: 'demo-group-shoe', description: '替换画面中的运动鞋', references: [demoPersonB], reference: demoPersonB }],
      preservePrompt: '保持鞋款配色与材质细节', audioUrls: [], settings: { model: 'seedance-2.0', resolution: '720p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: false, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-7', operator: 'element-replace', name: '护肤礼盒场景替换', status: 'timeout', createdAt: created(146), startedAt: created(145), input: {
      prototypeDemo: true, replacementType: 'background', sourceVideo: demoVideo, failureReason: '生成服务响应超时，任务配置已保留，可直接重试。',
      groups: [{ id: 'demo-group-gift', description: '将礼盒背景替换为新年节庆场景', references: [demoPersonA], reference: demoPersonA }],
      preservePrompt: '保持礼盒外观与灯光氛围', audioUrls: [], settings: { model: 'seedance-2.5', resolution: '1080p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: false, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-element-8', operator: 'element-replace', name: '陶瓷杯背景替换', status: 'completed', createdAt: created(168), startedAt: created(167), completedAt: created(161), input: {
      prototypeDemo: true, replacementType: 'background', sourceVideo: demoVideo, resultVideo: demoVideo, resultUsesOriginal: true,
      groups: [{ id: 'demo-group-cup', description: '将陶瓷杯背景替换为自然日光场景', references: [demoPersonB], reference: demoPersonB }],
      preservePrompt: '保持杯体高光与桌面阴影', audioUrls: [], settings: { model: 'seedance-2.0', resolution: '720p', ratio: 'adaptive', generateAudio: false, duration: null, watermark: false, returnLastFrame: false, priority: 0, executionExpiresAfter: 172800 },
    } },
    { id: 'demo-speech-1', operator: 'speech-synthesis', name: '新品口播配音', status: 'completed', createdAt: created(32), startedAt: created(31), completedAt: created(30), input: {
      prototypeDemo: true, text: '秋冬新款羽绒服已经上线，轻薄保暖，多色可选。', speaker: 'zh_female_warm', format: 'mp3', speechRate: 0, audioUrl: `${demoBase}assets/video-generation/speech-synthesis/demo.mp3`, srtUrl: `${demoBase}assets/video-generation/speech-synthesis/demo.srt`,
    } },
    { id: 'demo-merge-1', operator: 'audio-video-merge', name: '618 主图混剪合成', status: 'completed', createdAt: created(70), startedAt: created(69), completedAt: created(65), input: {
      videos: [{ id: 'demo-clip-a', name: '开场镜头.mp4' }, { id: 'demo-clip-b', name: '细节特写.mp4' }],
      audios: [{ id: 'demo-audio-a', name: '旁白配音.mp3' }], speedControlTarget: 'audio', maxSpeedRatio: 1.25,
    } },
    { id: 'demo-storyboard-1', operator: 'storyboard', name: '秋冬户外系列分镜', status: 'processing', createdAt: created(3), startedAt: created(2), input: { videoUrl: demoVideo.url } },
    { id: 'demo-video-1', operator: 'video-generate', name: '雪地羽绒服走秀', status: 'queued', createdAt: created(6), input: { mode: 'text', prompt: '模特在雪地中展示羽绒服' } },
    { id: 'demo-prompt-generate-1', operator: 'prompt-generate', name: '口播单分镜提示词', status: 'queued', createdAt: created(20), input: { mode: 'generic', requirement: '冬季新品口播' } },
    { id: 'demo-transfer-1', operator: 'video-transfer', name: '抖音爆款转存', status: 'failed', createdAt: created(95), input: { sourceUrl: 'https://www.douyin.com/video/0000000000', failureReason: '源视频已下架或链接失效' } },
    { id: 'demo-super-1', operator: 'video-super-resolution', name: '主图视频高清增强', status: 'timeout', createdAt: created(130), input: { sourceVideo: demoVideo, resolution: '1080p' } },
    { id: 'demo-reverse-1', operator: 'prompt-reverse', name: '竞品广告提示词反推', status: 'failed', createdAt: created(160), input: { videoUrl: demoVideo.url, failureReason: '视频时长超出限制' } },
    { id: 'demo-v2-storyboard-complete', operator: 'storyboard', name: '冲锋衣雪地场景分镜', status: 'completed', createdAt: created(210), startedAt: created(209), completedAt: created(205), input: { prototypeDemo: true, videoUrl: demoVideo.url, minDuration: 4, maxDuration: 14 } },
    { id: 'demo-v2-reverse-complete', operator: 'prompt-reverse', name: '徒步鞋山路广告反推', status: 'completed', createdAt: created(235), startedAt: created(234), completedAt: created(230), input: { prototypeDemo: true, videoUrl: demoVideo.url } },
    { id: 'demo-v2-prompt-complete', operator: 'prompt-generate', name: '羽绒服保暖卖点提示词', status: 'completed', createdAt: created(260), startedAt: created(259), completedAt: created(255), input: {
      prototypeDemo: true, mode: 'generic', requirement: '冬季羽绒服短视频，突出轻盈、保暖与多色可选',
      prompt: '冬季城市街景，模特身穿轻盈羽绒服缓步前行，镜头由全景推进到面料细节。自然侧光，真实质感，突出保暖与便携卖点，画面干净，适合电商短视频。',
    } },
    { id: 'demo-v2-image-complete', operator: 'image-generate', name: '卫衣穿搭主图生成', status: 'completed', createdAt: created(285), startedAt: created(284), completedAt: created(280), input: {
      prototypeDemo: true, mode: 'generic', requirement: '生成卫衣穿搭主图，自然光，城市街头背景',
      prompt: '模特穿着米白色卫衣站在城市街头，自然光，简洁构图，突出面料质感与宽松版型，电商主图风格。',
      resultImages: [`${demoBase}assets/video-generation/element-replace/person-a.png`],
    } },
    { id: 'demo-v2-video-complete', operator: 'video-generate', name: '城市通勤羽绒服短片', status: 'completed', createdAt: created(310), startedAt: created(309), completedAt: created(300), input: {
      prototypeDemo: true, mode: 'text', prompt: '模特在城市街头展示轻盈羽绒服', description: '模特在城市街头展示轻盈羽绒服，镜头平稳推进。',
      model: 'seedance-2.5', resolution: '720p', ratio: '9:16', duration: 5, generateAudio: true,
    } },
    { id: 'demo-v2-transfer-complete', operator: 'video-transfer', name: '品牌短片转存', status: 'completed', createdAt: created(335), startedAt: created(334), completedAt: created(330), input: {
      prototypeDemo: true, sourceName: '品牌秋冬形象片.mp4', sourceUrl: 'https://example.com/brand-film.mp4',
    } },
    { id: 'demo-v2-super-complete', operator: 'video-super-resolution', name: '商品细节视频高清增强', status: 'completed', createdAt: created(360), startedAt: created(359), completedAt: created(350), input: {
      prototypeDemo: true, sourceName: '徒步鞋细节特写.mp4', sourceVideo: demoVideo, targetResolution: '4K',
    } },
  ]
}
/** 写入版本化演示任务；升级只补新增 ID，不复活用户已删除的旧演示任务。 */
export function ensureDemoVideoTasks(): void {
  if (localStorage.getItem(DEMO_SEED_KEY)) return
  try {
    const existing = listVideoTasks()
    const known = new Set(existing.map(task => task.id))
    const upgradedFromV1 = !!localStorage.getItem(LEGACY_DEMO_SEED_KEY)
    const additions = buildDemoVideoTasks().filter(task =>
      !known.has(task.id) && !(upgradedFromV1 && LEGACY_DEMO_TASK_IDS.has(task.id)),
    )
    const merged = [...existing, ...additions]
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
    localStorage.setItem(DEMO_SEED_KEY, '1')
    if (additions.length) window.dispatchEvent(new Event('tianma:video-tasks-changed'))
  } catch { /* 示例数据写入失败时保留正常空列表 */ }
}

/** Local interaction prototype; production requires server-owned execution and timestamps. */
export function advancePrototypeVideoQueue(now = Date.now()) {
  const tasks = listVideoTasks()
  let changed = false
  const completed: string[] = []
  for (const operator of ['element-replace', 'speech-synthesis'] as const) {
    let availableAt = now
    for (let attempt = 0; attempt <= tasks.length; attempt++) {
      const running = tasks.find(task => task.operator === operator && task.status === 'processing' && task.prototypeQueue)
      if (running) {
        const end = Date.parse(running.startedAt ?? '') + running.prototypeQueue!.durationMs
        if (!Number.isFinite(end) || end > now) break
        running.status = 'completed'
        running.completedAt = new Date(end).toISOString()
        if (operator === 'element-replace') running.input = { ...running.input, resultVideo: running.input.sourceVideo, resultUsesOriginal: true }
        running.revision = (running.revision ?? 0) + 1
        availableAt = end
        completed.push(running.id)
        changed = true
      }
      const next = tasks.filter(task => task.operator === operator && task.status === 'queued' && task.prototypeQueue)
        .sort((a, b) => a.prototypeQueue!.order - b.prototypeQueue!.order)[0]
      if (!next) break
      const queuedAt = Date.parse(next.prototypeQueue!.queuedAt)
      next.status = 'processing'
      next.startedAt = new Date(Math.max(availableAt, Number.isFinite(queuedAt) ? queuedAt : now)).toISOString()
      next.revision = (next.revision ?? 0) + 1
      changed = true
    }
  }
  if (changed) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
    window.dispatchEvent(new Event('tianma:video-tasks-changed'))
    completed.forEach(id => window.dispatchEvent(new CustomEvent('tianma:video-task-completed', { detail: id })))
  }
}

let queueUsers = 0
let queueTimer: ReturnType<typeof setInterval> | undefined
export function startPrototypeVideoQueue() {
  queueUsers++
  if (!queueTimer) {
    advancePrototypeVideoQueue()
    queueTimer = setInterval(() => { try { advancePrototypeVideoQueue() } catch { /* Keep saved tasks for recovery. */ } }, 1000)
  }
  return () => {
    queueUsers--
    if (queueUsers <= 0) { if (queueTimer) clearInterval(queueTimer); queueTimer = undefined; queueUsers = 0 }
  }
}

export function enqueuePrototypeVideoTask(task: VideoTask) {
  const now = new Date().toISOString()
  saveVideoTask({ ...task, status: 'queued', startedAt: null, revision: 1,
    prototypeQueue: { order: Math.max(Date.now(), ...listVideoTasks().map(item => (item.prototypeQueue?.order ?? 0) + 1)), queuedAt: now, durationMs: 3000 } })
  advancePrototypeVideoQueue()
}

export function updateQueuedPrototypeVideoTask(id: string, revision: number | undefined, name: string, input: Record<string, any>) {
  advancePrototypeVideoQueue()
  const latest = listVideoTasks().find(task => task.id === id)
  if (!latest || latest.status !== 'queued' || latest.revision !== revision) throw new Error('任务已开始执行或配置已更新，本次修改未保存，请查看最新任务')
  saveVideoTask({ ...latest, name, input, revision: (latest.revision ?? 0) + 1 })
}
export function taskVersionGroup(task: Pick<VideoTask, 'id' | 'versionGroup'>): string { return task.versionGroup || task.id }
export function taskVersionNumber(task: Pick<VideoTask, 'id' | 'version'>): number { return typeof task.version === 'number' && task.version > 0 ? task.version : 1 }
export function videoTaskDisplayName(task: Pick<VideoTask, 'name' | 'version'>): string { return `${task.name} V${typeof task.version === 'number' && task.version > 0 ? task.version : 1}` }
/** 同一任务的全部版本，最新版本在前。 */
export function listTaskVersions(tasks: VideoTask[], task: VideoTask): VideoTask[] {
  const group = taskVersionGroup(task)
  return tasks
    .filter(item => item.operator === task.operator && taskVersionGroup(item) === group)
    .sort((a, b) => taskVersionNumber(b) - taskVersionNumber(a))
}
/** 列表按大任务折叠：每个版本组只显示最新版本，versions 为组内全部版本（最新在前）。 */
export function groupTaskVersions(tasks: VideoTask[]): { task: VideoTask; versions: VideoTask[] }[] {
  const groups = new Map<string, VideoTask[]>()
  for (const task of tasks) {
    const key = `${task.operator}:${taskVersionGroup(task)}`
    groups.set(key, [...(groups.get(key) ?? []), task])
  }
  return [...groups.values()].map(versions => {
    const ordered = listTaskVersions(versions, versions[0]!)
    return { task: ordered[0]!, versions: ordered }
  })
}
export function nextTaskVersion(tasks: VideoTask[], task: VideoTask): number {
  return listTaskVersions(tasks, task).reduce((highest, item) => Math.max(highest, taskVersionNumber(item)), 0) + 1
}
export function useVideoPrototype() {
  const tasks = ref(listVideoTasks())
  const refresh = () => { tasks.value = listVideoTasks() }
  window.addEventListener('tianma:video-tasks-changed', refresh)
  window.addEventListener('storage', refresh)
  if (getCurrentScope()) onScopeDispose(() => {
    window.removeEventListener('tianma:video-tasks-changed', refresh)
    window.removeEventListener('storage', refresh)
  })
  function save(task: VideoTask) { saveVideoTask(task); refresh() }
  function remove(id: string) { removeVideoTask(id); refresh() }
  return { tasks, refresh, save, remove }
}
