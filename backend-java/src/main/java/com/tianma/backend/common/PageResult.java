package com.tianma.backend.common;

import java.util.Collections;
import java.util.List;

/**
 * 分页结果容器。
 *
 * @param <T> 列表元素类型
 */
public class PageResult<T> {

    private final List<T> list;

    private final long total;

    private final int pageNum;

    private final int pageSize;

    private PageResult(List<T> list, long total, int pageNum, int pageSize) {
        this.list = list;
        this.total = total;
        this.pageNum = pageNum;
        this.pageSize = pageSize;
    }

    /**
     * 构造分页结果。
     *
     * @param list     当前页数据，允许为 null
     * @param total    过滤条件下的总记录数
     * @param pageNum  页码，从 1 开始
     * @param pageSize 每页条数
     * @param <T>      列表元素类型
     * @return 分页结果
     */
    public static <T> PageResult<T> of(List<T> list, long total, int pageNum, int pageSize) {
        List<T> safeList = list == null ? Collections.emptyList() : List.copyOf(list);
        return new PageResult<>(safeList, total, pageNum, pageSize);
    }

    public List<T> getList() {
        return list;
    }

    public long getTotal() {
        return total;
    }

    public int getPageNum() {
        return pageNum;
    }

    public int getPageSize() {
        return pageSize;
    }
}
