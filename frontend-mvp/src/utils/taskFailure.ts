const hasChinese = (text: string) => /[\u4e00-\u9fff]/.test(text)

const statusMessages: Record<string, string> = {
  '400': '请求参数有误，请检查任务配置后重试',
  '401': '视频服务鉴权失败，请联系管理员检查服务配置',
  '403': '视频服务鉴权失败，请联系管理员检查服务配置',
  '404': '请求的资源不存在，请刷新页面后重试',
  '408': '请求超时，请稍后重试',
  '413': '上传素材过大，请更换素材后重试',
  '415': '素材格式不符合要求，请更换后重试',
  '422': '素材格式不符合要求，请更换后重试',
  '429': '请求过于频繁，请稍后重试',
  '504': '请求超时，请稍后重试',
}

const SERVICE_UNAVAILABLE = '视频服务暂时不可用，请稍后重试'
const codeMessages: Record<string, string> = {
  'generation.failed': '视频生成失败，请稍后重试',
  'content.invalid': '素材内容不合规或无法识别，请更换原视频或参考图后重试',
  'submission.unconfirmed': '任务提交状态未确认，请稍后刷新查看任务状态',
}

const messageRules: Array<[RegExp, string]> = [
  [/sensitive|moderation|content[\s-]*(policy|filter|risk)|risk[\s-]*(control|rejected)/i, '内容未通过安全审核，请调整素材或描述后重试'],
  [/failed to fetch|networkerror|network (request|error|failure)|load failed|net::err|econn(refused|reset)|enotfound|ehostunreach|internet (disconnected|connection)/i, '网络连接失败，请检查网络后重试'],
  [/time[\s-]*d?[\s-]*out|etimedout/i, '请求超时，请稍后重试'],
  [/rate[\s-]*limit|too many requests|throttl|overloaded|\b429\b/i, '请求过于频繁，请稍后重试'],
  [/unauthori[sz]ed|forbidden|permission denied|authentication|(api[\s-]*key|token|credential)[\s-]*(is\s*)?(invalid|expired|missing)|\b(401|403)\b/i, '视频服务鉴权失败，请联系管理员检查服务配置'],
  [/not found|does not exist|\b404\b/i, '请求的资源不存在，请刷新页面后重试'],
  [/payload too large|file too large|\b(413|415|422)\b|unsupported (format|media|type)/i, '素材格式或大小不符合要求，请更换后重试'],
  [/internal\s*(server\s*)?error|bad gateway|service unavailable|gateway timeout|server error|\b5\d\d\b/i, SERVICE_UNAVAILABLE],
  [/invalid|unsupported|cannot (read|decode|process)|unable to (read|decode|process)|decode (failed|error)|read (failed|error)|not readable|corrupt/i, '素材无法读取或不符合要求，请检查原视频与参考图后重试'],
  [/bad request|\b400\b|missing (required|parameter)|param(eter)?s? (is |are )?(required|invalid)/i, '请求参数有误，请检查任务配置后重试'],
]

export const FAILURE_REASON_UNAVAILABLE = '未返回具体失败原因'

/** 服务端英文报错 / 错误码 / HTTP 状态码 → 中文失败原因；已是中文的文案原样返回。 */
export function toChineseFailureReason(raw: unknown, code?: string): string {
  const text = typeof raw === 'string' ? raw.trim() : ''
  const errorCode = (code ?? '').trim()
  if (!text && !errorCode) return FAILURE_REASON_UNAVAILABLE
  if (hasChinese(text)) return text
  const status = /^HTTP_(\d{3})$/i.exec(errorCode)?.[1]
  if (status) {
    return statusMessages[status] ?? (Number(status) >= 500 ? SERVICE_UNAVAILABLE : `请求失败（HTTP ${status}）`)
  }
  const byMessage = messageRules.find(([pattern]) => pattern.test(text))?.[1]
  return byMessage ?? codeMessages[errorCode.toLowerCase()] ?? `任务执行失败（${text || errorCode}）`
}
