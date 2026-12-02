export type VideoOperator = 'storyboard' | 'prompt-reverse' | 'image-generate' | 'prompt-generate' | 'video-generate' | 'video-super-resolution' | 'video-transfer' | 'speech-synthesis' | 'element-replace' | 'audio-video-merge'
export type VideoTaskStatus = 'draft' | 'queued' | 'processing' | 'completed' | 'failed' | 'timeout'
export interface VideoCapability {
  operator: VideoOperator
  title: string
  description: string
  namePrefix: string
  processingLabel: string
}
export interface VideoTask {
  id: string
  operator: VideoOperator
  name: string
  status: VideoTaskStatus
  createdAt: string
  startedAt?: string | null
  completedAt?: string
  revision?: number
  prototypeQueue?: { order: number; queuedAt: string; durationMs: number }
  input: Record<string, any>
  remoteJob?: import('./element-replacement-job').ElementReplacementJob
  /** 编辑重试产生的版本与原任务同组；缺省时视为 versionGroup = id、version = 1。 */
  versionGroup?: string
  version?: number
}
