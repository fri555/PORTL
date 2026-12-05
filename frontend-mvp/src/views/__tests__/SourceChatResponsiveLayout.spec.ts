import { describe, expect, it } from 'vitest'
import sourceChatViewSource from '@/views/SourceChatView.vue?raw'
import sourceChatDetailSource from '@/components/chat/source-clone/SourceChatDetail.vue?raw'

function styleBlock(source: string) {
  return source.slice(source.indexOf('<style scoped>'))
}

function nestedBlock(source: string, marker: string) {
  const start = source.indexOf(marker)
  const openingBrace = source.indexOf('{', start)
  if (start < 0 || openingBrace < 0) return ''
  let depth = 0
  for (let index = openingBrace; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1
    if (source[index] === '}') depth -= 1
    if (depth === 0) return source.slice(start, index + 1)
  }
  return ''
}

function cssRule(source: string, selector: RegExp) {
  return source.match(selector)?.[0].replace(/\s+/g, ' ') ?? ''
}

describe('source chat responsive split-pane contract', () => {
  it('keeps the conversation at full width while the narrow sidebar overlays it', () => {
    expect(sourceChatViewSource).toContain('class="source-chat-sidebar-pane"')

    const narrowMedia = nestedBlock(styleBlock(sourceChatViewSource), '@media (max-width: 900px)')
    const sidebar = cssRule(narrowMedia, /\.source-chat-sidebar-pane\s*\{[^}]*\}/)
    const main = cssRule(narrowMedia, /\.source-chat-main\s*\{[^}]*\}/)

    expect(sidebar).toContain('position: absolute')
    expect(sidebar).toContain('z-index: 80')
    expect(sidebar).toContain('inset: 0 auto 0 0')
    expect(main).toContain('width: 100%')
    expect(main).toContain('flex: 1 1 100%')
  })

  it('gives the artifact pane one readable column for list and preview, and preserves a desktop chat column', () => {
    const artifact = cssRule(sourceChatDetailSource, /\.artifact-side\s*\{[^}]*\}/)
    expect(artifact).toContain('flex: 0 0 min(70%, 1200px)')
    expect(artifact).toContain('max-width: max(380px, calc(100% - 520px))')
    expect(sourceChatDetailSource).not.toMatch(/\.artifact-side--wide\s*\{/)

    const narrowMedia = nestedBlock(styleBlock(sourceChatDetailSource), '@media (max-width: 900px)')
    const narrowArtifact = cssRule(
      narrowMedia,
      /\.detail-shell--artifacts \.artifact-side\s*\{[^}]*\}/,
    )

    expect(narrowArtifact).toContain('width: 100%')
    expect(narrowArtifact).toContain('min-width: min(320px, 100%)')
    expect(narrowArtifact).toContain('flex: 1 1 100%')
    expect(narrowArtifact).toContain('max-width: none')
  })
})
