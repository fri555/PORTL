/**
 * 按货号导入 & 字体库 Mock API 通路
 *
 * ─── 定位说明 ─────────────────────────────────────────────────────────────────
 * 原型阶段前端直接 import `searchHangResults` / `initialFontAssets`，
 * 本插件不改变现有页面逻辑；它仅按官方接口契约预先提供 mock 后端，
 * 让后续接入真实服务时把 `useHangImport.search()` 与
 * `AssetLibrary` 字体 tab 的数据源换成 fetch 即可无缝切换。
 *
 * ─── 拦截路由 ─────────────────────────────────────────────────────────────────
 *   GET  /api/video/hang-import/search?code=JH6206
 *     → { existing: ExistingResult[], rawImages: RawImageGroup[] }
 *
 *   POST /api/video/hang-import/stitch
 *     body  { hangCode, imageIds: string[], sourceOperator? }
 *     → { taskId, status: 'queued', hangCode, imageCount }
 *
 *   GET  /api/video/font-library/list?category=黑体&keyword=思源
 *     → { items: FontAsset[], total: number }
 *
 * Content-Type 一律 application/json; charset=utf-8；Cache-Control: no-store。
 * Vite dev server 的 base 是 `/PORTL/`，为兼顾两种访问方式（浏览器 fetch 与
 * 外部 curl 携带 base 前缀），中间件在匹配前会剥离可选的 `/PORTL` 前缀。
 */
import type { Connect, Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { searchHangResults, type HangSearchResult } from '../src/mock/hang-import'
import { initialFontAssets } from '../src/mock/content-assets'
import type { FontAsset } from '../src/types/content-asset'

const HANG_PREFIX = '/api/video/hang-import'
const FONT_PREFIX = '/api/video/font-library'
/** Vite 配置的 base，允许外部 curl 携带该前缀访问；不带同样匹配。 */
const BASE_ALIASES = ['/PORTL'] as const
const MAX_STITCH_IMAGES = 9

interface StitchRequestBody {
  hangCode?: unknown
  imageIds?: unknown
  sourceOperator?: unknown
}

interface StitchResponse {
  taskId: string
  status: 'queued'
  hangCode: string
  imageCount: number
  sourceOperator?: string
}

/**
 * 去掉可能存在的 base 前缀，返回规范化的 pathname（始终以 `/` 开头）。
 * 例如 `/PORTL/api/video/hang-import/search` → `/api/video/hang-import/search`。
 */
function normalizePathname(raw: string): string {
  for (const alias of BASE_ALIASES) {
    if (raw === alias) return '/'
    if (raw.startsWith(alias + '/')) return raw.slice(alias.length)
  }
  return raw
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sendJson(response: ServerResponse, payload: unknown, status = 200): void {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

function sendError(response: ServerResponse, status: number, code: string, message: string): void {
  sendJson(response, { code, message }, status)
}

/** 读取并解析请求体 JSON；空 body 返回 `{}`。JSON 解析失败抛出 `Error('INVALID_JSON')`。 */
function readJsonBody(request: IncomingMessage): Promise<StitchRequestBody> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) { resolve({}); return }
      try { resolve(JSON.parse(raw) as StitchRequestBody) } catch { reject(new Error('INVALID_JSON')) }
    })
    request.on('error', (err: unknown) => reject(err instanceof Error ? err : new Error(String(err))))
  })
}

function buildTaskId(): string {
  return `stitch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function filterFonts(category: string, keyword: string): FontAsset[] {
  const cat = category.trim()
  const kw = keyword.trim().toLowerCase()
  return initialFontAssets.filter((font) => {
    if (cat && font.category !== cat) return false
    if (kw && !font.name.toLowerCase().includes(kw) && !font.fontFile.toLowerCase().includes(kw)) return false
    return true
  })
}

function handler(): Connect.NextHandleFunction {
  return async (request, response, next) => {
    const rawUrl = new URL(request.url || '/', 'http://localhost')
    const pathname = normalizePathname(rawUrl.pathname)

    // ── 按货号搜索 ────────────────────────────────────────────────────────
    if (pathname === `${HANG_PREFIX}/search` && (request.method === 'GET' || request.method === 'POST')) {
      let code = (rawUrl.searchParams.get('code') || '').trim()
      // POST 场景允许从 body 补 hangCode；GET 仅取 query。
      if (!code && request.method === 'POST') {
        try {
          const body = await readJsonBody(request)
          if (typeof body.hangCode === 'string') code = body.hangCode.trim()
        } catch {
          sendError(response, 400, 'INVALID_INPUT', '请求体不是有效 JSON')
          return
        }
      }
      if (!code) {
        sendError(response, 400, 'INVALID_INPUT', '请通过 ?code= 提供货号')
        return
      }
      try {
        const result: HangSearchResult = await searchHangResults(code)
        sendJson(response, result)
      } catch (err) {
        const message = err instanceof Error ? err.message : '搜索失败'
        sendError(response, 500, 'SEARCH_FAILED', message)
      }
      return
    }

    // ── 拼接任务提交 ──────────────────────────────────────────────────────
    if (pathname === `${HANG_PREFIX}/stitch` && request.method === 'POST') {
      let body: StitchRequestBody
      try {
        body = await readJsonBody(request)
      } catch {
        sendError(response, 400, 'INVALID_INPUT', '请求体不是有效 JSON')
        return
      }
      const hangCode = typeof body.hangCode === 'string' ? body.hangCode.trim().toUpperCase() : ''
      if (!hangCode) {
        sendError(response, 400, 'INVALID_INPUT', '缺少 hangCode')
        return
      }
      if (!Array.isArray(body.imageIds) || body.imageIds.length === 0) {
        sendError(response, 400, 'INVALID_INPUT', 'imageIds 必须为非空数组')
        return
      }
      const imageIds = (body.imageIds as unknown[]).filter((id): id is string => typeof id === 'string' && id.length > 0)
      if (imageIds.length > MAX_STITCH_IMAGES) {
        sendError(response, 400, 'INVALID_INPUT', `imageIds 最多 ${MAX_STITCH_IMAGES} 张`)
        return
      }
      const sourceOperator = typeof body.sourceOperator === 'string' ? body.sourceOperator : undefined
      // 模拟 200 ms 排队延迟，贴合真实接口的响应节奏。
      await delay(200)
      const payload: StitchResponse = {
        taskId: buildTaskId(),
        status: 'queued',
        hangCode,
        imageCount: imageIds.length,
      }
      if (sourceOperator) payload.sourceOperator = sourceOperator
      sendJson(response, payload)
      return
    }

    // ── 字体库列表 ────────────────────────────────────────────────────────
    if (pathname === `${FONT_PREFIX}/list` && request.method === 'GET') {
      const category = rawUrl.searchParams.get('category') || ''
      const keyword = rawUrl.searchParams.get('keyword') || ''
      const items = filterFonts(category, keyword)
      sendJson(response, { items, total: items.length })
      return
    }

    next()
  }
}

export function hangImportPlugin(): Plugin {
  return {
    name: 'hang-import-and-font-library-api',
    configureServer(server) {
      server.middlewares.use(handler())
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler())
    },
  }
}
