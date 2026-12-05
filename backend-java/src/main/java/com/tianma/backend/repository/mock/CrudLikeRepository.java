package com.tianma.backend.repository.mock;

import com.tianma.backend.common.PageResult;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * 内存仓库的最小通用契约，方法形态对齐未来接入 MyBatis / JPA 后的 Repository 门面。
 *
 * <p>刻意只覆盖骨架用到的能力：写入、按主键查询、全量列表、分页、更新、删除。
 * 替换为真实持久层时，只需为每个实体提供同签名实现，Service 与 Controller 不必改动。
 *
 * @param <T>  实体类型
 * @param <ID> 主键类型
 */
public interface CrudLikeRepository<T, ID> {

    /**
     * 保存实体：主键为空时分配自增 ID 并新增，否则按主键覆盖。
     *
     * @param entity 待保存实体
     * @return 带主键的实体（与入参同一实例）
     */
    T save(T entity);

    /**
     * 按主键查询。
     *
     * @param id 主键
     * @return 命中则返回实体，否则返回空 Optional
     */
    Optional<T> findById(ID id);

    /**
     * 返回全部实体，按主键升序。
     *
     * @return 实体列表，永不为 null
     */
    List<T> list();

    /**
     * 条件分页查询。
     *
     * @param pageNum    页码，从 1 开始，小于 1 时按 1 处理
     * @param pageSize   每页条数，小于 1 时按 1 处理
     * @param predicate  过滤条件，返回 true 表示保留
     * @param comparator 排序规则，传 null 表示按主键升序
     * @return 分页结果，total 为过滤后的总条数
     */
    PageResult<T> page(int pageNum, int pageSize, Predicate<T> predicate, Comparator<T> comparator);

    /**
     * 无条件分页查询，按主键升序。
     *
     * @param pageNum  页码，从 1 开始
     * @param pageSize 每页条数
     * @return 分页结果
     */
    default PageResult<T> page(int pageNum, int pageSize) {
        return page(pageNum, pageSize, entity -> true, null);
    }

    /**
     * 按主键覆盖已有实体。
     *
     * @param entity 携带主键的实体
     * @return 更新后的实体
     */
    T update(T entity);

    /**
     * 按主键删除。
     *
     * @param id 主键
     * @return 确实删除了记录返回 true，记录不存在返回 false
     */
    boolean delete(ID id);
}
