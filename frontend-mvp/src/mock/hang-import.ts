/**
 * 按货号导入 - Mock 数据与搜索接口
 * 对应功能：素材管理抽屉「从货号导入」弹窗
 *
 * 数据来源分两层：
 * 1. EG4958 / KB2466 是真实货号，素材取自天马图片云存储中心导出的四个压缩包
 *    （白底图/细节图 × 两个货号），图片已落地到
 *    `public/hang-import/<货号>/{white,detail}/`；「已拼接的货号」缩略图由同批
 *    白底图 + 细节图拼成 4 列网格图（`stitched*.jpg`），所以弹窗里检索到的
 *    每一张图都是可真实打开的商品图，而不是占位网络图。
 * 2. JH6206 与「其他任意货号」保留原来的 Unsplash 占位通路，供既有演示与单测使用。
 *
 * 注意：本文件同时被 vite dev/preview 的 mock 后端（server/hang-import.ts）在 Node 侧
 * import，因此这里只能用普通字符串常量拼 URL，不能依赖 import.meta.env。
 */

/**
 * 图片素材任务的生成方式（素材类型=商品提取下的两种方式，与线上「图片素材 > 新建任务」对齐）：
 * - IMAGE_STITCH 图片拼接：多图拼接合成（白底 + 细节按货号拉取后拼接）
 * - AI_EXTRACT   AI提取：使用 AI 智能提取商品主图
 */
export type GenerationMethod = 'IMAGE_STITCH' | 'AI_EXTRACT'

/** 生成方式 → 展示文案（弹窗来源徽章 / 任务记录复用） */
export const GENERATION_METHOD_LABEL: Record<GenerationMethod, string> = {
  IMAGE_STITCH: '图片拼接',
  AI_EXTRACT: 'AI提取',
}

export interface ExistingResult {
  id: string
  hangCode: string
  /** 缩略图 URL */
  thumbnail: string
  /** 拼接完成时间，格式 YYYY-MM-DD HH:mm:ss */
  completedAt: string
  /** 来源任务名称 */
  sourceTask: string
  /** 该已拼接结果来自哪次「商品提取」任务的生成方式 */
  generationMethod: GenerationMethod
}

/** 原始图在货号素材库里的归类：白底 or 细节（弹窗卡片直接展示，替代原文件大小标注） */
export type RawImageKind = '商品白底图' | '细节图'

export interface RawImage {
  id: string
  name: string
  url: string
  /** 文件大小显示，如 "1.2 MB"（弹窗已不展示，保留供其他消费方回溯） */
  size: string
  /** 该原始图属于「商品白底图」还是「细节图」 */
  imageKind: RawImageKind
  /** 素材在云存储中心里的来源目录（悬浮提示用，真实导出清单里的字段） */
  source?: string
}

export interface RawImageGroup {
  /** 分组标签，如 "白底图" | "细节图" */
  label: string
  images: RawImage[]
}

export interface HangSearchResult {
  /** 历史已拼接结果（= 已完成的「商品提取」图片素材任务，可多选勾选） */
  existing: ExistingResult[]
  /** 原始图片（按货号拉取，白底+细节已合并为一组；勾选 ≤ 9 张发起拼接） */
  rawImages: RawImageGroup[]
}

// ─── 真实货号素材库 ─────────────────────────────────────────────────────────

/** public/hang-import 的访问前缀（与 vite base /PORTL/ 对齐） */
const HANG_ASSET_BASE = '/PORTL/hang-import'

interface RealHangImage {
  /** public/hang-import/<货号>/<分组>/ 下的实际文件名（副本批次已归一为 ASCII 的 -copy） */
  file: string
  /** 展示名：云存储中心导出清单里的原始文件名 */
  name: string
  /** 真实字节数，用于生成 size 文案 */
  bytes: number
  /** 云存储中心来源目录 */
  source: string
}

interface RealHangStitch {
  /** public/hang-import/<货号>/ 下的拼接图文件名 */
  file: string
  completedAt: string
  sourceTask: string
  generationMethod: GenerationMethod
}

interface RealHangRecord {
  stitches: RealHangStitch[]
  white: RealHangImage[]
  detail: RealHangImage[]
}

const SRC_EG4958 = '基础素材/天马图片云存储中心/2026/2026-07/15-0/EG4958'
const SRC_KB2466_2025 = '基础素材/天马图片云存储中心/2025/2025-01/12-2/KB2466'
const SRC_KB2466_2026 = '基础素材/天马图片云存储中心/2026/2026-02/14-2/KB2466'

const REAL_HANG_RECORDS: Record<string, RealHangRecord> = {
  EG4958: {
    stitches: [
      {
        file: 'stitched.jpg',
        completedAt: '2026-07-15 11:24:38',
        sourceTask: '商品提取 · 图片拼接（白底6+细节2）',
        generationMethod: 'IMAGE_STITCH',
      },
    ],
    white: [
      { file: 'EG4958(B1).jpg', name: 'EG4958(B1).jpg', bytes: 105944, source: SRC_EG4958 },
      { file: 'EG4958(B2).jpg', name: 'EG4958(B2).jpg', bytes: 101856, source: SRC_EG4958 },
      { file: 'EG4958(B3).jpg', name: 'EG4958(B3).jpg', bytes: 151674, source: SRC_EG4958 },
      { file: 'EG4958(B4).jpg', name: 'EG4958(B4).jpg', bytes: 126995, source: SRC_EG4958 },
      { file: 'EG4958(B5).jpg', name: 'EG4958(B5).jpg', bytes: 158254, source: SRC_EG4958 },
      { file: 'EG4958(B7).jpg', name: 'EG4958(B7).jpg', bytes: 112365, source: SRC_EG4958 },
    ],
    detail: [
      { file: 'EG4958(C1).jpg', name: 'EG4958(C1).jpg', bytes: 189350, source: SRC_EG4958 },
      { file: 'EG4958(C2).jpg', name: 'EG4958(C2).jpg', bytes: 196098, source: SRC_EG4958 },
    ],
  },
  KB2466: {
    // 同一货号在两个批次的目录里各拼接过一次
    stitches: [
      {
        file: 'stitched-2026.jpg',
        completedAt: '2026-02-14 09:47:53',
        sourceTask: '商品提取 · AI提取（2026批次主图）',
        generationMethod: 'AI_EXTRACT',
      },
      {
        file: 'stitched-2025.jpg',
        completedAt: '2025-01-12 16:02:11',
        sourceTask: '商品提取 · 图片拼接（白底2+细节4）',
        generationMethod: 'IMAGE_STITCH',
      },
    ],
    white: [
      { file: 'KB2466(B1).jpg', name: 'KB2466(B1).jpg', bytes: 235929, source: SRC_KB2466_2025 },
      { file: 'KB2466(B2).jpg', name: 'KB2466(B2).jpg', bytes: 218437, source: SRC_KB2466_2025 },
      { file: 'KB2466(B1)-copy.jpg', name: 'KB2466(B1)_副本.jpg', bytes: 299334, source: SRC_KB2466_2026 },
      { file: 'KB2466(B2)-copy.jpg', name: 'KB2466(B2)_副本.jpg', bytes: 214427, source: SRC_KB2466_2026 },
    ],
    detail: [
      { file: 'KB2466(C1).jpg', name: 'KB2466(C1).jpg', bytes: 367798, source: SRC_KB2466_2026 },
      { file: 'KB2466(C2).jpg', name: 'KB2466(C2).jpg', bytes: 351448, source: SRC_KB2466_2025 },
      { file: 'KB2466(C3).jpg', name: 'KB2466(C3).jpg', bytes: 374101, source: SRC_KB2466_2025 },
      { file: 'KB2466(C3)-copy.jpg', name: 'KB2466(C3)_副本.jpg', bytes: 679068, source: SRC_KB2466_2026 },
      { file: 'KB2466(C4).jpg', name: 'KB2466(C4).jpg', bytes: 525150, source: SRC_KB2466_2026 },
      { file: 'KB2466(C5).jpg', name: 'KB2466(C5).jpg', bytes: 478608, source: SRC_KB2466_2025 },
      { file: 'KB2466(C5)-copy.jpg', name: 'KB2466(C5)_副本.jpg', bytes: 447169, source: SRC_KB2466_2026 },
      { file: 'KB2466(C6).jpg', name: 'KB2466(C6).jpg', bytes: 375002, source: SRC_KB2466_2026 },
      { file: 'KB2466(C7).jpg', name: 'KB2466(C7).jpg', bytes: 211876, source: SRC_KB2466_2025 },
    ],
  },
}

/** 真实货号在弹窗里可被检索到的货号清单（引导态直接展示，避免用户猜货号） */
export const REAL_HANG_CODES = Object.keys(REAL_HANG_RECORDS)

/** 字节数 → 弹窗展示文案（≥1MB 用 MB，其余用 KB） */
function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function toRawImages(code: string, prefix: 'w' | 'd', list: RealHangImage[]): RawImage[] {
  return list.map((image, index) => ({
    id: `raw-${code.toLowerCase()}-${prefix}${index + 1}`,
    name: image.name,
    url: `${HANG_ASSET_BASE}/${code}/${prefix === 'w' ? 'white' : 'detail'}/${image.file}`,
    size: formatBytes(image.bytes),
    imageKind: prefix === 'w' ? '商品白底图' : '细节图',
    source: image.source,
  }))
}

function buildRealResult(code: string, record: RealHangRecord): HangSearchResult {
  return {
    existing: record.stitches.map((stitch, index) => ({
      id: `exist-${code.toLowerCase()}-${String(index + 1).padStart(3, '0')}`,
      hangCode: code,
      thumbnail: `${HANG_ASSET_BASE}/${code}/${stitch.file}`,
      completedAt: stitch.completedAt,
      sourceTask: stitch.sourceTask,
      generationMethod: stitch.generationMethod,
    })),
    rawImages: [
      { label: '白底图', images: toRawImages(code, 'w', record.white) },
      { label: '细节图', images: toRawImages(code, 'd', record.detail) },
    ],
  }
}

// ─── Unsplash 图片常量（JH6206 与兜底货号沿用占位通路） ──────────────────────

const IMG_JH6206_EXISTING = 'https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=400&q=80'
const IMG_JH6206_WHITE_1 = 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=400&q=80'
const IMG_JH6206_WHITE_2 = 'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=400&q=80'
const IMG_JH6206_DETAIL_1 = 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=400&q=80'
const IMG_JH6206_DETAIL_2 = 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80'
const IMG_JH6206_DETAIL_3 = 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=400&q=80'

const IMG_GENERIC_WHITE_1 = 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=400&q=80'
const IMG_GENERIC_WHITE_2 = 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=400&q=80'
const IMG_GENERIC_DETAIL_1 = 'https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&w=400&q=80'
const IMG_GENERIC_DETAIL_2 = 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80'
const IMG_GENERIC_DETAIL_3 = 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=80'

// ─── 延迟工具 ─────────────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── 搜索结果构建 ─────────────────────────────────────────────────────────────

function buildJH6206Result(): HangSearchResult {
  return {
    existing: [
      {
        id: 'exist-jh6206-001',
        hangCode: 'JH6206',
        thumbnail: IMG_JH6206_EXISTING,
        completedAt: '2026-11-08 14:32:10',
        sourceTask: '11月冲锋衣主图拼接任务 · 图片拼接',
        generationMethod: 'IMAGE_STITCH',
      },
    ],
    rawImages: [
      {
        label: '白底图',
        images: [
          { id: 'raw-jh6206-w1', name: 'JH6206-白底正面.png', url: IMG_JH6206_WHITE_1, size: '1.8 MB', imageKind: '商品白底图' },
          { id: 'raw-jh6206-w2', name: 'JH6206-白底背面.png', url: IMG_JH6206_WHITE_2, size: '1.6 MB', imageKind: '商品白底图' },
        ],
      },
      {
        label: '细节图',
        images: [
          { id: 'raw-jh6206-d1', name: 'JH6206-面料特写.png', url: IMG_JH6206_DETAIL_1, size: '2.1 MB', imageKind: '细节图' },
          { id: 'raw-jh6206-d2', name: 'JH6206-拉链细节.png', url: IMG_JH6206_DETAIL_2, size: '1.9 MB', imageKind: '细节图' },
          { id: 'raw-jh6206-d3', name: 'JH6206-袖口特写.png', url: IMG_JH6206_DETAIL_3, size: '1.7 MB', imageKind: '细节图' },
        ],
      },
    ],
  }
}

function buildGenericResult(code: string): HangSearchResult {
  const whiteCount = code.charCodeAt(code.length - 1) % 2 === 0 ? 2 : 1
  const detailCount = code.charCodeAt(code.length - 1) % 2 === 0 ? 2 : 3

  const whiteImages: RawImage[] = [
    { id: `raw-${code}-w1`, name: `${code}-白底图1.png`, url: IMG_GENERIC_WHITE_1, size: '1.4 MB', imageKind: '商品白底图' },
  ]
  if (whiteCount === 2) {
    whiteImages.push({ id: `raw-${code}-w2`, name: `${code}-白底图2.png`, url: IMG_GENERIC_WHITE_2, size: '1.5 MB', imageKind: '商品白底图' })
  }

  const detailImages: RawImage[] = [
    { id: `raw-${code}-d1`, name: `${code}-细节图1.png`, url: IMG_GENERIC_DETAIL_1, size: '2.0 MB', imageKind: '细节图' },
    { id: `raw-${code}-d2`, name: `${code}-细节图2.png`, url: IMG_GENERIC_DETAIL_2, size: '1.8 MB', imageKind: '细节图' },
  ]
  if (detailCount === 3) {
    detailImages.push({ id: `raw-${code}-d3`, name: `${code}-细节图3.png`, url: IMG_GENERIC_DETAIL_3, size: '1.6 MB', imageKind: '细节图' })
  }

  return {
    existing: [],
    rawImages: [
      { label: '白底图', images: whiteImages },
      { label: '细节图', images: detailImages },
    ],
  }
}

// ─── 公开 API ─────────────────────────────────────────────────────────────────

/**
 * 模拟按货号搜索已拼接结果与原始图片素材。
 * 网络延迟：600 ms
 *
 * @param hangCode 货号字符串，如 "EG4958"（真实素材）或 "JH6206"（占位素材）
 */
export async function searchHangResults(hangCode: string): Promise<HangSearchResult> {
  await delay(600)
  const normalized = hangCode.trim().toUpperCase()
  if (!normalized) {
    throw new Error('货号不能为空')
  }
  const real = REAL_HANG_RECORDS[normalized]
  if (real) {
    return buildRealResult(normalized, real)
  }
  if (normalized === 'JH6206') {
    return buildJH6206Result()
  }
  return buildGenericResult(normalized)
}
