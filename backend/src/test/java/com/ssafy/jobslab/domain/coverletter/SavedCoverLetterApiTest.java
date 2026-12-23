package com.ssafy.jobslab.domain.coverletter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.WithdrawalService;

import tools.jackson.databind.ObjectMapper;

/** 내가 쓴 자소서 API (WT-07): 저장·이어 읽기·목록·삭제, 다른 기기 저장과의 충돌, 남의 글 차단, 탈퇴 삭제. */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class SavedCoverLetterApiTest {

	static final String ME = "cover-me-login";
	static final String OTHER = "cover-other-login";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired ObjectMapper json;
	@Autowired PasswordEncoder encoder;
	@Autowired WithdrawalService withdrawals;

	long me, other, p1, p2;

	// ApplicationApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
	MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
		try {
			var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception ex) { throw new IllegalStateException(ex); }
	}

	ResultActions send(String login, MockHttpServletRequestBuilder builder) throws Exception {
		return mvc.perform(builder.with(user(login)).with(this::realCsrf));
	}

	ResultActions save(String login, long posting, long baseVersion, boolean finished, Object... questions) throws Exception {
		String body = json.writeValueAsString(Map.of("questions", List.of(questions), "excludedExperienceIds", List.of(7, 9),
				"finished", finished, "baseVersion", baseVersion));
		return send(login, put("/api/cover-letters/{id}", posting).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions read(String login, long posting) throws Exception {
		return mvc.perform(get("/api/cover-letters/{id}", posting).with(user(login)));
	}

	long version(ResultActions saved) throws Exception {
		return json.readTree(saved.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("version").asLong();
	}

	ResultActions list(String login) throws Exception {
		return mvc.perform(get("/api/cover-letters").with(user(login)));
	}

	static Map<String, Object> q(String question, String text) {
		return Map.of("question", question, "limit", 1000, "text", text);
	}

	long newUser(String login, String nickname) {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "이름", nickname);
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
	}

	long newPosting(String title, String expiresAt) {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST',?,'테스트회사',1,'ANY',?)", title, expiresAt);
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long aiJob(long owner, long posting, String feature, String status) {
		db.update("INSERT INTO ai_job (owner_id,posting_id,feature,status,idempotency_key) VALUES (?,?,?,?,?)", owner, posting, feature, status, "k" + System.nanoTime());
		return db.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
	}

	int rows(long user) { return db.queryForObject("SELECT COUNT(*) FROM cover_letter WHERE user_id=?", Integer.class, user); }

	@BeforeEach void data() {
		me = newUser(ME, "자소서나");
		other = newUser(OTHER, "자소서남");
		p1 = newPosting("백엔드 신입", "2099-12-31");
		p2 = newPosting("데이터 분석가", "2020-01-01");
	}

	@Test void 저장한_문항과_글을_그대로_다시_읽는다() throws Exception {
		read(ME, p1).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COVER_LETTER_NOT_FOUND"));
		save(ME, p1, 0, false, q("지원 동기", "첫 줄\n\"둘째\" 줄 😀"), q("성장 과정", "")).andExpect(status().isOk()).andExpect(jsonPath("$.version").isNumber());
		read(ME, p1).andExpect(status().isOk())
				.andExpect(jsonPath("$.questions.length()").value(2))
				.andExpect(jsonPath("$.questions[0].text").value("첫 줄\n\"둘째\" 줄 😀"))
				.andExpect(jsonPath("$.questions[0].limit").value(1000))
				.andExpect(jsonPath("$.excludedExperienceIds[1]").value(9))
				.andExpect(jsonPath("$.finished").value(false));
	}

	@Test void 읽었던_버전이면_바꾸고_옛_버전이면_409로_먼저_쓴_글을_지킨다() throws Exception {
		long first = version(save(ME, p1, 0, false, q("동기", "처음")));
		save(ME, p1, first, true, q("동기", "둘째")).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(first + 1)).andExpect(jsonPath("$.finished").value(true));
		for (long stale : new long[] { 0, first }) {
			save(ME, p1, stale, false, q("동기", "늦은 글")).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COVER_LETTER_CONFLICT"));
		}
		read(ME, p1).andExpect(jsonPath("$.questions[0].text").value("둘째"));
		assertThat(rows(me)).isEqualTo(1);
	}

	@Test void 목록은_저장한_글과_AI_결과만_있는_공고를_공고마다_한_줄로_준다() throws Exception {
		save(ME, p2, 0, false, q("동기", "글"), q("과정", " ")).andExpect(status().isOk());
		aiJob(me, p2, "COVER_DRAFT", "SUCCEEDED"); // 저장한 글이 있으면 AI 줄은 없다
		aiJob(me, p1, "COVER_DRAFT", "SUCCEEDED");
		aiJob(me, p1, "COVER_REVIEW", "SUCCEEDED");
		long latest = aiJob(me, p1, "COVER_REWRITE", "SUCCEEDED"); // 저장하지 않은 다시 쓴 글이 가장 최근이다
		aiJob(me, p1, "COVER_DRAFT", "FAILED");
		aiJob(me, p1, "POSTING_HELPER", "SUCCEEDED");
		aiJob(other, p1, "COVER_DRAFT", "SUCCEEDED");
		list(ME).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
				.andExpect(jsonPath("$[?(@.postingId==" + p1 + ")].status").value("AI_ONLY"))
				.andExpect(jsonPath("$[?(@.postingId==" + p1 + ")].aiJobId").value((int) latest))
				.andExpect(jsonPath("$[?(@.postingId==" + p1 + ")].aiFeature").value("COVER_REWRITE"))
				.andExpect(jsonPath("$[?(@.postingId==" + p2 + ")].status").value("WRITING"))
				.andExpect(jsonPath("$[?(@.postingId==" + p2 + ")].questionCount").value(2))
				.andExpect(jsonPath("$[?(@.postingId==" + p2 + ")].writtenCount").value(1))
				.andExpect(jsonPath("$[?(@.postingId==" + p2 + ")].expired").value(true));
	}

	@Test void 남의_자소서는_보이지도_지워지지도_않는다() throws Exception {
		save(ME, p1, 0, false, q("동기", "내 글")).andExpect(status().isOk());
		read(OTHER, p1).andExpect(status().isNotFound());
		list(OTHER).andExpect(jsonPath("$.length()").value(0));
		send(OTHER, delete("/api/cover-letters/{id}", p1)).andExpect(status().isNoContent());
		assertThat(rows(me)).isEqualTo(1);
		mvc.perform(get("/api/cover-letters")).andExpect(status().isUnauthorized());
	}

	@Test void 지우기는_두_번_눌러도_204이고_지운_뒤_저장하면_새로_만든다() throws Exception {
		long deleted = version(save(ME, p1, 0, false, q("동기", "글")));
		send(ME, delete("/api/cover-letters/{id}", p1)).andExpect(status().isNoContent());
		send(ME, delete("/api/cover-letters/{id}", p1)).andExpect(status().isNoContent());
		save(ME, p1, deleted, false, q("동기", "다른 탭의 글")).andExpect(status().isOk());
	}

	@Test void 지우고_다시_만든_글은_지우기_전_버전으로_덮을_수_없다() throws Exception {
		long deleted = version(save(ME, p1, 0, false, q("동기", "옛 글")));
		send(ME, delete("/api/cover-letters/{id}", p1)).andExpect(status().isNoContent());
		save(ME, p1, 0, false, q("동기", "새로 쓴 글")).andExpect(status().isOk());
		save(ME, p1, deleted, false, q("동기", "옛 탭의 글")).andExpect(status().isConflict());
		read(ME, p1).andExpect(jsonPath("$.questions[0].text").value("새로 쓴 글"));
	}

	@Test void 잘못된_값은_저장하지_않는다() throws Exception {
		save(ME, p1, 0, false).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COVER_LETTER_INVALID"));
		save(ME, p1, 0, false, q("1", "a"), q("2", "a"), q("3", "a"), q("4", "a")).andExpect(status().isBadRequest());
		save(ME, p1, 0, false, q(" ", "")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COVER_LETTER_EMPTY"));
		save(ME, p1, 0, false, q("동기", "가".repeat(5001))).andExpect(status().isBadRequest());
		save(ME, p1, 0, false, Map.of("question", "동기", "limit", 99, "text", "글")).andExpect(status().isBadRequest());
		save(ME, 99999999L, 0, false, q("동기", "글")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
		save(ME, p1, 0, false, q("동기", "가".repeat(5000))).andExpect(status().isOk());
		assertThat(rows(me)).isEqualTo(1);
	}

	@Test void 탈퇴하면_내_자소서도_지운다() throws Exception {
		save(ME, p1, 0, false, q("동기", "글")).andExpect(status().isOk());
		save(OTHER, p1, 0, false, q("동기", "남의 글")).andExpect(status().isOk());
		withdrawals.withdraw(me, "password123");
		assertThat(rows(me)).isZero();
		assertThat(rows(other)).isEqualTo(1);
	}

}
