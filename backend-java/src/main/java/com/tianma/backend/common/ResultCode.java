package com.tianma.backend.common;

/**
 * 统一响应码常量。
 *
 * <p>演示骨架沿用 HTTP 语义的状态码，便于前端按 code 分支处理；后续接入真实鉴权时可再扩展。
 */
public final class ResultCode {

    /** 请求成功。 */
    public static final int SUCCESS = 200;

    /** 参数校验不通过、业务规则不允许的操作。 */
    public static final int BAD_REQUEST = 400;

    /** 目标资源不存在。 */
    public static final int NOT_FOUND = 404;

    /** 请求方法不被该接口支持，例如对只接受 POST 的路径发起 GET。 */
    public static final int METHOD_NOT_ALLOWED = 405;

    /** 与既有数据冲突，例如名称重复、存在关联数据、非法状态流转。 */
    public static final int CONFLICT = 409;

    /** 服务端未预期异常。 */
    public static final int INTERNAL_ERROR = 500;

    private ResultCode() {
    }
}
