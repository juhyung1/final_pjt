package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.posting.dto.LivePostingItem;
import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.domain.posting.service.LivePostingService;
import com.ssafy.jobslab.domain.posting.service.LiveScrapService;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실시간 공공기관 공고의 상세·관심 저장·합친 관심 목록 (12/22).
 * 외부 목록은 부르지 않고 LivePostingService 를 바꿔 끼운다. 저장·일정·사본은 H2 에 실제로 쓴다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "ls-tester")
class LiveScrapApiTest {

	private static final LocalDateTime FETCHED = LocalDateTime.of(2026, 12, 22, 9, 0);
	private static final long ID = 307_000L;

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired WithdrawalService withdrawals;
	@MockitoBean LivePostingService live;
	long tester;
	long other;

	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('ls-tester','','t','ls-t'),('ls-other','x','o','ls-o')");
		tester = db.queryForObject("SELECT id FROM users WHERE login_id='ls-tester'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id='ls-other'", Long.class);
		given(live.lookup(anyLong())).willReturn(new LivePostingService.Lookup(null, FETCHED, false));
		listed(posting(ID, "전산직 채용", LocalDate.of(2099, 12, 15)));
	}

	static PublicRecruitment posting(long id, String title, LocalDate end) {
		return new PublicRecruitment(id, title, "한국기관", "정규직,무기계약직", "신입", "서울,충남", LocalDate.of(2026, 12, 1), end,
				"https://example.com/1", new PublicRecruitment.Detail("□ 학력 제한 없음\n□ <b>정보처리기사</b>", "우대 글", "장애인",
						"서류 → 면접", "결격 글", "학력무관,석사", 3, "정보통신", true));
	}

	void listed(PublicRecruitment posting) {
		given(live.lookup(posting.id())).willReturn(new LivePostingService.Lookup(posting, FETCHED, false));
	}

	void gone(long id) {
		given(live.lookup(id)).willReturn(new LivePostingService.Lookup(null, FETCHED, false));
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) { throw new IllegalStateException(e); }
	}

	MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder builder, String body) {
		return builder.with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body);
	}

	MockHttpServletRequestBuilder save(long livePostingId) {
		return json(post("/api/live-scraps"), "{\"livePostingId\":" + livePostingId + ",\"reason\":\"관심\",\"note\":\"메모\"}");
	}

	long liveScrapId(long userId) {
		return db.queryForObject("SELECT id FROM live_scrap WHERE user_id=?", Long.class, userId);
	}

	long liveSchedules(long userId, long livePostingId) {
		return db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND live_posting_id=?", Long.class, userId, livePostingId);
	}

	@Test void 저장하면_201이고_마감일이_일정에_들어간다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated())
				.andExpect(header().string("Location", "/api/live-scraps/" + liveScrapId(tester)))
				.andExpect(jsonPath("$.livePostingId").value((int) ID))
				.andExpect(jsonPath("$.postingId").value(nullValue()))
				.andExpect(jsonPath("$.title").value("전산직 채용"))
				.andExpect(jsonPath("$.company").value("한국기관"))
				.andExpect(jsonPath("$.note").value("메모"))
				.andExpect(jsonPath("$.scheduleAdded").value(true));
		var row = db.queryForMap("SELECT title, posting_id, schedule_date, source, type FROM user_schedule WHERE user_id=? AND live_posting_id=?", tester, ID);
		assertThat(row.get("title")).isEqualTo("한국기관 전산직 채용 마감");
		assertThat(row.get("posting_id")).isNull();
		assertThat(row.get("schedule_date").toString()).isEqualTo("2099-12-15");
		assertThat(row.get("source")).isEqualTo("SCRAP");
		assertThat(row.get("type")).isEqualTo("DEADLINE");
		mvc.perform(get("/api/schedules").param("from", "2099-12-01").param("to", "2099-12-31")).andExpect(status().isOk())
				.andExpect(jsonPath("$.items[0].livePostingId").value((int) ID))
				.andExpect(jsonPath("$.items[0].postingId").value(nullValue()));
		// 등록 공고의 표와 API 는 그대로다
		assertThat(db.queryForObject("SELECT COUNT(*) FROM scrap", Long.class)).isZero();
		mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test void 같은_공고를_두_번_저장하면_409이고_일정은_하나다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		mvc.perform(save(ID)).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCRAP_ALREADY_EXISTS"));
		assertThat(liveSchedules(tester, ID)).isEqualTo(1);
	}

	@Test void 상시채용과_지난_마감일은_일정을_만들지_않는다() throws Exception {
		listed(posting(ID + 1, "상시", null));
		listed(posting(ID + 2, "지난", LocalDate.of(2020, 1, 1)));
		mvc.perform(save(ID + 1)).andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		mvc.perform(save(ID + 2)).andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false))
				.andExpect(jsonPath("$.expired").value(true));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", Long.class, tester)).isZero();
	}

	@Test void 목록에_없는_공고는_404이고_아무것도_남지_않는다() throws Exception {
		mvc.perform(save(999)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LIVE_POSTING_NOT_FOUND"));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM live_scrap", Long.class)).isZero();
	}

	@Test void 저장_이유_없이_저장하고_50자를_넘으면_400() throws Exception {
		mvc.perform(json(post("/api/live-scraps"), "{\"livePostingId\":" + ID + ",\"reason\":\"" + "가".repeat(51) + "\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("reason"));
		mvc.perform(json(post("/api/live-scraps"), "{\"livePostingId\":" + ID + "}")).andExpect(status().isCreated())
				.andExpect(jsonPath("$.reason").value(""));
	}

	@Test void 상세는_비회원도_보고_긴_글은_글자_그대로다() throws Exception {
		mvc.perform(get("/api/postings/live/{id}", ID).with(anonymous())).andExpect(status().isOk())
				.andExpect(jsonPath("$.title").value("전산직 채용"))
				.andExpect(jsonPath("$.hireTypes", contains("정규직", "무기계약직")))
				.andExpect(jsonPath("$.qualification").value("□ 학력 제한 없음\n□ <b>정보처리기사</b>"))
				.andExpect(jsonPath("$.preference").value("우대 글"))
				.andExpect(jsonPath("$.process").value("서류 → 면접"))
				.andExpect(jsonPath("$.disqualification").value("결격 글"))
				.andExpect(jsonPath("$.education").value("학력무관, 석사"))
				.andExpect(jsonPath("$.headcount").value(3))
				.andExpect(jsonPath("$.fields", contains("정보통신")))
				.andExpect(jsonPath("$.substitute").value(true))
				.andExpect(jsonPath("$.scrapped").value(false))
				.andExpect(jsonPath("$.scrapId").value(nullValue()))
				.andExpect(jsonPath("$.fromSavedCopy").value(false));
		mvc.perform(get("/api/postings/live/{id}", 999).with(anonymous())).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("LIVE_POSTING_NOT_FOUND"));
	}

	@Test void 저장한_공고의_상세는_저장_여부와_id를_주고_남에게는_주지_않는다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		mvc.perform(get("/api/postings/live/{id}", ID)).andExpect(jsonPath("$.scrapped").value(true))
				.andExpect(jsonPath("$.scrapId").value((int) liveScrapId(tester)));
		mvc.perform(get("/api/postings/live/{id}", ID).with(user("ls-other"))).andExpect(jsonPath("$.scrapped").value(false))
				.andExpect(jsonPath("$.scrapId").value(nullValue()));
	}

	@Test void 목록에서_빠진_공고는_저장한_회원에게만_저장_때의_사본을_준다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		gone(ID);
		mvc.perform(get("/api/postings/live/{id}", ID)).andExpect(status().isOk())
				.andExpect(jsonPath("$.fromSavedCopy").value(true))
				.andExpect(jsonPath("$.title").value("전산직 채용"))
				.andExpect(jsonPath("$.qualification").value("□ 학력 제한 없음\n□ <b>정보처리기사</b>"))
				.andExpect(jsonPath("$.startDate").value("2026-12-01"))
				.andExpect(jsonPath("$.endDate").value("2099-12-15"))
				.andExpect(jsonPath("$.sourceUrl").value("https://example.com/1"))
				.andExpect(jsonPath("$.headcount").value(3));
		mvc.perform(get("/api/postings/live/{id}", ID).with(user("ls-other"))).andExpect(status().isNotFound());
		mvc.perform(get("/api/postings/live/{id}", ID).with(anonymous())).andExpect(status().isNotFound());
	}

	@Test void 외부_목록을_받은_적이_없으면_사본이_있는_회원만_본다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		given(live.lookup(anyLong())).willThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LIVE_POSTINGS_UNAVAILABLE", "지금 불러올 수 없어요."));
		mvc.perform(get("/api/postings/live/{id}", ID)).andExpect(status().isOk()).andExpect(jsonPath("$.fromSavedCopy").value(true));
		mvc.perform(get("/api/postings/live/{id}", ID).with(anonymous())).andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.code").value("LIVE_POSTINGS_UNAVAILABLE"));
	}

	@Test void 실시간_목록은_저장한_회원에게만_표시를_달고_긴_글은_넣지_않는다() throws Exception {
		given(live.getLivePostings(any())).willReturn(new LivePostingResponse(List.of(
				new LivePostingItem(ID, "전산직 채용", "한국기관", List.of(), "신입", List.of(), null, null, "https://x", false, null),
				new LivePostingItem(ID + 1, "다른 공고", "한국기관", List.of(), "신입", List.of(), null, null, "https://x", false, null)),
				FETCHED, false));
		mvc.perform(save(ID)).andExpect(status().isCreated());
		mvc.perform(get("/api/postings/live")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].scrapped", contains(true, false)))
				.andExpect(jsonPath("$.content[0].scrapId").value(db.queryForObject("SELECT id FROM live_scrap WHERE live_posting_id=?", Long.class, ID)))
				.andExpect(jsonPath("$.content[1].scrapId").doesNotExist())
				.andExpect(jsonPath("$.content[0].qualification").doesNotExist());
		mvc.perform(get("/api/postings/live").with(anonymous()))
				.andExpect(jsonPath("$.content[*].scrapped", contains(false, false)));
	}

	@Test void 합친_관심_목록은_저장한_때_최신순이고_쪽과_개수가_맞다() throws Exception {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST','등록 공고','회사',1,'ANY')");
		long p = db.queryForObject("SELECT id FROM job_posting WHERE title='등록 공고'", Long.class);
		db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot,expires_at_snapshot,reason,saved_at) VALUES (?,?,'등록 공고','회사','2099-01-01','이유','2026-12-20 10:00:00')", tester, p);
		db.update("INSERT INTO live_scrap (user_id,live_posting_id,title,company,expires_at,snapshot,reason,saved_at) VALUES (?,1,'실시간 옛것','기관','2020-01-01','{}','이유','2026-12-19 10:00:00')", tester);
		db.update("INSERT INTO live_scrap (user_id,live_posting_id,title,company,snapshot,reason,saved_at) VALUES (?,2,'실시간 새것','기관','{}','이유','2026-12-21 10:00:00')", tester);
		db.update("INSERT INTO live_scrap (user_id,live_posting_id,title,company,snapshot,reason) VALUES (?,3,'남의 것','기관','{}','이유')", other);

		mvc.perform(get("/api/saved-postings")).andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(3))
				.andExpect(jsonPath("$.content[*].title", contains("실시간 새것", "등록 공고", "실시간 옛것")))
				.andExpect(jsonPath("$.content[0].livePostingId").value(2))
				.andExpect(jsonPath("$.content[0].postingId").value(nullValue()))
				.andExpect(jsonPath("$.content[0].expired").value(false))
				.andExpect(jsonPath("$.content[1].postingId").value((int) p))
				.andExpect(jsonPath("$.content[1].livePostingId").value(nullValue()))
				.andExpect(jsonPath("$.content[2].expired").value(true));
		mvc.perform(get("/api/saved-postings").param("page", "1").param("size", "2"))
				.andExpect(jsonPath("$.content[*].title", contains("실시간 옛것")))
				.andExpect(jsonPath("$.totalElements").value(3));
		mvc.perform(get("/api/saved-postings").param("size", "51")).andExpect(status().isBadRequest());
		mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].postingId").value((int) p));
		mvc.perform(get("/api/home")).andExpect(status().isOk())
				.andExpect(jsonPath("$.savedPostings[*].title", contains("실시간 새것", "등록 공고", "실시간 옛것")))
				.andExpect(jsonPath("$.savedPostings[0].livePostingId").value(2))
				.andExpect(jsonPath("$.savedPostings[0].postingId").value(nullValue()))
				.andExpect(jsonPath("$.savedPostings[1].postingId").value((int) p));
	}

	@Test void id가_같아도_서로_다른_종류를_고치거나_지우지_않는다() throws Exception {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST','같은 id 공고','회사',1,'ANY')");
		long p = db.queryForObject("SELECT id FROM job_posting WHERE title='같은 id 공고'", Long.class);
		db.update("INSERT INTO scrap (id,user_id,posting_id,title_snapshot,company_snapshot,reason) VALUES (7000,?,?,'같은 id 공고','회사','원래')", tester, p);
		db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date,source) VALUES (?,?,'DEADLINE','등록 마감','2099-01-01','SCRAP')", tester, p);
		db.update("INSERT INTO live_scrap (id,user_id,live_posting_id,title,company,snapshot,reason) VALUES (7000,?,?,'실시간','기관','{}','원래')", tester, p);
		db.update("INSERT INTO user_schedule (user_id,live_posting_id,type,title,schedule_date,source) VALUES (?,?,'DEADLINE','실시간 마감','2099-01-01','SCRAP')", tester, p);

		mvc.perform(json(patch("/api/live-scraps/7000"), "{\"reason\":\"고침\",\"note\":\"새 메모\"}")).andExpect(status().isOk())
				.andExpect(jsonPath("$.reason").value("고침")).andExpect(jsonPath("$.note").value("새 메모"));
		assertThat(db.queryForObject("SELECT reason FROM scrap WHERE id=7000", String.class)).isEqualTo("원래");
		mvc.perform(delete("/api/live-scraps/7000").with(this::csrf)).andExpect(status().isNoContent());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM scrap WHERE id=7000", Long.class)).isEqualTo(1);
		assertThat(db.queryForList("SELECT title FROM user_schedule WHERE user_id=?", String.class, tester)).containsExactly("등록 마감");
	}

	@Test void 남의_실시간_관심_공고는_고치거나_지울_수_없다() throws Exception {
		mvc.perform(save(ID).with(user("ls-other"))).andExpect(status().isCreated());
		long otherScrap = liveScrapId(other);
		mvc.perform(json(patch("/api/live-scraps/{id}", otherScrap), "{\"reason\":\"남이 고침\"}")).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("SCRAP_NOT_FOUND"));
		mvc.perform(delete("/api/live-scraps/{id}", otherScrap).with(this::csrf)).andExpect(status().isNotFound());
		assertThat(db.queryForObject("SELECT reason FROM live_scrap WHERE id=?", String.class, otherScrap)).isEqualTo("관심");
		assertThat(liveSchedules(other, ID)).isEqualTo(1);
		mvc.perform(get("/api/saved-postings")).andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test void 저장을_풀면_자동_마감_일정만_빠지고_직접_고친_것은_남는다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		mvc.perform(delete("/api/live-scraps/{id}", liveScrapId(tester)).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(liveSchedules(tester, ID)).isZero();

		mvc.perform(save(ID)).andExpect(status().isCreated());
		long scheduleId = db.queryForObject("SELECT id FROM user_schedule WHERE user_id=? AND live_posting_id=?", Long.class, tester, ID);
		mvc.perform(json(patch("/api/schedules/{id}", scheduleId), "{\"type\":\"DEADLINE\",\"title\":\"내가 고침\",\"scheduleDate\":\"2099-12-14\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.livePostingId").value((int) ID));
		mvc.perform(delete("/api/live-scraps/{id}", liveScrapId(tester)).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(liveSchedules(tester, ID)).isEqualTo(1);
		// 다시 저장해도 마감 일정이 둘이 되지 않는다
		mvc.perform(save(ID)).andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(false));
		assertThat(liveSchedules(tester, ID)).isEqualTo(1);
	}

	@Test void 일정을_등록_공고에_다시_연결하면_실시간_공고와의_연결은_풀린다() throws Exception {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body,source_url) VALUES ('TEST','ls-등록 공고','회사',1,'ANY','본문','https://example.com/ls')");
		long registered = db.queryForObject("SELECT id FROM job_posting WHERE title='ls-등록 공고'", Long.class);
		mvc.perform(save(ID)).andExpect(status().isCreated());
		long scheduleId = db.queryForObject("SELECT id FROM user_schedule WHERE user_id=? AND live_posting_id=?", Long.class, tester, ID);
		mvc.perform(json(patch("/api/schedules/{id}", scheduleId),
				"{\"type\":\"DEADLINE\",\"title\":\"등록 공고 마감\",\"scheduleDate\":\"2099-12-14\",\"postingId\":" + registered + "}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.postingId").value((int) registered))
				.andExpect(jsonPath("$.livePostingId").doesNotExist());
		// 다른 공고의 일정이 됐으므로, 실시간 공고를 다시 저장하면 그 마감 일정을 새로 만든다
		mvc.perform(delete("/api/live-scraps/{id}", liveScrapId(tester)).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(save(ID)).andExpect(status().isCreated()).andExpect(jsonPath("$.scheduleAdded").value(true));
		assertThat(liveSchedules(tester, ID)).isEqualTo(1);
		assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", Long.class, tester)).isEqualTo(2);
	}

	@Test void 로그인하지_않으면_저장과_관심_목록은_401() throws Exception {
		mvc.perform(save(ID).with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/saved-postings").with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(json(patch("/api/live-scraps/1"), "{\"reason\":\"x\"}").with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(delete("/api/live-scraps/1").with(anonymous()).with(this::csrf)).andExpect(status().isUnauthorized());
	}

	@Test void CSRF_토큰이_없으면_403() throws Exception {
		mvc.perform(post("/api/live-scraps").contentType(MediaType.APPLICATION_JSON)
				.content("{\"livePostingId\":" + ID + ",\"reason\":\"관심\"}")).andExpect(status().isForbidden());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM live_scrap", Long.class)).isZero();
	}

	@Test void 탈퇴하면_실시간_관심_공고와_그_일정도_지운다() throws Exception {
		mvc.perform(save(ID)).andExpect(status().isCreated());
		mvc.perform(save(ID).with(user("ls-other"))).andExpect(status().isCreated());
		withdrawals.withdraw(tester, null, true);
		assertThat(db.queryForObject("SELECT COUNT(*) FROM live_scrap WHERE user_id=?", Long.class, tester)).isZero();
		assertThat(liveSchedules(tester, ID)).isZero();
		assertThat(db.queryForObject("SELECT COUNT(*) FROM live_scrap WHERE user_id=?", Long.class, other)).isEqualTo(1);
	}

	/** 저장은 회원 잠금 뒤의 최신 일정 상태를 봐야 한다(ScrapController.create 와 같은 READ_COMMITTED). */
	@Test void 저장_트랜잭션은_READ_COMMITTED다() throws Exception {
		var method = LiveScrapService.class.getMethod("create", long.class, PublicRecruitment.class, String.class, String.class);
		var tx = method.getAnnotation(Transactional.class);
		assertThat(tx).isNotNull();
		assertThat(tx.isolation()).isEqualTo(Isolation.READ_COMMITTED);
	}
}
