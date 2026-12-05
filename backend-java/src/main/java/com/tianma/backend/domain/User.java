package com.tianma.backend.domain;

import java.util.Set;
import java.util.TreeSet;

/**
 * 系统用户（任务创建人 / 负责人 / 管理员）。
 *
 * <p>演示骨架不接数据库，实例由 {@code InMemoryUserRepository} 在启动时播种，
 * {@code id} 由内存仓库自增分配，业务代码不应自行改写。
 */
public class User {

    /** 系统管理员：可维护全部任务与用户。 */
    public static final String ROLE_ADMIN = "ADMIN";

    /** 产品经理：负责任务拆解与验收。 */
    public static final String ROLE_PM = "PM";

    /** 研发：任务主要负责人。 */
    public static final String ROLE_DEV = "DEV";

    /** 测试：负责缺陷类任务。 */
    public static final String ROLE_QA = "QA";

    /** 普通成员：只参与被分配的任务。 */
    public static final String ROLE_MEMBER = "MEMBER";

    /** 未显式指定角色时的默认值。 */
    public static final String DEFAULT_ROLE = ROLE_MEMBER;

    /** 合法角色取值集合，供 DTO 与服务层校验。 */
    public static final Set<String> ROLES = Set.of(ROLE_ADMIN, ROLE_PM, ROLE_DEV, ROLE_QA, ROLE_MEMBER);

    private Long id;

    private String username;

    private String nickname;

    private String email;

    private String role;

    public User() {
    }

    public User(String username, String nickname, String email, String role) {
        this.username = username;
        this.nickname = nickname;
        this.email = email;
        this.role = role;
    }

    /**
     * 角色中文名，未知角色原样返回，避免前端拿到 null。
     *
     * @param role 角色编码
     * @return 角色展示名
     */
    public static String roleLabel(String role) {
        if (role == null) {
            return "";
        }
        return switch (role) {
            case ROLE_ADMIN -> "系统管理员";
            case ROLE_PM -> "产品经理";
            case ROLE_DEV -> "研发";
            case ROLE_QA -> "测试";
            case ROLE_MEMBER -> "普通成员";
            default -> role;
        };
    }

    /**
     * 校验角色编码是否在允许范围内。
     *
     * @param role 角色编码
     * @return 合法返回 true
     */
    public static boolean isValidRole(String role) {
        return ROLES.contains(role);
    }

    /**
     * 报错提示用的角色取值清单，按字典序排列以保证告警文案稳定。
     *
     * @return 形如 {@code ADMIN/DEV/MEMBER/PM/QA} 的提示串
     */
    public static String roleHint() {
        return String.join("/", new TreeSet<>(ROLES));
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

    @Override
    public String toString() {
        return "User{id=" + id + ", username='" + username + "', nickname='" + nickname + "', role='" + role + "'}";
    }
}
