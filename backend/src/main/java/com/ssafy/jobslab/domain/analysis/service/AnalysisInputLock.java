package com.ssafy.jobslab.domain.analysis.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.ssafy.jobslab.global.error.ApiException;

/** 동일 회원의 분석 생성과 체크인 변경을 트랜잭션 종료까지 직렬화한다. */
@Component
public class AnalysisInputLock {
    private final JdbcTemplate db;

    public AnalysisInputLock(JdbcTemplate db) { this.db = db; }

    public void lock(long userId) {
        if (db.queryForList("SELECT id FROM users WHERE id = ? FOR UPDATE", Long.class, userId).isEmpty()) {
            throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
        }
    }
}
