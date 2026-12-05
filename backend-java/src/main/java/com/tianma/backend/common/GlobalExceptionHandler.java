package com.tianma.backend.common;

import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.util.Comparator;
import java.util.stream.Collectors;

/**
 * 全局异常处理：把校验失败与业务异常统一收敛为 {@link Result} 结构。
 *
 * <p>约定：HTTP 状态码始终为 200，真实结果由响应体的 {@code code} 字段表达，
 * 前端只需判断 {@code success} / {@code code}，无需分别处理 HTTP 层错误。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /**
     * Service 层抛出的业务异常。
     *
     * @param ex 业务异常
     * @return 携带业务码与提示语的失败响应
     */
    @ExceptionHandler(BusinessException.class)
    public Result<Void> handleBusinessException(BusinessException ex) {
        log.warn("业务异常 code={}, msg={}", ex.getCode(), ex.getMessage());
        return Result.error(ex.getCode(), ex.getMessage());
    }

    /**
     * 请求体字段校验失败（{@code @Valid @RequestBody}）。
     *
     * @param ex 参数校验异常
     * @return 列出全部非法字段的失败响应
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public Result<Void> handleMethodArgumentNotValid(MethodArgumentNotValidException ex) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .sorted(Comparator.comparing(FieldError::getField))
                .map(fieldError -> fieldError.getField() + ": " + fieldError.getDefaultMessage())
                .collect(Collectors.joining("; "));
        log.warn("请求体校验失败 {}", msg);
        return Result.error(ResultCode.BAD_REQUEST, msg);
    }

    /**
     * 方法参数校验失败（{@code @Validated} + 约束注解）。
     *
     * @param ex 约束违反异常
     * @return 失败响应
     */
    @ExceptionHandler(ConstraintViolationException.class)
    public Result<Void> handleConstraintViolation(ConstraintViolationException ex) {
        String msg = ex.getConstraintViolations().stream()
                .map(violation -> violation.getPropertyPath() + ": " + violation.getMessage())
                .sorted()
                .collect(Collectors.joining("; "));
        log.warn("参数校验失败 {}", msg);
        return Result.error(ResultCode.BAD_REQUEST, msg);
    }

    /**
     * 请求路径不存在（含前端误访问未定义接口）。
     *
     * @param ex 静态资源/接口未找到异常
     * @return 失败响应，提示可用的接口文档入口
     */
    @ExceptionHandler(NoResourceFoundException.class)
    public Result<Void> handleNoResourceFound(NoResourceFoundException ex) {
        String msg = "接口不存在: /" + ex.getResourcePath() + "，可用接口见 /swagger-ui.html";
        log.warn(msg);
        return Result.error(ResultCode.NOT_FOUND, msg);
    }

    /**
     * 请求方法与接口定义不一致。
     *
     * @param ex 方法不支持异常
     * @return 失败响应
     */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public Result<Void> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        String msg = "请求方法 " + ex.getMethod() + " 不被当前接口支持";
        log.warn(msg);
        return Result.error(ResultCode.METHOD_NOT_ALLOWED, msg);
    }

    /**
     * 查询参数类型或枚举取值不合法。
     *
     * @param ex 类型不匹配异常
     * @return 失败响应
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public Result<Void> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        String msg = "参数 " + ex.getName() + " 取值不合法: " + ex.getValue();
        log.warn(msg);
        return Result.error(ResultCode.BAD_REQUEST, msg);
    }

    /**
     * 必填查询参数缺失。
     *
     * @param ex 缺失参数异常
     * @return 失败响应
     */
    @ExceptionHandler(MissingServletRequestParameterException.class)
    public Result<Void> handleMissingParameter(MissingServletRequestParameterException ex) {
        String msg = "缺少必填参数 " + ex.getParameterName();
        log.warn(msg);
        return Result.error(ResultCode.BAD_REQUEST, msg);
    }

    /**
     * 请求体不是合法 JSON 或字段类型不匹配。
     *
     * @param ex 报文解析异常
     * @return 失败响应
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public Result<Void> handleNotReadable(HttpMessageNotReadableException ex) {
        log.warn("请求体解析失败 {}", ex.getMessage());
        return Result.error(ResultCode.BAD_REQUEST, "请求体格式错误，请检查 JSON 结构与字段类型");
    }

    /**
     * 兜底异常处理，避免堆栈直接暴露给调用方。
     *
     * @param ex 未预期异常
     * @return 失败响应
     */
    @ExceptionHandler(Exception.class)
    public Result<Void> handleUnexpectedException(Exception ex) {
        log.error("服务端未预期异常", ex);
        return Result.error(ResultCode.INTERNAL_ERROR, "服务内部错误，请联系开发人员");
    }
}
