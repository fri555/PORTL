package com.tianma.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * 任务/工单管理系统后端启动类。
 *
 * <p>演示用骨架：数据全部驻留在内存（{@code com.tianma.backend.repository.mock}），
 * 应用重启后回到种子数据状态，不存在任何持久化副作用。
 */
@SpringBootApplication
public class BackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(BackendApplication.class, args);
    }
}
