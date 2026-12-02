/**
 * 字体库核心 composable —— 真实数据加载、FontFace 渲染、元信息解析与下载。
 *
 * 数据源：
 * 1. public/fonts/manifest.json（预置字体清单，构建时静态生成）
 * 2. IndexedDB（用户上传的字体，useFontStorage 持久化）
 *
 * base 路径：vite.config 中 base = '/PORTL/'，所有静态资源 URL 需带上此前缀。
 */
import { type Ref, ref, shallowRef, toRaw } from 'vue'
import type { FontAsset, FontAuthType, FontFileVariant, FontVisibilityDuration } from '@/types/content-asset'
import { FONT_TOP_CATEGORIES, FONT_SUB_CATEGORIES_MAP, type FontTopCategory } from '@/types/content-asset'
import * as opentype from 'opentype.js'
import JSZip from 'jszip'
import { addFont, listFonts, getFontRecord, removeFont, type StoredFontMeta } from './useFontStorage'

// ─── Manifest 类型（与 public/fonts/manifest.json 结构对应） ───

/** 字体包内的单个文件：原始 File + 包内相对路径（源自 File.webkitRelativePath）。 */
export interface FontPackageFile {
  file: File
  relativePath: string
}

interface ManifestVariant {
  format: 'ttf' | 'otf' | 'woff' | 'woff2'
  weight?: string
  style?: string
  fileName: string
  /** 包内相对路径（预置字体同样按「一个字体包=一个文件夹」表达，缺省回落 {folder}/{fileName}） */
  relativePath?: string
  size?: string
}

interface ManifestEntry {
  id: string
  family: string
  folder: string
  categoryTop: '中文字体' | '英文字体'
  /** 二级分类：仅中文字体有值，英文字体为空串 */
  categorySub: string
  variants: ManifestVariant[]
  totalSize: string
  /** 字体包名（文件夹名），整包下载时打包为 {fontPackage}.zip */
  fontPackage: string
  authType?: FontAuthType
  visibilityDuration?: FontVisibilityDuration
  description?: string
}

interface ManifestJson {
  generatedAt: string
  fonts: ManifestEntry[]
}

// ─── 辅助函数 ───

/** 获取 Vite base 路径（生产构建后为 /PORTL/） */
function getBase(): string {
  // import.meta.env.BASE_URL 由 Vite 自动注入，值为 vite.config 中 base 字段
  return import.meta.env.BASE_URL || '/'
}

/** 拼接字体变体的完整 URL */
function buildVariantUrl(folder: string, fileName: string): string {
  return `${getBase()}fonts/${folder}/${fileName}`
}

/** 将 manifest variant 转为 FontFileVariant（相对路径缺省按 {folder}/{fileName} 补齐） */
function toFontFileVariant(folder: string, v: ManifestVariant): FontFileVariant {
  return {
    format: v.format,
    weight: v.weight,
    style: v.style,
    fileName: v.fileName,
    size: v.size,
    relativePath: v.relativePath ?? `${folder}/${v.fileName}`,
    url: buildVariantUrl(folder, v.fileName),
  }
}

/** 主文件挑选优先级：ttf > otf > woff > woff2，越靠前越利于 opentype 解析与 FontFace 预览。 */
const PRIMARY_ORDER: FontFileVariant['format'][] = ['ttf', 'otf', 'woff', 'woff2']

/** 按主文件优先级排序变体，排序后首项即主文件（名称提取、预览、落库 buffer 都据此定位）。 */
function sortVariantsByPriority(variants: FontFileVariant[]): FontFileVariant[] {
  return [...variants].sort(
    (a, b) => PRIMARY_ORDER.indexOf(a.format) - PRIMARY_ORDER.indexOf(b.format),
  )
}

/** 变体在包内的层级路径（清单、面包屑与整包打包共用同一口径）。 */
export function variantPath(variant: FontFileVariant): string {
  return variant.relativePath ?? variant.fileName
}

/** 将 manifest 条目转为 FontAsset */
function manifestEntryToFontAsset(entry: ManifestEntry): FontAsset {
  const variants = sortVariantsByPriority(entry.variants.map((v) => toFontFileVariant(entry.folder, v)))
  const primaryVariant = variants[0]
  return {
    id: entry.id,
    name: entry.family,
    fontFile: primaryVariant?.fileName ?? `${entry.family}.ttf`,
    // 展示用分类：中文字体取子分类，英文字体无子分类时取大类本身
    category: entry.categorySub || entry.categoryTop,
    categoryTop: entry.categoryTop,
    categorySub: entry.categorySub || undefined,
    folder: entry.folder,
    variants,
    fontPackage: entry.fontPackage,
    size: entry.totalSize,
    authorizationStatus: '永久授权',
    authType: entry.authType ?? '永久授权',
    visibilityDuration: entry.visibilityDuration ?? '永久可见',
    description: entry.description,
    commercialUse: '是',
    authorizationDoc: '已关联',
  }
}

/** 将 IndexedDB StoredFontMeta 转为 FontAsset */
function storedMetaToFontAsset(meta: StoredFontMeta): FontAsset {
  return {
    id: meta.id,
    name: meta.name,
    fontFile: meta.fontFile,
    category: meta.category,
    categoryTop: meta.categoryTop,
    categorySub: meta.categorySub,
    folder: meta.folder,
    variants: meta.variants,
    fontPackage: meta.fontPackage,
    size: meta.size,
    authorizationStatus: meta.authorizationStatus as FontAsset['authorizationStatus'],
    authType: meta.authType,
    commercialUse: meta.commercialUse,
    authorizationPeriod: meta.authorizationPeriod,
    authorizationDoc: meta.authorizationDoc,
    visibilityDuration: meta.visibilityDuration,
    tags: meta.tags,
    description: meta.description,
  }
}

// ─── FontFace 缓存 ───

/** 已加载到 document.fonts 的 family 名集合，避免重复加载 */
const loadedFamilies = new Set<string>()
/** 缓存 FontFace 加载 Promise，并发请求同一字体时只发一次 fetch */
const fontFacePromises = new Map<string, Promise<string>>()

// ─── Composable 导出 ───

export interface UseFontLibraryReturn {
  /** 全量字体列表（manifest + IndexedDB） */
  fonts: Ref<FontAsset[]>
  /** 加载状态 */
  loading: Ref<boolean>
  /** 错误信息 */
  error: Ref<string>
  /** 从 manifest.json 加载预置字体，并与 IndexedDB 用户上传合并 */
  loadManifest: () => Promise<void>
  /** 使用 FontFace API 加载真实字体文件到浏览器；返回可用的 CSS family 名 */
  loadFont: (font: FontAsset, variant?: FontFileVariant) => Promise<string>
  /** 用 opentype.js 解析上传文件的 name 表，返回 { family, weight, style, derived }；derived=true 表示字族名由文件名推导而非真实解析 */
  extractFontMeta: (file: File) => Promise<{ family: string; weight: string; style: string; derived: boolean }>
  /** 真实下载字体：整包按包内原层级打包 zip */
  downloadFont: (font: FontAsset) => Promise<void>
  /**
   * 将上传的字体包保存到 IndexedDB 并更新 fonts 列表。
   * primary 为主字体文件（ttf>otf>woff>woff2 挑首），meta.variants[0] 即该主文件；
   * packageFiles 为包内其余文件（含相对路径），逐个转 ArrayBuffer 后以 relativePath 为键存入 extraBuffers。
   */
  saveUploadedFont: (
    primary: File,
    meta: Omit<StoredFontMeta, 'id' | 'uploadedAt'>,
    packageFiles?: FontPackageFile[],
  ) => Promise<FontAsset>
  /** 从 IndexedDB 删除用户上传的字体 */
  deleteUploadedFont: (id: string) => Promise<void>
  /** 获取字体的所有可用变体 */
  getVariants: (font: FontAsset) => FontFileVariant[]
  /** 一级分类列表 */
  topCategories: FontTopCategory[]
  /** 获取指定一级分类下的子分类列表 */
  subCategories: (top: FontTopCategory) => string[]
}

export function useFontLibrary(): UseFontLibraryReturn {
  const fonts = ref<FontAsset[]>([])
  const loading = ref(false)
  const error = ref('')

  /**
   * 从 manifest.json 加载预置字体列表，并合并 IndexedDB 中用户上传的字体。
   */
  async function loadManifest(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const url = `${getBase()}fonts/manifest.json`
      const resp = await fetch(url)
      if (!resp.ok) throw new Error(`Manifest fetch failed: ${resp.status}`)
      const json: ManifestJson = await resp.json()

      const manifestFonts = json.fonts.map(manifestEntryToFontAsset)

      // 合并 IndexedDB 用户上传
      let userFonts: FontAsset[] = []
      try {
        const storedMetas = await listFonts()
        userFonts = storedMetas.map(storedMetaToFontAsset)
      } catch {
        // IndexedDB 不可用时静默跳过（如 SSR 或隐私模式）
      }

      fonts.value = [...manifestFonts, ...userFonts]
    } catch (e: unknown) {
      error.value = e instanceof Error ? e.message : '字体清单加载失败'
    } finally {
      loading.value = false
    }
  }

  /**
   * 使用 FontFace API 加载真实字体文件。
   * @param font 字体资产
   * @param variant 指定变体，缺省取第一个
   * @returns 可用于 CSS font-family 的名称
   */
  async function loadFont(font: FontAsset, variant?: FontFileVariant): Promise<string> {
    const v = variant ?? font.variants?.[0]
    if (!v) {
      // 无真实文件时回退到 family 名本身（可能系统已安装）
      return font.name
    }

    const cacheKey = `${font.id}__${variantPath(v)}`

    // 已加载过直接返回
    if (loadedFamilies.has(cacheKey)) {
      return font.name
    }

    // 并发去重
    const existing = fontFacePromises.get(cacheKey)
    if (existing) return existing

    const promise = (async () => {
      try {
        let buffer: ArrayBuffer

        // 用户上传的字体从 IndexedDB 读取（主文件在 buffer，其余按 relativePath 取 extraBuffers），预置字体从 HTTP fetch
        if (font.id.startsWith('FONT-UPLOAD-')) {
          const record = await getFontRecord(font.id)
          if (!record) throw new Error(`Font data not found in IndexedDB: ${font.id}`)
          const primary = record.meta.variants?.[0]
          const primaryPath = primary ? variantPath(primary) : record.meta.fontFile
          buffer = variantPath(v) === primaryPath
            ? record.buffer
            : record.extraBuffers?.[variantPath(v)] ?? record.buffer
        } else {
          const resp = await fetch(v.url)
          if (!resp.ok) throw new Error(`Font file fetch failed: ${resp.status} ${v.url}`)
          buffer = await resp.arrayBuffer()
        }

        const face = new FontFace(font.name, buffer)
        await face.load()
        document.fonts.add(face)
        loadedFamilies.add(cacheKey)
        return font.name
      } finally {
        fontFacePromises.delete(cacheKey)
      }
    })()

    fontFacePromises.set(cacheKey, promise)
    return promise
  }

  /**
   * 用 opentype.js 解析上传字体文件的 name 表。
   * woff2 格式 opentype.js 不支持解析，或 ttf/otf/woff 解析失败时降级为文件名推导，
   * 并以 derived=true 标记，供上传弹窗给出"名称由文件名推导，建议核对"的提示。
   */
  async function extractFontMeta(file: File): Promise<{ family: string; weight: string; style: string; derived: boolean }> {
    const ext = file.name.split('.').pop()?.toLowerCase()

    // woff2 不支持解析，降级从文件名推导
    if (ext === 'woff2') {
      return deriveFromFileName(file.name)
    }

    try {
      const buffer = await file.arrayBuffer()
      const font = opentype.parse(buffer)
      const fallback = deriveFromFileName(file.name)
      // opentype.js v2 运行时把 name 表按平台分层（windows / macintosh / unicode），
      // 但 @types/opentype.js 仍声明为扁平结构（fontFamily 在顶层），与运行时不符。
      // 故先转成索引类型，优先取 windows 记录，回落 macintosh，再回落顶层（兼容旧版扁平）。
      type NameTable = Record<string, Record<string, string> | string | undefined>
      const allNames = font.names as unknown as NameTable
      const names = (allNames.windows ?? allNames.macintosh ?? allNames) as NameTable
      // 单条 name 记录通常按语言分（.en），取不到 en 时回落该记录的第一个语言值。
      const pick = (key: string): string | undefined => {
        const rec = names?.[key]
        if (!rec) return undefined
        if (typeof rec === 'string') return rec
        return rec.en ?? Object.values(rec)[0]
      }
      const rawFamily = pick('fontFamily')
      const family = rawFamily ?? fallback.family
      const weight = pick('fontSubfamily') ?? 'Regular'
      const styleHint = `${family} ${weight}`.toLowerCase()
      const style = styleHint.includes('italic') || styleHint.includes('oblique') ? 'Italic' : 'Normal'
      // 解析到真实字族名时 derived=false；确实取不到才用文件名兜底并标记 derived=true。
      return { family, weight, style, derived: !rawFamily }
    } catch {
      // 解析失败时降级
      return deriveFromFileName(file.name)
    }
  }

  /** 从文件名推导元信息（兜底逻辑），derived 恒为 true。 */
  function deriveFromFileName(fileName: string): { family: string; weight: string; style: string; derived: boolean } {
    const base = fileName.replace(/\.(ttf|otf|woff2?|zip)$/i, '')
    // 尝试匹配常见模式：FamilyName-WeightStyle.ext
    const parts = base.split(/[-_]/)
    const family = parts[0] || base
    const weight = 'Regular'
    const style = base.toLowerCase().includes('italic') ? 'Italic' : 'Normal'
    return { family, weight, style, derived: true }
  }

  /**
   * 真实下载字体（整包）。
   * - 预置单文件：直接用 a[download] 指向 URL
   * - 用户上传单文件：从 IndexedDB 取 buffer 下载
   * - 多文件：用 jszip 按包内原层级（relativePath）打包后下载，保证“一个字体包=一个文件夹”的结构不丢
   */
  async function downloadFont(font: FontAsset): Promise<void> {
    const variants = sortVariantsByPriority(font.variants ?? [])

    if (variants.length === 0) {
      throw new Error(`字体 ${font.name} 无可下载文件`)
    }

    const isUpload = font.id.startsWith('FONT-UPLOAD-')

    if (variants.length === 1 && !isUpload) {
      // 预置单文件直接下载
      const v = variants[0]!
      downloadFromUrl(v.url, v.fileName)
      return
    }

    if (variants.length === 1 && isUpload) {
      // 用户上传单文件：从 IndexedDB 取 buffer 下载
      const record = await getFontRecord(font.id)
      if (!record) throw new Error(`Font data not found in IndexedDB: ${font.id}`)
      const blob = new Blob([record.buffer])
      downloadFromBlob(blob, variants[0]!.fileName)
      return
    }

    // 多文件：按包内层级路径打包为 zip
    const zip = new JSZip()
    const record = isUpload ? await getFontRecord(font.id) : undefined
    if (isUpload && !record) throw new Error(`Font data not found in IndexedDB: ${font.id}`)

    for (const v of variants) {
      let data: ArrayBuffer
      if (isUpload) {
        // extraBuffers 以 relativePath 为键收录除主文件外的包内全部文件；取不到即主文件 buffer
        const path = variantPath(v)
        data = record!.extraBuffers?.[path] ?? record!.buffer
      } else {
        const resp = await fetch(v.url)
        if (!resp.ok) throw new Error(`Download failed: ${resp.status} ${v.url}`)
        data = await resp.arrayBuffer()
      }
      zip.file(variantPath(v), data)
    }

    const blob = await zip.generateAsync({ type: 'blob' })
    const packageName = `${font.fontPackage ?? font.name}.zip`
    downloadFromBlob(blob, packageName)
  }

  /** 通过 a[download] 下载 URL 资源 */
  function downloadFromUrl(url: string, fileName: string): void {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  /** 通过 Blob URL 下载 */
  function downloadFromBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  /**
   * 保存用户上传的字体包到 IndexedDB 并更新列表。
   * primary 为包内主字体文件（用于 FontFace 预览），meta.variants[0] 即它；
   * packageFiles 为包内其余字体文件（含相对路径），全部存进 IndexedDB，下载时按原层级打包。
   */
  async function saveUploadedFont(
    primary: File,
    meta: Omit<StoredFontMeta, 'id' | 'uploadedAt'>,
    packageFiles?: FontPackageFile[],
  ): Promise<FontAsset> {
    const id = `FONT-UPLOAD-${Date.now()}`
    // 确保 file 是原始 File 对象（而非 Vue Proxy 包裹），避免 arrayBuffer() 方法失效
    const rawPrimary = toRaw(primary)
    const buffer = await rawPrimary.arrayBuffer()

    // 其余文件逐个读入 ArrayBuffer，以 relativePath（无则文件名）为键，避免同名不同目录相互覆盖
    const extraBuffers: Record<string, ArrayBuffer> = {}
    for (const entry of packageFiles ?? []) {
      const rawFile = toRaw(entry.file)
      extraBuffers[entry.relativePath || rawFile.name] = await rawFile.arrayBuffer()
    }

    // 用 toRaw 剥离所有响应式 Proxy，确保结构化克隆成功
    const plainMeta = JSON.parse(JSON.stringify(toRaw({ ...meta, id, uploadedAt: Date.now() }))) as StoredFontMeta
    await addFont(plainMeta, buffer, Object.keys(extraBuffers).length > 0 ? extraBuffers : undefined)
    const asset = storedMetaToFontAsset(plainMeta)
    // 固定排序不变量：预置 manifest 字体在前、用户上传字体在后，新上传追加到 user 段末尾；
    // 与 loadManifest 刷新加载路径（[...manifest, ...user 按 uploadedAt 升序]）保持一致，避免提交即时与刷新后顺序分叉。
    fonts.value = [...fonts.value, asset]
    return asset
  }

  /**
   * 从 IndexedDB 删除用户上传字体并更新列表。
   */
  async function deleteUploadedFont(id: string): Promise<void> {
    await removeFont(id)
    fonts.value = fonts.value.filter((f) => f.id !== id)
  }

  /** 获取字体资产的所有变体 */
  function getVariants(font: FontAsset): FontFileVariant[] {
    return font.variants ?? []
  }

  return {
    fonts,
    loading,
    error,
    loadManifest,
    loadFont,
    extractFontMeta,
    downloadFont,
    saveUploadedFont,
    deleteUploadedFont,
    getVariants,
    topCategories: [...FONT_TOP_CATEGORIES],
    subCategories: (top: FontTopCategory) => FONT_SUB_CATEGORIES_MAP[top] ?? [],
  }
}
