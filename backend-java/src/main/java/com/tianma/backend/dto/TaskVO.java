package com.tianma.backend.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.tianma.backend.domain.Task;
import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;
import com.tianma.backend.domain.User;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 任务响应体。
 *
 * <p>除任务自身字段外，额外装配了负责人 / 创建人姓名与状态机后继状态，
 * 前端拿到列表即可直接渲染表格与「可流转」按钮，无需二次请求用户接口。
 */
@Schema(description = "任务信息")
public class TaskVO {

    @Schema(description = "任务 ID", example = "6")
    private Long id;

    @Schema(description = "任务标题", example = "字体库上传弹窗支持拖拽")
    private String title;

    @Schema(description = "任务描述")
    private String description;

    @Schema(description = "状态编码", example = "IN_PROGRESS")
    private TaskStatus status;

    @Schema(description = "状态中文名", example = "进行中")
    private String statusLabel;

    @Schema(description = "优先级编码", example = "HIGH")
    private TaskPriority priority;

    @Schema(description = "优先级中文名", example = "高")
    private String priorityLabel;

    @Schema(description = "优先级展示档位：info/normal/warning/danger", example = "warning")
    private String priorityTone;

    @Schema(description = "负责人用户 ID", example = "3")
    private Long assigneeId;

    @Schema(description = "负责人昵称，负责人已被删除时为空", example = "陈默")
    private String assigneeName;

    @Schema(description = "创建人用户 ID", example = "2")
    private Long creatorId;

    @Schema(description = "创建人昵称", example = "林可")
    private String creatorName;

    @JsonFormat(pattern = Task.TIME_PATTERN)
    @Schema(description = "创建时间", example = "2026-07-02 10:00:00")
    private LocalDateTime createTime;

    @JsonFormat(pattern = Task.TIME_PATTERN)
    @Schema(description = "最近更新时间", example = "2026-07-02 15:30:00")
    private LocalDateTime updateTime;

    @Schema(description = "当前状态下允许流转到的后继状态，空数组表示终态")
    private List<TaskStatus> nextStatuses;

    /**
     * 由任务领域对象与用户快照装配视图对象。
     *
     * @param task  任务领域对象，不可为 null
     * @param users 用户主键到用户的索引，列表场景下复用同一份快照
     * @return 视图对象
     */
    public static TaskVO from(Task task, Map<Long, User> users) {
        User assignee = task.getAssigneeId() == null ? null : users.get(task.getAssigneeId());
        User creator = task.getCreatorId() == null ? null : users.get(task.getCreatorId());
        return from(task, assignee, creator);
    }

    /**
     * 由任务领域对象装配视图对象。
     *
     * @param task        任务领域对象，不可为 null
     * @param assignee    负责人，允许为 null
     * @param creator     创建人，允许为 null
     * @return 视图对象
     */
    public static TaskVO from(Task task, User assignee, User creator) {
        TaskVO vo = new TaskVO();
        vo.setId(task.getId());
        vo.setTitle(task.getTitle());
        vo.setDescription(task.getDescription());
        vo.setStatus(task.getStatus());
        vo.setStatusLabel(task.getStatus() == null ? "" : task.getStatus().getLabel());
        vo.setPriority(task.getPriority());
        vo.setPriorityLabel(task.getPriority() == null ? "" : task.getPriority().getLabel());
        vo.setPriorityTone(task.getPriority() == null ? "" : task.getPriority().getTone());
        vo.setAssigneeId(task.getAssigneeId());
        vo.setAssigneeName(assignee == null ? null : assignee.getNickname());
        vo.setCreatorId(task.getCreatorId());
        vo.setCreatorName(creator == null ? null : creator.getNickname());
        vo.setCreateTime(task.getCreateTime());
        vo.setUpdateTime(task.getUpdateTime());
        vo.setNextStatuses(resolveNextStatuses(task.getStatus()));
        return vo;
    }

    /**
     * 取当前状态的后继集合，按枚举声明顺序输出，便于前端渲染固定泳道。
     *
     * @param status 当前状态，允许为 null
     * @return 后继状态列表，终态或无状态时为空列表
     */
    private static List<TaskStatus> resolveNextStatuses(TaskStatus status) {
        if (status == null) {
            return List.of();
        }
        return TaskStatus.orderedValues().stream().filter(status::canTransitionTo).toList();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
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

    public String getStatusLabel() {
        return statusLabel;
    }

    public void setStatusLabel(String statusLabel) {
        this.statusLabel = statusLabel;
    }

    public TaskPriority getPriority() {
        return priority;
    }

    public void setPriority(TaskPriority priority) {
        this.priority = priority;
    }

    public String getPriorityLabel() {
        return priorityLabel;
    }

    public void setPriorityLabel(String priorityLabel) {
        this.priorityLabel = priorityLabel;
    }

    public String getPriorityTone() {
        return priorityTone;
    }

    public void setPriorityTone(String priorityTone) {
        this.priorityTone = priorityTone;
    }

    public Long getAssigneeId() {
        return assigneeId;
    }

    public void setAssigneeId(Long assigneeId) {
        this.assigneeId = assigneeId;
    }

    public String getAssigneeName() {
        return assigneeName;
    }

    public void setAssigneeName(String assigneeName) {
        this.assigneeName = assigneeName;
    }

    public Long getCreatorId() {
        return creatorId;
    }

    public void setCreatorId(Long creatorId) {
        this.creatorId = creatorId;
    }

    public String getCreatorName() {
        return creatorName;
    }

    public void setCreatorName(String creatorName) {
        this.creatorName = creatorName;
    }

    public LocalDateTime getCreateTime() {
        return createTime;
    }

    public void setCreateTime(LocalDateTime createTime) {
        this.createTime = createTime;
    }

    public LocalDateTime getUpdateTime() {
        return updateTime;
    }

    public void setUpdateTime(LocalDateTime updateTime) {
        this.updateTime = updateTime;
    }

    public List<TaskStatus> getNextStatuses() {
        return nextStatuses;
    }

    public void setNextStatuses(List<TaskStatus> nextStatuses) {
        this.nextStatuses = nextStatuses;
    }
}
