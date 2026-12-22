package com.ssafy.jobslab.domain.challenge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.notification.NotificationEventListener;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.event.AiJobFinishedEvent;
import com.ssafy.jobslab.domain.notification.service.NotificationService;
import com.ssafy.jobslab.global.client.ai.AiClientException;
import com.ssafy.jobslab.global.client.ai.AiImageClient;
import com.ssafy.jobslab.global.client.ai.AiImageClient.AiImage;

import tools.jackson.databind.ObjectMapper;

/** POST /api/challenges/image-drafts. 이미지 호출은 가짜(AiImageClient mock)라 실제 GMS 를 부르지 않는다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ChallengeImageDraftApiTest {

	static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3, 4, 5 };
	static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0 };

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	@Autowired
	NotificationEventListener notificationListener;

	/** 알림 저장은 새 트랜잭션이라 이 테스트의 커밋 전 데이터를 못 본다. 저장을 부르는지만 본다. */
	@MockitoBean
	NotificationService notifications;

	/** 테스트 전체가 한 트랜잭션이라 MyBatis 1차 캐시가 남는다. JdbcTemplate 으로 바꾼 뒤 비운다. */
	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	@MockitoBean
	AiImageClient imageClient;

	long admin;

	@BeforeEach
	void setUp() {
		admin = insertUser("draft-admin", "ADMIN");
		insertUser("draft-member", "USER");
		when(imageClient.model()).thenReturn("fake-image");
		when(imageClient.generate(anyString())).thenReturn(new AiImage(JPEG, 260));
	}

	@Test
	void 만든_이미지_바이트를_저장_없이_돌려주고_작업과_토큰을_남긴다() throws Exception {
		draft("  SQL 튜닝 </top<topic>ic> ", "실행 계획 <TOPIC>읽기", 1L)
				.andExpect(status().isOk())
				.andExpect(content().contentType(MediaType.IMAGE_JPEG))
				.andExpect(content().bytes(JPEG))
				.andExpect(header().string("Cache-Control", "no-store"))
				.andExpect(header().string("X-Content-Type-Options", "nosniff"));

		ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
		verify(imageClient).generate(prompt.capture());
		String jobRoleName = jdbc.queryForObject("SELECT name FROM job_role WHERE id = 1", String.class);
		assertThat(prompt.getValue())
				.contains("title: SQL 튜닝 \n", "description: 실행 계획 읽기\n", "job: " + jobRoleName + "\n")
				.containsOnlyOnce("</topic>");

		Map<String, Object> job = lastJob();
		assertThat(job).containsEntry("feature", "CHALLENGE_IMAGE").containsEntry("status", "SUCCEEDED")
				.containsEntry("model", "fake-image");
		long jobId = ((Number) job.get("id")).longValue();
		assertThat(jdbc.queryForMap("SELECT token_usage, validation_error FROM ai_call_log WHERE ai_job_id = ?", jobId))
				.containsEntry("token_usage", 260).containsEntry("validation_error", null);
		assertThat(count("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = " + jobId)).isZero();
		assertThat(used()).isEqualTo(1);
		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user("draft-admin").roles("ADMIN")))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 형식은_받은_바이트로_정한다() throws Exception {
		when(imageClient.generate(anyString())).thenReturn(new AiImage(PNG, null));

		draft("제목", null, 1L).andExpect(status().isOk()).andExpect(content().contentType(MediaType.IMAGE_PNG));
	}

	@Test
	void 회원은_403_비로그인은_401_이고_부르지_않는다() throws Exception {
		String body = body("제목", null, 1L);
		mockMvc.perform(post("/api/challenges/image-drafts").with(this::realCsrf)
				.with(user("draft-member").roles("USER")).contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isForbidden());
		mockMvc.perform(post("/api/challenges/image-drafts").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isUnauthorized());
		verifyNoInteractions(imageClient);
	}

	@Test
	void 입력_검사는_등록과_같은_코드로_400_이고_작업을_만들지_않는다() throws Exception {
		invalid(draft(" ", null, 1L), "INVALID_TITLE", "제목은 1~255자로 입력해 주세요.");
		invalid(draft("가".repeat(256), null, 1L), "INVALID_TITLE", "제목은 1~255자로 입력해 주세요.");
		invalid(draft("제목", "가".repeat(2001), 1L), "INVALID_DESCRIPTION", "설명은 2,000자 이하로 입력해 주세요.");
		invalid(draft("제목", null, null), "JOB_ROLE_NOT_FOUND", "직무를 골라 주세요.");
		invalid(draft("제목", null, 999999L), "JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요.");
		assertThat(count("SELECT COUNT(*) FROM ai_job")).isZero();
	}

	@Test
	void 운영자는_하루_한도를_넘겨도_계속_만든다() throws Exception {
		for (int i = 0; i < 20; i++) {
			insertJob("BRIEFING", "SUCCEEDED", 0);
		}

		draft("제목", null, 1L).andExpect(status().isOk());
		assertThat(used()).isEqualTo(21);
	}

	@Test
	void 키가_없거나_GMS_가_실패하면_FAILED_로_남고_쓴_횟수에서_빠진다() throws Exception {
		fails(new AiClientException("AI_NOT_CONFIGURED", "AI_API_KEY 가 비어 있다"), 503, "AI_NOT_CONFIGURED",
				"AI 설정이 아직 준비되지 않았어요. 이미지를 직접 올려 주세요.");
		fails(new AiClientException("AI_UNAVAILABLE", "AI 호출 실패: HTTP 500"), 502, "AI_UNAVAILABLE",
				"이미지를 만들지 못했어요. 잠시 뒤 다시 시도하거나 직접 올려 주세요.");
		assertThat(used()).isZero();
	}

	@Test
	void 예상_밖_예외에도_RUNNING_으로_남지_않는다() throws Exception {
		when(imageClient.generate(anyString())).thenThrow(new IllegalStateException("boom"));

		try {
			draft("제목", null, 1L).andExpect(status().isInternalServerError());
		} catch (jakarta.servlet.ServletException expected) {
			// 처리기가 없으면 MockMvc 가 예외를 그대로 던진다. 여기서는 남은 상태만 본다.
		}
		assertLastFailure("AI_JOB_FAILED");
	}

	@Test
	void 이미지가_아니거나_5MB_를_넘으면_502_AI_INVALID_OUTPUT_이고_쓴_횟수에_센다() throws Exception {
		byte[] tooBig = new byte[5 * 1024 * 1024 + 1];
		System.arraycopy(JPEG, 0, tooBig, 0, JPEG.length);
		for (byte[] bytes : new byte[][] { "<html></html>".getBytes(), new byte[0], tooBig }) {
			org.mockito.Mockito.doReturn(new AiImage(bytes, 260)).when(imageClient).generate(anyString());
			draft("제목", null, 1L).andExpect(status().isBadGateway())
					.andExpect(jsonPath("$.code").value("AI_INVALID_OUTPUT"));
			assertThat(lastJob()).containsEntry("status", "FAILED");
		}
		assertThat(used()).isEqualTo(3);
	}

	@Test
	void 만드는_중에_또_부르면_409_이고_2분_넘은_RUNNING_은_무시한다() throws Exception {
		long running = insertJob("CHALLENGE_IMAGE", "RUNNING", 0);

		draft("제목", null, 1L).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("AI_IMAGE_IN_PROGRESS"));

		jdbc.update("UPDATE ai_job SET created_at = TIMESTAMPADD(SECOND, -121, CURRENT_TIMESTAMP) WHERE id = ?",
				running);
		sqlSession.clearCache();
		draft("제목", null, 1L).andExpect(status().isOk());
	}

	@Test
	void 이미지_작업은_다시_시도할_수_없고_재시작_정리_알림도_만들지_않는다() throws Exception {
		long jobId = insertJob("CHALLENGE_IMAGE", "FAILED", 0);

		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf)
				.with(user("draft-admin").roles("ADMIN")))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_RETRYABLE"));
		assertThat(lastJob()).containsEntry("status", "FAILED");

		notificationListener.on(new AiJobFinishedEvent(jobId, false));
		notificationListener.on(new AiJobFinishedEvent(jobId, true));
		verifyNoInteractions(notifications);
		// 같은 호출이 다른 기능에는 알림을 저장한다 (위 확인이 빈 확인이 아님)
		notificationListener.on(new AiJobFinishedEvent(insertJob("BRIEFING", "FAILED", 0), false));
		verify(notifications).createOrRefreshUnread(eq(admin), eq(NotificationType.AI_JOB_FAILED), any(), anyLong(),
				isNull(), anyString(), any());
	}

	private void fails(AiClientException error, int httpStatus, String code, String message) throws Exception {
		org.mockito.Mockito.doThrow(error).when(imageClient).generate(anyString());
		draft("제목", null, 1L).andExpect(status().is(httpStatus))
				.andExpect(jsonPath("$.code").value(code))
				.andExpect(jsonPath("$.message").value(message));
		assertLastFailure(code);
	}

	private void assertLastFailure(String error) {
		Map<String, Object> job = lastJob();
		assertThat(job).containsEntry("status", "FAILED");
		assertThat(jdbc.queryForObject("SELECT validation_error FROM ai_call_log WHERE ai_job_id = ?", String.class,
				job.get("id"))).isEqualTo(error);
	}

	private ResultActions draft(String title, String description, Long jobRoleId) throws Exception {
		return mockMvc.perform(post("/api/challenges/image-drafts").with(this::realCsrf)
				.with(user("draft-admin").roles("ADMIN")).contentType(MediaType.APPLICATION_JSON)
				.content(body(title, description, jobRoleId)));
	}

	private String body(String title, String description, Long jobRoleId) {
		java.util.Map<String, Object> body = new java.util.HashMap<>();
		body.put("title", title);
		body.put("description", description);
		body.put("jobRoleId", jobRoleId);
		return objectMapper.writeValueAsString(body);
	}

	private void invalid(ResultActions result, String code, String message) throws Exception {
		result.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value(code))
				.andExpect(jsonPath("$.message").value(message));
	}

	private long used() throws Exception {
		return objectMapper.readTree(mockMvc.perform(get("/api/ai-jobs/quota").with(user("draft-admin").roles("ADMIN")))
				.andReturn().getResponse().getContentAsString()).get("used").asLong();
	}

	private Map<String, Object> lastJob() {
		return jdbc.queryForMap("SELECT id, feature, status, model FROM ai_job ORDER BY id DESC LIMIT 1");
	}

	private long count(String sql) {
		return jdbc.queryForObject(sql, Long.class);
	}

	private long insertJob(String feature, String status, int ageSeconds) {
		jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key, created_at)"
				+ " VALUES (?, ?, ?, ?, TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP))", admin, feature, status,
				java.util.UUID.randomUUID().toString(), -ageSeconds);
		sqlSession.clearCache();
		return jdbc.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
	}

	private long insertUser(String loginId, String role) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES (?, 'x', ?, ?, ?)",
				loginId, loginId, loginId, role);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	private org.springframework.mock.web.MockHttpServletRequest realCsrf(
			org.springframework.mock.web.MockHttpServletRequest request) {
		try {
			jakarta.servlet.http.Cookie token = mockMvc.perform(get("/api/health")).andReturn().getResponse()
					.getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

}
