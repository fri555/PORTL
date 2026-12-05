package com.tianma.backend.dto;

import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 新增任务的请求体。
 *
 * <p>骨架阶段没有登录态，创建人 ID 由调用方显式传入；接入鉴权后应改为从上下文注入。
 */
@Schema(description = "任务新增请求")
public class TaskCreateRequest {

    @NotBlank(message = "任务标题不能为空")
    @Size(max = 128, message = "任务标题长度不能超过 128 个字符")
    @Schema(description = "任务标题", example = "字体库上传弹窗支持拖拽")
    private String title;

    @Size(max = 1000, message = "任务描述长度不能超过 1000 个字符")
    @Schema(description = "任务描述，可留空", example = "把当前的选择文件按钮扩展为支持整窗拖拽")
    private String description;

    @Schema(description = "初始状态，留空默认 TODO；创建时仅允许 TODO",
            example = "TODO", allowableValues = {"TODO", "IN_PROGRESS", "REVIEW", "DONE", "CLOSED"})
    private TaskStatus status;

    @Schema(description = "优先级，留空默认 MEDIUM",
            example = "HIGH", allowableValues = {"LOW", "MEDIUM", "HIGH", "URGENT"})
    private TaskPriority priority;

    @NotNull(message = "负责人 ID 不能为空")
    @Min(value = 1, message = "负责人 ID 必须为正整数")
    @Schema(description = "负责人用户 ID", example = "3")
    private Long assigneeId;

    @NotNull(message = "创建人 ID 不能为空")
    @Min(value = 1, message = "创建人 ID 必须为正整数")
    @Schema(description = "创建人用户 ID", example = "2")
    private Long creatorId;

    /**
     * 取实际生效的初始状态，未指定时回落为待办。
     *
     * @return 状态，永不为 null
     */
    public TaskStatus statusOrDefault() {
        return status == null ? TaskStatus.TODO : status;
    }

    /**
     * 取实际生效的优先级，未指定时回落为中。
     *
     * @return 优先级，永不为 null
     */
    public TaskPriority priorityOrDefault() {
        return priority == null ? TaskPriority.MEDIUM : priority;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public TaskStatus getStatus() {
        return status;
    }

    public void setStatus(TaskStatus status) {
        this.status = status;
    }

    public TaskPriority getPriority() {
        return priority;
    }

    public void setPriority(TaskPriority priority) {
        this.priority = priority;
    }

    public Long getAssigneeId() {
        return assigneeId;
    }

    public void setAssigneeId(Long assigneeId) {
        this.assigneeId = assigneeId;
    }

    public Long getCreatorId() {
        return creatorId;
    }

    public void setCreatorId(Long creatorId) {
        this.creatorId = creatorId;
    }
}
