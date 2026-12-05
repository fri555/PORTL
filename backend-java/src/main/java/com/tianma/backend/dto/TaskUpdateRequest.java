package com.tianma.backend.dto;

import com.tianma.backend.domain.TaskPriority;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 修改任务的请求体。
 *
 * <p>只负责内容与分配关系，不承载状态变更：状态必须走
 * {@code PATCH /api/tasks/{id}/status}，以便统一执行状态机校验。
 *
 * <p>{@code priority}、{@code assigneeId} 传 null 表示保持原值不变。
 */
@Schema(description = "任务修改请求（不含状态）")
public class TaskUpdateRequest {

    @NotBlank(message = "任务标题不能为空")
    @Size(max = 128, message = "任务标题长度不能超过 128 个字符")
    @Schema(description = "任务标题", example = "字体库上传弹窗支持拖拽")
    private String title;

    @Size(max = 1000, message = "任务描述长度不能超过 1000 个字符")
    @Schema(description = "任务描述，传空字符串表示清空描述")
    private String description;

    @Schema(description = "优先级，留空表示不修改",
            example = "HIGH", allowableValues = {"LOW", "MEDIUM", "HIGH", "URGENT"})
    private TaskPriority priority;

    @Min(value = 1, message = "负责人 ID 必须为正整数")
    @Schema(description = "负责人用户 ID，留空表示不修改", example = "3")
    private Long assigneeId;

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
}
