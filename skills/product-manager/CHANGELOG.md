# 变更记录

## 1.36.0 — 2026-12-05

- 新增设计底座 `frontend-mvp/src/design`：Token（色/字/间距/圆角/控件高/阴影/层级/动效）、7 个组件（Button、Input、Select、Table、Tabs、Dialog、Tag）、1 个 `ListPage` 骨架、独立演示页与 `pnpm lint:design` 扫描脚本。
- 原型规则改为「先拼装、后扩展」：列表页套骨架，控件只用底座组件，颜色/间距只用 `--tm-*`；禁止原生 select、手写下拉、自拟按钮、白名单外 px。
- 扩展流程写死：先在 `src/design` 扩展并补演示状态，再跑 `pnpm lint:design`，不在业务页面做一次性私有组件。
- 视觉确认前必须实际截图核对弹窗、抽屉、下拉、禁用态、空态与窄屏；没有截图不宣称视觉通过。
- 文案纪律：删元叙述与解释性小字，按钮用动词短语，空/错/权限态给下一步动作。
- 新增 `references/design-kit.md`；`SKILL.md`、`prototype-workflow.md` 接入底座优先规则。
- 验证：演示页截图核对 Button/Input/Select/Table/Tabs/Dialog/Tag/ListPage 与弹窗、抽屉、下拉面板；`pnpm lint:design` 通过；`vue-tsc` 中 `src/design` 无报错（仓库原有报错不在本次范围）。
- 涉及文件：`SKILL.md`、`references/prototype-workflow.md`、`references/design-kit.md`。

## 1.35.0 — 2026-12-04

- 确立「卡片式回复」：每次回复 = 一张卡片 + 最多两行文字；卡片承载结论、证据、选项和改动，文字只写下一步动作，不复述卡片。
- 一次回复只一张卡；卡片下方禁止重复表格、总结、“本轮学习”复述，只补卡片没有的新信息。
- 阶段播报改到卡片头部；需要决策时文字只写问题，不再重复正反与选项。
- 学习摘要只记入台账或 CHANGELOG，只有会影响用户下一步决策时才在聊天里出现。
- 涉及文件：`SKILL.md`、`references/workflow.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.34.0 — 2026-12-04

- 流程从 7 阶段扩为 8 阶段：在「PRD 成文」与「评审与交付」之间新增第 7 阶段「开发视角自检」，评审与交付顺延为第 8 阶段；阶段播报改为 N/8。
- 自检固定回答：规则矛盾、字段缺口、状态与异常、权限口径、外部依赖、验收可测、范围风险；输出编号问题表（问题/依据/影响/建议/需要你决定），结论先行。
- 门禁：无问题一句话通过；有问题停在门禁逐条等「补充/维持/暂缓」；选补充的规则级缺口回跳对应阶段，改完重跑自检，不整篇重写。
- 边界：只提缺口与风险，不写接口路径、数据库字段、技术选型、工期估算；不确定的技术结论标「待研发确认」；问题只报告不擅改。
- 涉及文件：`SKILL.md`、`references/workflow.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.33.0 — 2026-12-03

- 新增「跨技能入口闸门」：阶段循环管辖所有 PRD 入口，不止主动调用；本技能关键词、其他 PRD/需求技能关键词命中（`product-management:PRD生成`、`pm-output-engine:需求文档撰写`、`product-design:prd`/`scope`、`to-prd`、`prd-generator`、`writing-plans`、需求评审类）都先过闸门。
- 其他 PRD 技能降为门禁后的执行者（撰写、格式化、拆解、发布），不得替代 0–5 阶段，也不得从一句裸需求直接产文档。
- 闸门给出覆盖关键词清单；只有用户明确要求跳过流程才豁免，并在决策摘要记录豁免与原因。
- 涉及文件：`SKILL.md`、`references/workflow.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.32.0 — 2026-12-02

- 确定协作强度为 A：产品范围、规则、页面/字段/交互、权限、外部写入和技能自身行为改动，先出「讨论卡」并停下等用户选择；机械记账（记忆、变更记录、镜像同步）和纯格式更新直接做完汇报。
- 讨论卡固定五项：要决定的事、正、反、我的推荐（含理由，允许推荐不做）、你的选项（2–3 个并标推荐项）。
- 双向纠偏：用户的话是输入不是定论，与证据冲突时同时给出证据、反例和替代方案，由用户裁决。
- 可视化改为交付物要求：页面形态、布局、流程、交互必须给可交互 HTML（present_visualization 或 Visual Companion）或真实截图，文字只能索引不能替代。
- 回复版式：加粗小标题、表格、结论先行；颜色和对比只在 HTML 中兑现。
- 涉及文件：`SKILL.md`、`references/workflow.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.31.0 — 2026-12-02

- 新增「强制协作节奏」：任何 PRD/原型任务按 7 阶段循环推进，一次回复只推进一个阶段，结尾停在门禁等用户确认；禁止把需求澄清、方案探索、原型、PRD 合并成一次交付。
- 每次回复开头必须广播：当前阶段（N/7）、本阶段调用的技能、需要用户决定的 1–3 件事、本阶段不产出什么。
- 明确阶段与技能绑定：澄清用 `grilling`/`brainstorming`；页面形态、布局、信息层级未定用 `brainstorming` Visual Companion 出 2–3 个可点击 HTML 方案；原型用 `tianma-figma` + `ui-to-figma-uipack` Direction A + `ui-ux-pro-max`；PRD 用 `prd-generator`；评审用 `strategy-red-team`；实施用 `writing-plans`。要求实际调用，不只在文字里提技能名。
- 不确定就澄清：规则/字段/权限用编号提问加推荐答案；“页面长什么样、怎么排、怎么交互”一律先给可视化对比页。用户说“你定”才按推荐执行并记录理由。
- 允许非线性回跳（原型发现规则缺口回到澄清、写 PRD 发现视觉缺口回到截图确认），但必须说明从哪里跳、为什么、回到哪一阶段。
- 涉及文件：`SKILL.md`、`references/workflow.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.30.0 — 2026-12-02

- 钉钉文档存放位置固定：新建文档一律放在「我的文档」根目录（`dws doc create` 默认位置），不放入任何知识库或 wiki 空间；只有用户明确指定文件夹或知识库时才传 `--folder` 或 `--workspace`。
- 新增 `scripts/remove_toc_block.py`：转换后删除 `toc` 块再推送。实测正文最高标题为二级时，钉钉大纲目录编号出现前导 0（0.1 功能需求、0.1.1 需求），而正文标题编号正确（1、1.1、1.1.1、1.2.1.1）；删除目录块后正文编号保持正确，导航改用钉钉原生大纲。
- 实测补充：当前 dws v1.0.54 对 `numPr`/`rPr`/`styleId` 只告警不报错，标题编号由大纲层级决定；TOC 的 `styles.global.numbering=false` 与删除标题 `list` 属性都不能消除 0.1 前导。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/deliverables.md`、`references/prd-writing-quality.md`、`references/tianma-adapter.md`、`scripts/remove_toc_block.py`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；7 篇临时验证文档已移入钉钉回收站。

## 1.29.0 — 2026-12-02

- 原型视觉质量接入 `ui-ux-pro-max`（已安装时）：原型实现前按其设计系统方法先定风格、配色、字体、间距和状态规范，再落到组件与页面；按其优先级检查可访问性、触控与交互、排版、动效、表单反馈和数据图表。
- 明确优先级：天马项目以 Figma 组件与 Token 为最高优先，`ui-ux-pro-max` 只用于 Figma 未覆盖的新增设计、空/错/加载状态和视觉 QA，不得用其推荐覆盖既有 Token 或另起风格。
- 新增视觉 QA 检查项：正文对比度 ≥4.5:1、可点击区域 ≥44×44、焦点可见、加载与错误就近反馈、交互状态齐全、信息层级清晰；以实际截图核验，不凭代码判断。
- 技能缺失或不可用时仍按检查项执行，并记录未加载原因。
- 涉及文件：`SKILL.md`、`references/prototype-workflow.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。安装包仅含 SKILL.md，缺少 `scripts/search.py` 与数据文件，CLI 设计系统检索暂不可用。

## 1.28.0 — 2026-12-01

- 新增「界面洁净度」契约：原型只渲染真实用户会看到的文案，不出现原型说明、演示/示例说明、功能清单、操作指引、“点击这里”、“本页展示……”等元叙述；不放需求编号、验收说明、设计注释、实现备注、TODO、占位符、Lorem ipsum。
- 不造封面页、欢迎弹窗、引导蒙层、调试面板、状态切换器；标注走 `?annotate=1` 或独立标注层，默认截图不带调试 UI。
- 模拟声明改为写在交付说明、图注或 PRD，界面内不加“模拟”标签，除非产品自身有该状态提示。
- 截图检查：逐条确认每段文字产品上线后用户是否会看到，不会则删除或移出截图。
- 涉及文件：`SKILL.md`、`references/prototype-workflow.md`、`references/tianma-adapter.md`、`references/deliverables.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.27.0 — 2026-12-01

- 原型可视化沟通：新需求的页面形态或设计方向未定时，先用 `brainstorming` 的 Visual Companion 在同一 HTML 页展示 2–3 个可点击、并排对比的方案，收集点击与文字反馈后再进入正式实现；方案 HTML 与截图放 `.superpowers/brainstorm/` 或评审截图目录，不进入交付物。
- 视觉确认回路新增「先探索」步骤：方案未定先探索，用户指定方案时跳过；方案结论写入决策账本，未选方案不进入需求正文。
- Figma 基准原型接入 `ui-to-figma-uipack`：Direction A（Figma → 高保真可点击原型，按画板组件与 Token 拼装），Direction B（原型 → UI Pack → Figma）；与 `tianma-figma` MCP、[figma-design-source.md](figma-design-source.md) 串联。
- 路由与检查同步：SKILL.md 路由表、Start Here 第 5 步、tianma-adapter 原型段、deliverables 完成检查。
- 涉及文件：`SKILL.md`、`references/prototype-workflow.md`、`references/tianma-adapter.md`、`references/deliverables.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.26.0 — 2026-12-01

- 新增「无歧义表达」契约：动作按「页面 > 区域 > 控件原文」定位，控件名用界面实际文案加「」；同一页面/控件/字段/状态全篇一名；禁用「该/此/上述/相关/相应/等/若干/适当/合理/必要时/酌情/尽量」等代指与模糊限定；主语、触发方式、前置条件、边界值（含/不含）、可观察结果和量化口径必须写全。
- 写入验收方法：把句子交给研发，能否不追问就定位唯一控件并实现唯一行为；不能则改写文档。
- 检查项补充：动作唯一可定位、一名一物、规则可判定可观察；字段表要求字段/控件用实际文案与三段式定位。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/dingtalk-prd-template.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.25.0 — 2026-12-01

- 钉钉文档标题统一：新建或覆盖时直接取当前任务名称原文，不加「PRD」「需求文档」「V1.x」等前缀后缀；MD 首行 `# 任务名称` 仅作封面，正文不重复写标题。
- 修正标题层级：需求固定三级；拆分子需求时大需求三级标题保留、子需求四级；环节随所属需求降一级（无子需求四级、有子需求五级）；拆分后大需求下不再放环节，禁止环节与子需求同级。
- 明确 md2jsonml 映射 `#####`→h5，五级编号 `1.1.1.1`；创建后复核文档标题与各层标题层级。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；h5 自动编号由转换器 `txt_pat` 五段模板支持。

## 1.24.0 — 2026-12-01

- `figma-design-source.md` 新增「天马智擎设计约束（强制）」：Figma 文件 file_key `QikoVw7ORpNM94sMgRpaCH`、参考画板 工作台/数据中心/知识中心（可扩展）、1920×1080 基准、统一侧边栏与顶部栏、常用页面 node-id；三条强制规则（复用组件实例；零散样式原样抓取，字体/颜色/间距/圆角/描边零改动；无对应实现才新增且贴合原风格）；业务模块清单与「内容获取失败/解析失败」提示口径。
- 接入检查补实测结论：内网 `http://192.168.21.35:10001/mcp` 可连通（2.14.5，七工具齐全），已注册为 Qoder 连接器 `tianma-figma`；本机直连 figma.com 超时，画板数据只经 MCP 读取；工作流返回的 `localhost:10001` 下载地址需替换为实际主机。
- `prototype-workflow.md`、`tianma-adapter.md` 引用强制约束。
- 涉及文件：`SKILL.md`、`CHANGELOG.md`、`references/figma-design-source.md`、`references/prototype-workflow.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；Qoder 连接器已注册并列出 7 个工具。

## 1.23.0 — 2026-12-01

- 新增 `references/figma-design-source.md`：天马智擎 demo、原型与页面实现以 Figma 画板为视觉基准，通过 `tianma-figma` MCP（7 个工具）取画板、导出 SVG/PNG 与参考代码包，并用固定基准做截图对稿与逐轮修复复验。
- 写入接入检查（health、工具齐全、`review_id` 参数）、选画板规则、四种任务流程、截图与比较口径（DPR=1、不改基准、两类差异指标不互称）、停止条件、交付清单，以及与 PRD/UI 的边界；MCP 不可用时退回页面/截图并记录视觉缺口。
- `prototype-workflow.md`、`tianma-adapter.md`、`SKILL.md` 同步引用。
- 涉及文件：`SKILL.md`、`references/figma-design-source.md`（新增）、`references/prototype-workflow.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；Qoder 当前尚未注册该 MCP，需按维护人员提供的地址接入。

## 1.22.0 — 2026-12-01

- 标题编号改为钉钉自动编号：模板与规则删除手写 `3.2`、`3.2.1`；标题保留 `list/numPr`，三级显示需求序号、四级显示四段编号（如 3.2.1.1 随文档大纲而定），增删或调整需求时自动重排。
- 禁止用 `<!-- preface -->` 关闭正文编号；`preface` 只用于版本信息等不计入编号和目录的前置内容。
- 明确编号来源：单需求文档从二级标题开始时编号随文档大纲（独立文档从 1 起），放入主文档 3.2 节时随主文档层级显示。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；md2jsonml 输出 h4 且保留 list/numPr；钉钉端实际编号效果待临时文档实测后回写。

## 1.21.0 — 2026-12-01

- 新增 `references/baseline-completeness.md`：列表、表单、增删改查需求必须逐项覆盖异常态（含空态）、分页、搜索、筛选、增删改查；不涉及写「本期不涉及」及原因。文件给出每类能力的默认规则（空态与无结果态分离、分页默认条数与条件保持、搜索匹配与触发、筛选重置、删除确认与分页回退等）。
- `prd-writing-quality.md` 增加「基础能力完整性」章节与检查项；`field-definition.md` 完整性检查扩充空态、分页、搜索、筛选、CRUD 条目；`deliverables.md` 完成检查与 `tianma-adapter.md` 同步引用。
- 钉钉案例模板补充分页、搜索、筛选、空态与异常规则示例，便于照抄。
- 涉及文件：`SKILL.md`、`references/baseline-completeness.md`（新增）、`references/prd-writing-quality.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`、`references/dingtalk-prd-template.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.20.0 — 2026-12-01

- 用户操作与界面字段两张表都删除「界面」列：界面名加粗写在首列单元格（用户操作写「动作」列，界面字段写「字段名」列），其余单元格留空作分组。
- 界面原型图注缩短为不超过 15 字，只写「功能-模块-界面」，下一行紧跟对应截图，一图一段。
- 页面主流程图改用保守的 mermaid `graph LR`，节点标签只允许中文、字母、数字，禁止括号、逗号、冒号、分号、引号，每行一条 `A --> B`，降低钉钉渲染报错风险。
- 明确四级标题必须经 `dingtalk-prd-from-md` 的 md2jsonml 转换输出 h4（本地探针验证 `####` 输出 `h4` 块、mermaid 输出 `syntax:"mermaid"`），不支持把 Markdown 直接粘贴进钉钉编辑器。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.19.0 — 2026-11-30

- 页面主流程图改为 mermaid 横向流程图（`flowchart LR`），仍不做文字解释。
- 界面原型定为「一条图注 + 紧跟对应截图」，一图一段；禁止把多张截图集中堆在末尾。
- 模板两段案例同步为 mermaid 代码块与逐图截图占位。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.18.0 — 2026-11-30

- 「业务规则和约束条件」改为两列表格（规则项 / 说明），说明允许多句、单元格内可嵌编号列表；模板新增字体库业务规则示例（格式白名单、授权到期、非字体文件、服务端职责、字体分类）。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.17.0 — 2026-11-30

- 钉钉 PRD 各环节改为四级标题；「界面显示字段」更名为「界面字段」。
- 新增「业务规则和约束条件」环节，紧跟界面字段之后，写表格未讲清或需重点强调的规则（去重、上限、跳过策略、排序、状态约束）；新增可选「补充说明」（逻辑规则、表映射关系、错误码对应），删除「特殊说明」。
- 模板更新为 3.2.1、3.2.2 双案例，完整展示 功能需求描述 → 页面主流程图 → 界面原型 → 用户操作 → 界面字段 → 业务规则和约束条件 → 补充说明（可选）→ 接口说明（可选）。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.16.0 — 2026-11-30

- 纠正 1.15.0 的结构错误：用户操作与界面显示字段是两个同级并列环节，不再合并为「字段与操作定义」大章节；每个需求的固定顺序为 功能需求描述 → 页面主流程图 → 界面原型 → 用户操作 → 界面显示字段。
- `references/dingtalk-prd-template.md` 重写为案例版：两个完整需求示例（素材按货号导入、导入记录），可直接照抄替换，末尾附使用说明。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.15.0 — 2026-11-30

- 新增钉钉 PRD 模板文件 `references/dingtalk-prd-template.md`：完整骨架、用户操作表与界面字段表口径、特殊说明与接口说明边界、完整示例，所有 PRD 任务直接复制。
- 字段与操作定义细化：一张大表先写用户操作（界面、动作、显示、类型、描述），再一张大表写界面字段（界面、字段名、数据类型、长度、默认值、是否必须、约束条件说明）；一个界面占一行加粗分组，其余单元格留空。
- 接口说明仅在用户提供接口文档且已完全理解时写（方法与路径、请求/响应字段映射、失败码与前端处理）；未提供整节不写，不自造接口或字段。
- 涉及文件：`SKILL.md`、`references/dingtalk-prd-template.md`（新增）、`references/prd-writing-quality.md`、`references/field-definition.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.14.0 — 2026-11-30

- 新增钉钉文档结构契约：正文从「功能需求」开始写（二级标题 3.2），不写前置章节；每个需求（含子需求）用三级标题 3.2.N 顺序编号，子需求不跳级。
- 每个需求固定按 功能需求描述（先痛点、再分点陈述技术功能）→ 页面主流程图（不对流程图做文字说明）→ 界面原型（截图简要说明 + 内嵌图片）→ 字段与操作定义（先用户操作表，再界面字段表）的顺序写，不调序、不省略。
- 钉钉文档必须带图：正文无截图的钉钉 PRD 不交付；MD 缺图时先补齐截图，再转钉钉文档或 DOC。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.13.0 — 2026-11-29

- 明确 PRD 定位：只写目标产品的功能需求，不把原型/本地 Demo 的实现方式当作正式需求；正文不出现“本地原型实现”“原型 Demo”“前端模拟”等表述，原型仅用于讲解和视觉确认。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致。

## 1.12.0 — 2026-11-29

- 纠正 1.11.0 的表达口径：回复与 PRD 用词偏技术、准确专业，不再要求“术语配大白话”；PRD 只吸收结构大意（先结论、一段一变化、图紧挨规则、直面误区），不强制口语化解释。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/tianma-adapter.md`；用户记忆同步修正。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；残留“大白话”表述清零。

## 1.11.0 — 2026-11-29

- 融合 Vibe Learning 的学习科学方法，新增“写得易懂”写作契约（`prd-writing-quality.md`）：先结论、一段一变化、图紧挨规则、删无关标重点、真术语+大白话、直面误区、只说一次，以“评审者能复述关键规则”为理解验收标准。
- 评审包增加“常见误解 → 正确做法”对照；评审前检查增加术语解释、误区对照和复述验收项。
- 全局回复风格入技能：简洁清晰、先结论、优先表格/流程/分步等图文逻辑，少长篇连续文字。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；PRD 易懂性压力场景 PASS。

## 1.10.0 — 2026-11-29

- PRD 需要带界面截图（原型/界面截图）；截图前先与用户确认截图范围（页面、状态、标注内容），确认后再开始截图。
- 单需求 MD 暂时没有图片时，转成钉钉文档形式（新建钉钉文档最便捷）或 DOC 形式，选一种可行方案即可，便于直接粘贴进钉钉文档。
- 新建钉钉文档与覆盖一样属于外部写入，需用户明确授权；MD 转钉钉时优先新建文档交付，不覆盖既有主文档。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；截图门禁与交付形式压力场景 PASS。

## 1.9.0 — 2026-11-29

- 修正 1.8.0 产品边界：界面展示的字段是产品职责，必须逐项定义清楚——显示类型、特殊要求/约束、默认值、是否必填、上下线/启用状态、上下限（长度、数量等可验证限制）；缺口径先聊天澄清，拿不到就写建议稿并标待确认，不把字段留空不定义。
- 后端只负责数据怎么存、表结构设计（英文字段名、数据库字段类型、接口路径等）；UI 只负责高度/颜色/间距等视觉细节，两者均不写入 PRD 和字段表。
- 涉及文件：`SKILL.md`、`references/product-boundary.md`、`references/field-definition.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；字段完整定义压力场景 PASS。

## 1.8.0 — 2026-11-29

- 新增产品定义边界契约 `references/product-boundary.md`：产品只定义用户任务、业务规则、状态/权限语义、异常与用户可见文案。
- UI 细节（具体高度、颜色、间距、字号）归 UI，技术数据定义（英文字段名、字段类型、接口路径）归后端，均不写入 PRD 和字段表；拿不准时写建议稿并标待确认。
- `field-definition.md` 增加边界与输出纪律；`prd-writing-quality.md`、`deliverables.md`、`tianma-adapter.md`、`SKILL.md` 同步引用该边界；历史功能不重复赘述的规则保持不变。
- 涉及文件：`SKILL.md`、`references/product-boundary.md`（新增）、`references/field-definition.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；产品边界压力场景 PASS。

## 1.7.0 — 2026-11-29

- 新增单需求/续写文档结构口径：只写产品概述（现状痛点+产品目标）与功能需求分点（每点 1–2 句）。
- 省略与单个子需求无关的章节：版本信息、参考文档、沟通要求、性能要求、后续迭代计划；原型路径、截图和继承来源就近写在功能点或交付说明。
- 完整版式（整版发布或主文档评审）仍遵循 `prd-generator` 与主文档模板；天马适配层同步调整“参考文档表/原型链接”规则的适用范围。
- 涉及文件：`SKILL.md`、`references/prd-writing-quality.md`、`references/deliverables.md`、`references/tianma-adapter.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；单需求文档结构压力场景 PASS。

## 1.6.0 — 2026-11-29

- PRD 改为增量写作：本期正文只写新增与变化，未变化的历史功能、逻辑和文案通过已核验来源引用，不重复赘述。
- 天马 PRD 自动调用 `tianma-prd-knowledge`；任务前检查 `status`，未同步、未完成、有失败或错过计划时点时尝试 `sync`，关键规则复用前 `verify`，草稿后 `audit`。
- 明确沿用知识库既有“每周二、周五 10:00 Asia/Shanghai”同步机制，不在产品经理技能中创建重复调度；同步失败或来源失权时不得使用旧缓存作为现行规则。
- 历史对齐增加“新增、变更、继承、不涉及”分类；变更规则记录旧来源、新规则、适用范围和迁移/验收影响。
- 自我改进增加“历史内容复写”和“知识时效”返工信号；项目适配层只吸收已验证且稳定的项目事实。
- 涉及文件：`SKILL.md`、`agents/openai.yaml`、`references/workflow.md`、`references/deliverables.md`、`references/prd-writing-quality.md`、`references/evidence-alignment.md`、`references/tianma-adapter.md`、`references/self-improvement.md`。
- 验证：Skill Creator 校验通过；仓库、Codex 全局与 Qoder 全局副本一致；增量写作压力场景 PASS；增量/知识库契约静态检查通过。
- 知识同步实测：2026-11-29 补跑后 68 篇可检索、1 篇元数据更新、3 篇停用；5 篇“内容尚未就绪”、1 篇无权限，同步保持未完成状态，失败来源按规则停止作为现行规则。

## 1.5.0 — 2026-11-28

- 新增 `references/prd-writing-quality.md`：PRD 以“短而完整”为目标，重点覆盖规则、特殊/异常处理、用户易用性和具体文案，不以字数衡量质量。
- `SKILL.md` 增加 PRD 写作质量规则并在 PRD 路由中引用；`workflow.md` 与 `deliverables.md` 增加写作检查要求。
- `self-improvement.md` 增加“文字很长但规则、异常或文案缺失”的返工信号。
- 验证：Skill Creator 校验通过；仓库副本与全局副本一致。

## 1.4.0 — 2026-11-28

- 需求澄清改为聊天优先：使用 grilling 的 frontier 轮次，每轮默认 3–5 个当前可回答问题并给推荐答案，不先建问卷或澄清文档。
- `SKILL.md` 增加聊天澄清默认规则和路由说明；`workflow.md` 增加“聊天优先澄清”；`deliverables.md` 将一句话方向的默认产物改为对话内决策摘要。
- `self-improvement.md` 增加澄清方式偏好信号与“不能把方便误学成跳过澄清”的保护规则。
- 验证：Skill Creator 校验通过；仓库副本与全局副本一致。

## 1.3.0 — 2026-11-28

- 新增自我改进闭环 `references/self-improvement.md`：任务后复盘、学习分层、晋升规则、自编辑协议和周期清理。
- `SKILL.md` 增加 Self-Improvement 段和 Start Here 第 6 步；frontmatter 增加 `metadata.version`。
- `workflow.md` 增加复盘与技能进化阶段；`tianma-adapter.md` 增加项目学习落点。
- 验证：Skill Creator 校验通过；仓库副本与全局副本一致。

## 1.2.0 — 2026-11-28

- PRD 默认带前端原型/截图进行视觉确认，新增“PRD 视觉确认”门禁。
- 交付物契约增加视觉包、截图命名与存放规范；原型工作流增加视觉确认回路。
- 涉及文件：`SKILL.md`、`workflow.md`、`deliverables.md`、`prototype-workflow.md`、`tianma-adapter.md`。

## 1.1.0 — 2026-11-28

- description 加入中文 PRD 触发词，PRD 相关任务默认进入本技能。
- 增加默认入口说明与“非 PRD 单点改动”例外边界。

## 1.0.0 — 2026-11-28

- 初始版本：通用产品管理编排核心 + 天马智擎适配层。
- 包含证据账本、历史对齐、字段契约、原型工作流、评审红队与研发交接路由。
