package com.tianma.backend.service;

import com.tianma.backend.common.PageResult;
import com.tianma.backend.dto.TaskCreateRequest;
import com.tianma.backend.dto.TaskStatusChangeRequest;
import com.tianma.backend.dto.TaskUpdateRequest;
import com.tianma.backend.dto.TaskVO;
import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;

/**
 * 任务管理服务。
 *
 * <p>负责负责人 / 创建人存在性校验、状态机流转合法性校验，以及视图对象的人员姓名装配。
 */
public interface SysTaskService {

    /**
     * 分页查询任务，默认按优先级降序、更新时间降序排列。
     *
     * @param pageNum    页码，从 1 开始
     * @param pageSize   每页条数
     * @param status     状态过滤，可为空
     * @param priority   优先级过滤，可为空
     * @param assigneeId 负责人过滤，可为空
     * @param keyword    关键字，匹配标题或描述，可为空
     * @return 任务分页结果
     */
    PageResult<TaskVO> pageTasks(int pageNum, int pageSize, TaskStatus status, TaskPriority priority,
                                 Long assigneeId, String keyword);

    /**
     * 查询任务详情。
     *
     * @param id 任务 ID
     * @return 任务视图对象
     */
    TaskVO getTask(Long id);

    /**
     * 新增任务，初始状态固定为待办。
     *
     * @param request 请求体
     * @return 新增后的任务视图对象
     */
    TaskVO createTask(TaskCreateRequest request);

    /**
     * 修改任务内容与负责人，不改变状态。
     *
     * @param id      任务 ID
     * @param request 请求体
     * @return 修改后的任务视图对象
     */
    TaskVO updateTask(Long id, TaskUpdateRequest request);

    /**
     * 按状态机流转任务状态。
     *
     * @param id      任务 ID
     * @param request 目标状态与备注
     * @return 流转后的任务视图对象
     */
    TaskVO changeStatus(Long id, TaskStatusChangeRequest request);

    /**
     * 删除任务。
     *
     * @param id 任务 ID
     */
    void deleteTask(Long id);
}
