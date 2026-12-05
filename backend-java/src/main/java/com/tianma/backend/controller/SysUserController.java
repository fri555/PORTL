package com.tianma.backend.controller;

import com.tianma.backend.common.PageResult;
import com.tianma.backend.common.Result;
import com.tianma.backend.dto.UserCreateRequest;
import com.tianma.backend.dto.UserVO;
import com.tianma.backend.service.SysUserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 用户管理接口。
 *
 * <p>数据来自内存仓库，重启后回到 3 条种子用户；接口形态按真实 REST 约定设计，便于后续替换实现。
 */
@Tag(name = "用户管理", description = "系统用户的分页、详情、新增、修改、删除")
@Validated
@RestController
@RequestMapping("/api/users")
public class SysUserController {

    private final SysUserService userService;

    public SysUserController(SysUserService userService) {
        this.userService = userService;
    }

    /**
     * 分页查询用户。
     *
     * @param pageNum  页码
     * @param pageSize 每页条数
     * @param keyword  关键字，匹配登录名或昵称
     * @param role     角色编码过滤
     * @return 用户分页结果
     */
    @Operation(summary = "分页查询用户", description = "支持按登录名/昵称关键字与角色过滤，结果按用户 ID 升序")
    @GetMapping
    public Result<PageResult<UserVO>> page(
            @Parameter(description = "页码，从 1 开始") @RequestParam(defaultValue = "1")
            @Min(value = 1, message = "pageNum 最小为 1") int pageNum,
            @Parameter(description = "每页条数，1~100") @RequestParam(defaultValue = "10")
            @Min(value = 1, message = "pageSize 最小为 1") @Max(value = 100, message = "pageSize 最大为 100") int pageSize,
            @Parameter(description = "关键字，匹配登录名或昵称") @RequestParam(required = false) String keyword,
            @Parameter(description = "角色编码：ADMIN/PM/DEV/QA/MEMBER") @RequestParam(required = false) String role) {
        return Result.ok(userService.pageUsers(pageNum, pageSize, keyword, role));
    }

    /**
     * 查询用户详情。
     *
     * @param id 用户 ID
     * @return 用户信息
     */
    @Operation(summary = "查询用户详情", description = "按主键返回单个用户，含角色中文名；用户不存在时响应体 code=404")
    @GetMapping("/{id}")
    public Result<UserVO> detail(@Parameter(description = "用户 ID") @PathVariable Long id) {
        return Result.ok(userService.getUser(id));
    }

    /**
     * 新增用户。
     *
     * @param request 请求体
     * @return 新增后的用户信息
     */
    @Operation(summary = "新增用户", description = "登录名全局唯一（忽略大小写），角色留空时默认 MEMBER")
    @PostMapping
    public Result<UserVO> create(@Valid @RequestBody UserCreateRequest request) {
        return Result.ok(userService.createUser(request));
    }

    /**
     * 修改用户。
     *
     * @param id      用户 ID
     * @param request 请求体
     * @return 修改后的用户信息
     */
    @Operation(summary = "修改用户", description = "整体覆盖登录名、昵称、邮箱与角色，语义与新增一致")
    @PutMapping("/{id}")
    public Result<UserVO> update(@Parameter(description = "用户 ID") @PathVariable Long id, @Valid @RequestBody UserCreateRequest request) {
        return Result.ok(userService.updateUser(id, request));
    }

    /**
     * 删除用户。
     *
     * @param id 用户 ID
     * @return 空数据的成功响应
     */
    @Operation(summary = "删除用户", description = "该用户仍作为负责人或创建人关联任务时返回 409")
    @DeleteMapping("/{id}")
    public Result<Void> delete(@Parameter(description = "用户 ID") @PathVariable Long id) {
        userService.deleteUser(id);
        return Result.ok();
    }
}
