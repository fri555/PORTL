package com.tianma.backend.domain;

/**
 * 任务优先级。
 *
 * <p>{@code weight} 用于列表排序（数值越大越紧急），{@code label} 供前端直接展示，
 * {@code tone} 给前端一个稳定的视觉档位，避免各处硬编码颜色映射。
 */
public enum TaskPriority {

    /** 低：可排期处理。 */
    LOW("低", 1, "info"),

    /** 中：默认档位。 */
    MEDIUM("中", 2, "normal"),

    /** 高：需要当周处理。 */
    HIGH("高", 3, "warning"),

    /** 紧急：阻塞业务，需当日响应。 */
    URGENT("紧急", 4, "danger");

    private final String label;

    private final int weight;

    private final String tone;

    TaskPriority(String label, int weight, String tone) {
        this.label = label;
        this.weight = weight;
        this.tone = tone;
    }

    /**
     * 中文展示名。
     *
     * @return 优先级中文名
     */
    public String getLabel() {
        return label;
    }

    /**
     * 排序权重，降序代表越紧急。
     *
     * @return 1~4 的权重值
     */
    public int getWeight() {
        return weight;
    }

    /**
     * 前端展示档位：info / normal / warning / danger。
     *
     * @return 语义化色阶标识
     */
    public String getTone() {
        return tone;
    }
}
