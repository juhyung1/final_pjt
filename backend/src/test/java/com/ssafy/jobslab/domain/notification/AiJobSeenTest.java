package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDateTime;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.notification.event.AiJobFinishedEvent;
import com.ssafy.jobslab.domain.notification.service.NotificationService;
import com.ssafy.jobslab.domain.notification.service.NotificationStream;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * "결과 화면을 보고 있던 AI 작업의 알림은 안 읽음으로 남지 않는다" (POST /api/ai-jobs/{id}/seen).
 * 서버는 화면의 신호(seen)와 알림 생성(AFTER_COMMIT 리스너) 중 어느 쪽이 먼저 와도 같은 결과를 낸다:
 * 알림 먼저면 신호가 읽음으로 바꾸고, 신호 먼저면 이번 시도 키의 읽음 알림을 미리 저장해 두어 리스너의 저장이 UNIQUE 로 건너뛴다.
 * 시도(완료 시각)·종류(성공/실패)·작업이 다르면 서로 영향이 없다. 진짜 커밋이 있어야 AFTER_COMMIT 이 돌아서 @Transactional 을 붙이지 않는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiJobSeenTest {
	@Autowired JdbcTemplate db;
	@Autowired MockMvc mockMvc;
	@Autowired ApplicationEventPublisher events;
	@Autowired TransactionTemplate tx;
	@Autowired NotificationService notifications;
	@Autowired PasswordEncoder encoder;
	@MockitoSpyBean NotificationStream stream;

	String login;
	long owner;
	long stranger;

	@BeforeEach
	void setUp() {
		login = "seen-" + UUID.randomUUID();
		owner = newUser(login);
		stranger = newUser("seen-other-" + UUID.randomUUID());
	}

	@AfterEach
	void cleanup() {
		for (long id : new long[] {owner, stranger}) {
			db.update("DELETE FROM notification WHERE user_id = ?", id);
			db.update("DELETE FROM ai_job WHERE owner_id = ?", id);
			db.update("DELETE FROM users WHERE id = ?", id);
		}
	}

	// ---- 알림 먼저 vs 신호 먼저 ----

	@Test void 알림이_먼저_생겼으면_신호가_그_알림을_읽음으로_바꾼다() {
		long job = job("SUCCEEDED", 5);
		finish(job, true);
		assertThat(unread()).isEqualTo(1);

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(unread()).isZero();
		assertThat(received()).isEqualTo(1);
	}

	@Test void 신호가_먼저_왔으면_읽음_알림을_미리_저장하고_뒤늦은_알림_생성은_건너뛴다() {
		long job = job("SUCCEEDED", 5);

		notifications.markAiJobSeen(owner, job, finishedAt(job));
		assertThat(received()).isEqualTo(1);
		assertThat(unread()).isZero();

		finish(job, true); // 리스너가 뒤늦게 돈다

		assertThat(received()).isEqualTo(1);
		assertThat(unread()).isZero();
		assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=?", String.class, owner)).isEqualTo("AI 작업이 완료됐어요.");
	}

	@Test void 실패도_신호가_먼저든_알림이_먼저든_안_읽음이_남지_않는다() {
		long first = job("FAILED", 5);
		finish(first, false);
		notifications.markAiJobSeen(owner, first, finishedAt(first));

		long second = job("FAILED", 5);
		notifications.markAiJobSeen(owner, second, finishedAt(second));
		finish(second, false);

		assertThat(unread()).isZero();
		assertThat(received()).isEqualTo(2);
	}

	// ---- 시도 구분 ----

	@Test void 실패_알림을_읽은_뒤_다시_실패하면_신호_먼저여도_새_시도의_알림도_안_읽음으로_남지_않는다() {
		long job = job("FAILED", 20);
		finish(job, false);
		notifications.markAiJobSeen(owner, job, finishedAt(job)); // 첫 시도 확인
		assertThat(unread()).isZero();

		retryFailedAgain(job, 10); // 다시 시도 -> 또 실패
		notifications.markAiJobSeen(owner, job, finishedAt(job)); // 신호가 먼저
		finish(job, false);

		assertThat(unread()).isZero();
		assertThat(received()).isEqualTo(2); // 시도마다 한 건씩
	}

	@Test void 안_읽은_실패_알림이_있는_채_다시_실패하면_한_건이고_신호가_그_한_건을_읽는다() {
		long job = job("FAILED", 20);
		finish(job, false); // 화면을 떠난 사이 첫 실패: 안 읽음
		retryFailedAgain(job, 10);
		finish(job, false); // 재시도 실패: 시각만 갱신(키도 이번 시도로)
		assertThat(received()).isEqualTo(1);
		assertThat(unread()).isEqualTo(1);

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(unread()).isZero();
		assertThat(received()).isEqualTo(1); // 자리 잡기 알림이 따로 생기지 않는다
	}

	@Test void 실패를_본_뒤_재시도가_성공하면_성공_알림도_결과를_본_만큼만_읽음이다() {
		long job = job("FAILED", 20);
		finish(job, false);
		notifications.markAiJobSeen(owner, job, finishedAt(job));

		succeedAfterRetry(job, 10);
		finish(job, true); // 화면을 떠난 사이 성공: 안 읽음으로 남아야 한다
		assertThat(unread()).isEqualTo(1);

		notifications.markAiJobSeen(owner, job, finishedAt(job)); // 나중에 결과를 보면 읽음
		assertThat(unread()).isZero();
	}

	@Test void 지난_시도의_늦은_신호는_새_시도의_알림을_읽음_처리하지_않는다() {
		long job = job("FAILED", 20);
		finish(job, false);
		LocalDateTime oldAttempt = finishedAt(job);
		notifications.markAiJobSeen(owner, job, oldAttempt);

		retryFailedAgain(job, 10);
		finish(job, false);
		assertThat(unread()).isEqualTo(1);

		notifications.markAiJobSeen(owner, job, oldAttempt); // 첫 시도에서 보낸 신호가 이제야 도착

		assertThat(unread()).isEqualTo(1);
	}

	// ---- 화면을 떠난 경우·다른 작업·종류 ----

	@Test void 신호가_없으면_알림은_안_읽음으로_남는다() {
		long job = job("SUCCEEDED", 5);
		finish(job, true);

		assertThat(unread()).isEqualTo(1); // 읽음 요청이 실패했거나 화면을 떠난 뒤 끝난 작업
	}

	@Test void 한_작업의_신호는_다른_작업의_알림을_읽음_처리하지_않는다() {
		long seen = job("SUCCEEDED", 5), other = job("SUCCEEDED", 5);
		finish(seen, true);
		finish(other, true);

		notifications.markAiJobSeen(owner, seen, finishedAt(seen));

		assertThat(unread()).isEqualTo(1);
		assertThat(db.queryForObject("SELECT target_id FROM notification WHERE user_id=? AND read_at IS NULL", Long.class, owner)).isEqualTo(other);
	}

	@Test void 실패_결과를_본_신호는_성공_알림을_읽음_처리하지_않는다() {
		long job = job("FAILED", 20);
		long okJob = job("SUCCEEDED", 5);
		finish(okJob, true);
		finish(job, false);

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(db.queryForObject("SELECT type FROM notification WHERE user_id=? AND read_at IS NULL", String.class, owner)).isEqualTo("AI_JOB_SUCCEEDED");
	}

	@Test void 같은_신호를_여러_번_보내도_결과가_같다() {
		long job = job("SUCCEEDED", 5);
		notifications.markAiJobSeen(owner, job, finishedAt(job));
		notifications.markAiJobSeen(owner, job, finishedAt(job)); // 다른 탭
		finish(job, true);
		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(received()).isEqualTo(1);
		assertThat(unread()).isZero();
	}

	// ---- 열린 벨(SSE)에 줄어든 수 보내기 ----

	@Test void 안_읽던_알림을_읽음으로_바꾸면_커밋_뒤_열린_연결에_안_읽은_수를_다시_보낸다() {
		long job = job("SUCCEEDED", 5);
		// 리스너(비동기 전송)가 끼지 않도록 안 읽은 알림을 직접 넣는다.
		db.update("INSERT INTO notification(user_id,type,target_type,target_id,message) VALUES (?,'AI_JOB_SUCCEEDED','AI_JOB',?,'알림')", owner, job);
		doReturn(true).when(stream).hasConnections(owner);

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(unread()).isZero();
		verify(stream, timeout(3000)).refreshUnreadCount(eq(owner), any());
	}

	@Test void 읽음으로_바꾼_알림이_없으면_안_읽은_수를_보내지_않는다() {
		long job = job("SUCCEEDED", 5); // 신호가 먼저: 읽음 알림만 미리 저장한다
		doReturn(true).when(stream).hasConnections(owner);

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(received()).isEqualTo(1);
		verify(stream, after(500).never()).refreshUnreadCount(eq(owner), any());
	}

	// ---- 신호를 무시하는 경우 ----

	@Test void 진행_중인_작업의_신호는_아무것도_하지_않는다() {
		long job = job("RUNNING", 5);

		assertThat(notifications.markAiJobSeen(owner, job, null)).isFalse();
		finish(job, true);

		assertThat(unread()).isEqualTo(1);
	}

	@Test void 오래전에_끝난_작업을_다시_열어도_없는_알림을_새로_만들지_않는다() {
		long job = job("SUCCEEDED", 3600); // 알림이 90일 정리로 지워졌거나 이 기능 이전에 끝난 작업

		notifications.markAiJobSeen(owner, job, finishedAt(job));

		assertThat(received()).isZero();
	}

	@Test void 키_없는_예전_알림도_읽음으로_바꾼다() {
		long job = job("SUCCEEDED", 5);
		db.update("INSERT INTO notification(user_id,type,target_type,target_id,message) VALUES (?,'AI_JOB_SUCCEEDED','AI_JOB',?,'예전 알림')", owner, job);

		notifications.markAiJobSeen(owner, job, finishedAt(job));
		finish(job, true); // 키가 없던 예전 알림은 리스너가 건너뛰지 못하지만, 읽음으로 바뀐 알림을 되살리지는 않는다

		assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND message='예전 알림' AND read_at IS NOT NULL", Integer.class, owner)).isEqualTo(1);
	}

	@Test void 남의_작업이거나_없는_작업은_404다() {
		long job = job("SUCCEEDED", 5);

		assertThatThrownBy(() -> notifications.markAiJobSeen(stranger, job, null)).isInstanceOf(ApiException.class);
		assertThatThrownBy(() -> notifications.markAiJobSeen(owner, -1, null)).isInstanceOf(ApiException.class);
	}

	// ---- HTTP ----

	@Test void HTTP_204_남의_작업은_404_본문의_finishedAt_이_다르면_무시한다() throws Exception {
		long job = job("SUCCEEDED", 5);
		finish(job, true);

		mockMvc.perform(post("/api/ai-jobs/" + job + "/seen").with(user(login)).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"finishedAt\":\"2020-01-01T00:00:00\"}"))
				.andExpect(status().isNoContent());
		assertThat(unread()).isEqualTo(1); // 다른 시도의 신호라 무시

		mockMvc.perform(post("/api/ai-jobs/" + job + "/seen").with(user(login)).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"finishedAt\":\"" + finishedAt(job) + "\"}"))
				.andExpect(status().isNoContent());
		assertThat(unread()).isZero();

		mockMvc.perform(post("/api/ai-jobs/" + job + "/seen").with(user(login)).with(this::csrf)) // 본문 없이도 된다
				.andExpect(status().isNoContent());
		mockMvc.perform(post("/api/ai-jobs/" + job + "/seen").with(user("seen-other-" + UUID.randomUUID())).with(this::csrf))
				.andExpect(status().is4xxClientError());
	}

	// ---- 도우미 ----

	private long newUser(String loginId) {
		db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", loginId, encoder.encode("password123"), "name", "nick");
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
	}

	/** 주어진 상태의 작업. 완료 시각은 secondsAgo 초 전이다. */
	private long job(String status, int secondsAgo) {
		String key = "seen-" + UUID.randomUUID();
		db.update("INSERT INTO ai_job(owner_id,feature,status,idempotency_key,updated_at) VALUES (?,'GAP',?,?,?)", owner, status, key,
				LocalDateTime.now().minusSeconds(secondsAgo));
		return db.queryForObject("SELECT id FROM ai_job WHERE idempotency_key=?", Long.class, key);
	}

	/** [다시 시도] -> 또 실패: 상태를 FAILED 로 두고 완료 시각만 새로 정한다. */
	private void retryFailedAgain(long job, int secondsAgo) {
		db.update("UPDATE ai_job SET status='FAILED', updated_at=? WHERE id=?", LocalDateTime.now().minusSeconds(secondsAgo), job);
	}

	private void succeedAfterRetry(long job, int secondsAgo) {
		db.update("UPDATE ai_job SET status='SUCCEEDED', updated_at=? WHERE id=?", LocalDateTime.now().minusSeconds(secondsAgo), job);
	}

	private LocalDateTime finishedAt(long job) {
		return db.queryForObject("SELECT updated_at FROM ai_job WHERE id=?", LocalDateTime.class, job);
	}

	/** 상태가 커밋된 뒤 AFTER_COMMIT 리스너가 알림을 만든다. */
	private void finish(long job, boolean succeeded) {
		tx.executeWithoutResult(s -> events.publishEvent(new AiJobFinishedEvent(job, succeeded)));
	}

	private int received() {
		return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=?", Integer.class, owner);
	}

	private int unread() {
		return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND read_at IS NULL", Integer.class, owner);
	}

	private MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			jakarta.servlet.http.Cookie token = mockMvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}
}
