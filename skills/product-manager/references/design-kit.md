# 设计底座（Design Kit）

原型先用现成组件拼，再谈页面结构。手写全新按钮、下拉框、表格或弹窗，视为原型不合格。

## 位置

仓库：`frontend-mvp`（天马项目根目录下的前端工程）。

| 内容 | 路径 |
|---|---|
| Token | `src/design/tokens.css` |
| 类型 | `src/design/types.ts` |
| 组件 | `src/design/components/` |
| 列表页骨架 | `src/design/skeletons/ListPage.vue` |
| 统一出口 | `src/design/index.ts` |
| 演示页 | `design-kit/index.html` + `design-kit/Demo.vue` |
| 规范扫描 | `scripts/check-design.mjs`（`pnpm lint:design`） |

演示页：`pnpm dev` 后打开 `http://localhost:5176/PORTL/design-kit/index.html`（以 vite 实际 base 为准）。演示页不经过登录守卫，所有组件状态可逐项核对。

## 使用规则

1. 新页面先判断能否用 `ListPage` 骨架：标题 + 主操作 + 标签页 + 搜索/筛选 + 表格 + 分页。能套就套，只替换列、数据和 `@create`。
2. 任何按钮、输入框、下拉框、表格、标签页、弹窗/抽屉、状态标签，必须用 `src/design/components` 里的组件；禁止原生 `<select>`、手写下拉浮层、自拟按钮样式。
3. 颜色、字号、间距、圆角、阴影、层级只允许用 `tokens.css` 的 `--tm-*` 变量；组件内不写十六进制色值和魔法数字间距。
4. 组件不够用时，先在 `src/design/components` 扩展（沿用 Token、沿用 BEM 类名），再在 `design-kit/Demo.vue` 补状态示例，最后跑 `pnpm lint:design`。不要在业务页面里做一次性私有组件。
5. 业务页面只负责组合组件和数据；页面级布局间距用 4/8/12/16/24/32 六档，区块之间优先 16 或 24。
6. 原型改完必须实际打开页面截图核对：弹窗、抽屉、下拉浮层、禁用态、空态、窄屏。没有截图不宣称视觉通过。

## Token 速查

| 类别 | 取值 |
|---|---|
| 文字 | `--tm-color-text` #111 · `-2` #666 · `-3` #999 · `-disabled` #bebebe |
| 背景 | `--tm-color-bg` #f7f7f7 · `surface` #fff · `subtle` #fafafa · `hover` #f2f2f2 · `active` #e7e7e7 |
| 描边 | `border` #e7e7e7 · `border-strong` #dfe2e6 · `divider` #f0f0f0 |
| 主色 | `primary` #0066ff · `primary-hover` #0052cc · `primary-active` #0047b3 · `primary-soft` #eff6ff · `primary-border` #b8d4ff |
| 语义 | `danger` #d9363e · `success` #0f9d58 · `warning` #b26a00 及各 `-soft` |
| 字号 | `--tm-font-size-12/14/16/24` |
| 行高 | `--tm-line-20/22/24/32` |
| 字重 | `--tm-weight-regular/medium/semibold` |
| 间距 | `--tm-space-4/8/12/16/24/32`，只有这六档 |
| 圆角 | `--tm-radius-4/8/10/12/24` |
| 控件高 | `--tm-control-sm` 32 · `-md` 36 · `-lg` 40 |
| 阴影 | `--tm-shadow-card` · `--tm-shadow-popover` |
| 层级 | `--tm-z-dropdown` 1000 · `--tm-z-modal` 1100 |
| 动效 | `--tm-motion-fast` 160ms · `--tm-focus-ring` |

## 组件与关键属性

| 组件 | 用法 | 关键约束 |
|---|---|---|
| `TmButton` | `variant="primary｜secondary｜ghost｜danger"` `size="sm｜md｜lg"` `loading` `disabled` `block` | 图标放 `#icon` 插槽；只有一个主按钮 |
| `TmInput` | `v-model` `placeholder` `invalid` `clearable` `disabled`；插槽 `prefix`/`suffix` | 必填错误用 `invalid`，不要页面里自己描红 |
| `TmSelect` | `v-model` `:options`（`{label,value,disabled?}`）`placeholder` `invalid` `disabled` | 自定义 listbox，支持方向键/Enter/Esc；禁止原生 select |
| `TmTable` | `:columns`（`key,title,width,align`）`:rows` `row-key` `loading` `empty-text` | 列内容用 `#cell-<key>`；状态列配 `TmTag` |
| `TmTabs` | `:items`（`label,value,disabled?`）`v-model` | 下划线 2px 主色，不另做胶囊样式 |
| `TmDialog` | `v-model:open` `mode="modal｜drawer"` `title`；插槽 `header`/`default`/`footer` | 已含遮罩、Esc 关闭、焦点管理、动效；不要另写遮罩 |
| `TmTag` | `tone="neutral｜primary｜success｜warning｜danger"` | 状态色只从语义 Token 取 |
| `ListPage` | `title` `:rows` `:total` `@create` | 默认值仅用于演示；真实页面必须传真实数据 |

## 文案纪律

- 界面只放产品运行时用户会看到的字。删掉“本页展示…”“示例说明”“点击这里”“demo”“待补充”等元叙述。
- 标题下不堆解释性小字；一个区块最多一行辅助说明，且必须有真实产品用途（如筛选口径、风险提示）。
- 按钮文案用动词短语（新建项目、提交审核、导出列表），不写“确定/提交”以外的模糊词；同一动作全文同名。
- 空态、错误态、权限态给下一步动作，不只说“暂无数据”。

## 校验

```bash
cd frontend-mvp
pnpm lint:design   # 十六进制色值、原生 select、白名单外 px 间距/尺寸
pnpm exec vue-tsc --noEmit  # 只看 src/design 下是否有报错
```

`lint:design` 报错时改组件或加 Token，不要加豁免注释绕过。
