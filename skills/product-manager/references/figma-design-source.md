# 天马 Figma 设计基准与对稿（tianma-figma MCP）

## 何时使用

- 做天马智擎 demo、原型或页面实现，需要参考 Figma 上的天马智擎设计组件时。
- 视觉目标只有截图或口头描述时，先找对应 Figma 画板作为基准；不要凭截图猜精确尺寸、颜色、字体或间距。

## 接入检查

- 内网远程 MCP，Streamable HTTP；地址由维护人员提供（手册示例 `http://192.168.21.35:10001/mcp`，实际以维护人员为准），可设超时 600 秒；电脑需可访问 10001 和 18081 端口，无需服务端 Figma Token。
- 2026-12-01 实测：`http://192.168.21.35:10001/mcp` 可连通（`/health` 返回 `{"ret":0,"msg":"Success"}`），服务 `tianma-figma-mcp` 2.14.5，七工具齐全；已注册为 Qoder 连接器 `tianma-figma`。本机直连 figma.com 超时，画板数据一律经 MCP 读取，不走 Figma 网页。
- 工作流返回的下载/脚本地址可能写成 `localhost:10001`，本机需替换为服务实际主机；仍无法访问时联系维护人员，不伪造下载结果。
- 先访问 `/health`，再确认七个工具齐全：
  `get_figma_workflow`、`list_figma_frames`、`figma_to_code_package`、`export_figma_assets`、`create_figma_review`、`compare_figma_review`、`get_figma_review`；其中 `figma_to_code_package` 必须包含 `review_id` 参数。
- 只出现两个工具时重连一次；仍不齐全则报告缺失能力并联系维护人员，不伪造调用结果。
- 不在提示词、技能或仓库中写 Cookie、密码、Token。

## 天马智擎设计约束（强制）

Figma 文件「天马智擎」，file_key `QikoVw7ORpNM94sMgRpaCH`（`https://www.figma.com/design/QikoVw7ORpNM94sMgRpaCH/`）。基准画布 1920×1080，全局复用统一侧边栏、顶部栏。

参考画板：工作台、数据中心、知识中心；画板数量不固定，后续新增画板同样纳入基准。常用页面 node-id：

| 页面 | node-id |
|---|---|
| 设计组件 | 104749:158263 |
| 工作台 | 103593:73743 |
| 数据中心 | 103593:73744 |
| 知识中心 | 103593:73745 |

设计强制规则：

1. 制作新页面或优化现有方案，优先复用现有画板的组件、布局、排版与交互；已封装成 Figma 组件的直接使用实例。
2. 未组件化的零散样式，从现有设计稿原样抓取使用；严禁改动字体、颜色、间距、圆角、描边等任何原有属性。
3. 只有现有设计稿完全没有对应实现时才新增设计，新增设计必须贴合系统原有视觉交互风格。

业务模块：工作台（待办、采购商品、运营数据）；数据中心（仪表盘、指标配置、指标详情）；知识中心（知识库、小智问答、文档接入、权限管理）。

失败提示：按实际需求判断是否输出「内容获取失败」「解析失败」类提示；结合报错、文档名、链接中有限信息，尽可能给出可操作的回复。

收到需求后先对照上述画板确认可复用范围，再输出设计方案；不得以「新设计」为名绕过既有组件与样式。

## 选画板

- 整文件链接不能直接当页面转码；先 `list_figma_frames` 按名称筛选，列出候选的名称、尺寸和链接。
- 多个业务含义不同的候选先让用户选择，不凭名称猜；一个具体画板对应一个页面或状态。

## 四种用法

| 任务 | 流程 |
|---|---|
| 只导出参考包 | `get_figma_workflow(task="package")` → `figma_to_code_package`（素材倍数 `[2]`）→ 返回 ZIP；ZIP 与解压文件放仓库外 |
| 实现新页面 | `create_figma_review(figma_url, page_url, state, max_rounds≤5)` 固定基准 → `export_figma_assets` 取 SVG/PNG → 代码包绑定同一 `review_id` → 按项目组件适配并保留 `data-figma-node` → 真实截图比较 → 局部修复 → `next_round` 复验 |
| 检查已有页面（只读） | `create_figma_review` → 同尺寸视口、DPR=1、`fullPage=false` 截图 → `compare_figma_review` 或 `submit_review.py` → `get_figma_review` 输出问题、证据与未核验项，不改代码 |
| 修复并复验 | 从 `get_figma_workflow(task="fix")` 开始，带 `review_id` 查历史与 `next_round`，按证据局部修复，每轮重新截图复验；达到停止条件即停 |

导出包中的 HTML 只作参考；React/Vue/移动端需按项目技术栈和组件适配，`target_platform` 不等于直接得到可上线页面。

## 截图与比较

- 状态写成 `主题/数据/选中/弹层/滚动`，如 `light/loaded/tab-overview/dialog-closed`。
- 需要登录的页面用项目 fixture 或已授权浏览器会话，不粘贴 Cookie、密码、Token。
- 视口取基准 width/height，DPR=1，固定视口截图；不拉伸、不自动裁切，不用登录页或错误页代替目标页面。
- 小图用 `compare_figma_review`；大图用 `submit_review.py` 走 HTTP 上传（PNG ≤12 MiB、1600 万像素）。
- 客户端 pixelmatch 与服务端 RGB 是两套指标，分别看趋势，不互称、不换算“还原率”；差异数字只用于定位，工具成功不等于视觉、DOM、交互或业务验收通过。

## 停止条件

| 状态 | 动作 |
|---|---|
| `awaiting_capture` | 准备并提交首轮截图 |
| `needs_revision` | 只检查则交付报告；允许修复则按证据修改并复验 |
| `pixel_match` | 当前阈值下无差异，停止自动像素修复，转项目与人工验收 |
| `stalled` | 连续两轮差异未下降，停止并报告剩余项 |
| `round_limit` | 达到轮数上限，停止并报告剩余项 |

不为继续尝试而重建同一基准会话；画板、页面 URL 或业务状态真正变化时，才为新的对应关系建独立会话。

## 交付

- 报告 `review_id`、设计版本、页面/状态、修改文件、各轮两类指标、截图与报告位置、项目检查结果、剩余问题和未核验项。
- 工具依赖安装在独立目录，不进入业务项目；不提交、不推送、不部署。
- 缺少浏览器或像素运行时时如实报告，可仅上传真实截图做服务端 RGB 比较，并注明客户端比较未执行。

## 与 PRD、原型的边界

- Figma 是设计基准：布局、组件和 Token 以画板为准；产品规则、字段、状态与文案仍以 PRD 和决策为准。
- 精确高度、颜色、字号、间距归 UI；PRD 不抄像素值，引用画板链接与截图即可。
- MCP 不可用或工具不全时，退回现有页面或截图原型，并在交付说明记录视觉验证缺口；不得声称已完成对稿。
