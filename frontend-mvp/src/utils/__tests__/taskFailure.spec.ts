import { describe, expect, it } from 'vitest'
import { FAILURE_REASON_UNAVAILABLE, toChineseFailureReason } from '../taskFailure'

describe('toChineseFailureReason', () => {
  it('keeps Chinese service messages and falls back when nothing is returned', () => {
    expect(toChineseFailureReason('参考图无法读取', 'Content.Invalid')).toBe('参考图无法读取')
    expect(toChineseFailureReason('读取原视频失败，请重新选择素材：HTTP 404')).toBe('读取原视频失败，请重新选择素材：HTTP 404')
    expect(toChineseFailureReason(undefined)).toBe(FAILURE_REASON_UNAVAILABLE)
    expect(toChineseFailureReason('   ', '')).toBe(FAILURE_REASON_UNAVAILABLE)
  })

  it.each([
    ['TypeError: Failed to fetch', undefined, '网络连接失败，请检查网络后重试'],
    ['NetworkError when attempting to fetch resource.', undefined, '网络连接失败，请检查网络后重试'],
    ['The request timed out.', undefined, '请求超时，请稍后重试'],
    ['Request Timeout', undefined, '请求超时，请稍后重试'],
    ['Rate limit exceeded, please retry later', undefined, '请求过于频繁，请稍后重试'],
    ['InternalError', undefined, '视频服务暂时不可用，请稍后重试'],
    ['Internal Server Error', undefined, '视频服务暂时不可用，请稍后重试'],
    ['InputTextSensitiveContentDetected', undefined, '内容未通过安全审核，请调整素材或描述后重试'],
    ['OutputVideoSensitiveContentDetected', undefined, '内容未通过安全审核，请调整素材或描述后重试'],
    ['InputImageInvalid', undefined, '素材无法读取或不符合要求，请检查原视频与参考图后重试'],
    ['Unauthorized', undefined, '视频服务鉴权失败，请联系管理员检查服务配置'],
    ['Not Found', undefined, '请求的资源不存在，请刷新页面后重试'],
    ['Bad Request', undefined, '请求参数有误，请检查任务配置后重试'],
    ['Failed to fetch', 'Submission.Unconfirmed', '网络连接失败，请检查网络后重试'],
  ])('translates the English message %s', (message, code, expected) => {
    expect(toChineseFailureReason(message, code)).toBe(expected)
  })

  it.each([
    ['Generation.Failed', '视频生成失败，请稍后重试'],
    ['Content.Invalid', '素材内容不合规或无法识别，请更换原视频或参考图后重试'],
    ['Submission.Unconfirmed', '任务提交状态未确认，请稍后刷新查看任务状态'],
  ])('translates a known error code %s when the message carries no meaning', (code, expected) => {
    expect(toChineseFailureReason(undefined, code)).toBe(expected)
    expect(toChineseFailureReason('', code)).toBe(expected)
  })

  it.each([
    ['HTTP_400', '请求参数有误，请检查任务配置后重试'],
    ['HTTP_401', '视频服务鉴权失败，请联系管理员检查服务配置'],
    ['HTTP_404', '请求的资源不存在，请刷新页面后重试'],
    ['HTTP_429', '请求过于频繁，请稍后重试'],
    ['HTTP_500', '视频服务暂时不可用，请稍后重试'],
    ['HTTP_502', '视频服务暂时不可用，请稍后重试'],
    ['HTTP_503', '视频服务暂时不可用，请稍后重试'],
    ['HTTP_409', '请求失败（HTTP 409）'],
  ])('translates the HTTP status code %s', (code, expected) => {
    expect(toChineseFailureReason(undefined, code)).toBe(expected)
    expect(toChineseFailureReason('Unprocessable Entity', code)).toBe(expected)
  })

  it('keeps the original text in brackets for an unknown English message', () => {
    expect(toChineseFailureReason('SomethingOddHappened', 'Custom.Error')).toBe('任务执行失败（SomethingOddHappened）')
    expect(toChineseFailureReason(undefined, 'Custom.Error')).toBe('任务执行失败（Custom.Error）')
  })
})
