package com.tianma.backend.domain;

import java.util.Arrays;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * 任务状态，同时承载状态机的流转规则。
 *
 * <p>流转关系（详见 {@code docs/2026-07-02/task/requirement.md}）：
 * <pre>
 * TODO ──▶ IN_PROGRESS ──▶ REVIEW ──▶ DONE ──▶ CLOSED
 *   ▲            │            │          │
 *   └────────────┴────────────┘          │
 * CLOSED 为终态，不允许再流转（需重开请新建任务）。
 * </pre>
 */
public enum TaskStatus {

    /** 待办：任务已创建，尚未开始处理。 */
    TODO("待办"),

    /** 进行中：负责人正在处理。 */
    IN_PROGRESS("进行中"),

    /** 待验收：处理完成，等待创建人或产品经理验收。 */
    REVIEW("待验收"),

    /** 已完成：验收通过。 */
    DONE("已完成"),

    /** 已关闭：终态，任务作废或归档。 */
    CLOSED("已关闭");

    private final String label;

    TaskStatus(String label) {
        this.label = label;
    }

    /**
     * 中文展示名，供前端直接渲染。
     *
     * @return 状态中文名
     */
    public String getLabel() {
        return label;
    }

    /**
     * 当前状态允许流转到的目标状态集合。
     *
     * @return 只读的后继状态集合，终态返回空集合
     */
    public Set<TaskStatus> nextStates() {
        return switch (this) {
            case TODO -> EnumSet.of(IN_PROGRESS, CLOSED);
            case IN_PROGRESS -> EnumSet.of(REVIEW, TODO, CLOSED);
            case REVIEW -> EnumSet.of(DONE, IN_PROGRESS, TODO, CLOSED);
            case DONE -> EnumSet.of(CLOSED, IN_PROGRESS);
            case CLOSED -> Collections.emptySet();
        };
    }

    /**
     * 判断能否从当前状态流转到目标状态；流转到自身视为非法。
     *
     * @param target 目标状态
     * @return 合法返回 true
     */
    public boolean canTransitionTo(TaskStatus target) {
        return target != null && nextStates().contains(target);
    }

    /**
     * 按枚举声明顺序返回全部状态，用于前端渲染状态筛选器与看板列。
     *
     * @return 状态列表
     */
    public static List<TaskStatus> orderedValues() {
        return Arrays.asList(values());
    }
}
