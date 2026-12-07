package com.ssafy.jobslab.global.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * {@code @Scheduled} 작업을 켠다. {@code app.scheduling.enabled=false} 이면 꺼서(기본은 켬) 테스트가 스케줄러를 저절로 돌리지 않게 한다.
 * 꺼도 작업 메서드는 그대로 있어 테스트가 직접 부를 수 있다.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "app.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
