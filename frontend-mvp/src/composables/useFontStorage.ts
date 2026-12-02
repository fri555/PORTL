/**
 * 字体库 IndexedDB 持久化层。
 * 存储用户上传的字体文件（ArrayBuffer）及元信息，刷新页面后仍可用。
 * store 名：tianma-font-library-v1
 */
import { openDB, type IDBPDatabase, type DBSchema } from 'idb'
import type { FontAuthType, FontFileVariant, FontVisibilityDuration } from '@/types/content-asset'

// ─── Schema ───

export interface StoredFontMeta {
  id: string
  name: string
  category: string
  categoryTop?: '中文字体' | '英文字体'
  /** 二级分类：仅中文字体有值，英文字体无子分类 */
  categorySub?: string
  fontFile: string
  size: string
  authorizationStatus: string
  commercialUse?: '是' | '否'
  /** 授权时长方式（永久授权 / 限时授权） */
  authType?: FontAuthType
  authorizationPeriod?: { start: string; end: string }
  authorizationDoc?: string
  /** 可见时长（永久可见 / 3天 / 7天 / 15天可见） */
  visibilityDuration?: FontVisibilityDuration
  /** 标签（复用内容中心标签组选取） */
  tags?: string[]
  /** 素材描述（上传表单必填） */
  description?: string
  /** 字体包文件夹名 */
  folder?: string
  /** 包内全部字体文件（variants[0] 为主文件，relativePath 保留原层级） */
  variants?: FontFileVariant[]
  /** 字体包名（整包下载打包为 {fontPackage}.zip） */
  fontPackage?: string
  /** 上传时间戳 */
  uploadedAt: number
}

interface StoredFontRecord {
  meta: StoredFontMeta
  /** 主文件二进制（variants[0] 对应的 ArrayBuffer） */
  buffer: ArrayBuffer
  /** 包内其余文件（relativePath → ArrayBuffer），整包下载时按原层级还原 */
  extraBuffers?: Record<string, ArrayBuffer>
}

interface FontLibraryDB extends DBSchema {
  fonts: {
    key: string
    value: StoredFontRecord
    indexes: { 'by-uploadedAt': number }
  }
}

// ─── DB 单例 ───

const DB_NAME = 'tianma-font-library-v1'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<FontLibraryDB>> | null = null

function getDB(): Promise<IDBPDatabase<FontLibraryDB>> {
  if (!dbPromise) {
    dbPromise = openDB<FontLibraryDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore('fonts', { keyPath: 'meta.id' })
        store.createIndex('by-uploadedAt', 'meta.uploadedAt')
      },
    })
    // 如果 DB 初始化失败，重置 dbPromise 以便下次重试（避免永久卡在 rejected 状态）
    dbPromise.catch(() => { dbPromise = null })
  }
  return dbPromise
}

// ─── Public API ───

/**
 * 添加用户上传的字体包到 IndexedDB。
 * @param meta 字体元信息（variants[0] 即主文件）
 * @param buffer 主字体文件 ArrayBuffer
 * @param extraBuffers 可选，包内其余文件的 relativePath → ArrayBuffer 映射
 */
export async function addFont(
  meta: StoredFontMeta,
  buffer: ArrayBuffer,
  extraBuffers?: Record<string, ArrayBuffer>,
): Promise<void> {
  const db = await getDB()
  await db.put('fonts', { meta, buffer, extraBuffers })
}

/**
 * 列出所有用户上传的字体元信息（按上传时间升序）。
 * 升序与网格固定排序（预置在前、新上传追加到末尾）保持一致，刷新前后顺序不分叉。
 */
export async function listFonts(): Promise<StoredFontMeta[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex('fonts', 'by-uploadedAt')
  return all.map((rec) => rec.meta)
}

/**
 * 获取单条记录的完整数据（含二进制）。
 */
export async function getFontRecord(id: string): Promise<StoredFontRecord | undefined> {
  const db = await getDB()
  return db.get('fonts', id)
}

/**
 * 删除用户上传的字体。
 */
export async function removeFont(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('fonts', id)
}

/**
 * 清空所有用户字体（调试 / 重置用途）。
 */
export async function clearAllFonts(): Promise<void> {
  const db = await getDB()
  await db.clear('fonts')
}
