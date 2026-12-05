# 任务/工单管理系统 需求文档（骨架版）

| 项目 | 内容 |
| --- | --- |
| 文档编号 | TASK-REQ-2026-07-02-001 |
| 版本 | V0.1（后端骨架 / Mock 数据） |
| 需求日期 | 2026-07-02 |
| 状态 | 评审中（接口契约已可联调） |
| 关联工程 | `backend-java`（Java 17 + Spring Boot 3.2.5，内存 Mock） |
| 说明 | 本文同时充当接口契约与未来真实库的表口径依据 |

---

## 1. 背景与目标

现有 Python 原型（`backend/`）已能演示对话与工作台，但缺少一份可交付给前端与研发对齐的**任务/工单**服务契约。本次先以 Java Spring Boot 骨架落一版**结构正确、口径清晰**的服务：

- 让前端可以立刻按 REST 契约联调列表、详情、新建、改派、状态流转；
- 让研发在接真实库时**只换 Repository 实现**，Service/Controller 不动；
- 让需求评审有可执行的接口与字段口径，而不只是文字描述。

本期不做：登录鉴权、通知推送、附件、统计报表、多租户。

## 2. 角色与权限（口径）

| 角色编码 | 中文名 | 主要职责 | 本期接口体现 |
| --- | --- | --- | --- |
| ADMIN | 系统管理员 | 维护用户、下线旧入口、强制关闭任务 | `role=ADMIN`，可调用删除接口 |
| PM | 产品经理 | 拆解需求、创建任务、验收 | 常见 `creatorId` |
| DEV | 研发 | 处理任务、提交验收 | 常见 `assigneeId` |
| QA | 测试 | 缺陷类任务的负责人与回归 | 可被指派 |
| MEMBER | 普通成员 | 只处理被分配的任务 | 未指定角色时的默认值 |

约束：`role` 取值必须落在上表内，非法取值返回 400；留空按 `MEMBER` 处理。骨架阶段**不做角色鉴权**，仅做取值合法性校验。

## 3. 功能范围

| 编号 | 功能 | 本期 | 备注 |
| --- | --- | --- | --- |
| F1 | 用户分页/详情/新增/修改/删除 | ✅ | 登录名唯一（忽略大小写） |
| F2 | 任务分页/详情/新增/修改/删除 | ✅ | 支持状态、优先级、负责人、关键字过滤 |
| F3 | 任务状态流转 | ✅ | 服务端状态机校验，非法流转 409 |
| F4 | 任务分配/改派 | ✅ | 负责人必须存在；删除用户前做引用检查 |
| F5 | 列表默认按紧急程度排序 | ✅ | 优先级降序 → 更新时间降序 |
| F6 | 任务评论 | ⏳ 二期 | 字段口径已定义（§7） |
| F7 | 状态流转动态（活动流） | ⏳ 二期 | 当前仅写服务端日志 |
| F8 | 分页返回状态统计（看板角标） | ⏳ 二期 | 需新增聚合接口 |

## 4. 数据模型（表口径）

> 口径规则：主键统一 `BIGINT UNSIGNED` 自增；枚举落库存**编码字符串**（便于排查与直接改数据），不存中文；时间统一 `DATETIME`（应用侧 `LocalDateTime`，输出格式 `yyyy-MM-dd HH:mm:ss`）；逻辑删除统一 `deleted TINYINT(1)`。
>
> 当前内存实现尚未携带 `create_time/update_time`（用户表）与 `deleted` 字段，属接库时需补齐项，字段名与类型以本节为准。

### 4.1 sys_user（系统用户）

| 字段 | 类型 | 可空 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| id | BIGINT UNSIGNED | NO | AUTO_INCREMENT | 主键 |
| username | VARCHAR(32) | NO | - | 登录名，全局唯一；字母开头，允许 `._-` 与数字 |
| nickname | VARCHAR(32) | NO | - | 展示昵称，列表与卡片显示用 |
| email | VARCHAR(128) | YES | NULL | 邮箱，空串按 NULL 处理 |
| role | VARCHAR(32) | NO | 'MEMBER' | 角色编码，见 §2 |
| create_time | DATETIME | NO | CURRENT_TIMESTAMP | 创建时间 |
| update_time | DATETIME | NO | CURRENT_TIMESTAMP ON UPDATE | 更新时间 |
| deleted | TINYINT(1) | NO | 0 | 逻辑删除标记 |

索引：`UNIQUE KEY uk_user_username (username)`。

### 4.2 sys_task（任务/工单）

| 字段 | 类型 | 可空 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| id | BIGINT UNSIGNED | NO | AUTO_INCREMENT | 主键 |
| title | VARCHAR(128) | NO | - | 标题，必填，允许改后为空串以外的内容 |
| description | VARCHAR(1000) | YES | NULL | 详情描述，可清空 |
| status | VARCHAR(16) | NO | 'TODO' | `TODO/IN_PROGRESS/REVIEW/DONE/CLOSED` |
| priority | VARCHAR(16) | NO | 'MEDIUM' | `LOW/MEDIUM/HIGH/URGENT` |
| assignee_id | BIGINT UNSIGNED | NO | - | 负责人 → sys_user.id |
| creator_id | BIGINT UNSIGNED | NO | - | 创建人 → sys_user.id |
| create_time | DATETIME | NO | CURRENT_TIMESTAMP | 创建时间 |
| update_time | DATETIME | NO | CURRENT_TIMESTAMP ON UPDATE | 每次内容或状态变更后刷新 |
| deleted | TINYINT(1) | NO | 0 | 逻辑删除标记 |

索引与约束：
- `KEY idx_task_status_priority (status, priority)`：列表页与看板泳道；
- `KEY idx_task_assignee (assignee_id)`：我的任务；
- `KEY idx_task_create_time (create_time)`：按时间倒序分页；
- `CONSTRAINT fk_task_assignee FOREIGN KEY (assignee_id) REFERENCES sys_user(id)`、`fk_task_creator` 同理（骨架阶段由 Service 层校验代替）。

DDL 草案：

```sql
CREATE TABLE sys_task (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键',
  title        VARCHAR(128)    NOT NULL COMMENT '任务标题',
  description  VARCHAR(1000)   DEFAULT NULL COMMENT '任务描述',
  status       VARCHAR(16)     NOT NULL DEFAULT 'TODO' COMMENT '状态编码',
  priority     VARCHAR(16)     NOT NULL DEFAULT 'MEDIUM' COMMENT '优先级编码',
  assignee_id  BIGINT UNSIGNED NOT NULL COMMENT '负责人用户ID',
  creator_id   BIGINT UNSIGNED NOT NULL COMMENT '创建人用户ID',
  create_time  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  update_time  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  deleted      TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '逻辑删除：0未删 1已删',
  PRIMARY KEY (id),
  KEY idx_task_status_priority (status, priority),
  KEY idx_task_assignee (assignee_id),
  KEY idx_task_create_time (create_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='任务/工单表';
```

## 5. 状态机

```mermaid
stateDiagram-v2
    [*] --> TODO
    TODO --> IN_PROGRESS
    TODO --> CLOSED
    IN_PROGRESS --> REVIEW
    IN_PROGRESS --> TODO
    IN_PROGRESS --> CLOSED
    REVIEW --> DONE
    REVIEW --> IN_PROGRESS
    REVIEW --> TODO
    REVIEW --> CLOSED
    DONE --> IN_PROGRESS
    DONE --> CLOSED
    CLOSED --> [*]
```

| 当前状态 | 中文名 | 允许流转到 | 业务含义 |
| --- | --- | --- | --- |
| TODO | 待办 | IN_PROGRESS、CLOSED | 开始处理，或确认不做直接关闭 |
| IN_PROGRESS | 进行中 | REVIEW、TODO、CLOSED | 提交验收、退回待办、中途作废 |
| REVIEW | 待验收 | DONE、IN_PROGRESS、TODO、CLOSED | 验收通过、继续修改、退回重排、作废 |
| DONE | 已完成 | IN_PROGRESS、CLOSED | 验收打回（返工）或归档关闭 |
| CLOSED | 已关闭 | 无（终态） | 需再处理请新建任务，避免历史口径被污染 |

校验规则：
1. 流转到**自身**返回 400（`任务已处于「进行中」状态，无需重复流转`）；
2. 违反上表返回 **409**，并在 `msg` 中回显当前可选状态，前端可直接渲染候选按钮；
3. 新建任务状态**只能为 TODO**，其他取值 400；推进必须走流转接口；
4. 任何流转都刷新 `update_time`，并输出服务端日志（二期落 `sys_task_activity`）。

响应中 `nextStatuses` 字段即当前状态的合法后继集合，空数组代表终态。

## 6. 优先级与分配规则

优先级：`LOW(1) < MEDIUM(2) < HIGH(3) < URGENT(4)`，数字为排序权重 `weight`；`tone` 为前端展示档位（info/normal/warning/danger），避免各处硬编码颜色。

| 优先级 | 建议响应时限（SLA，仅口径） |
| --- | --- |
| URGENT | 当日响应，阻塞发布需升级 |
| HIGH | 当周处理 |
| MEDIUM | 排入下个迭代 |
| LOW | 有空档时处理 |

分配规则：
1. `assigneeId`、`creatorId` 必须是已存在用户，否则 400（`负责人不存在，id=9`）；
2. 改派通过 `PUT /api/tasks/{id}` 传 `assigneeId` 完成，不改变状态；
3. 一个任务只有一个负责人（多协作人属二期）；
4. 删除用户时若仍是任务负责人或创建人，返回 **409** 并给出关联任务数，杜绝列表出现"无主"数据。

## 7. 评论与动态（二期口径预定义）

本期未实现，但字段与接口先定口径，避免二次改表。

### 7.1 sys_task_comment（任务评论）

| 字段 | 类型 | 可空 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| id | BIGINT UNSIGNED | NO | AUTO_INCREMENT | 主键 |
| task_id | BIGINT UNSIGNED | NO | - | 所属任务 |
| user_id | BIGINT UNSIGNED | NO | - | 评论人 |
| content | VARCHAR(500) | NO | - | 正文，不支持富文本 |
| parent_id | BIGINT UNSIGNED | YES | NULL | 回复某条评论，仅支持一层 |
| create_time | DATETIME | NO | CURRENT_TIMESTAMP | 评论时间 |
| deleted | TINYINT(1) | NO | 0 | 逻辑删除 |

规划接口：`GET /api/tasks/{id}/comments`、`POST /api/tasks/{id}/comments`、`DELETE /api/comments/{commentId}`。

### 7.2 sys_task_activity（流转动态）

| 字段 | 类型 | 可空 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| id | BIGINT UNSIGNED | NO | AUTO_INCREMENT | 主键 |
| task_id | BIGINT UNSIGNED | NO | - | 所属任务 |
| operator_id | BIGINT UNSIGNED | NO | - | 操作人 |
| from_status | VARCHAR(16) | YES | NULL | 变更前状态，创建时为 NULL |
| to_status | VARCHAR(16) | NO | - | 变更后状态 |
| remark | VARCHAR(200) | YES | NULL | 对应现有流转接口的 `remark` 入参 |
| create_time | DATETIME | NO | CURRENT_TIMESTAMP | 发生时间 |

## 8. 接口契约草案

### 8.1 通用约定

- 统一响应体（HTTP 状态码恒为 200，结果看 `code`）：

```json
{ "code": 200, "msg": "success", "success": true, "data": {} }
```

- 分页响应 `data`：`{ "list": [], "total": 6, "pageNum": 1, "pageSize": 10 }`
- 分页入参：`pageNum` 默认 1（≥1），`pageSize` 默认 10（1~100）
- 枚举入参用编码字符串，大小写不敏感
- 错误码：`400` 参数/规则不满足、`404` 资源不存在、`405` 方法不匹配、`409` 数据冲突（重名、非法流转、关联占用）、`500` 未预期异常

### 8.2 用户 `/api/users`

| 方法 | 路径 | 说明 | 关键入参 | 出参 |
| --- | --- | --- | --- | --- |
| GET | /api/users | 分页查询 | pageNum、pageSize、keyword（登录名/昵称）、role | `PageResult<UserVO>` |
| GET | /api/users/{id} | 详情 | - | `UserVO` |
| POST | /api/users | 新增 | username、nickname、email、role | `UserVO` |
| PUT | /api/users/{id} | 修改（整体覆盖） | 同新增 | `UserVO` |
| DELETE | /api/users/{id} | 删除 | - | null（关联任务时 409） |

`UserVO`：`id, username, nickname, email, role, roleLabel`。

### 8.3 任务 `/api/tasks`

| 方法 | 路径 | 说明 | 关键入参 | 出参 |
| --- | --- | --- | --- | --- |
| GET | /api/tasks | 分页查询 | pageNum、pageSize、status、priority、assigneeId、keyword | `PageResult<TaskVO>` |
| GET | /api/tasks/{id} | 详情 | - | `TaskVO` |
| POST | /api/tasks | 新增 | title、description、status(仅 TODO)、priority、assigneeId、creatorId | `TaskVO` |
| PUT | /api/tasks/{id} | 修改内容与负责人 | title、description、priority、assigneeId（后三者留空不改） | `TaskVO` |
| PATCH | /api/tasks/{id}/status | 状态流转 | status（必填）、remark（≤200） | `TaskVO` |
| DELETE | /api/tasks/{id} | 删除 | - | null |

`TaskVO`：`id, title, description, status, statusLabel, priority, priorityLabel, priorityTone, assigneeId, assigneeName, creatorId, creatorName, createTime, updateTime, nextStatuses`。

示例：`GET /api/tasks/3`

```json
{
  "code": 200,
  "msg": "success",
  "success": true,
  "data": {
    "id": 3,
    "title": "会话搜索懒加载重复请求",
    "description": "快速输入关键字时会并发多次分页请求，需要加防抖与请求序号丢弃旧结果。",
    "status": "IN_PROGRESS",
    "statusLabel": "进行中",
    "priority": "URGENT",
    "priorityLabel": "紧急",
    "priorityTone": "danger",
    "assigneeId": 3,
    "assigneeName": "陈默",
    "creatorId": 1,
    "creatorName": "朝暮",
    "createTime": "2026-07-01 08:45:00",
    "updateTime": "2026-07-02 09:10:00",
    "nextStatuses": ["TODO", "REVIEW", "CLOSED"]
  }
}
```

非法流转示例：`PATCH /api/tasks/6/status {"status":"DONE"}`（任务 6 为 CLOSED）

```json
{ "code": 409, "msg": "不允许从「已关闭」流转到「已完成」，该任务已处于终态", "success": false, "data": null }
```

## 9. 种子数据（演示基线）

| 用户 ID | 登录名 | 昵称 | 角色 |
| --- | --- | --- | --- |
| 1 | zhaomu | 朝暮 | ADMIN |
| 2 | linke | 林可 | PM |
| 3 | chenmo | 陈默 | DEV |

| 任务 ID | 标题 | 状态 | 优先级 | 负责人 / 创建人 |
| --- | --- | --- | --- | --- |
| 1 | 字体库支持按货号批量导入 | TODO | HIGH | 陈默 / 林可 |
| 2 | 素材库抽屉标题文案复核 | TODO | LOW | 陈默 / 林可 |
| 3 | 会话搜索懒加载重复请求 | IN_PROGRESS | URGENT | 陈默 / 朝暮 |
| 4 | 专家市场权限图标位置调整 | REVIEW | MEDIUM | 陈默 / 林可 |
| 5 | 知识中心同步记录补充耗时列 | DONE | MEDIUM | 陈默 / 林可 |
| 6 | 旧版工单入口下线 | CLOSED | LOW | 朝暮 / 朝暮 |

覆盖校验：5 种状态、4 档优先级各至少 1 条，`CLOSED` 用于演示终态拒绝流转，`DONE` 用于演示验收打回。

## 10. 架构与代码分层

```
controller  →  service(+impl)  →  repository.mock  →  domain
      ↘              ↘
       common(Result/PageResult/全局异常)   dto(Request/VO)
```

- `CrudLikeRepository<T,ID>`：save/findById/list/page/update/delete，是替换真实持久层的唯一契约面；
- `AbstractInMemoryRepository<T>`：`ConcurrentHashMap` 存储 + `AtomicLong` 自增主键 + 过滤/排序/分页公共逻辑；显式写入主键时同步前移序列，避免与种子数据冲突；
- `service.impl`：唯一性、存在性、状态机校验与 VO 装配（负责人姓名在此解析）；
- `controller`：只做参数绑定与 `Result` 包装，不含业务判断。

### 10.1 Mock 与真实实现的差距（接库时需处理）

1. 无鉴权：`creatorId` 由前端传入，接入登录后应改为从令牌解析，并补角色级权限校验；
2. 无逻辑删除：当前 `DELETE` 为物理删除，真实库需改 `deleted=1` 并保留历史；
3. 无流转记录：`remark` 仅写日志，需落 `sys_task_activity`；
4. 无并发控制：内存实现不做乐观锁，真实库需按 `update_time` 或 `version` 字段防覆盖；
5. 排序为全量内存排序：数据量上来后必须下推到 SQL；
6. 重启丢数据：演示前需重新执行写操作，或改用真实库/H2。

## 11. 运行与验证

```bash
# 编译打包
mvn -f backend-java/pom.xml clean package
# 启动（默认 8080）
mvn -f backend-java/pom.xml spring-boot:run
# 或运行 jar
java -jar backend-java/target/backend-0.0.1-SNAPSHOT.jar
# 接口文档
start http://localhost:8080/swagger-ui.html
```

冒烟用例（PowerShell）：

```powershell
Invoke-RestMethod "http://localhost:8080/api/tasks?pageSize=3&priority=URGENT"   # 命中 1 条
Invoke-RestMethod -Method Patch -Uri "http://localhost:8080/api/tasks/1/status" `
  -ContentType "application/json" -Body '{"status":"IN_PROGRESS","remark":"开始处理"}'   # code 200
Invoke-RestMethod -Method Patch -Uri "http://localhost:8080/api/tasks/1/status" `
  -ContentType "application/json" -Body '{"status":"DONE"}'                              # code 409
Invoke-RestMethod -Method Delete "http://localhost:8080/api/users/3"                      # code 409（被任务引用）
```

验收要点：
- [ ] `GET /api/tasks` 返回 6 条，首条优先级为 URGENT；
- [ ] 任务 6（CLOSED）任何流转请求返回 409；
- [ ] 任务 5（DONE）可流回 IN_PROGRESS（验收打回）；
- [ ] 新增用户 `username` 与已有登录名大小写不同但同名 → 409；
- [ ] 删除任务 3 的负责人（用户 3）→ 409，先改派再删除 → 200；
- [ ] 所有响应均为 `Result` 结构，异常响应 `data` 为 null 且不泄露堆栈。

## 12. 环境与交付状态记录

- 约定版本：Java 17、Spring Boot 3.2.5、Maven 单模块、springdoc-openapi 2.3.0；`application.yml` 刻意不含 datasource/MyBatis 配置。
- **交付时机环境缺口**：本次交付机器未安装 JDK 17 与 Maven（`java`/`mvn` 均不可用，`~/.m2` 不存在），因此上述编译与冒烟用例**未在本机执行**，代码以分层与口径自查方式交付。首次在有 JDK+Maven 的环境执行 `mvn clean package` 时如遇依赖下载或版本问题，需回填至本节。
- 现有 Python `backend/` 目录未做任何改动，两套服务互不影响。
