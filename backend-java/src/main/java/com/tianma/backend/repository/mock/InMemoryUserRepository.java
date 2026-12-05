package com.tianma.backend.repository.mock;

import com.tianma.backend.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * 用户内存仓库：进程内维护 3 条种子用户，重启即回到初始状态。
 *
 * <p>接真实库时，本类可替换为 MyBatis Mapper 或 JPA Repository，Service 层只需保留同名方法。
 */
@Repository
public class InMemoryUserRepository extends AbstractInMemoryRepository<User> {

    private static final Logger log = LoggerFactory.getLogger(InMemoryUserRepository.class);

    public InMemoryUserRepository() {
        seed(MockSeedData.USER_ID_ADMIN, "zhaomu", "朝暮", "zhaomu@tianma.com", User.ROLE_ADMIN);
        seed(MockSeedData.USER_ID_PM, "linke", "林可", "linke@tianma.com", User.ROLE_PM);
        seed(MockSeedData.USER_ID_DEV, "chenmo", "陈默", "chenmo@tianma.com", User.ROLE_DEV);
        log.info("用户内存仓库初始化完成，种子数据 {} 条", list().size());
    }

    /**
     * 按登录名查找（忽略大小写），用于新增/修改时的唯一性校验。
     *
     * @param username 登录名
     * @return 命中则返回用户，否则空 Optional
     */
    public Optional<User> findByUsername(String username) {
        if (username == null || username.isBlank()) {
            return Optional.empty();
        }
        String normalized = username.trim();
        return list().stream()
                .filter(user -> normalized.equalsIgnoreCase(user.getUsername()))
                .findFirst();
    }

    @Override
    protected Long idOf(User entity) {
        return entity.getId();
    }

    @Override
    protected void assignId(User entity, Long id) {
        entity.setId(id);
    }

    /**
     * 写入一条带固定主键的种子用户，便于任务仓库引用同一批 ID。
     *
     * @param id       主键
     * @param username 登录名
     * @param nickname 昵称
     * @param email    邮箱
     * @param role     角色编码
     */
    private void seed(Long id, String username, String nickname, String email, String role) {
        User user = new User(username, nickname, email, role);
        user.setId(id);
        save(user);
    }
}
