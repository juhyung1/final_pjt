package com.ssafy.jobslab;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(excludeName = {
		// 사용자 계정은 직접 만든다. 기본 계정(user + 임시 비밀번호 로그)을 만들지 않는다.
		"org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration"
})
public class JobslabApplication {

	public static void main(String[] args) {
		SpringApplication.run(JobslabApplication.class, args);
	}

}
