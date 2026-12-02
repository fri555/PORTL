import { reactive } from 'vue'

export type CaseArtKind = 'report' | 'live' | 'table' | 'poster'

export interface PrototypeCaseAsset {
  id: string
  name: string
  size: number
  dataUrl: string
}

export interface PrototypeCase {
  id: string
  agent: string
  tag: string
  title: string
  value: string
  /** 案例简介：一句话说明案例做了什么。 */
  intro?: string
  /** 已做同款人数，用于详情页「N 人做同款」。 */
  cloneCount?: number
  /** 历史数据保留；新案例不再要求选择所属部门。 */
  dept?: string
  user: string
  prompt: string
  /** 历史数据在没有上传图片时继续使用内置图形。 */
  art?: CaseArtKind
  subcategory?: string
  image?: PrototypeCaseAsset
  artifacts?: PrototypeCaseAsset[]
}

const caseTemplatesStoreKey = 'tianma.prototype.case-templates.v1'

const seedCases: PrototypeCase[] = [
  { id: 'c1', agent: '选品王', tag: 'B2C', title: '大促复盘：6 家店铺一晚上出完', value: '复盘从 1 天压到 40 分钟', dept: '电商运营部', user: '张伟（云舟）', prompt: '帮我复盘这 6 家店铺本次大促的动销结构和滞销原因，按店铺输出结论、异常款和下一步动作，每个店铺不超过 200 字。', art: 'report' },
  { id: 'c2', agent: '操盘手', tag: '直播', title: '开播脚本：4 小时分段话术', value: '单场准备从 3 小时到 30 分钟', dept: '直播基地', user: '李娜（星禾）', prompt: '按这场直播的货品清单和人群标签，输出开场 30 分钟的分段脚本、互动话术和逼单节点，标注每段的商品和卖点。', art: 'live' },
  { id: 'c3', agent: '分货助手', tag: 'B2B', title: '周度分货：200 家门店一次分完', value: '分货从 2 天缩到 3 小时', dept: '商品部', user: '王强（墨白）', prompt: '按门店近 4 周销存和本次到货结构，输出分货方案，标明每家门店的货号、数量、优先级，并给出断码风险提示。', art: 'table' },
  { id: 'c4', agent: '内容助手', tag: '门店', title: '会员唤回：月度推文批量生成', value: '20 篇推文用时减少 80%', dept: '门店运营', user: '陈晨（南星）', prompt: '针对 30 天未到店的会员，按三个消费层级各生成一组唤回文案，含标题、正文和到店权益，语气亲切不硬推。', art: 'poster' },
  { id: 'c5', agent: '比价助手', tag: 'B2B', title: '竞品比价：200 款价差一次出表', value: '比价从 3 天到 10 分钟', dept: '市场部', user: '周敏（青禾）', prompt: '对比这 3 个平台上 200 款同款的到手价，输出价差表，标注我方高于竞品 10% 以上的款和可跟价空间。', art: 'table' },
  { id: 'c6', agent: '写作助手', tag: '通用', title: '招聘 JD：12 个岗位一次成稿', value: 'JD 撰写从 2 天减到半天', dept: '人力资源部', user: '刘洋（木格）', prompt: '按我给的岗位职责和任职要求，生成 12 个岗位的招聘 JD，含岗位概述、职责、要求、薪酬区间，语言规范不夸张。', art: 'report' },
  { id: 'c7', agent: '选品王', tag: 'B2C', title: '秋冬上新：40 款初筛表半天出', value: '选品初筛从 3 天到半天', dept: '电商运营部', user: '张伟（云舟）', prompt: '按去年秋冬动销、今年竞品上新和库存结构，对新到的 40 款做初筛，分成力推、观察、放弃三档并给理由。', art: 'table' },
  { id: 'c8', agent: '操盘手', tag: '直播', title: '下播复盘：10 分钟出结论', value: '复盘从 2 小时到 10 分钟', dept: '直播基地', user: '李娜（星禾）', prompt: '根据这场直播的在线人数、停留、转化和货品数据，输出复盘结论：哪段流失、哪款拉胯、下场怎么改。', art: 'report' },
  { id: 'c9', agent: '分货助手', tag: 'B2B', title: '断码预警：30 家门店自动标红', value: '断码发现提前 5 天', dept: '商品部', user: '王强（墨白）', prompt: '扫描这 30 家门店的尺码库存，找出 7 天内会断码的货号，按门店列出补货建议和调货优先级。', art: 'table' },
  { id: 'c10', agent: '内容助手', tag: '门店', title: '朋友圈素材：30 条文案一天出', value: '素材产出效率提升 5 倍', dept: '门店运营', user: '陈晨（南星）', prompt: '按本周主推的 5 款商品，各生成 6 条朋友圈文案，含活动信息、卖点和到店引导，控制在 60 字内。', art: 'poster' },
  { id: 'c11', agent: '比价助手', tag: 'B2B', title: '竞品调价：2 小时内响应', value: '响应从隔天到 2 小时', dept: '市场部', user: '周敏（青禾）', prompt: '监控这 20 个核心款的竞品价格变动，一旦低于我方到手价，输出跟价建议和毛利影响测算。', art: 'live' },
  { id: 'c12', agent: '写作助手', tag: '通用', title: '新制度解读：一页纸读懂', value: '制度传达阅读率提升 40%', dept: '人力资源部', user: '刘洋（木格）', prompt: '把这份新制度整理成一页纸解读，含适用范围、变化点、对员工的影响和常见问答，语言通俗。', art: 'report' },
  { id: 'c13', agent: '选品王', tag: 'B2C', title: '滞销款清仓：8 款一周出清', value: '清仓周期缩短 3 周', dept: '电商运营部', user: '张伟（云舟）', prompt: '这 8 款滞销款的库存和成本给你，按清仓目标设计阶梯降价节奏和主推渠道，算出各阶段毛利底线。', art: 'table' },
  { id: 'c14', agent: '选品王', tag: 'B2C', title: '跟款清单：竞品爆款 12 款拆解', value: '选品不拍脑袋，跟款有依据', dept: '电商运营部', user: '张伟（云舟）', prompt: '拆解这 12 款竞品爆款的价格带、卖点结构和评价关键词，判断哪些可跟款、哪些跟了会撞库存。', art: 'report' },
  { id: 'c15', agent: '操盘手', tag: '直播', title: '憋单节奏：3000 人在线排品表', value: '人均停留时长提升 22%', dept: '直播基地', user: '李娜（星禾）', prompt: '按这批货的客单价和库存深度，排出 4 小时的憋单节奏：什么时间上什么款、放多少量、什么时候放福利。', art: 'live' },
  { id: 'c16', agent: '操盘手', tag: '直播', title: '新人主播手册：3 天上手', value: '上手周期从 2 周缩到 3 天', dept: '直播基地', user: '李娜（星禾）', prompt: '按我们的品类和话术规范，写一份新人主播 3 天上手手册：每天练什么、常见问题应答、禁说词清单。', art: 'poster' },
  { id: 'c17', agent: '分货助手', tag: 'B2B', title: '新店首铺：首批货品结构建议', value: '首铺更准，少压 20% 库存', dept: '商品部', user: '王强（墨白）', prompt: '按这家新店的商圈、面积和周边同类店销存，给出首批铺货的品类结构、SKU 数和金额上限。', art: 'table' },
  { id: 'c18', agent: '分货助手', tag: 'B2B', title: '季末调货：跨区库存 3 小时盘完', value: '盘点从 1 天到 3 小时', dept: '商品部', user: '王强（墨白）', prompt: '把各大区季末库存拉平看一遍，找出可跨区调剂的货号，按周转率排出调出方和调入方。', art: 'table' },
  { id: 'c19', agent: '内容助手', tag: '门店', title: '店庆物料：整套文案一次出', value: '活动筹备从 5 天到 1 天', dept: '门店运营', user: '陈晨（南星）', prompt: '按店庆主题和活动机制，输出整套物料文案：海报主标、堆头卡、广播口播、朋友圈、社群通知。', art: 'poster' },
  { id: 'c20', agent: '内容助手', tag: '直播', title: '切片标题：30 条一次出', value: '标题产出效率提升 8 倍', dept: '门店运营', user: '陈晨（南星）', prompt: '按这批直播切片的卖点，各生成 3 条不超过 15 字的短视频标题，突出利益点和人群。', art: 'live' },
  { id: 'c21', agent: '比价助手', tag: 'B2C', title: '大促到手价：全店 500 款测算', value: '到手价测算从 1 天到 20 分钟', dept: '市场部', user: '周敏（青禾）', prompt: '按这轮活动的券、满减和赠品规则，算出全店 500 款的到手价和折扣率，标出低于毛利底线的款。', art: 'table' },
  { id: 'c22', agent: '比价助手', tag: 'B2B', title: '毛利倒推：跟价底线一次算清', value: '避免误跟价白干', dept: '市场部', user: '周敏（青禾）', prompt: '按成本和各项费用，倒推这几款的最低可跟价，输出跟价区间和不建议跟的款。', art: 'report' },
  { id: 'c23', agent: '写作助手', tag: '通用', title: '述职报告：数据加结论一稿过', value: '述职准备从 3 天到 2 小时', dept: '人力资源部', user: '刘洋（木格）', prompt: '按我这一年的项目和数字，写一份述职报告：亮点三件事、数据支撑、不足与改进、明年规划。', art: 'report' },
  { id: 'c24', agent: '写作助手', tag: '通用', title: '跨部门协作函：得体不推责', value: '沟通返工减少一半', dept: '人力资源部', user: '刘洋（木格）', prompt: '帮我写一封跨部门协作邮件，说明这件事的背景、需要对方配合的具体动作和时间，语气专业不推责。', art: 'poster' },
]

const seedCaseDetails: Record<string, { intro: string; cloneCount: number }> = {
  c1: { intro: '一次导入 6 家店铺大促数据，按店铺输出动销结构、滞销原因和下一步动作。', cloneCount: 326 },
  c2: { intro: '按货品清单和人群标签，生成 4 小时直播的分段脚本、互动话术与逼单节点。', cloneCount: 214 },
  c3: { intro: '按门店销存和到货结构，一次完成 200 家门店的分货方案与断码提示。', cloneCount: 187 },
  c4: { intro: '面向 30 天未到店会员，按消费层级批量生成唤回推文。', cloneCount: 168 },
  c5: { intro: '抓取 3 个平台同款到手价，输出价差表并标出可跟价空间。', cloneCount: 152 },
  c6: { intro: '按岗位职责与任职要求，一次生成 12 个岗位的招聘 JD。', cloneCount: 139 },
  c7: { intro: '结合历史动销与竞品上新，对新到 40 款做力推、观察、放弃三档初筛。', cloneCount: 128 },
  c8: { intro: '汇总在线人数、停留、转化和货品数据，10 分钟输出下播复盘。', cloneCount: 121 },
  c9: { intro: '扫描门店尺码库存，提前找出 7 天内会断码的货号与补货优先级。', cloneCount: 116 },
  c10: { intro: '按本周主推商品批量生成朋友圈文案，每条控制在 60 字内。', cloneCount: 108 },
  c11: { intro: '监控核心款竞品价格变动，触发后输出跟价建议和毛利影响测算。', cloneCount: 97 },
  c12: { intro: '把新制度整理成一页纸解读，包含变化点、影响和常见问答。', cloneCount: 92 },
  c13: { intro: '为 8 款滞销款设计阶梯降价节奏，并测算各阶段毛利底线。', cloneCount: 88 },
  c14: { intro: '拆解竞品爆款的价格带、卖点与评价关键词，判断可跟款范围。', cloneCount: 83 },
  c15: { intro: '按客单价和库存深度排出 4 小时憋单节奏与排品表。', cloneCount: 79 },
  c16: { intro: '按品类和话术规范，生成新人主播 3 天上手手册与禁说词清单。', cloneCount: 74 },
  c17: { intro: '结合商圈、面积和周边同类店销存，给出新店首铺结构建议。', cloneCount: 70 },
  c18: { intro: '拉平各大区季末库存，按周转率输出跨区调货方案。', cloneCount: 66 },
  c19: { intro: '按店庆主题输出海报、堆头卡、口播、朋友圈和社群整套文案。', cloneCount: 61 },
  c20: { intro: '按直播切片卖点批量生成 15 字内的短视频标题。', cloneCount: 57 },
  c21: { intro: '按活动券、满减和赠品规则，测算全店 500 款到手价与折扣率。', cloneCount: 52 },
  c22: { intro: '按成本与费用倒推最低可跟价，输出跟价区间和风险款。', cloneCount: 48 },
  c23: { intro: '按全年项目与数据生成述职报告，包含亮点、不足与来年规划。', cloneCount: 43 },
  c24: { intro: '生成跨部门协作邮件，讲清背景、配合动作、时间与责任边界。', cloneCount: 39 },
}

for (const item of seedCases) {
  const detail = seedCaseDetails[item.id]
  if (detail) Object.assign(item, detail)
}

const legacyCaseTags: Record<string, string> = { 淘天B2C: 'B2C', 线下门店: '门店', 内部: '通用' }

const svgFont = "'PingFang SC', 'Microsoft YaHei', 'Segoe UI', system-ui, sans-serif"

function seedNumber(id: string, salt: number) {
  let hash = salt % 997
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997
  return hash
}

function escapeXml(value: string) {
  const entities: Record<string, string> = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }
  return value.replace(/[<>&"']/g, char => entities[char] ?? char)
}

/** 种子案例统一生成可视化报告产物，供卡片封面和详情预览直接看到产出效果。 */
function seedVisualArtifact(item: PrototypeCase): PrototypeCaseAsset {
  const name = item.title.split('：')[0] || item.title
  const title = item.title.length > 24 ? `${item.title.slice(0, 23)}…` : item.title
  const dark = item.art === 'live'
  const palette = dark
    ? { bg: '#101319', card: '#1C212A', panel: '#232A34', text: '#F5F7FA', muted: '#8E98A8', line: '#2C3340', soft: '#2B2119', accent: '#FF7A33', bar: '#3E4755', chipBg: '#24303F', chipText: '#7EA6F0', footer: '#66707F' }
    : { bg: '#F1F3F8', card: '#FFFFFF', panel: '#F8FAFC', text: '#171B22', muted: '#8B94A5', line: '#E9EDF2', soft: '#FFF0E6', accent: '#FF6B1A', bar: '#FFC9A8', chipBg: '#EAF3FF', chipText: '#2F6FED', footer: '#A6AEBB' }
  const percent = 58 + (seedNumber(item.id, 3) % 33)
  const objects = 120 + (seedNumber(item.id, 11) % 780)
  const hours = 8 + (seedNumber(item.id, 23) % 40)
  const bars = [0, 1, 2, 3, 4, 5].map(index => 34 + (seedNumber(item.id, index * 17 + 5) % 50))
  const barXs = [92, 142, 192, 242, 292, 342]
  const baseline = 414
  const barWidth = 30
  const barRects = bars
    .map((height, index) => `<rect x="${barXs[index]}" y="${baseline - height}" width="${barWidth}" height="${height}" rx="6" fill="${index === bars.length - 1 ? palette.accent : palette.bar}"/>`)
    .join('')
  const trendPoints = bars.map((height, index) => `${barXs[index] + barWidth / 2},${baseline - height - 8}`).join(' ')
  const trendDots = bars
    .map((height, index) => `<circle cx="${barXs[index] + barWidth / 2}" cy="${baseline - height - 8}" r="2.6" fill="${palette.text}" opacity=".55"/>`)
    .join('')
  const kpis = [
    { label: '效率提升', value: `${percent}%` },
    { label: '覆盖对象', value: `${objects}` },
    { label: '节省工时', value: `${hours}h` },
  ]
    .map((kpi, index) => {
      const x = 64 + index * 224
      return `<rect x="${x}" y="176" width="208" height="84" rx="12" fill="${palette.panel}"/>
    <text x="${x + 18}" y="202" font-size="12" fill="${palette.muted}" font-family="${svgFont}">${kpi.label}</text>
    <text x="${x + 18}" y="238" font-size="26" font-weight="700" fill="${palette.text}" font-family="${svgFont}">${kpi.value}</text>`
    })
    .join('')
  const rows = item.art === 'live'
    ? [['0–30 分钟', '开场聚人', '完成'], ['30–120 分钟', '主推承接', '进行中'], ['120–180 分钟', '冲刺放量', '待开始']]
    : [['样本 A', '+18%', '正常'], ['样本 B', '+9%', '正常'], ['样本 C', '-4%', '需关注']]
  const rowYs = [368, 394, 420]
  const tableRows = rows
    .map((row, index) => {
      const y = rowYs[index]
      const warn = index === rows.length - 1
      const separator = index < rows.length - 1 ? `<line x1="496" y1="${y + 13}" x2="736" y2="${y + 13}" stroke="${palette.line}"/>` : ''
      return `<text x="496" y="${y}" font-size="11.5" fill="${palette.text}" font-family="${svgFont}">${escapeXml(row[0])}</text>
    <text x="580" y="${y}" font-size="11.5" fill="${palette.muted}" font-family="${svgFont}">${escapeXml(row[1])}</text>
    <rect x="656" y="${y - 13}" width="72" height="18" rx="9" fill="${warn ? palette.soft : palette.chipBg}"/>
    <text x="692" y="${y}" text-anchor="middle" font-size="10" fill="${warn ? palette.accent : palette.chipText}" font-family="${svgFont}">${escapeXml(row[2])}</text>
    ${separator}`
    })
    .join('')
  const tagWidth = item.tag.length * 16 + 24
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500" role="img">
  <rect width="800" height="500" fill="${palette.bg}"/>
  <rect x="36" y="30" width="728" height="440" rx="18" fill="${palette.card}"/>
  <rect x="36" y="30" width="728" height="6" rx="3" fill="${palette.accent}"/>
  <rect x="64" y="60" width="${tagWidth}" height="24" rx="12" fill="${palette.soft}"/>
  <text x="${64 + tagWidth / 2}" y="76" text-anchor="middle" font-size="12" font-weight="600" fill="${palette.accent}" font-family="${svgFont}">${escapeXml(item.tag)}</text>
  <text x="64" y="122" font-size="25" font-weight="700" fill="${palette.text}" font-family="${svgFont}">${escapeXml(title)}</text>
  <text x="64" y="150" font-size="14.5" fill="${palette.accent}" font-family="${svgFont}">${escapeXml(item.value)}</text>
  <text x="736" y="74" text-anchor="end" font-size="12" fill="${palette.muted}" font-family="${svgFont}">落地人 · ${escapeXml(item.user)}</text>
  <text x="736" y="96" text-anchor="end" font-size="11.5" fill="${palette.muted}" font-family="${svgFont}">${escapeXml(item.agent)} · 可视化报告</text>
  ${kpis}
  <rect x="64" y="284" width="400" height="148" rx="12" fill="${palette.panel}"/>
  <text x="84" y="310" font-size="12" fill="${palette.muted}" font-family="${svgFont}">关键指标趋势</text>
  <line x1="84" y1="414" x2="448" y2="414" stroke="${palette.line}"/>
  <line x1="84" y1="382" x2="448" y2="382" stroke="${palette.line}" stroke-dasharray="3 5"/>
  <line x1="84" y1="350" x2="448" y2="350" stroke="${palette.line}" stroke-dasharray="3 5"/>
  ${barRects}
  <polyline points="${trendPoints}" fill="none" stroke="${palette.text}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>
  ${trendDots}
  <rect x="480" y="284" width="272" height="148" rx="12" fill="${palette.panel}"/>
  <text x="496" y="310" font-size="12" fill="${palette.muted}" font-family="${svgFont}">${item.art === 'live' ? '节奏节点' : '结果明细'}</text>
  <text x="496" y="334" font-size="10.5" fill="${palette.muted}" font-family="${svgFont}">对象</text>
  <text x="580" y="334" font-size="10.5" fill="${palette.muted}" font-family="${svgFont}">指标</text>
  <text x="692" y="334" text-anchor="middle" font-size="10.5" fill="${palette.muted}" font-family="${svgFont}">状态</text>
  <line x1="496" y1="344" x2="736" y2="344" stroke="${palette.line}"/>
  ${tableRows}
  <text x="64" y="458" font-size="10.5" fill="${palette.footer}" font-family="${svgFont}">天马智擎 · ${escapeXml(item.agent)} 自动生成 · 演示数据</text>
</svg>`
  return {
    id: `${item.id}-report-1`,
    name: `${name} · 可视化报告.svg`,
    size: new TextEncoder().encode(svg).length,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  }
}

function readStoredCases(): PrototypeCase[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(caseTemplatesStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(item => item && typeof item.id === 'string' && typeof item.title === 'string')) return saved as PrototypeCase[]
  } catch {
    // 本地缓存不可用时回退到内置案例
  }
  return null
}

export const prototypeCases = reactive<PrototypeCase[]>(readStoredCases() ?? seedCases.map(item => ({ ...item })))

for (const item of prototypeCases) {
  const mappedTag = legacyCaseTags[item.tag]
  if (mappedTag) item.tag = mappedTag
  if (!/^c\d+$/.test(item.id)) continue
  // 旧版生成的 md/csv 产物与本地自定义产物分开处理：有自定义图片时优先保留，否则补上可视化报告。
  const preserved = (item.artifacts ?? []).filter(asset => !/^c\d+-(?:artifact|report)-\d+$/.test(asset.id))
  const hasUploadedImage = preserved.some(asset => asset.dataUrl.startsWith('data:image/'))
  item.artifacts = hasUploadedImage ? preserved : [seedVisualArtifact(item), ...preserved]
}

export function persistCaseTemplates() {
  try {
    localStorage.setItem(caseTemplatesStoreKey, JSON.stringify(prototypeCases))
  } catch {
    // 存储不可用时仅保留内存态
  }
}

export function addCaseTemplate(input: Omit<PrototypeCase, 'id'>): PrototypeCase {
  const item: PrototypeCase = { ...input, id: `case-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` }
  prototypeCases.unshift(item)
  persistCaseTemplates()
  return item
}

export function updateCaseTemplate(id: string, patch: Omit<PrototypeCase, 'id'>) {
  const index = prototypeCases.findIndex(item => item.id === id)
  if (index < 0) return
  prototypeCases.splice(index, 1, { ...patch, id })
  persistCaseTemplates()
}

export function removeCaseTemplate(id: string) {
  const index = prototypeCases.findIndex(item => item.id === id)
  if (index < 0) return
  prototypeCases.splice(index, 1)
  persistCaseTemplates()
}

export function incrementCaseClone(id: string) {
  const item = prototypeCases.find(entry => entry.id === id)
  if (!item) return
  item.cloneCount = (item.cloneCount ?? 0) + 1
  persistCaseTemplates()
}

const officeCaseIds = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']

export function getDailyCases(): PrototypeCase[] {
  return [...prototypeCases.filter(item => officeCaseIds.includes(item.id)), ...prototypeCases.filter(item => !/^c\d+$/.test(item.id))]
}

export function getOfficeCases(): PrototypeCase[] {
  return prototypeCases.filter(item => officeCaseIds.includes(item.id))
}

