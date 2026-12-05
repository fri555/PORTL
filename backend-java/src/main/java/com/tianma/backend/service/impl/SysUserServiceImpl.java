package com.tianma.backend.service.impl;

import com.tianma.backend.common.BusinessException;
import com.tianma.backend.common.KeywordMatcher;
import com.tianma.backend.common.PageResult;
import com.tianma.backend.domain.User;
import com.tianma.backend.dto.UserCreateRequest;
import com.tianma.backend.dto.UserVO;
import com.tianma.backend.repository.mock.InMemoryTaskRepository;
import com.tianma.backend.repository.mock.InMemoryUserRepository;
import com.tianma.backend.service.SysUserService;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;

/**
 * 用户管理服务实现：校验规则集中在本类，仓库只负责存取。
 */
@Service
public class SysUserServiceImpl implements SysUserService {

    private final InMemoryUserRepository userRepository;

    private final InMemoryTaskRepository taskRepository;

    public SysUserServiceImpl(InMemoryUserRepository userRepository, InMemoryTaskRepository taskRepository) {
        this.userRepository = userRepository;
        this.taskRepository = taskRepository;
    }

    @Override
    public PageResult<UserVO> pageUsers(int pageNum, int pageSize, String keyword, String role) {
        String roleFilter = normalizeRole(role);
        PageResult<User> data = userRepository.page(pageNum, pageSize,
                user -> KeywordMatcher.matches(keyword, user.getUsername(), user.getNickname())
                        && (roleFilter == null || roleFilter.equals(user.getRole())),
                null);
        List<UserVO> list = data.getList().stream().map(UserVO::from).toList();
        return PageResult.of(list, data.getTotal(), data.getPageNum(), data.getPageSize());
    }

    @Override
    public UserVO getUser(Long id) {
        return UserVO.from(requireUser(id));
    }

    @Override
    public UserVO createUser(UserCreateRequest request) {
        String username = request.getUsername().trim();
        assertUsernameAvailable(username, null);
        User user = new User(username, request.getNickname().trim(), trimToNull(request.getEmail()),
                resolveRole(request.getRole()));
        return UserVO.from(userRepository.save(user));
    }

    @Override
    public UserVO updateUser(Long id, UserCreateRequest request) {
        User user = requireUser(id);
        String username = request.getUsername().trim();
        assertUsernameAvailable(username, id);
        user.setUsername(username);
        user.setNickname(request.getNickname().trim());
        user.setEmail(trimToNull(request.getEmail()));
        user.setRole(resolveRole(request.getRole()));
        return UserVO.from(userRepository.update(user));
    }

    @Override
    public void deleteUser(Long id) {
        requireUser(id);
        long referenced = taskRepository.countByUserId(id);
        if (referenced > 0) {
            throw BusinessException.conflict("用户 " + id + " 仍关联 " + referenced
                    + " 条任务，请先重新分配或删除这些任务");
        }
        userRepository.delete(id);
    }

    /**
     * 按主键取用户，不存在时抛 404。
     *
     * @param id 用户 ID
     * @return 用户领域对象
     */
    private User requireUser(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("用户不存在，id=" + id));
    }

    /**
     * 校验登录名未被其他用户占用（忽略大小写）。
     *
     * @param username 待校验登录名
     * @param selfId   当前用户 ID，新增时传 null
     */
    private void assertUsernameAvailable(String username, Long selfId) {
        userRepository.findByUsername(username).ifPresent(existing -> {
            if (!existing.getId().equals(selfId)) {
                throw BusinessException.conflict("登录名已被占用: " + username);
            }
        });
    }

    /**
     * 写入场景的角色解析：留空回落默认角色，非法取值直接拒绝。
     *
     * @param role 请求中的角色编码
     * @return 合法角色编码
     */
    private String resolveRole(String role) {
        String normalized = normalizeRole(role);
        return normalized == null ? User.DEFAULT_ROLE : normalized;
    }

    /**
     * 角色编码归一化：去空格转大写并校验取值，留空返回 null。
     *
     * @param role 原始角色编码
     * @return 归一化后的角色编码，留空返回 null
     */
    private String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        String normalized = role.trim().toUpperCase(Locale.ROOT);
        if (!User.isValidRole(normalized)) {
            throw BusinessException.badRequest("角色不合法: " + role + "，可选值 " + User.roleHint());
        }
        return normalized;
    }

    /**
     * 空白串归一为 null，避免邮箱存入空字符串。
     *
     * @param value 原始值
     * @return 去空格后的值，全为空白时返回 null
     */
    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
