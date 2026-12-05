package com.tianma.backend.common;

/**
 * 业务异常：由 Service 层在校验失败时抛出，由 {@link GlobalExceptionHandler} 转换为 {@link Result} 失败响应。
 *
 * <p>不继承检查异常，避免污染 Service 方法签名；抛出即中断当前操作，内存数据保持不变。
 */
public class BusinessException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final int code;

    public BusinessException(int code, String msg) {
        super(msg);
        this.code = code;
    }

    /**
     * 资源不存在（404）。
     *
     * @param msg 提示信息
     * @return 业务异常
     */
    public static BusinessException notFound(String msg) {
        return new BusinessException(ResultCode.NOT_FOUND, msg);
    }

    /**
     * 请求参数或业务规则不满足（400）。
     *
     * @param msg 提示信息
     * @return 业务异常
     */
    public static BusinessException badRequest(String msg) {
        return new BusinessException(ResultCode.BAD_REQUEST, msg);
    }

    /**
     * 与既有数据冲突（409）。
     *
     * @param msg 提示信息
     * @return 业务异常
     */
    public static BusinessException conflict(String msg) {
        return new BusinessException(ResultCode.CONFLICT, msg);
    }

    public int getCode() {
        return code;
    }
}
