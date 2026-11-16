package com.jecheol;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

// 사용자 조회는 JWT 필터가 직접 하므로 기본 인메모리 사용자 생성을 끈다
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class JecheolApplication {

    public static void main(String[] args) {
        SpringApplication.run(JecheolApplication.class, args);
    }
}
