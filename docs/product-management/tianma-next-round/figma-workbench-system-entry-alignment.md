# 天马工作台「系统入口」Figma 样式对齐记录

记录时间：2026-12-05。设计稿：`QikoVw7ORpNM94sMgRpaCH`（天马智擎）页面「工作台」画板 `2979:18398`（工作台-系统入口），Figma 版本 `2429080816553342466`。取稿链路：内网 `tianma-figma` MCP（`http://192.168.21.35:10001/mcp`）→ `figma_to_code_package(target_platform=vue)`。

注：`rRqUi2RORbhHhCnFgH2dTe` 文件过大，转码持续超过服务端 180s 限制；工作台业务画板在 `QikoVw7ORpNM94sMgRpaCH` 的「工作台」页（137 个画板），改从该文件取稿。

## 1. Figma 基准规格（从 dsl.json 实测）

| 部位 | 精确取值 |
| --- | --- |
| 页面背景 | `#F9FAFB`（rgba 249,250,251,1） |
| 顶部栏 | 高 32px |
| 左侧边栏 | 宽 246px；分组「办公 / 商品 / 直播智能工作台」；分组标题 12px `#999` |
| 侧栏菜单项 | 高 36px，间距 2px；选中态底 `#EDEEF1` 圆角 10，未选中底 `#F9FAFB` 圆角 8；图标 16×16 |
| 主内容区 | 白底，圆角 12，边框 `#EDEEF1`，尺寸 1642×1016 |
| 内容容器 | 宽 1118px |
| 标题区 | 高 60px；标题 24px `#111`，副标题 13px `#999` |
| 搜索框 | 300×32，圆角 16，边框 `#EAEAEA`，placeholder `#BEBEBE` |
| 卡片网格 | 3 列 × 362px，行/列间距 16px |
| 系统入口卡片 | 362×80，白底，圆角 16，边框 `#F1F1F1`，padding 17px 16px |
| 卡片图标 | 40×40，圆角 10，二字色块 |
| 标签 | 58×18，圆角 4，padding 5px 3px；项目管理 `#0066FF`/`#EFF6FF`、经营管理 `#8DAD00`/`#F3FDC4`、综合人事 `#C355FF`/`#FBF2FF`、财务应用 `#FF3C3C`/`#FFF1F0` |

Figma 设计稿含 20 个系统入口卡片、侧栏三组共 11 个菜单项。字体 PingFang SC（400/500/600）。

## 2. 改造范围与边界

本次只改 `frontend-mvp/src/views/SystemPortalsView.vue`，按 Figma 对齐侧栏分组结构、菜单项尺寸与配色、内容区容器、搜索框、卡片网格与卡片样式。

保留项（评审新增功能，未改动）：
- `portals` 中 11 个系统的名称、tag 分类、tag 配色、图标色、描述（含 `iconColor` 二字色块方案）。
- 侧栏「待办管理」文案、`aria-controls="merchandise-navigation"` 可折叠商品作业系统菜单。
- 既有筛选逻辑、`dingTalkApplicationUrl` 申请权限链接。

未做项：Figma 70% 以上是原型尚无的业务页面（待办统计、商品画册、下载中心、抖音/千川/短视频监控、现货补货、期货订货等），本次只复刻侧栏入口与「系统入口」页样式，不新建业务页面、不追加卡片数据（`SystemPortalsView.spec.ts` 断言锁定 11 张卡片）。

## 3. 验证

- `npx vitest run src/views/__tests__/SystemPortalsView.spec.ts`：17/17 通过。
- 1920×1080 浏览器截图与 Figma `design.png` 人工对照：侧栏分组、卡片网格、tag 配色一致。
- 未执行 `create_figma_review` / `compare_figma_review` 像素对稿：服务端需从本机 `localhost` 截图，内网服务无法访问本机端口；按 figma-review-loop「缺少能力」条款显式标注。

## 4. 本地产物

- 备份：`.backups/2026-12-05-figma-workbench-align/`（`SystemPortalsView.vue.before`、Figma `design.png`、`dsl-figma-baseline.json`）。
- 临时转码包：`tmp/figma-wb/`（design.png、dsl.json、font-report.json、切图）。
- MCP 调用脚本：`tmp/figma_mcp.py`；浏览器截图脚本：`tmp/shot.js`。
- 本地已装 Figma 技能：`~/.workbuddy/skills/` 下 `figma-review-loop`、`figma-implement-design`、`figma-visual-review`、`react-vue-H5-convert`（从内网 MCP `skills://` 分发下载）。
