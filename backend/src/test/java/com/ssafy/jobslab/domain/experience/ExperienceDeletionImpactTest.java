package com.ssafy.jobslab.domain.experience;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

/** WT-07 경험·체크인을 지우기 전에 함께 사라질 챌린지 인증 수를 알려 주는 조회. 행은 SQL 로 넣는다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "impact-tester")
class ExperienceDeletionImpactTest {
    static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired tools.jackson.databind.ObjectMapper json;
    long user, other;

    @BeforeEach void setup() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('impact-tester','x','t','t')");
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('impact-other','x','o','o')");
        user = db.queryForObject("SELECT id FROM users WHERE login_id='impact-tester'", Long.class);
        other = db.queryForObject("SELECT id FROM users WHERE login_id='impact-other'", Long.class);
    }
    MockHttpServletRequest csrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token); request.addHeader("X-XSRF-TOKEN", token.getValue()); return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    long experience(long owner) {
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,?,'PROJECT','과제')", owner, TODAY);
        return db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
    }
    long checkin(long owner, long experience, LocalDate date) {
        db.update("INSERT INTO checkin (user_id,experience_id,reason,done_date) VALUES (?,?,'OTHER',?)", owner, experience, date);
        return db.queryForObject("SELECT MAX(id) FROM checkin", Long.class);
    }
    long challenge(LocalDate start, LocalDate end, boolean deleted) {
        db.update("INSERT INTO challenge (job_role_id,title,start_date,end_date,target_count,deleted,created_by) VALUES (1,'챌린지',?,?,3,?,?)", start, end, deleted, other);
        return db.queryForObject("SELECT MAX(id) FROM challenge", Long.class);
    }
    long join(long challenge, String status) {
        db.update("INSERT INTO participation (challenge_id,user_id,status) VALUES (?,?,?)", challenge, user, status);
        return db.queryForObject("SELECT MAX(id) FROM participation", Long.class);
    }
    void certify(long participation, String type, long activityId) {
        db.update("INSERT INTO certification (participation_id,activity_type,activity_id) VALUES (?,?,?)", participation, type, activityId);
    }
    long ongoing() { return challenge(TODAY.minusDays(3), TODAY.plusDays(3), false); }
    /** 달성도에 세어지는 인증 수(ChallengeMapper 의 읽기 기준과 같은 조건)를 내 전체 참여에서 센다. */
    int achieved() {
        return db.queryForObject("""
                SELECT COUNT(*) FROM certification ct JOIN participation pp ON pp.id = ct.participation_id
                  JOIN challenge ch ON ch.id = pp.challenge_id JOIN checkin ck ON ck.id = ct.activity_id
                WHERE ct.activity_type='CHECKIN' AND pp.user_id=? AND ch.deleted=FALSE
                  AND ck.done_date BETWEEN ch.start_date AND ch.end_date AND ck.done_date <= ?
                """, Integer.class, user, TODAY);
    }

    @Test void 인증이_없으면_0과_0이다() throws Exception {
        long exp = experience(user);
        checkin(user, exp, TODAY);
        mvc.perform(get("/api/experiences/{id}/deletion-impact", exp)).andExpect(status().isOk())
                .andExpect(jsonPath("$.challengeCertificationCount").value(0)).andExpect(jsonPath("$.challengeCount").value(0));
    }

    @Test void 체크인_두_건이_한_챌린지에_인증됐으면_2건_1개다() throws Exception {
        long exp = experience(user);
        long p = join(ongoing(), "JOINED");
        certify(p, "CHECKIN", checkin(user, exp, TODAY));
        certify(p, "CHECKIN", checkin(user, exp, TODAY.minusDays(1)));
        mvc.perform(get("/api/experiences/{id}/deletion-impact", exp))
                .andExpect(jsonPath("$.challengeCertificationCount").value(2)).andExpect(jsonPath("$.challengeCount").value(1));
    }

    @Test void 챌린지가_둘이면_챌린지_수는_중복없이_센다() throws Exception {
        long exp = experience(user);
        long c1 = checkin(user, exp, TODAY), c2 = checkin(user, exp, TODAY.minusDays(1));
        long p1 = join(ongoing(), "JOINED"), p2 = join(ongoing(), "JOINED");
        certify(p1, "CHECKIN", c1); certify(p1, "CHECKIN", c2); certify(p2, "CHECKIN", c1);
        mvc.perform(get("/api/experiences/{id}/deletion-impact", exp))
                .andExpect(jsonPath("$.challengeCertificationCount").value(3)).andExpect(jsonPath("$.challengeCount").value(2));
    }

    @Test void 지워진_챌린지_나간_참여_기간_밖_인증과_다른_경험_실험_인증은_세지_않는다() throws Exception {
        long exp = experience(user), otherExp = experience(user);
        certify(join(challenge(TODAY.minusDays(3), TODAY.plusDays(3), true), "JOINED"), "CHECKIN", checkin(user, exp, TODAY));
        certify(join(ongoing(), "LEFT"), "CHECKIN", checkin(user, exp, TODAY));
        certify(join(ongoing(), "JOINED"), "CHECKIN", checkin(user, exp, TODAY.minusDays(30)));
        certify(join(ongoing(), "JOINED"), "CHECKIN", checkin(user, otherExp, TODAY));
        certify(join(ongoing(), "JOINED"), "EXPERIMENT", checkin(user, exp, TODAY));
        mvc.perform(get("/api/experiences/{id}/deletion-impact", exp))
                .andExpect(jsonPath("$.challengeCertificationCount").value(0)).andExpect(jsonPath("$.challengeCount").value(0));
    }

    @Test void 남의_경험과_없는_경험은_404다() throws Exception {
        long theirs = experience(other);
        mvc.perform(get("/api/experiences/{id}/deletion-impact", theirs)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        mvc.perform(get("/api/experiences/{id}/deletion-impact", 999999999L)).andExpect(status().isNotFound());
    }

    @Test void 실제로_지우면_사라진_달성_인증_수가_알려_준_수와_같다() throws Exception {
        long exp = experience(user), keep = experience(user);
        long p = join(ongoing(), "JOINED");
        certify(p, "CHECKIN", checkin(user, exp, TODAY));
        certify(p, "CHECKIN", checkin(user, exp, TODAY.minusDays(1)));
        certify(p, "CHECKIN", checkin(user, keep, TODAY.minusDays(2)));
        int before = achieved();
        int told = json.readTree(
                mvc.perform(get("/api/experiences/{id}/deletion-impact", exp)).andReturn().getResponse().getContentAsString())
                .get("challengeCertificationCount").asInt();
        mvc.perform(delete("/api/experiences/{id}", exp).with(this::csrf)).andExpect(status().isNoContent());
        assertThat(before - achieved()).isEqualTo(told).isEqualTo(2);
    }

    @Test void 체크인_하나도_같은_규칙으로_알려_준다() throws Exception {
        long exp = experience(user);
        long p = join(ongoing(), "JOINED");
        long c1 = checkin(user, exp, TODAY), c2 = checkin(user, exp, TODAY.minusDays(1));
        certify(p, "CHECKIN", c1);
        mvc.perform(get("/api/checkins/{id}/deletion-impact", c1))
                .andExpect(jsonPath("$.challengeCertificationCount").value(1)).andExpect(jsonPath("$.challengeCount").value(1));
        mvc.perform(get("/api/checkins/{id}/deletion-impact", c2))
                .andExpect(jsonPath("$.challengeCertificationCount").value(0));
        long theirs = checkin(other, experience(other), TODAY);
        mvc.perform(get("/api/checkins/{id}/deletion-impact", theirs)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CHECKIN_NOT_FOUND"));
    }
}
