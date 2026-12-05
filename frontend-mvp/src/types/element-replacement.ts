export type ReplacementType = 'person' | 'product' | 'background'
export interface ReplacementMedia {
  id: string
  name: string
  kind: 'video' | 'image'
  source: 'upload' | 'url' | 'material' | 'demo'
  url: string
  remoteUrl?: string
  poster?: string
  duration?: number
}
export interface ReplacementGroup {
  id: string
  /** Source element description parsed from the editable prompt template. */
  description: string
  /** Target element description for product/background templates. */
  targetDescription?: string
  /** Whole editable prompt template shown in the config page. */
  prompt: string
  /** Per-group supplementary requirement appended after the template. */
  supplement: string
  references: ReplacementMedia[]
  /** Legacy single-image mirror kept for historical task compatibility. */
  reference: ReplacementMedia | null
}
export interface ReplacementSettings {
  model: 'seedance-2.0' | 'seedance-2.0-fast' | 'seedance-2.0-mini' | 'seedance-2.5'
  resolution: '480p' | '720p'
  ratio: 'adaptive' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16' | '21:9'
  generateAudio: boolean
  duration: number | null
  watermark: boolean
  returnLastFrame: boolean
  priority: number
  executionExpiresAfter: number
  motionWithDepth?: boolean
  singleShotFrameLimit?: number | null
}
export interface ElementReplacementInput {
  replacementType: ReplacementType
  sourceVideo: ReplacementMedia | null
  groups: ReplacementGroup[]
  preservePrompt: string
  audioUrls: string[]
  settings: ReplacementSettings
  prototypeDemo: boolean
  strategy?: 'scene_all_surface' | 'scene_all_spatial' | 'scene_all_motion' | 'other'
  scope?: 'scene' | 'persons'
  personSelection?: 'all' | 'reference'
  structure?: 'surface' | 'spatial' | 'motion'
  singleShotOptimization?: boolean
  resultVideo?: ReplacementMedia | null
  resultUsesOriginal?: boolean
}
