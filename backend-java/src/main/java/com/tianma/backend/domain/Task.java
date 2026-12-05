package com.tianma.backend.domain;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDateTime;

/**
 * 任务 / 工单。
 *
 * <p>状态取值与流转规则见 {@link TaskStatus}，优先级见 {@link TaskPriority}；
 * {@code assigneeId}、{@code creatorId} 关联 {@link User#getId()}，内存实现不做外键强制校验，
 * 由 Service 层在写入前校验用户是否存在。
 */
public class Task {

    /** 时间统一以 yyyy-MM-dd HH:mm:ss 输出，便于演示与日志比对。 */
    public static final String TIME_PATTERN = "yyyy-MM-dd HH:mm:ss";

    private Long id;

    private String title;

    private String description;

    private TaskStatus status;

    private TaskPriority priority;

    private Long assigneeId;

    private Long creatorId;

    @JsonFormat(pattern = TIME_PATTERN)
    private LocalDateTime createTime;

    @JsonFormat(pattern = TIME_PATTERN)
    private LocalDateTime updateTime;

    public Task() {
    }

    /**
     * 构造一条新任务，创建时间与更新时间取同一时刻。
     *
     * @param title       标题
     * @param description 详情描述，可为空
     * @param status      初始状态
     * @param priority    优先级
     * @param assigneeId  负责人 ID
     * @param creatorId   创建人 ID
     * @param createTime  创建时间
     * @return 任务实例，id 为 null，由仓库分配
     */
    public static Task of(String title, String description, TaskStatus status, TaskPriority priority,
                          Long assigneeId, Long creatorId, LocalDateTime createTime) {
        Task task = new Task();
        task.setTitle(title);
        task.setDescription(description);
        task.setStatus(status);
        task.setPriority(priority);
        task.setAssigneeId(assigneeId);
        task.setCreatorId(creatorId);
        task.setCreateTime(createTime);
        task.setUpdateTime(createTime);
        return task;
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

    @Override
    public String toString() {
        return "Task{id=" + id + ", title='" + title + "', status=" + status + ", priority=" + priority
                + ", assigneeId=" + assigneeId + "}";
    }
}
