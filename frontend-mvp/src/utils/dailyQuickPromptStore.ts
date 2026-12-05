export const quickPromptLimit = 40

/** 自定义提示词上限：系统预置不占额度，用户自建最多 10 条。 */
export const customQuickPromptLimit = 10

export const quickPromptGroupOptions = ['协同办公', '数据分析', '内容创作', 'PPT制作', '选品找货', '知识检索'] as const

export type QuickPromptGroup = (typeof quickPromptGroupOptions)[number]

export interface DailyQuickPrompt {
  id: string
  name: string
  group: QuickPromptGroup
  body: string
  /** 用户自建的提示词：标题后展示「自定义」橙色标签，并计入 customQuickPromptLimit。 */
  isCustom?: boolean
}

export const defaultDailyQuickPrompts: DailyQuickPrompt[] = [
  { id: 'office-2', name: '写会议纪要', group: '协同办公', body: '把下面这段会议内容整理成纪要，含结论、待办、责任人和时间。' },
  { id: 'office-3', name: '写一条通知', group: '协同办公', body: '帮我写一条部门通知，主题是【主题】，面向【对象】，语气正式简洁。' },
  { id: 'office-7', name: '发消息', group: '协同办公', body: '给「花名」发条钉钉消息：「内容」（拼音模糊搜索）' },
  { id: 'office-8', name: '建待办', group: '协同办公', body: '给我建个钉钉待办：「标题」「内容」「执行人」，「时间」前完成（拼音模糊搜索）' },
  { id: 'office-9', name: '建日程', group: '协同办公', body: '跟「人员」约钉钉会议日程：「园区」空会议室，「时间时长」开「主题」会（拼音模糊搜索）' },
  { id: 'office-12', name: '发起审批', group: '协同办公', body: '帮我发起一个【类型】审批，金额【金额】，事由【事由】。' },
  { id: 'office-13', name: '聊天消息总结', group: '协同办公', body: '通过钉钉 dws 功能，帮我总结昨日和今日钉钉聊天消息内容，输出一份可视化报告' },
  { id: 'code-3', name: '搭个定时任务', group: '协同办公', body: '每天早上【时间】自动执行【任务】，完成后把结果整理成报告推送到钉钉群【群名】。' },
  { id: 'office-4', name: '查今日销售', group: '数据分析', body: '查询今天的销售数据，按店铺和品类拆分，标出同比异常项。' },
  { id: 'office-5', name: '分析动销', group: '数据分析', body: '分析最近 30 天的动销情况，找出滞销 SKU 并给出处理建议。' },
  { id: 'office-6', name: '查库存在途', group: '数据分析', body: '查一下【货号】的库存和在途，判断能否满足【数量】的发货需求。' },
  { id: 'code-1', name: '写个取数脚本', group: '数据分析', body: '帮我写一个 Python 脚本，从【表格/系统】按【筛选条件】取数，整理成 Excel 并保存到【路径】。' },
  { id: 'code-2', name: '修一下报错', group: '数据分析', body: '我把代码和报错信息贴给你，帮我定位原因，给出可运行的修改版本，并说明改动了哪里。' },
  { id: 'code-4', name: '写个 SQL 查询', group: '数据分析', body: '帮我写一条 SQL，从【表】统计【指标】，按【维度】分组，时间范围是【时间段】。' },
  { id: 'office-1', name: '写一份周报', group: '内容创作', body: '根据我本周的工作记录，写一份周报，包含本周完成、关键数据、下周计划三部分，控制在 500 字内。' },
  { id: 'design-1', name: '做张促销海报', group: '内容创作', body: '做一个【活动主题】的促销海报，主色【色系】，尺寸【尺寸】，突出【卖点】，文案包含【价格/时间】。' },
  { id: 'design-2', name: '换一版视觉风格', group: '内容创作', body: '把这张图改成【风格，如夏日清爽/国潮】的风格，保留主体商品和文案位置不变。' },
  { id: 'design-3', name: '设计详情页版式', group: '内容创作', body: '给【货号】设计一套商品详情页版式，包含卖点区、参数区、场景图，风格参考【参考图】。' },
  { id: 'design-4', name: '设计朋友圈九宫格', group: '内容创作', body: '为【活动】设计一组朋友圈九宫格配图，统一色调，每张配一句短文案。' },
  { id: 'media-1', name: '生成商品主图', group: '内容创作', body: '用【货号】的商品图生成一张电商主图，纯色背景，突出【卖点】，尺寸 800×800。' },
  { id: 'ppt-1', name: '制作产品手卡', group: 'PPT制作', body: '根据【货号/品牌】的商品信息和卖点，制作一份给达人使用的产品手卡 PPT，包含产品图、核心卖点、尺码与价格，风格简洁。' },
  { id: 'ppt-2', name: '制作方案 PPT', group: 'PPT制作', body: '把下面的团购货盘和方案要求整理成一份方案 PPT，包含需求概述、货盘搭配、价格与库存说明，去除敏感信息。' },
  { id: 'ppt-3', name: '制作品牌介绍', group: 'PPT制作', body: '根据【品牌/货号】生成一份品牌专项介绍 PPT，包含品牌背景、主推货号、卖点与配图建议。' },
  { id: 'ppt-4', name: '制作商品画册', group: 'PPT制作', body: '把【货季/品牌】的货盘整理成商品画册 PPT，每个货号一页，包含图片、尺码、价格和卖点。' },
  { id: 'pick-1', name: '查商品', group: '选品找货', body: '查一下商品「货号/商品名称」的基本信息、价格库存、规格参数、销售数据、评价信息、相似款和系列款，按报告格式输出' },
  { id: 'pick-2', name: '货盘筛选', group: '选品找货', body: '根据【货季/现货/类目/品牌/价格】要求，从商品库存表中筛选合适的货号形成货盘，说明筛选命中数。' },
  { id: 'pick-3', name: '明星同款查找', group: '选品找货', body: '查找品牌【品牌】的明星【明星姓名】同款鞋服，基于公开信息列出同款货号，并匹配内部货号和库存，标注来源。' },
  { id: 'kb-1', name: '查知识库', group: '知识检索', body: '知识库中查下关于「关键词」的内容，并输出一份报告' },
  { id: 'kb-2', name: '网络查询', group: '知识检索', body: '网上查下关于「关键词」的内容，并生成一份报告' },
  { id: 'kb-3', name: '商品知识查询', group: '知识检索', body: '顾客问：【复制顾客提问】。基于商品知识库查询并生成可直接回复顾客的话术，口径准确、语气自然；没有的信息标注需人工确认。' },
  { id: 'custom-1', name: '晨会待办跟进', group: '协同办公', body: '把今天晨会的结论拆成待办，指定负责人和截止时间，结束后同步成钉钉待办。', isCustom: true },
  { id: 'custom-2', name: '店铺异常排查', group: '数据分析', body: '对比【店铺】近 7 天与上周期销售额、动销率、退货率，定位异常并给出排查顺序。', isCustom: true },
  { id: 'custom-3', name: '小红书种草文案', group: '内容创作', body: '为【货号】写 3 版小红书种草文案，突出【卖点】，每版 80 字内并附 5 个话题标签。', isCustom: true },
  { id: 'custom-4', name: '竞品爆款拆解', group: '选品找货', body: '拆解【竞品链接】的价格带、卖点结构与视觉策略，输出可复用的选品建议。', isCustom: true },
]
