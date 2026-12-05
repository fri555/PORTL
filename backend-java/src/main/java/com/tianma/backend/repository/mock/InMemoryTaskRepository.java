package com.tianma.backend.repository.mock;

import com.tianma.backend.domain.Task;
import com.tianma.backend.domain.TaskPriority;
import com.tianma.backend.domain.TaskStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;

/**
 * 任务内存仓库：进程内维护 6 条种子任务，覆盖全部状态与全部优先级，重启即回到初始状态。
 *
 * <p>种子任务的负责人 / 创建人一律引用 {@link MockSeedData} 中的用户主键，
 * 保证列表页渲染出的负责人姓名不为空。
 */
@Repository
public class InMemoryTaskRepository extends AbstractInMemoryRepository<Task> {

    private static final Logger log = LoggerFactory.getLogger(InMemoryTaskRepository.class);

    public InMemoryTaskRepository() {
        seed("字体库支持按货号批量导入", "内容中心字体库目前只能单个上传，需要支持按货号 CSV 批量导入并回显匹配结果。",
                TaskStatus.TODO, TaskPriority.HIGH, MockSeedData.USER_ID_PM, MockSeedData.USER_ID_DEV,
                LocalDateTime.of(2026, 6, 29, 10, 0), LocalDateTime.of(2026, 6, 30, 14, 20));
        seed("素材库抽屉标题文案复核", "素材库与资产库切换时标题需跟随入口来源变化，文案由产品复核。",
                TaskStatus.TODO, TaskPriority.LOW, MockSeedData.USER_ID_PM, MockSeedData.USER_ID_DEV,
                LocalDateTime.of(2026, 6, 24, 9, 30), LocalDateTime.of(2026, 6, 24, 9, 30));
        seed("会话搜索懒加载重复请求", "快速输入关键字时会并发多次分页请求，需要加防抖与请求序号丢弃旧结果。",
                TaskStatus.IN_PROGRESS, TaskPriority.URGENT, MockSeedData.USER_ID_ADMIN, MockSeedData.USER_ID_DEV,
                LocalDateTime.of(2026, 7, 1, 8, 45), LocalDateTime.of(2026, 7, 2, 9, 10));
        seed("专家市场权限图标位置调整", "图标改到卡片右上角，并按申请状态切换颜色档位。",
                TaskStatus.REVIEW, TaskPriority.MEDIUM, MockSeedData.USER_ID_PM, MockSeedData.USER_ID_DEV,
                LocalDateTime.of(2026, 6, 26, 15, 0), LocalDateTime.of(2026, 7, 1, 17, 40));
        seed("知识中心同步记录补充耗时列", "同步记录表格增加单任务耗时，超过阈值标黄。",
                TaskStatus.DONE, TaskPriority.MEDIUM, MockSeedData.USER_ID_PM, MockSeedData.USER_ID_DEV,
                LocalDateTime.of(2026, 6, 20, 11, 5), LocalDateTime.of(2026, 6, 27, 16, 30));
        seed("旧版工单入口下线", "V1.2 之前的工单入口已无访问量，导航与侧栏一并移除。",
                TaskStatus.CLOSED, TaskPriority.LOW, MockSeedData.USER_ID_ADMIN, MockSeedData.USER_ID_ADMIN,
                LocalDateTime.of(2026, 6, 15, 10, 0), LocalDateTime.of(2026, 6, 18, 9, 0));
        log.info("任务内存仓库初始化完成，种子数据 {} 条", list().size());
    }

    /**
     * 统计与指定用户关联（作为负责人或创建人）的任务数量，用于删除用户前的引用检查。
     *
     * @param userId 用户主键
     * @return 关联任务数，userId 为 null 时返回 0
     */
    public long countByUserId(Long userId) {
        if (userId == null) {
            return 0L;
        }
        return list().stream()
                .filter(task -> userId.equals(task.getAssigneeId()) || userId.equals(task.getCreatorId()))
                .count();
    }

    @Override
    protected Long idOf(Task entity) {
        return entity.getId();
    }

    @Override
    protected void assignId(Task entity, Long id) {
        entity.setId(id);
    }

    /**
     * 写入一条带固定主键与固定时间的种子任务，保证演示输出可复现。
     *
     * @param title       标题
     * @param description 描述
     * @param status      状态
     * @param priority    优先级
     * @param creatorId   创建人主键
     * @param assigneeId  负责人主键
     * @param createTime  创建时间
     * @param updateTime  更新时间
     */
    private void seed(String title, String description, TaskStatus status, TaskPriority priority,
                      Long creatorId, Long assigneeId, LocalDateTime createTime, LocalDateTime updateTime) {
        Task task = Task.of(title, description, status, priority, assigneeId, creatorId, createTime);
        task.setUpdateTime(updateTime);
        save(task);
    }
}
