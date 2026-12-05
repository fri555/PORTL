package com.tianma.backend.repository.mock;

import com.tianma.backend.common.BusinessException;
import com.tianma.backend.common.PageResult;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Predicate;

/**
 * 基于 {@link ConcurrentHashMap} 的内存仓库基类，承担主键分配、排序与分页等公共逻辑。
 *
 * <p>主键统一使用 {@link Long}，与真实库的 BIGINT 自增主键保持一致口径；
 * 自增序列在显式写入主键（种子数据）时会同步前移，避免主键冲突。
 *
 * <p>注意：返回的是仓库内持有的实体引用而非副本，Service 层通过 {@link #update(Object)} 落回，
 * 演示场景可接受；接真实持久层后由 ORM 的会话语义接管。
 *
 * @param <T> 实体类型
 */
public abstract class AbstractInMemoryRepository<T> implements CrudLikeRepository<T, Long> {

    private final Map<Long, T> store = new ConcurrentHashMap<>();

    private final AtomicLong idSequence = new AtomicLong(0L);

    /**
     * 读取实体主键。
     *
     * @param entity 实体
     * @return 主键，未分配时返回 null
     */
    protected abstract Long idOf(T entity);

    /**
     * 回写实体主键。
     *
     * @param entity 实体
     * @param id     主键
     */
    protected abstract void assignId(T entity, Long id);

    @Override
    public T save(T entity) {
        if (entity == null) {
            throw BusinessException.badRequest("待保存的数据不能为空");
        }
        Long id = idOf(entity);
        if (id == null) {
            id = idSequence.incrementAndGet();
            assignId(entity, id);
        } else {
            idSequence.accumulateAndGet(id, Math::max);
        }
        store.put(id, entity);
        return entity;
    }

    @Override
    public Optional<T> findById(Long id) {
        if (id == null) {
            return Optional.empty();
        }
        return Optional.ofNullable(store.get(id));
    }

    @Override
    public List<T> list() {
        List<T> all = new ArrayList<>(store.values());
        all.sort(idOrder());
        return all;
    }

    @Override
    public PageResult<T> page(int pageNum, int pageSize, Predicate<T> predicate, Comparator<T> comparator) {
        int safePageNum = Math.max(pageNum, 1);
        int safePageSize = Math.max(pageSize, 1);
        Comparator<T> order = comparator == null ? idOrder() : comparator;
        List<T> matched = new ArrayList<>();
        for (T entity : store.values()) {
            if (predicate == null || predicate.test(entity)) {
                matched.add(entity);
            }
        }
        matched.sort(order);
        long total = matched.size();
        int from = (int) Math.min((long) (safePageNum - 1) * safePageSize, total);
        int to = (int) Math.min((long) from + safePageSize, total);
        return PageResult.of(matched.subList(from, to), total, safePageNum, safePageSize);
    }

    @Override
    public T update(T entity) {
        Long id = entity == null ? null : idOf(entity);
        if (id == null || !store.containsKey(id)) {
            throw BusinessException.notFound("待更新的数据不存在，id=" + id);
        }
        store.put(id, entity);
        return entity;
    }

    @Override
    public boolean delete(Long id) {
        return id != null && store.remove(id) != null;
    }

    /**
     * 主键升序比较器，作为列表与分页的稳定默认排序。
     *
     * @return 比较器
     */
    protected Comparator<T> idOrder() {
        return Comparator.comparing(this::idOf);
    }
}
