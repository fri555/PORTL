package com.tianma.backend.dto;

import com.tianma.backend.domain.User;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 新增 / 修改用户的请求体。
 *
 * <p>修改接口（{@code PUT /api/users/{id}}）复用同一结构，语义为整体覆盖可编辑字段。
 */
@Schema(description = "用户新增/修改请求")
public class UserCreateRequest {

    @NotBlank(message = "登录名不能为空")
    @Size(min = 2, max = 32, message = "登录名长度需在 2~32 个字符之间")
    @Pattern(regexp = "^[a-zA-Z][a-zA-Z0-9_.-]*$",
            message = "登录名需以字母开头，仅允许字母、数字、下划线、点号和短横线")
    @Schema(description = "登录名，全局唯一", example = "chenmo")
    private String username;

    @NotBlank(message = "昵称不能为空")
    @Size(max = 32, message = "昵称长度不能超过 32 个字符")
    @Schema(description = "展示昵称", example = "陈默")
    private String nickname;

    @Email(message = "邮箱格式不正确")
    @Size(max = 128, message = "邮箱长度不能超过 128 个字符")
    @Schema(description = "邮箱，可留空", example = "chenmo@tianma.com")
    private String email;

    @Size(max = 32, message = "角色长度不能超过 32 个字符")
    @Schema(description = "角色编码，留空时默认 " + User.DEFAULT_ROLE
            + "，可选值：ADMIN/PM/DEV/QA/MEMBER", example = "DEV")
    private String role;

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getNickname() {
        return nickname;
    }

    public void setNickname(String nickname) {
        this.nickname = nickname;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }
}
