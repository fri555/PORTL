package com.tianma.backend.service;

import com.tianma.backend.common.PageResult;
import com.tianma.backend.dto.UserCreateRequest;
import com.tianma.backend.dto.UserVO;

/**
 * 用户管理服务。
 *
 * <p>负责登录名唯一性、角色取值合法性，以及删除前的任务引用检查。
 */
public interface SysUserService {

    /**
     * 分页查询用户。
     *
     * @param pageNum  页码，从 1 开始
     * @param pageSize 每页条数
     * @param keyword  关键字，匹配登录名或昵称，可为空
     * @param role     角色编码精确过滤，可为空
     * @return 用户分页结果
     */
    PageResult<UserVO> pageUsers(int pageNum, int pageSize, String keyword, String role);

    /**
     * 查询用户详情。
     *
     * @param id 用户 ID
     * @return 用户视图对象
     */
    UserVO getUser(Long id);

    /**
     * 新增用户。
     *
     * @param request 请求体
     * @return 新增后的用户视图对象
     */
    UserVO createUser(UserCreateRequest request);

    /**
     * 修改用户，按请求体整体覆盖可编辑字段。
     *
     * @param id      用户 ID
     * @param request 请求体
     * @return 修改后的用户视图对象
     */
    UserVO updateUser(Long id, UserCreateRequest request);

    /**
     * 删除用户；仍存在关联任务时拒绝删除。
     *
     * @param id 用户 ID
     */
    void deleteUser(Long id);
}
