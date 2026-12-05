# 任务/工单管理系统 · 后端骨架（内存 Mock 演示版）

一个用于**产品演示**的 Spring Boot 后端骨架，覆盖“用户管理”与“任务/工单管理”两条全链路 REST 接口。
所有数据驻留在内存（`ConcurrentHashMap`），**不连接任何数据库**，应用重启后自动回到种子数据状态，无任何持久化副作用。

- 技术栈：Java 17 + Spring Boot 3.2.5 + Maven + springdoc-openapi 2.3.0
- 包根：`com.tianma.backend`
- 统一返回契约：所有接口返回 `Result<T>`，HTTP 状态码恒为 `200`，真实结果由响应体的 `code` / `success` 字段表达
- 默认端口：`8080`

---

## ⚠️ 环境说明（务必先读）

> **本机缺少 JDK 17 与 Maven（`java` / `mvn` 均不可用），且不允许联网安装。**
>
> 因此以下两项**未在本机做过运行时验证**，仅通过静态代码自查保证正确性：
> 1. `mvn compile` 编译验证；
> 2. 应用启动后访问 `/swagger-ui.html`、`/v3/api-docs` 的联调验证。
>
> `docs/api/openapi.json` 是**依据控制器注解与接口签名手工编写**的，结构力求与运行时一致，但组件 schema 命名等细节**不保证与 springdoc 自动导出完全相同**。
> **待 JDK 17 与 Maven 就绪后，请以运行时 `GET /v3/api-docs` 的输出重新导出并覆盖该文件。**

在具备 JDK 17 + Maven 的环境上，本骨架应可直接 `mvn spring-boot:run` 启动。

---

## 项目结构

```
backend-java/
├── pom.xml                                   # Maven 构建（Spring Boot 3.2.5 parent + web/validation/springdoc）
├── README.md                                 # 本文件
├── docs/
│   ├── 2026-07-02/task/requirement.md        # 需求文档（业务规则、状态机、字段口径、接口契约草案）
│   └── api/openapi.json                      # OpenAPI 3.0 文档（手工生成，见上方环境说明）
└── src/main/
    ├── java/com/tianma/backend/
    │   ├── BackendApplication.java           # 启动类
    │   ├── common/                           # 公共层
    │   │   ├── Result.java                   # 统一响应包装 {code,msg,data,success}
    │   │   ├── PageResult.java               # 分页容器 {list,total,pageNum,pageSize}
    │   │   ├── ResultCode.java               # 状态码常量（200/400/404/405/409/500）
    │   │   ├── BusinessException.java        # 业务异常（notFound/badRequest/conflict）
    │   │   ├── GlobalExceptionHandler.java   # 全局异常收敛为 Result（HTTP 恒 200）
    │   │   └── KeywordMatcher.java           # 关键字匹配工具
    │   ├── config/
    │   │   └── OpenApiConfig.java            # @OpenAPIDefinition 文档元信息
    │   ├── controller/                       # 控制层（REST）
    │   │   ├── SysUserController.java        # /api/users
    │   │   └── SysTaskController.java        # /api/tasks
    │   ├── domain/                           # 领域模型
    │   │   ├── User.java                     # 用户 + 角色常量
    │   │   ├── Task.java                     # 任务
    │   │   ├── TaskStatus.java               # 状态枚举 + 状态机流转规则
    │   │   └── TaskPriority.java             # 优先级枚举（weight/label/tone）
    │   ├── dto/                              # 请求/响应对象
    │   │   ├── UserCreateRequest.java / UserVO.java
    │   │   ├── TaskCreateRequest.java / TaskUpdateRequest.java
    │   │   ├── TaskStatusChangeRequest.java / TaskVO.java
    │   ├── repository/mock/                  # 内存 Mock 仓库（唯一“数据源”）
    │   │   ├── CrudLikeRepository.java       # CRUD 契约接口
    │   │   ├── AbstractInMemoryRepository.java  # 主键自增 / 排序 / 分页公共实现
    │   │   ├── InMemoryUserRepository.java   # 播种 3 用户
    │   │   ├── InMemoryTaskRepository.java   # 播种 6 任务
    │   │   └── MockSeedData.java             # 用户主键常量（跨仓库引用约定）
    │   └── service/                          # 服务层（校验 + 业务规则）
    │       ├── SysUserService.java / SysTaskService.java
    │       └── impl/SysUserServiceImpl.java / SysTaskServiceImpl.java
    └── resources/application.yml             # 端口、Jackson、springdoc 配置（无 datasource）
```

分层调用链：`Controller → Service → Repository(mock)`；领域模型 `domain` 与传输对象 `dto` 分离，`VO` 负责装配前端展示字段（角色/状态/优先级中文名、后继状态等）。

---

## 启动方式

任选其一（均需 JDK 17 + Maven；本骨架不依赖数据库）：

**1) Maven 命令行**
```bash
mvn -f backend-java/pom.xml spring-boot:run
```

**2) IDE 直接运行**
以 `BackendApplication`（`src/main/java/com/tianma/backend/BackendApplication.java`）为入口 Run/Debug 即可。

启动后可访问：
| 入口 | 地址 |
| --- | --- |
| Swagger UI | http://localhost:8080/swagger-ui.html （自动跳转 `/swagger-ui/index.html`） |
| OpenAPI JSON | http://localhost:8080/v3/api-docs |

> 应用层会打印两行种子日志：`用户内存仓库初始化完成，种子数据 3 条` 与 `任务内存仓库初始化完成，种子数据 6 条`。

---

## 接口列表

统一返回体 `Result<T>`：`{ "code": 200, "msg": "success", "success": true, "data": { ... } }`。

### 用户管理 `/api/users`（tag：用户管理）
| 方法 | 路径 | operationId | 说明 | 失败码（在 body.code） |
| --- | --- | --- | --- | --- |
| GET | `/api/users` | `pageUsers` | 分页查询，支持 `pageNum`/`pageSize`/`keyword`/`role`，按 ID 升序 | 400（角色非法） |
| GET | `/api/users/{id}` | `getUserById` | 查询详情（含角色中文名） | 404 |
| POST | `/api/users` | `createUser` | 新增，登录名全局唯一（忽略大小写），角色留空默认 MEMBER | 400（校验）/ 409（重名） |
| PUT | `/api/users/{id}` | `updateUser` | 整体覆盖可编辑字段，复用新增请求体 | 400 / 404 / 409 |
| DELETE | `/api/users/{id}` | `deleteUser` | 删除；仍作为负责人或创建人关联任务时拒绝 | 404 / 409（被引用） |

### 任务管理 `/api/tasks`（tag：任务管理）
| 方法 | 路径 | operationId | 说明 | 失败码（在 body.code） |
| --- | --- | --- | --- | --- |
| GET | `/api/tasks` | `pageTasks` | 分页查询，支持 `status`/`priority`/`assigneeId`/`keyword`，默认按优先级降序、更新时间降序 | 400（枚举非法） |
| GET | `/api/tasks/{id}` | `getTaskById` | 查询详情，`nextStatuses` 返回当前状态可流转的目标状态 | 404 |
| POST | `/api/tasks` | `createTask` | 新增，初始状态固定 TODO，负责人/创建人必须存在 | 400 |
| PUT | `/api/tasks/{id}` | `updateTask` | 改内容与分配，不改状态；`priority`/`assigneeId` 留空表示保持原值 | 400 / 404 |
| PATCH | `/api/tasks/{id}/status` | `changeTaskStatus` | 状态流转，严格走服务端状态机校验 | 400（空/无变化）/ 404 / 409（非法流转） |
| DELETE | `/api/tasks/{id}` | `deleteTask` | 物理删除（演示实现） | 404 |

### 状态机（`TaskStatus`）
```
TODO ──▶ IN_PROGRESS ──▶ REVIEW ──▶ DONE ──▶ CLOSED
  ▲            │            │          │
  └────────────┴────────────┘          │（DONE→IN_PROGRESS 表示验收打回）
CLOSED 为终态，不允许再流转（需重开请新建任务）。
```
每个状态允许的后继：
- `TODO` → `IN_PROGRESS` / `CLOSED`
- `IN_PROGRESS` → `REVIEW` / `TODO` / `CLOSED`
- `REVIEW` → `DONE` / `IN_PROGRESS` / `TODO` / `CLOSED`
- `DONE` → `CLOSED` / `IN_PROGRESS`
- `CLOSED` → （无，终态）

---

## 内存 Mock 数据

启动时由 `InMemoryUserRepository` / `InMemoryTaskRepository` 播种，重启即恢复。任务的 `assigneeId` / `creatorId` 一律引用 `MockSeedData` 中的用户主键，保证列表页渲染出的负责人姓名不为空。

### 种子用户（3 条）
| id | username | nickname | role | 角色中文名 |
| --- | --- | --- | --- | --- |
| 1 | `zhaomu` | 朝暮 | ADMIN | 系统管理员 |
| 2 | `linke` | 林可 | PM | 产品经理 |
| 3 | `chenmo` | 陈默 | DEV | 研发 |

> 角色全集：`ADMIN` / `PM` / `DEV` / `QA` / `MEMBER`（未指定时默认 `MEMBER`）。

### 种子任务（6 条，覆盖全部 5 种状态与全部 4 种优先级）
| id | 标题 | 状态 | 优先级 | 负责人 | 创建人 |
| --- | --- | --- | --- | --- | --- |
| 1 | 字体库支持按货号批量导入 | TODO（待办） | HIGH（高） | 陈默(3) | 林可(2) |
| 2 | 素材库抽屉标题文案复核 | TODO（待办） | LOW（低） | 陈默(3) | 林可(2) |
| 3 | 会话搜索懒加载重复请求 | IN_PROGRESS（进行中） | URGENT（紧急） | 陈默(3) | 朝暮(1) |
| 4 | 专家市场权限图标位置调整 | REVIEW（待验收） | MEDIUM（中） | 陈默(3) | 林可(2) |
| 5 | 知识中心同步记录补充耗时列 | DONE（已完成） | MEDIUM（中） | 陈默(3) | 林可(2) |
| 6 | 旧版工单入口下线 | CLOSED（已关闭） | LOW（低） | 朝暮(1) | 朝暮(1) |

- 状态覆盖：TODO ×2、IN_PROGRESS ×1、REVIEW ×1、DONE ×1、CLOSED ×1（5/5 全覆盖）
- 优先级覆盖：URGENT ×1、HIGH ×1、MEDIUM ×2、LOW ×2（4/4 全覆盖）
- 任务 id 由内存仓库自增分配（种子保存时 id 为空，按保存顺序得到 1~6）；时间字段固定，保证演示输出可复现。

---

## 后续接入真实数据库的替换点

骨架刻意不配置 `spring.datasource` / MyBatis / JPA，接入真实库时按以下顺序替换，**Service 与 Controller 无需改动**（校验与业务规则都收敛在 Service 层）：

1. **仓库层（核心替换点）**：`repository/mock` 下的 `InMemoryUserRepository`、`InMemoryTaskRepository` 改为 MyBatis Mapper 或 JPA Repository。二者当前实现 `CrudLikeRepository<T, Long>` 契约（`save/findById/list/page/update/delete`），替换实现只需保持同名方法语义；`SysUserServiceImpl` 对 `findByUsername`、`countByUserId` 的依赖需在真实仓储中补齐对应查询。
2. **主键与时间**：`AbstractInMemoryRepository` 的 `Long` 自增主键与真实库 `BIGINT AUTO_INCREMENT` 口径一致，可直接由数据库生成；`createTime`/`updateTime` 建议迁移到数据库默认值或审计（`@CreatedDate`/`@LastModifiedDate` 或触发器）。
3. **依赖注入**：Service 当前直接依赖具体 `InMemory*Repository` 类型，替换时建议改为依赖 `CrudLikeRepository` 或新建接口，降低耦合。
4. **鉴权上下文**：`TaskCreateRequest` 的 `creatorId` 目前由调用方显式传入；接入登录鉴权后应改为从安全上下文注入，禁止前端伪造创建人。
5. **删除语义**：`deleteTask` 当前为物理删除，真实库建议改逻辑删除并保留状态流转记录（`TaskStatusChangeRequest.remark` 现已仅写入日志，可沉淀为任务动态表）。
6. **配置**：`application.yml` 增加数据源、连接池与 MyBatis/JPA 相关配置；生产环境关闭或保护 `swagger-ui`。

---

## 相关文档

- 需求与接口契约草案：[docs/2026-07-02/task/requirement.md](docs/2026-07-02/task/requirement.md)
- OpenAPI 3.0 文档（手工生成，运行时请重新导出覆盖）：[docs/api/openapi.json](docs/api/openapi.json)
