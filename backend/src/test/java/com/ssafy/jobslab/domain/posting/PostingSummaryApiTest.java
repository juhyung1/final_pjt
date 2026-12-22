package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;

/** WT-07: 운영자 공고 AI 3줄 요약 일괄 생성. 모델 호출은 가짜(AiChatClient mock)라 실제 호출을 하지 않는다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "sum-admin", roles = "ADMIN")
class PostingSummaryApiTest {

	static final String GOOD = "{\"lines\":[\"서비스 백엔드 API를 개발해요.\",\"데이터베이스 쿼리를 설계해요.\",\"배포와 운영을 맡아요.\"]}";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@MockitoBean AiChatClient aiChatClient;

	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('sum-admin','x','a','a')");
		// 다른 테스트가 남긴 공고는 대상에서 뺀다(롤백되는 트랜잭션 안).
		db.update("UPDATE job_posting SET ai_summary='기존' WHERE ai_summary IS NULL");
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) { throw new IllegalStateException(e); }
	}

	long posting(String title, String body) {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body) VALUES ('TEST',?,'회사',1,'ANY',?)", title, body);
		return db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, title);
	}

	String summary(long id) { return db.queryForObject("SELECT ai_summary FROM job_posting WHERE id=?", String.class, id); }

	@Test void 요약이_없는_공고만_만들고_건수를_돌려준다() throws Exception {
		long a = posting("대상 공고", "백엔드 API 개발과 DB 설계, 배포 운영");
		long hasSummary = posting("이미 있음", "본문");
		db.update("UPDATE job_posting SET ai_summary='옛 요약' WHERE id=?", hasSummary);
		long noBody = posting("본문 없음", "   ");
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 100));
		mvc.perform(post("/api/admin/postings/summaries/generate").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(1)).andExpect(jsonPath("$.generated").value(1)).andExpect(jsonPath("$.failed").value(0));
		assertThat(summary(a)).isEqualTo("서비스 백엔드 API를 개발해요.\n데이터베이스 쿼리를 설계해요.\n배포와 운영을 맡아요.");
		assertThat(db.queryForObject("SELECT ai_summary_at FROM job_posting WHERE id=?", Object.class, a)).isNotNull();
		assertThat(summary(hasSummary)).isEqualTo("옛 요약");
		assertThat(summary(noBody)).isNull();
		// 두 번째 실행은 할 일이 없고 모델도 부르지 않는다.
		Mockito.clearInvocations(aiChatClient);
		mvc.perform(post("/api/admin/postings/summaries/generate").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(0));
		verify(aiChatClient, never()).complete(anyString(), anyString());
	}

	@Test void 건별_실패는_건너뛰고_세어_준다() throws Exception {
		long ok = posting("성공 공고", "본문 가");
		long modelFail = posting("호출 실패", "본문 나");
		long badFormat = posting("형식 오류", "본문 다");
		long invented = posting("숫자 지어냄", "본문 라");
		// id 큰 순서로 처리한다: 숫자 지어냄 → 형식 오류 → 호출 실패 → 성공
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(
				new AiCompletion("{\"lines\":[\"연봉 9999만원을 줘요.\",\"둘째\",\"셋째\"]}", 1),
				new AiCompletion("{\"lines\":[\"하나만\"]}", 1))
				.thenThrow(new AiClientException("AI_TIMEOUT", "시간 초과"))
				.thenReturn(new AiCompletion(GOOD, 1));
		mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", "10").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(4)).andExpect(jsonPath("$.generated").value(1)).andExpect(jsonPath("$.failed").value(3));
		assertThat(summary(ok)).isNotNull();
		assertThat(summary(modelFail)).isNull();
		assertThat(summary(badFormat)).isNull();
		assertThat(summary(invented)).isNull();
	}

	@Test void 생성_도중_본문이_바뀐_공고는_옛_요약을_저장하지_않고_다음_대상으로_남는다() throws Exception {
		long a = posting("도중 수정", "옛 본문");
		when(aiChatClient.complete(anyString(), anyString())).thenAnswer(inv -> {
			// 모델이 답하는 사이 운영자가 본문을 고친 상황(AdminPostingService 는 요약을 NULL 로 둔다).
			db.update("UPDATE job_posting SET body='새 본문' WHERE id=?", a);
			return new AiCompletion(GOOD, 1);
		});
		mvc.perform(post("/api/admin/postings/summaries/generate").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(1)).andExpect(jsonPath("$.generated").value(0)).andExpect(jsonPath("$.failed").value(1));
		assertThat(summary(a)).isNull();
		// 다음 실행에서는 새 본문으로 만든다.
		Mockito.reset(aiChatClient);
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 1));
		mvc.perform(post("/api/admin/postings/summaries/generate").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.generated").value(1));
		assertThat(summary(a)).isNotNull();
	}

	@Test void 반복_실패하는_공고는_뒤로_밀려_다른_공고가_처리된다() throws Exception {
		long older = posting("오래된 정상", "본문 정상");
		long bad = posting("계속 실패", "본문 실패");
		when(aiChatClient.complete(anyString(), anyString())).thenThrow(new AiClientException("AI_TIMEOUT", "시간 초과"));
		mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", "1").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(1)).andExpect(jsonPath("$.failed").value(1));
		assertThat(db.queryForObject("SELECT ai_summary_failed_at FROM job_posting WHERE id=?", Object.class, bad)).isNotNull();
		Mockito.reset(aiChatClient);
		// limit 1 이어도 이번에는 실패 이력 없는 오래된 공고가 먼저 뽑혀 처리된다.
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 1));
		mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", "1").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.generated").value(1));
		assertThat(summary(older)).isNotNull();
		assertThat(summary(bad)).isNull();
		// 남은 건 실패 이력 있는 공고뿐이라도 재시도 대상이다(성공하면 실패 시각이 지워진다).
		mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", "1").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.generated").value(1));
		assertThat(summary(bad)).isNotNull();
		assertThat(db.queryForObject("SELECT ai_summary_failed_at FROM job_posting WHERE id=?", Object.class, bad)).isNull();
	}

	@Test void limit은_범위를_지키고_그_수만큼만_처리한다() throws Exception {
		for (int i = 0; i < 3; i++) posting("공고 " + i, "본문 " + i);
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 1));
		mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", "2").with(this::csrf)).andExpect(status().isOk())
				.andExpect(jsonPath("$.requested").value(2)).andExpect(jsonPath("$.generated").value(2));
		for (String bad : new String[] { "0", "51", "-1" }) {
			mvc.perform(post("/api/admin/postings/summaries/generate").param("limit", bad).with(this::csrf))
					.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_LIMIT"));
		}
	}

	@Test void 회원의_하루_AI_한도_기록을_만들지_않는다() throws Exception {
		posting("한도 공고", "본문");
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 1));
		long before = db.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class);
		mvc.perform(post("/api/admin/postings/summaries/generate").with(this::csrf)).andExpect(status().isOk());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class)).isEqualTo(before);
	}

	@Test void 상세_응답에_요약이_들어간다() throws Exception {
		long a = posting("요약 상세", "본문");
		long b = posting("요약 없는 상세", "본문");
		db.update("UPDATE job_posting SET ai_summary='첫째\n둘째\n셋째' WHERE id=?", a);
		mvc.perform(get("/api/postings/{id}", a)).andExpect(status().isOk()).andExpect(jsonPath("$.aiSummary").value("첫째\n둘째\n셋째"));
		mvc.perform(get("/api/postings/{id}", b)).andExpect(status().isOk()).andExpect(jsonPath("$.aiSummary").doesNotExist());
	}

	@Test void 운영자_본문을_고치면_옛_요약을_지운다() throws Exception {
		long a = posting("본문 수정", "옛 본문");
		db.update("UPDATE job_posting SET ai_summary='옛 요약', ai_summary_at=CURRENT_TIMESTAMP, source_url='https://example.com/jobs/1', expires_at='2099-12-31' WHERE id=?", a);
		mvc.perform(patch("/api/admin/postings/{id}", a).with(this::csrf).contentType("application/json").content("{\"title\":\"제목만\"}")).andExpect(status().isOk());
		assertThat(summary(a)).isEqualTo("옛 요약");
		mvc.perform(patch("/api/admin/postings/{id}", a).with(this::csrf).contentType("application/json").content("{\"body\":\"새 본문\"}")).andExpect(status().isOk());
		assertThat(summary(a)).isNull();
	}

	@Test void 운영자만_쓸_수_있다() throws Exception {
		posting("권한 공고", "본문");
		mvc.perform(post("/api/admin/postings/summaries/generate").with(anonymous()).with(this::csrf)).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/admin/postings/summaries/generate").with(user("sum-member").roles("USER")).with(this::csrf)).andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/postings/summaries/generate")).andExpect(status().isForbidden());
		verify(aiChatClient, never()).complete(anyString(), anyString());
	}
}
