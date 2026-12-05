package com.tianma.backend.config;

import io.swagger.v3.oas.annotations.ExternalDocumentation;
import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Contact;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.info.License;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.context.annotation.Configuration;

/**
 * 接口文档配置：启动后访问 {@code http://localhost:8080/swagger-ui.html} 即可联调全部 Mock 接口。
 *
 * <p>文档元信息通过声明式注解 {@link OpenAPIDefinition} 提供，标题、描述、版本与 {@code /v3/api-docs}
 * 输出保持一致；类级别的 {@link Tag} 仅用于固定分组顺序与分组说明，具体接口的分组以各 Controller 上的
 * {@code @Tag} 为准，两者名称一致，不会产生重复分组。
 */
@OpenAPIDefinition(
        info = @Info(
                title = "任务/工单管理系统 API",
                version = "0.0.1-SNAPSHOT",
                description = "演示用后端骨架：用户与任务的增删改查、状态机流转，数据全部驻留内存，重启后恢复种子数据。"
                        + "所有接口 HTTP 状态码恒为 200，真实结果由响应体 code / success 字段表达。",
                contact = @Contact(name = "Tianma Backend", url = "http://localhost:8080/swagger-ui.html"),
                license = @License(name = "仅用于内部产品演示")),
        externalDocs = @ExternalDocumentation(
                description = "在线联调界面 Swagger UI；需求与状态机口径见 docs/2026-07-02/task/requirement.md",
                url = "http://localhost:8080/swagger-ui.html"),
        tags = {
                @Tag(name = "用户管理", description = "系统用户的分页、详情、新增、修改、删除"),
                @Tag(name = "任务管理", description = "任务的分页、详情、新增、修改、删除与状态流转")
        })
@Configuration
public class OpenApiConfig {
}
