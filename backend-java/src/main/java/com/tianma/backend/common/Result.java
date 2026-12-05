package com.tianma.backend.common;

/**
 * 统一响应包装，所有 Controller 接口均返回该结构。
 *
 * <pre>
 * { "code": 200, "msg": "success", "success": true, "data": { ... } }
 * </pre>
 *
 * @param <T> 业务数据类型
 */
public class Result<T> {

    private final int code;

    private final String msg;

    private final T data;

    private Result(int code, String msg, T data) {
        this.code = code;
        this.msg = msg;
        this.data = data;
    }

    /**
     * 成功并携带数据。
     *
     * @param data 业务数据
     * @param <T>  业务数据类型
     * @return 成功响应
     */
    public static <T> Result<T> ok(T data) {
        return new Result<>(ResultCode.SUCCESS, "success", data);
    }

    /**
     * 成功且不携带数据（如删除操作）。
     *
     * @param <T> 业务数据类型
     * @return 成功响应，data 为 null
     */
    public static <T> Result<T> ok() {
        return new Result<>(ResultCode.SUCCESS, "success", null);
    }

    /**
     * 失败响应。
     *
     * @param code 业务状态码，取值见 {@link ResultCode}
     * @param msg  可直接展示给用户的提示信息
     * @param <T>  业务数据类型
     * @return 失败响应，data 为 null
     */
    public static <T> Result<T> error(int code, String msg) {
        return new Result<>(code, msg, null);
    }

    public int getCode() {
        return code;
    }

    public String getMsg() {
        return msg;
    }

    public T getData() {
        return data;
    }

    /**
     * 是否成功，序列化后以 {@code success} 字段暴露给前端。
     *
     * @return code 等于 200 时为 true
     */
    public boolean isSuccess() {
        return code == ResultCode.SUCCESS;
    }
}
