/**
 * 按货号导入弹窗 - Composition API 状态管理
 *
 * 业务模型：导入产物本质都是「图片素材」（素材类型=商品提取）：
 * - 已拼接的货号 = 已完成的图片素材任务（生成方式=图片拼接/AI提取），可多选勾选；
 * - 原始图片 = 按货号拉取的原始商品图（白底/细节），可多选勾选。
 * 两组互不排斥，允许同时勾选；footer 两颗常驻按钮：
 * - 直接导入（submitDirectImport）：把所有已勾选条目原样入库（已拼接 + 原始图均不拼接）；
 * - 拼接导入（submitStitch）：只对已勾选原始图新建一个「商品提取 · 图片拼接」任务。
 *
 * 负责：
 * - 弹窗开关 / 货号输入 / 搜索状态
 * - 已拼接结果与原始图片各自多选（选择阶段不做置灰）
 * - submitDirectImport / submitStitch：统一在提交时校验素材管理 9 上限（人物+场景+物品合计），
 *   超限提示并阻止提交；拼接任务名 stitchTaskName 默认含货号+时间戳、可编辑
 * - 导入完成回调后由父级组件（MaterialDrawer）管理拼接占位行，本期不写入 localStorage（CON-01 变更）
 */

import { computed, ref } from 'vue'
import { searchHangResults, type ExistingResult, type RawImageGroup } from '@/mock/hang-import'

// ─── 类型导出 ─────────────────────────────────────────────────────────────────

export interface ImportCompletePayload {
  /**
   * direct = 直接导入：把已勾选的全部条目原样入库（已拼接结果 + 原始图均不拼接）；
   * stitch = 新建商品提取·图片拼接任务（异步，产物落素材管理）；
   * existing / raw-direct 为历史直发类型（抽屉仍按“逐张入库”处理，保留向后兼容）。
   */
  type: 'direct' | 'stitch' | 'existing' | 'raw-direct'
  images: Array<{ id: string; name: string; url: string }>
  /** stitch 模式下返回的任务 ID，便于后续追踪 */
  taskId?: string
  /** stitch 模式的拼接任务名称（拼接完成后入库图片名称直接沿用此名） */
  taskName?: string
}

// ─── 拼接任务默认命名（与线上「图片素材 > 商品提取」命名风格对齐：含货号 + 时间戳）─────

/** Date → yyyyMMddHHmmss */
function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  )
}

/** 统一默认任务名：商品提取-图片拼接-{货号}-{yyyyMMddHHmmss} */
export function buildDefaultStitchName(code: string, date = new Date()): string {
  const normalized = code.trim().toUpperCase()
  return `商品提取-图片拼接-${normalized}-${formatTimestamp(date)}`
}

// CON-01 变更：拼接占位行完全由 MaterialDrawer 响应式 items 数组管理，不再向 localStorage 写入任务记录。
// 写入的远程 URL 与 useMaterialTasks.safeImage（仅认 data-url）不兼容，脏数据会被静默清除。
// 本期不要求刷新/离页恢复与跨会话持久化。
const MAX_IMAGES = 9

// ─── Composable ───────────────────────────────────────────────────────────────

export interface UseHangImportOptions {
  /** 当前已有人物+场景+物品合计张数，用于计算剩余可选槽位 */
  currentCount: () => number
  /** 导入完成回调（existing 或 stitch 均触发） */
  onComplete: (result: ImportCompletePayload) => void
}

export function useHangImport(options: UseHangImportOptions) {
  // ── 响应式状态 ──────────────────────────────────────────────────────────────

  const dialogOpen = ref(false)
  const hangCode = ref('')
  const searching = ref(false)
  const searchError = ref('')

  const existingResults = ref<ExistingResult[]>([])
  const rawImageGroups = ref<RawImageGroup[]>([])

  /** 已拼接结果多选（= 勾选多个已完成的「商品提取」任务，空数组 = 未选） */
  const selectedExisting = ref<string[]>([])
  /** 原始图片多选 ID 列表 */
  const selectedRawImages = ref<string[]>([])
  /** 拼接导入新建任务的名称（默认含货号+时间戳，可在弹窗内编辑；拼接完成后入库图片名沿用此值） */
  const stitchTaskName = ref('')

  const submitting = ref(false)

  // ── 响应式状态 ───────────────────────────────────────────────────────────────

  /** 弹窗打开时总可用素材槽位（未选任何图时的上限）：= MAX_IMAGES - currentCount()，为 0 表示已满 */
  const maxSelectableRawImages = computed(() => {
    return Math.max(0, MAX_IMAGES - options.currentCount())
  })

  /** 当前勾选的已拼接任务完整记录（按勾选顺序，供提交载荷使用） */
  const selectedExistingItems = computed(() =>
    selectedExisting.value
      .map((id) => existingResults.value.find((item) => item.id === id))
      .filter((item): item is ExistingResult => item != null),
  )

  // ── 私有辅助 ────────────────────────────────────────────────────────────────

  function resetState() {
    hangCode.value = ''
    searching.value = false
    searchError.value = ''
    existingResults.value = []
    rawImageGroups.value = []
    selectedExisting.value = []
    selectedRawImages.value = []
    stitchTaskName.value = ''
    submitting.value = false
  }

  /** 从所有分组中按 id 查找对应的 RawImage */
  function findRawImageById(id: string) {
    for (const group of rawImageGroups.value) {
      const img = group.images.find((i) => i.id === id)
      if (img) return img
    }
    return null
  }

  // ── 公开方法 ────────────────────────────────────────────────────────────────

  /** 打开弹窗 */
  function open() {
    resetState()
    dialogOpen.value = true
  }

  /** 关闭弹窗并清空所有选择 */
  function close() {
    resetState()
    dialogOpen.value = false
  }

  /** 搜索货号对应的素材结果 */
  async function search() {
    const code = hangCode.value.trim()
    if (!code) {
      searchError.value = '请输入货号后再搜索'
      return
    }
    searching.value = true
    searchError.value = ''
    existingResults.value = []
    rawImageGroups.value = []
    selectedExisting.value = []
    selectedRawImages.value = []

    try {
      const result = await searchHangResults(code)
      existingResults.value = result.existing
      rawImageGroups.value = result.rawImages
      // 拼接任务默认名按检索到的货号 + 当前时间生成，用户可在弹窗内改写
      stitchTaskName.value = buildDefaultStitchName(code)
    } catch (e: unknown) {
      searchError.value = e instanceof Error ? e.message : '搜索失败，请稍后重试'
    } finally {
      searching.value = false
    }
  }

  /**
   * 勾选/取消一条已拼接结果（多选）。
   * 与原始图片互不影响：两组允许同时勾选，不再清空对方。
   * 选择阶段不做 9 上限置灰（仅当素材管理已满时由组件把输入置为 disabled），
   * 超限一律在「直接导入」提交时校验并阻止。
   */
  function toggleExisting(id: string) {
    const idx = selectedExisting.value.indexOf(id)
    if (idx !== -1) {
      selectedExisting.value = selectedExisting.value.filter((i) => i !== id)
      return
    }
    searchError.value = ''
    selectedExisting.value = [...selectedExisting.value, id]
  }

  /**
   * 切换原始图片的选中状态（多选）。
   * 与已拼接结果互不影响：两组允许同时勾选，不再清空对方。
   * 选择阶段不做任何置灰（一个拼接任务最多 9 张原图的约束、以及素材管理 9 上限，
   * 均下放到「拼接导入」提交时校验）。
   */
  function toggleRawImage(id: string) {
    const idx = selectedRawImages.value.indexOf(id)
    if (idx !== -1) {
      selectedRawImages.value = selectedRawImages.value.filter((i) => i !== id)
      return
    }
    searchError.value = ''
    selectedRawImages.value = [...selectedRawImages.value, id]
  }

  /**
   * 拼接导入：仅针对已勾选的原始图（白底/细节）新建一个「商品提取 · 图片拼接」图片素材任务。
   * 任务名取弹窗内可编辑的 stitchTaskName（默认含货号+时间戳），拼接完成后入库图片名沿用此名。
   * 提交时校验：① 一个拼接任务最多承载 9 张原图；② 素材管理 9 上限（拼接产物落地后新增 1 个物品素材）。
   * CON-01 变更：拼接占位行完全交由 MaterialDrawer 的响应式 items 数组管理，composable 不再写 localStorage。
   * @returns 是否提交成功（被校验阻止时为 false）
   */
  async function submitStitch() {
    const images = selectedRawImages.value
      .map((id) => findRawImageById(id))
      .filter((img): img is NonNullable<typeof img> => img !== null)
    if (!images.length) return false

    // 约束①：一个拼接任务最多 9 张原图（与 mock server MAX_STITCH_IMAGES 对齐）
    if (images.length > MAX_IMAGES) {
      searchError.value = `一个拼接任务最多 ${MAX_IMAGES} 张原图，请减少已勾选的原始图片`
      return false
    }

    // 约束②：素材管理 9 上限——拼接任务产物落地后占用 1 个素材槽位
    if (options.currentCount() + 1 > MAX_IMAGES) {
      searchError.value = `素材管理最多 ${MAX_IMAGES} 个素材，当前已有 ${options.currentCount()} 个，无法再新建拼接任务，请先移除部分素材`
      return false
    }

    submitting.value = true
    searchError.value = ''

    try {
      const taskId = `stitch-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const code = hangCode.value.trim().toUpperCase()
      const taskName = stitchTaskName.value.trim() || buildDefaultStitchName(code)

      options.onComplete({
        type: 'stitch',
        images: images.map((img) => ({ id: img.id, name: img.name, url: img.url })),
        taskId,
        taskName,
      })
      close()
      return true
    } finally {
      submitting.value = false
    }
  }

  /**
   * 直接导入（不拼接）：把所有已勾选条目原样入库为物品素材——
   * 已拼接结果按原样入库（名称携带货号可回溯），原始图（白底/细节）也原样直接入库，不建任务、不拼接。
   * 提交时校验素材管理 9 上限（已拼接每个占 1 槽、每张原始图占 1 槽），超限提示并阻止提交。
   * @returns 是否提交成功（超限被阻止时为 false）
   */
  async function submitDirectImport() {
    const existingItems = selectedExistingItems.value
    const rawImages = selectedRawImages.value
      .map((id) => findRawImageById(id))
      .filter((img): img is NonNullable<typeof img> => img !== null)

    const incoming = existingItems.length + rawImages.length
    if (!incoming) return false

    // 9 上限校验：已拼接结果 + 原始图逐张都会新增 1 个物品素材
    if (options.currentCount() + incoming > MAX_IMAGES) {
      searchError.value = `素材管理最多 ${MAX_IMAGES} 个素材，当前已有 ${options.currentCount()} 个，无法再导入 ${incoming} 个素材，请减少勾选或移除部分素材`
      return false
    }

    const code = hangCode.value.trim().toUpperCase()
    submitting.value = true
    try {
      const images = [
        ...existingItems.map((item) => ({
          id: item.id,
          name: `${item.hangCode}-已拼接`,
          url: item.thumbnail,
        })),
        ...rawImages.map((img) => ({
          id: img.id,
          name: `${code}-原始图直导`,
          url: img.url,
        })),
      ]
      options.onComplete({ type: 'direct', images })
      close()
      return true
    } finally {
      submitting.value = false
    }
  }

  return {
    // 状态
    dialogOpen,
    hangCode,
    searching,
    searchError,
    existingResults,
    rawImageGroups,
    selectedExisting,
    selectedRawImages,
    stitchTaskName,
    submitting,
    // 计算属性
    maxSelectableRawImages,
    selectedExistingItems,
    // 方法
    open,
    close,
    search,
    toggleExisting,
    toggleRawImage,
    submitStitch,
    submitDirectImport,
  }
}
