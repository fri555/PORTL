import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Connect, Plugin } from 'vite'
import type {
  AdoptionBehaviorRecord,
  AdoptionBehaviorType,
  AdoptionReviewRecord,
} from '../src/types/adoption-review'

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
const apiPath = '/api/video/adoption-reviews'
const capabilities = new Set(['viral-replicate', 'element-replace'])
const behaviorTypes = new Set<AdoptionBehaviorType>(['download', 'copy_url', 'save_material', 'regenerate', 'delete_version', 'play', 'complete_play'])
const reasonCodes = new Set(['reference_mismatch', 'not_replaced', 'wrong_target', 'deformed', 'motion_issue', 'transition_issue', 'prompt_mismatch', 'ai_look', 'low_quality', 'element_reference_mismatch', 'product_detail_changed', 'background_jump', 'background_black', 'motion_logic_error', 'background_gray', 'target_missed', 'face_fusion', 'effect_lost', 'face_similar_dialogue', 'face_similar_no_dialogue', 'hair_not_replaced', 'other'])
type Row = Record<string, unknown>

const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}
const text = (value: unknown, maximum = 500): string => typeof value === 'string' ? value.trim().slice(0, maximum) : ''
const nullableText = (value: unknown, maximum = 500): string | null => {
  const result = text(value, maximum)
  return result || null
}
const integer = (value: unknown, fallback = 0): number => Number.isInteger(value) && Number(value) >= 0 ? Number(value) : fallback

class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
function validTarget(value: Row) {
  if (!capabilities.has(text(value.capability, 40))) throw new ApiError(400, '能力类型无效')
  if (!text(value.taskId, 200)) throw new ApiError(400, '任务 ID 不能为空')
}
function validTime(value: unknown, label: string): string {
  const candidate = text(value, 40)
  if (!candidate || !Number.isFinite(new Date(candidate).getTime())) throw new ApiError(400, `${label}格式无效`)
  return candidate
}
function reviewFromInput(value: unknown): AdoptionReviewRecord {
  const input = object(value)
  validTarget(input)
  if (!['adopt', 'reject'].includes(text(input.rating, 20))) throw new ApiError(400, '评价结果无效')
  const rating = input.rating as AdoptionReviewRecord['rating']
  const rawCodes: unknown[] = rating === 'reject'
    ? (Array.isArray(input.reasonCodes) ? input.reasonCodes : typeof input.reasonCode === 'string' && input.reasonCode ? input.reasonCode.split(',') : [])
    : []
  const codes = [...new Set(rawCodes.map(code => text(code, 50)).filter(Boolean))]
  if (rating === 'reject' && codes.some(code => !reasonCodes.has(code))) throw new ApiError(400, '不采纳原因无效')
  const customReason = rating === 'reject' ? text(input.customReason, 200) : ''
  if (!text(input.reviewerId, 100)) throw new ApiError(400, '评价人不能为空')
  const source = text(input.source, 30)
  if (!['voluntary', 'download_gate'].includes(source)) throw new ApiError(400, '评价来源无效')
  const now = new Date().toISOString()
  return {
    id: text(input.id, 100) || `review-${randomUUID()}`,
    capability: input.capability as AdoptionReviewRecord['capability'],
    taskId: text(input.taskId, 200),
    shotId: nullableText(input.shotId, 200) ?? undefined,
    shotNo: Number.isInteger(input.shotNo) && Number(input.shotNo) > 0 ? Number(input.shotNo) : undefined,
    versionId: nullableText(input.versionId, 200) ?? undefined,
    versionLabel: nullableText(input.versionLabel, 50) ?? undefined,
    rating,
    reasonCodes: rating === 'reject' ? codes : [],
    reasonLabel: rating === 'reject' ? text(input.reasonLabel, 200) : '',
    customReason,
    comment: text(input.comment, 200),
    videoUrl: text(input.videoUrl, 2000),
    source: source as AdoptionReviewRecord['source'],
    reviewerId: text(input.reviewerId, 100),
    reviewerName: text(input.reviewerName, 100),
    department: text(input.department, 100),
    firstSubmittedAt: validTime(input.firstSubmittedAt || now, '首次提交时间'),
    updatedAt: validTime(input.updatedAt || now, '修改时间'),
    editCount: integer(input.editCount),
    configSnapshot: object(input.configSnapshot),
  }
}
function behaviorFromInput(value: unknown): AdoptionBehaviorRecord {
  const input = object(value)
  validTarget(input)
  const actionType = text(input.actionType, 30) as AdoptionBehaviorType
  if (!behaviorTypes.has(actionType)) throw new ApiError(400, '行为类型无效')
  if (!text(input.reviewerId, 100)) throw new ApiError(400, '操作人不能为空')
  const now = new Date().toISOString()
  return {
    id: text(input.id, 100) || `behavior-${randomUUID()}`,
    capability: input.capability as AdoptionBehaviorRecord['capability'],
    taskId: text(input.taskId, 200),
    shotId: nullableText(input.shotId, 200) ?? undefined,
    shotNo: Number.isInteger(input.shotNo) && Number(input.shotNo) > 0 ? Number(input.shotNo) : undefined,
    versionId: nullableText(input.versionId, 200) ?? undefined,
    versionLabel: nullableText(input.versionLabel, 50) ?? undefined,
    actionType,
    entry: text(input.entry, 100),
    count: Math.max(1, integer(input.count, 1)),
    firstAt: validTime(input.firstAt || now, '首次发生时间'),
    lastAt: validTime(input.lastAt || now, '最近发生时间'),
    reviewerId: text(input.reviewerId, 100),
    reviewerName: text(input.reviewerName, 100),
    department: text(input.department, 100),
  }
}

function reviewFromRow(row: Row): AdoptionReviewRecord {
  return {
    id: String(row.id), capability: row.capability as AdoptionReviewRecord['capability'], taskId: String(row.task_id),
    shotId: row.shot_id ? String(row.shot_id) : undefined,
    shotNo: row.shot_no == null ? undefined : Number(row.shot_no),
    versionId: row.version_id ? String(row.version_id) : undefined,
    versionLabel: row.version_label ? String(row.version_label) : undefined,
    rating: row.rating as AdoptionReviewRecord['rating'],
    reasonCodes: String(row.reason_code ?? '').split(',').filter(code => code && code !== 'other'),
    reasonLabel: String(row.reason_label ?? ''), customReason: String(row.custom_reason ?? ''),
    comment: String(row.comment ?? ''), videoUrl: String(row.video_url ?? ''),
    source: row.source as AdoptionReviewRecord['source'], reviewerId: String(row.reviewer_id),
    reviewerName: String(row.reviewer_name ?? ''), department: String(row.department ?? ''),
    firstSubmittedAt: String(row.first_submitted_at), updatedAt: String(row.updated_at),
    editCount: Number(row.edit_count ?? 0), configSnapshot: JSON.parse(String(row.config_snapshot || '{}')),
  }
}
function behaviorFromRow(row: Row): AdoptionBehaviorRecord {
  return {
    id: String(row.id), capability: row.capability as AdoptionBehaviorRecord['capability'], taskId: String(row.task_id),
    shotId: row.shot_id ? String(row.shot_id) : undefined,
    shotNo: row.shot_no == null ? undefined : Number(row.shot_no),
    versionId: row.version_id ? String(row.version_id) : undefined,
    versionLabel: row.version_label ? String(row.version_label) : undefined,
    actionType: row.action_type as AdoptionBehaviorType, entry: String(row.entry ?? ''), count: Number(row.count ?? 0),
    firstAt: String(row.first_at), lastAt: String(row.last_at), reviewerId: String(row.reviewer_id),
    reviewerName: String(row.reviewer_name ?? ''), department: String(row.department ?? ''),
  }
}

export interface AdoptionReviewStore {
  list: () => { reviews: AdoptionReviewRecord[]; behaviors: AdoptionBehaviorRecord[] }
  saveReview: (value: unknown) => AdoptionReviewRecord
  saveBehavior: (value: unknown) => AdoptionBehaviorRecord
  clear: () => void
  close: () => void
}

export function createAdoptionReviewStore(storageDir: string): AdoptionReviewStore {
  mkdirSync(storageDir, { recursive: true })
  const db = new DatabaseSync(join(storageDir, 'reviews.db'))
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS adoption_review (
      id TEXT PRIMARY KEY,
      capability TEXT NOT NULL CHECK (capability IN ('viral-replicate', 'element-replace')),
      task_id TEXT NOT NULL,
      shot_id TEXT NOT NULL DEFAULT '',
      shot_no INTEGER,
      version_id TEXT NOT NULL DEFAULT '',
      version_label TEXT,
      rating TEXT NOT NULL CHECK (rating IN ('adopt', 'reject')),
      reason_code TEXT NOT NULL DEFAULT '',
      reason_label TEXT NOT NULL DEFAULT '',
      custom_reason TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL DEFAULT '',
      video_url TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL CHECK (source IN ('voluntary', 'download_gate')),
      reviewer_id TEXT NOT NULL,
      reviewer_name TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      first_submitted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      edit_count INTEGER NOT NULL DEFAULT 0,
      config_snapshot TEXT NOT NULL DEFAULT '{}',
      UNIQUE (capability, task_id, shot_id, version_id, reviewer_id)
    );
    CREATE TABLE IF NOT EXISTS adoption_behavior (
      id TEXT PRIMARY KEY,
      capability TEXT NOT NULL CHECK (capability IN ('viral-replicate', 'element-replace')),
      task_id TEXT NOT NULL,
      shot_id TEXT NOT NULL DEFAULT '',
      shot_no INTEGER,
      version_id TEXT NOT NULL DEFAULT '',
      version_label TEXT,
      action_type TEXT NOT NULL CHECK (action_type IN ('download', 'copy_url', 'save_material', 'regenerate', 'delete_version', 'play', 'complete_play')),
      entry TEXT NOT NULL DEFAULT '',
      count INTEGER NOT NULL DEFAULT 1,
      first_at TEXT NOT NULL,
      last_at TEXT NOT NULL,
      reviewer_id TEXT NOT NULL,
      reviewer_name TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT '',
      UNIQUE (capability, task_id, shot_id, version_id, reviewer_id, action_type)
    );
    CREATE INDEX IF NOT EXISTS idx_adoption_review_updated ON adoption_review (updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_adoption_behavior_last ON adoption_behavior (last_at DESC);
  `)
  const reviewStatement = db.prepare(`
    INSERT INTO adoption_review (
      id, capability, task_id, shot_id, shot_no, version_id, version_label, rating, reason_code, reason_label,
      custom_reason, comment, video_url, source, reviewer_id, reviewer_name, department,
      first_submitted_at, updated_at, edit_count, config_snapshot
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (capability, task_id, shot_id, version_id, reviewer_id) DO UPDATE SET
      version_label = excluded.version_label, rating = excluded.rating, reason_code = excluded.reason_code,
      reason_label = excluded.reason_label, custom_reason = excluded.custom_reason, comment = excluded.comment,
      video_url = excluded.video_url, reviewer_name = excluded.reviewer_name, department = excluded.department,
      updated_at = excluded.updated_at, edit_count = excluded.edit_count, config_snapshot = excluded.config_snapshot
  `)
  const behaviorStatement = db.prepare(`
    INSERT INTO adoption_behavior (
      id, capability, task_id, shot_id, shot_no, version_id, version_label, action_type, entry, count,
      first_at, last_at, reviewer_id, reviewer_name, department
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (capability, task_id, shot_id, version_id, reviewer_id, action_type) DO UPDATE SET
      version_label = excluded.version_label, entry = excluded.entry, count = excluded.count,
      last_at = excluded.last_at, reviewer_name = excluded.reviewer_name, department = excluded.department
  `)
  const findReview = db.prepare(`SELECT * FROM adoption_review WHERE capability = ? AND task_id = ? AND shot_id = ? AND version_id = ? AND reviewer_id = ?`)
  const findBehavior = db.prepare(`SELECT * FROM adoption_behavior WHERE capability = ? AND task_id = ? AND shot_id = ? AND version_id = ? AND reviewer_id = ? AND action_type = ?`)
  let closed = false
  return {
    list() {
      const reviews = db.prepare(`SELECT * FROM adoption_review ORDER BY updated_at DESC`).all() as Row[]
      const behaviors = db.prepare(`SELECT * FROM adoption_behavior ORDER BY last_at DESC`).all() as Row[]
      return { reviews: reviews.map(reviewFromRow), behaviors: behaviors.map(behaviorFromRow) }
    },
    saveReview(value) {
      const item = reviewFromInput(value)
      reviewStatement.run(
        item.id, item.capability, item.taskId, item.shotId ?? '', item.shotNo ?? null, item.versionId ?? '', item.versionLabel ?? null,
        item.rating, item.reasonCodes.join(','), item.reasonLabel, item.customReason, item.comment, item.videoUrl, item.source,
        item.reviewerId, item.reviewerName, item.department, item.firstSubmittedAt, item.updatedAt, item.editCount,
        JSON.stringify(item.configSnapshot),
      )
      return reviewFromRow(findReview.get(item.capability, item.taskId, item.shotId ?? '', item.versionId ?? '', item.reviewerId) as Row)
    },
    saveBehavior(value) {
      const item = behaviorFromInput(value)
      behaviorStatement.run(
        item.id, item.capability, item.taskId, item.shotId ?? '', item.shotNo ?? null, item.versionId ?? '', item.versionLabel ?? null,
        item.actionType, item.entry, item.count, item.firstAt, item.lastAt, item.reviewerId, item.reviewerName, item.department,
      )
      return behaviorFromRow(findBehavior.get(item.capability, item.taskId, item.shotId ?? '', item.versionId ?? '', item.reviewerId, item.actionType) as Row)
    },
    clear() {
      db.exec('DELETE FROM adoption_behavior; DELETE FROM adoption_review;')
    },
    close() {
      if (closed) return
      db.close()
      closed = true
    },
  }
}

async function readJson(request: Connect.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > 1024 * 1024) throw new ApiError(413, '请求内容过大')
    chunks.push(Buffer.from(chunk))
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    throw new ApiError(400, '请求内容不是有效 JSON')
  }
}
function send(response: Connect.ServerResponse, status: number, value: unknown) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(value))
}
async function handle(request: Connect.IncomingMessage, response: Connect.ServerResponse, store: AdoptionReviewStore) {
  const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
  const route = pathname.endsWith(apiPath) ? '' : pathname.endsWith(`${apiPath}/behaviors`) ? '/behaviors' : null
  if (route === null) return false
  try {
    if (request.method === 'GET' && route === '') return send(response, 200, store.list()), true
    if (request.method === 'DELETE' && route === '') {
      store.clear()
      return send(response, 200, { ok: true }), true
    }
    if (request.method === 'POST') {
      const body = object(await readJson(request))
      if (route === '/behaviors') return send(response, 200, { behavior: store.saveBehavior(body.behavior) }), true
      return send(response, 200, { review: store.saveReview(body.review) }), true
    }
    send(response, 405, { message: '不支持的请求方式' })
    return true
  } catch (error) {
    if (error instanceof ApiError) send(response, error.status, { message: error.message })
    else {
      console.error('[adoption-reviews]', error)
      send(response, 500, { message: '评价数据保存失败，请稍后重试' })
    }
    return true
  }
}

export function adoptionReviewsPlugin(options: { storageDir: string }): Plugin {
  let store: AdoptionReviewStore | undefined
  const getStore = () => store ??= createAdoptionReviewStore(options.storageDir)
  const middleware: Connect.NextHandleFunction = (request, response, next) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    if (!pathname.endsWith(apiPath) && !pathname.endsWith(`${apiPath}/behaviors`)) return next()
    void handle(request, response, getStore())
  }
  return {
    name: 'adoption-reviews',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
    closeBundle() { store?.close(); store = undefined },
  }
}
