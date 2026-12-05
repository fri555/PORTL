#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'

const targets = process.argv.slice(2)
const roots = targets.length ? targets : ['src/design', 'design-kit']
const allowedPx = new Set([
  0, 1, 2, 4, 8, 10, 12, 14, 16, 20, 22, 24, 28, 32, 36, 40, 44, 48, 56, 64, 160, 200, 240, 480, 1200,
])
const spacingProps = /(padding|margin|gap|inset|top|left|right|bottom|font-size|line-height|border-radius|height|width)/i
const violations = []

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) walk(path)
    else if (['.vue', '.css', '.ts', '.html'].includes(extname(path))) check(path)
  }
}

function check(path) {
  if (path.replace(/\\/g, '/').endsWith('src/design/tokens.css')) return
  const lines = readFileSync(path, 'utf8').split(/\r?\n/)
  lines.forEach((line, index) => {
    const at = `${relative(process.cwd(), path)}:${index + 1}`
    const hex = line.match(/#[0-9a-fA-F]{3,8}\b/)
    if (hex && !/^\s*(\/\/|\*|<!--)/.test(line)) violations.push(`${at} 硬编码颜色 ${hex[0]}`)
    if (/<select[\s>]/i.test(line)) violations.push(`${at} 禁止原生 select，使用 TmSelect`)

    const declarations = line.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)
    for (const [, prop, value] of declarations) {
      if (!spacingProps.test(prop) || value.includes('var(')) continue
      for (const px of value.matchAll(/(\d+(?:\.\d+)?)px/g)) {
        const size = Number(px[1])
        if (!allowedPx.has(size)) violations.push(`${at} 间距/尺寸 ${size}px 不在白名单（${prop}）`)
      }
    }
  })
}

for (const root of roots) walk(root)

if (violations.length) {
  console.error(`设计规范检查失败：${violations.length} 处`)
  for (const item of violations) console.error(`  ${item}`)
  process.exit(1)
}
console.log('设计规范检查通过')
