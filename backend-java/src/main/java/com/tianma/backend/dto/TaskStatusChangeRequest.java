package com.tianma.backend.dto;

import com.tianma.backend.domain.TaskStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 任务状态流转请求体。
 */
@Schema(description = "任务状态流转请求")
public class TaskStatusChangeRequest {

    @NotNull(message = "目标状态不能为空")
    @Schema(description = "目标状态，需符合状态机流转规则",
            example = "IN_PROGRESS", allowableValues = {"TODO", "IN_PROGRESS", "REVIEW", "DONE", "CLOSED"})
    private TaskStatus status;

    @Size(max = 200, message = "流转说明长度不能超过 200 个字符")
    @Schema(description = "流转原因/备注，骨架阶段仅写入日志，后续沉淀为任务动态", example = "已完成自测，提交验收")
    private String remark;

    public TaskStatus getStatus() {
        return status;
    }

    public void setStatus(TaskStatus status) {
        this.status = status;
    }

    public String getRemark() {
        return remark;
    }

    public void setRemark(String remark) {
        this.remark = remark;
    }
}
