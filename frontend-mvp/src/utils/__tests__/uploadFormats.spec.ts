import { describe, expect, it } from 'vitest'
import { DEFAULT_ALLOWED_FORMATS, normalizeFormats, UPLOAD_FORMAT_OPTIONS } from '../uploadFormats'

describe('首页与能力扩展文件格式', () => {
  it('不再展示或接受 XMind 格式', () => {
    expect(UPLOAD_FORMAT_OPTIONS.find(item => item.value === 'xmind')).toBeUndefined()
    expect(DEFAULT_ALLOWED_FORMATS).not.toContain('xmind')
    expect(normalizeFormats(['.XMIND', 'pdf'])).toEqual(['pdf'])
  })
})
