package com.tianma.backend.common;

import java.util.Locale;

/**
 * 关键字匹配工具：空关键字视为不限制，非空时忽略大小写做“任意字段包含”匹配。
 */
public final class KeywordMatcher {

    private KeywordMatcher() {
    }

    /**
     * 判断记录是否命中关键字。
     *
     * @param keyword 关键字，null 或空白表示不过滤
     * @param fields  参与匹配的字段值，允许包含 null
     * @return 命中（或无需过滤）返回 true
     */
    public static boolean matches(String keyword, String... fields) {
        if (keyword == null || keyword.isBlank()) {
            return true;
        }
        String normalized = keyword.trim().toLowerCase(Locale.ROOT);
        for (String field : fields) {
            if (field != null && field.toLowerCase(Locale.ROOT).contains(normalized)) {
                return true;
            }
        }
        return false;
    }
}
