package com.tianma.backend.dto;

import com.tianma.backend.domain.User;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 用户响应体。
 */
@Schema(description = "用户信息")
public class UserVO {

    @Schema(description = "用户 ID", example = "3")
    private Long id;

    @Schema(description = "登录名", example = "chenmo")
    private String username;

    @Schema(description = "昵称", example = "陈默")
    private String nickname;

    @Schema(description = "邮箱", example = "chenmo@tianma.com")
    private String email;

    @Schema(description = "角色编码", example = "DEV")
    private String role;

    @Schema(description = "角色中文名", example = "研发")
    private String roleLabel;

    /**
     * 由领域对象装配视图对象。
     *
     * @param user 用户领域对象
     * @return 视图对象；入参为 null 时返回 null，便于处理关联人缺失的情况
     */
    public static UserVO from(User user) {
        if (user == null) {
            return null;
        }
        UserVO vo = new UserVO();
        vo.setId(user.getId());
        vo.setUsername(user.getUsername());
        vo.setNickname(user.getNickname());
        vo.setEmail(user.getEmail());
        vo.setRole(user.getRole());
        vo.setRoleLabel(User.roleLabel(user.getRole()));
        return vo;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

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

    public String getRoleLabel() {
        return roleLabel;
    }

    public void setRoleLabel(String roleLabel) {
        this.roleLabel = roleLabel;
    }
}
