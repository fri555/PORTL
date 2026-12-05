package com.tianma.backend.controller;

import com.tianma.backend.common.PageResult;
import com.tianma.backend.common.Result;
import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;
import com.tianma.backend.dto.TaskCreateRequest;
import com.tianma.backend.dto.TaskStatusChangeRequest;
import com.tianma.backend.dto.TaskUpdateRequest;
import com.tianma.backend.dto.TaskVO;
import com.tianma.backend.service.SysTaskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 任务 / 工单管理接口。
 *
 * <p>内容与分配关系走 {@code PUT /api/tasks/{id}}，状态变更单独走
 * {@code PATCH /api/tasks/{id}/status}，确保所有状态流转都经过服务端状态机校验。
 */
@Tag(name = "任务管理", description = "任务的分页、详情、新增、修改、删除与状态流转")
@Validated
@RestController
@RequestMapping("/api/tasks")
public class SysTaskController {

    private final SysTaskService taskService;

    public SysTaskController(SysTaskService taskService) {
        this.taskService = taskService;
    }

    /**
     * 分页查询任务。
     *
     * @param pageNum    页码
     * @param pageSize   每页条数
     * @param status     状态过滤
     * @param priority   优先级过滤
     * @param assigneeId 负责人过滤
     * @param keyword    关键字，匹配标题或描述
     * @return 任务分页结果
     */
    @Operation(summary = "分页查询任务", description = "默认按优先级降序、更新时间降序排列，可用于列表页与看板泳道")
    @GetMapping
    public Result<PageResult<TaskVO>> page(
            @Parameter(description = "页码，从 1 开始") @RequestParam(defaultValue = "1")
            @Min(value = 1, message = "pageNum 最小为 1") int pageNum,
            @Parameter(description = "每页条数，1~100") @RequestParam(defaultValue = "10")
            @Min(value = 1, message = "pageSize 最小为 1")
            @Max(value = 100, message = "pageSize 最大为 100") int pageSize,
            @Parameter(description = "按状态过滤") @RequestParam(required = false) TaskStatus status,
            @Parameter(description = "按优先级过滤") @RequestParam(required = false) TaskPriority priority,
            @Parameter(description = "按负责人 ID 过滤") @RequestParam(required = false) Long assigneeId,
            @Parameter(description = "关键字，匹配标题或描述") @RequestParam(required = false) String keyword) {
        return Result.ok(taskService.pageTasks(pageNum, pageSize, status, priority, assigneeId, keyword));
    }

    /**
     * 查询任务详情。
     *
     * @param id 任务 ID
     * @return 任务信息，含可流转的后继状态
     */
    @Operation(summary = "查询任务详情", description = "响应中的 nextStatuses 即当前状态下允许流转的目标状态")
    @GetMapping("/{id}")
    public Result<TaskVO> detail(@Parameter(description = "任务 ID") @PathVariable Long id) {
        return Result.ok(taskService.getTask(id));
    }

    /**
     * 新增任务。
     *
     * @param request 请求体
     * @return 新增后的任务信息
     */
    @Operation(summary = "新增任务", description = "初始状态固定为 TODO；负责人与创建人必须是已存在的用户")
    @PostMapping
    public Result<TaskVO> create(@Valid @RequestBody TaskCreateRequest request) {
        return Result.ok(taskService.createTask(request));
    }

    /**
     * 修改任务内容与负责人。
     *
     * @param id      任务 ID
     * @param request 请求体
     * @return 修改后的任务信息
     */
    @Operation(summary = "修改任务", description = "不改变状态；priority、assigneeId 留空表示保持原值，描述传空串表示清空")
    @PutMapping("/{id}")
    public Result<TaskVO> update(@Parameter(description = "任务 ID") @PathVariable Long id, @Valid @RequestBody TaskUpdateRequest request) {
        return Result.ok(taskService.updateTask(id, request));
    }

    /**
     * 流转任务状态。
     *
     * @param id      任务 ID
     * @param request 目标状态与备注
     * @return 流转后的任务信息
     */
    @Operation(summary = "流转任务状态",
            description = "非法流转返回 409 并提示可选状态；DONE→IN_PROGRESS 表示验收打回，CLOSED 为终态")
    @PatchMapping("/{id}/status")
    public Result<TaskVO> changeStatus(@Parameter(description = "任务 ID") @PathVariable Long id,
                                       @Valid @RequestBody TaskStatusChangeRequest request) {
        return Result.ok(taskService.changeStatus(id, request));
    }

    /**
     * 删除任务。
     *
     * @param id 任务 ID
     * @return 空数据的成功响应
     */
    @Operation(summary = "删除任务", description = "演示实现为物理删除，真实库建议改为逻辑删除并保留流转记录")
    @DeleteMapping("/{id}")
    public Result<Void> delete(@Parameter(description = "任务 ID") @PathVariable Long id) {
        taskService.deleteTask(id);
        return Result.ok();
    }
}
