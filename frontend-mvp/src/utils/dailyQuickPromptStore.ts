export const quickPromptLimit = 20

export const quickPromptGroupOptions = ['写作', '数据', '沟通', '检索', '流程', '未分类'] as const

export type QuickPromptGroup = (typeof quickPromptGroupOptions)[number]

export interface DailyQuickPrompt {
  id: string
  name: string
  group: QuickPromptGroup
  body: string
}

export const defaultDailyQuickPrompts: DailyQuickPrompt[] = [
  { id: 'office-1', name: '写一份周报', group: '写作', body: '根据我本周的工作记录，写一份周报，包含本周完成、关键数据、下周计划三部分，控制在 500 字内。' },
  { id: 'office-2', name: '写会议纪要', group: '写作', body: '把下面这段会议内容整理成纪要，含结论、待办、责任人和时间。' },
  { id: 'office-3', name: '写一条通知', group: '写作', body: '帮我写一条部门通知，主题是【主题】，面向【对象】，语气正式简洁。' },
  { id: 'office-4', name: '查今日销售', group: '数据', body: '查询今天的销售数据，按店铺和品类拆分，标出同比异常项。' },
  { id: 'office-5', name: '分析动销', group: '数据', body: '分析最近 30 天的动销情况，找出滞销 SKU 并给出处理建议。' },
  { id: 'office-6', name: '查库存在途', group: '数据', body: '查一下【货号】的库存和在途，判断能否满足【数量】的发货需求。' },
  { id: 'office-7', name: '发消息', group: '沟通', body: '给「花名」发条钉钉消息：「内容」（拼音模糊搜索）' },
  { id: 'office-8', name: '建待办', group: '沟通', body: '给我建个钉钉待办：「标题」「内容」「执行人」，「时间」前完成（拼音模糊搜索）' },
  { id: 'office-9', name: '建日程', group: '沟通', body: '跟「人员」约钉钉会议日程：「园区」空会议室，「时间时长」开「主题」会（拼音模糊搜索）' },
  { id: 'office-14', name: '查日程', group: '沟通', body: '查下我今天的钉钉日程' },
  { id: 'office-10', name: '查知识库', group: '检索', body: '知识库中查下关于「关键词」的内容，并输出一份报告' },
  { id: 'office-11', name: '网络查询', group: '检索', body: '网上查下关于「关键词」的内容，并生成一份报告' },
  { id: 'office-12', name: '发起审批', group: '流程', body: '帮我发起一个【类型】审批，金额【金额】，事由【事由】。' },
  { id: 'office-13', name: '聊天消息总结', group: '未分类', body: '通过钉钉 dws 功能，帮我总结昨日和今日钉钉聊天消息内容，输出一份可视化报告' },
  { id: 'office-15', name: '查商品', group: '数据', body: '查一下商品「货号/商品名称」的基本信息、价格库存、规格参数、销售数据、评价信息、相似款和系列款，按报告格式输出' },
]
