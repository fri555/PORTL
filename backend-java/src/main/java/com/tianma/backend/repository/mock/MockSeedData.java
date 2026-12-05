package com.tianma.backend.repository.mock;

/**
 * 种子数据主键常量。
 *
 * <p>用户仓库与任务仓库分别播种，但任务的 {@code assigneeId}/{@code creatorId} 必须指向已存在的用户，
 * 因此把用户主键收敛在这里，作为两个仓库之间的唯一约定。
 */
final class MockSeedData {

    /** 管理员：朝暮。 */
    static final Long USER_ID_ADMIN = 1L;

    /** 产品经理：林可。 */
    static final Long USER_ID_PM = 2L;

    /** 研发：陈默。 */
    static final Long USER_ID_DEV = 3L;

    private MockSeedData() {
    }
}
