package com.tianma.backend.service.impl;

import com.tianma.backend.common.BusinessException;
import com.tianma.backend.common.KeywordMatcher;
import com.tianma.backend.common.PageResult;
import com.tianma.backend.domain.Task;
import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;
import com.tianma.backend.domain.User;
import com.tianma.backend.dto.TaskCreateRequest;
import com.tianma.backend.dto.TaskStatusChangeRequest;
import com.tianma.backend.dto.TaskUpdateRequest;
import com.tianma.backend.dto.TaskVO;
import com.tianma.backend.repository.mock.InMemoryTaskRepository;
import com.tianma.backend.repository.mock.InMemoryUserRepository;
import com.tianma.backend.service.SysTaskService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 任务管理服务实现：状态流转严格遵循 {@link TaskStatus} 定义的状态机。
 */
@Service
public class SysTaskServiceImpl implements SysTaskService {

    private static final Logger log = LoggerFactory.getLogger(SysTaskServiceImpl.class);

    private final InMemoryTaskRepository taskRepository;

    private final InMemoryUserRepository userRepository;

    public SysTaskServiceImpl(InMemoryTaskRepository taskRepository, InMemoryUserRepository userRepository) {
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
    }

    @Override
    public PageResult<TaskVO> pageTasks(int pageNum, int pageSize, TaskStatus status, TaskPriority priority,
                                        Long assigneeId, String keyword) {
        PageResult<Task> data = taskRepository.page(pageNum, pageSize, task ->
                        (status == null || status == task.getStatus())
                                && (priority == null || priority == task.getPriority())
                                && (assigneeId == null || assigneeId.equals(task.getAssigneeId()))
                                && KeywordMatcher.matches(keyword, task.getTitle(), task.getDescription()),
                urgencyThenRecentOrder());
        Map<Long, User> users = userIndex();
        List<TaskVO> list = data.getList().stream().map(task -> TaskVO.from(task, users)).toList();
        return PageResult.of(list, data.getTotal(), data.getPageNum(), data.getPageSize());
    }

    @Override
    public TaskVO getTask(Long id) {
        return toVO(requireTask(id));
    }

    @Override
    public TaskVO createTask(TaskCreateRequest request) {
        if (request.getStatus() != null && request.getStatus() != TaskStatus.TODO) {
            throw BusinessException.badRequest("新建任务状态只能为 TODO，当前传入 " + request.getStatus()
                    + "；请创建后通过状态流转接口推进状态");
        }
        User assignee = requireUser(request.getAssigneeId(), "负责人");
        User creator = requireUser(request.getCreatorId(), "创建人");
        Task task = Task.of(request.getTitle().trim(), trimToNull(request.getDescription()),
                request.statusOrDefault(), request.priorityOrDefault(),
                assignee.getId(), creator.getId(), LocalDateTime.now());
        return toVO(taskRepository.save(task));
    }

    @Override
    public TaskVO updateTask(Long id, TaskUpdateRequest request) {
        Task task = requireTask(id);
        task.setTitle(request.getTitle().trim());
        if (request.getDescription() != null) {
            task.setDescription(trimToNull(request.getDescription()));
        }
        if (request.getPriority() != null) {
            task.setPriority(request.getPriority());
        }
        if (request.getAssigneeId() != null) {
            task.setAssigneeId(requireUser(request.getAssigneeId(), "负责人").getId());
        }
        task.setUpdateTime(LocalDateTime.now());
        return toVO(taskRepository.update(task));
    }

    @Override
    public TaskVO changeStatus(Long id, TaskStatusChangeRequest request) {
        Task task = requireTask(id);
        TaskStatus current = task.getStatus();
        if (current == null) {
            throw BusinessException.badRequest("任务 " + id + " 缺少状态字段，无法执行流转");
        }
        TaskStatus target = request.getStatus();
        if (current == target) {
            throw BusinessException.badRequest("任务已处于「" + current.getLabel() + "」状态，无需重复流转");
        }
        if (!current.canTransitionTo(target)) {
            throw BusinessException.conflict("不允许从「" + current.getLabel() + "」流转到「" + target.getLabel()
                    + "」" + describeNextStates(current));
        }
        task.setStatus(target);
        task.setUpdateTime(LocalDateTime.now());
        log.info("任务 {} 状态流转 {} -> {}，备注：{}", id, current, target,
                request.getRemark() == null || request.getRemark().isBlank() ? "-" : request.getRemark());
        return toVO(taskRepository.update(task));
    }

    @Override
    public void deleteTask(Long id) {
        requireTask(id);
        taskRepository.delete(id);
    }

    /**
     * 按主键取任务，不存在时抛 404。
     *
     * @param id 任务 ID
     * @return 任务领域对象
     */
    private Task requireTask(Long id) {
        return taskRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("任务不存在，id=" + id));
    }

    /**
     * 校验关联用户存在。
     *
     * @param userId 用户 ID
     * @param label  业务称谓，用于错误提示
     * @return 用户领域对象
     */
    private User requireUser(Long userId, String label) {
        return userRepository.findById(userId)
                .orElseThrow(() -> BusinessException.badRequest(label + "不存在，id=" + userId));
    }

    /**
     * 装配任务视图对象，人员信息取自当前内存用户快照。
     *
     * @param task 任务领域对象
     * @return 任务视图对象
     */
    private TaskVO toVO(Task task) {
        return TaskVO.from(task, userIndex());
    }

    /**
     * 用户主键到用户的索引，避免逐条任务重复查表。
     *
     * @return 用户索引
     */
    private Map<Long, User> userIndex() {
        return userRepository.list().stream().collect(Collectors.toMap(User::getId, Function.identity()));
    }

    /**
     * 默认排序：优先级降序（紧急在前）、更新时间降序、主键降序。
     *
     * @return 比较器
     */
    private Comparator<Task> urgencyThenRecentOrder() {
        Comparator<Task> byWeight = Comparator.comparingInt(task -> task.getPriority().getWeight());
        Comparator<Task> byUpdateTime = Comparator.comparing(Task::getUpdateTime);
        Comparator<Task> byId = Comparator.comparing(Task::getId);
        return byWeight.reversed().thenComparing(byUpdateTime.reversed()).thenComparing(byId.reversed());
    }

    /**
     * 拼装非法流转提示中的可选状态说明。
     *
     * @param current 当前状态
     * @return 形如“，当前可选：进行中、已关闭”的补充文案，终态返回终态说明
     */
    private String describeNextStates(TaskStatus current) {
        List<String> labels = TaskStatus.orderedValues().stream()
                .filter(current::canTransitionTo)
                .map(TaskStatus::getLabel)
                .toList();
        if (labels.isEmpty()) {
            return "，该任务已处于终态";
        }
        return "，当前可选：" + String.join("、", labels);
    }

    /**
     * 空白串归一为 null，描述字段不保存空字符串。
     *
     * @param value 原始值
     * @return 去空格后的值，全为空白时返回 null
     */
    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
