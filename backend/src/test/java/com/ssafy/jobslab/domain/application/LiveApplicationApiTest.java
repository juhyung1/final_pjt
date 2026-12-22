package com.ssafy.jobslab.domain.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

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
import com.ssafy.jobslab.domain.posting.service.LivePostingService;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실시간 공공기관 공고의 지원 상태와 면접 일정, 두 종류를 합친 지원 현황 (12/22).
 * 외부 목록은 부르지 않고 LivePostingService 를 바꿔 끼운다. 저장·사본은 H2 에 실제로 쓴다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "la-tester")
class LiveApplicationApiTest {

	private static final LocalDateTime FETCHED = LocalDateTime.of(2026, 12, 22, 9, 0);
	private static final long ID = 307_100L;
	private static final String PATH = "/api/postings/live/" + ID + "/application";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired WithdrawalService withdrawals;
	@MockitoBean LivePostingService live;
	long tester;
	long other;

	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('la-tester','','t','la-t'),('la-other','x','o','la-o')");
		tester = db.queryForObject("SELECT id FROM users WHERE login_id='la-tester'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id='la-other'", Long.class);
		given(live.lookup(anyLong())).willReturn(new LivePostingService.Lookup(null, FETCHED, false));
		listed(posting(ID, "전산직 채용", LocalDate.of(2099, 12, 15)));
	}

	static PublicRecruitment posting(long id, String title, LocalDate end) {
		return new PublicRecruitment(id, title, "한국기관", "정규직", "신입", "서울", LocalDate.of(2026, 12, 1), end,
				"https://example.com/1", new PublicRecruitment.Detail("자격 글", "우대 글", "", "서류 → 면접", "결격 글", "학력무관", 3,
						"정보통신", false));
	}

	void listed(PublicRecruitment posting) {
		given(live.lookup(posting.id())).willReturn(new LivePostingService.Lookup(posting, FETCHED, false));
	}

	void gone(long id) {
		given(live.lookup(id)).willReturn(new LivePostingService.Lookup(null, FETCHED, false));
	}

	void unavailable(long id) {
		willThrow(new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LIVE_POSTINGS_UNAVAILABLE", "받지 못했어요."))
				.given(live).lookup(id);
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

	MockHttpServletRequestBuilder save(String status) {
		return json(put(PATH), "{\"status\":\"" + status + "\"}");
	}

	long rows(long userId) {
		return db.queryForObject("SELECT COUNT(*) FROM live_application WHERE user_id=?", Long.class, userId);
	}

	long registeredPosting(String title) {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST',?,'등록회사',1,'ANY')", title);
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	@Test void 처음_저장하면_201이고_서버가_받은_내용을_사본으로_남긴다() throws Exception {
		mvc.perform(json(put(PATH), "{\"status\":\"APPLIED\",\"memo\":\"  메모  \",\"appliedAt\":\"2026-12-20\",\"title\":\"가짜 제목\",\"company\":\"가짜\"}"))
				.andExpect(status().isCreated())
				.andExpect(header().string("Location", PATH))
				.andExpect(jsonPath("$.livePostingId").value((int) ID))
				.andExpect(jsonPath("$.postingId").value(nullValue()))
				.andExpect(jsonPath("$.title").value("전산직 채용"))
				.andExpect(jsonPath("$.company").value("한국기관"))
				.andExpect(jsonPath("$.expiresAt").value("2099-12-15"))
				.andExpect(jsonPath("$.expired").value(false))
				.andExpect(jsonPath("$.status").value("APPLIED"))
				.andExpect(jsonPath("$.memo").value("메모"))
				.andExpect(jsonPath("$.appliedAt").value("2026-12-20"));
		assertThat(db.queryForObject("SELECT snapshot FROM live_application WHERE user_id=?", String.class, tester)).contains("자격 글");
		mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("APPLIED"));
	}

	@Test void 다시_저장하면_200이고_통째로_바뀌며_한_줄이다() throws Exception {
		mvc.perform(json(put(PATH), "{\"status\":\"APPLIED\",\"memo\":\"메모\",\"appliedAt\":\"2026-12-20\"}")).andExpect(status().isCreated());
		mvc.perform(save("INTERVIEW")).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("INTERVIEW"))
				.andExpect(jsonPath("$.memo").value(nullValue()))
				.andExpect(jsonPath("$.appliedAt").value(nullValue()));
		assertThat(rows(tester)).isEqualTo(1);
	}

	@Test void 값_검사는_등록_공고와_같고_공고를_찾기_전에_한다() throws Exception {
		unavailable(ID);
		mvc.perform(save("HIRED")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_STATUS"));
		mvc.perform(json(put(PATH), "{\"status\":\"PLANNED\",\"appliedAt\":\"2026-12-20\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_APPLIED_AT"));
		mvc.perform(json(put(PATH), "{\"status\":\"APPLIED\",\"appliedAt\":\"1999-01-01\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_APPLIED_AT"));
		mvc.perform(json(put(PATH), "{\"status\":\"APPLIED\",\"memo\":\"" + "가".repeat(501) + "\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		assertThat(rows(tester)).isZero();
	}

	@Test void 남긴_적이_없으면_404이고_지우기는_늘_204다() throws Exception {
		mvc.perform(get(PATH)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(save("PLANNED")).andExpect(status().isCreated());
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(rows(tester)).isZero();
	}

	@Test void 목록에_없는_공고는_처음_남길_수_없고_503은_그대로_전한다() throws Exception {
		gone(ID);
		mvc.perform(save("APPLIED")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("LIVE_POSTING_NOT_FOUND"));
		unavailable(ID);
		mvc.perform(save("APPLIED")).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("LIVE_POSTINGS_UNAVAILABLE"));
		assertThat(rows(tester)).isZero();
	}

	@Test void 목록에서_빠진_공고도_관심_저장_사본이_있으면_남길_수_있다() throws Exception {
		mvc.perform(json(post("/api/live-scraps"), "{\"livePostingId\":" + ID + "}")).andExpect(status().isCreated());
		gone(ID);
		mvc.perform(save("APPLIED")).andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("전산직 채용"));
		unavailable(ID);
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(save("APPLIED")).andExpect(status().isCreated()).andExpect(jsonPath("$.company").value("한국기관"));
	}

	@Test void 남긴_뒤_목록에서_빠져도_읽고_바꾸고_지울_수_있고_상세는_사본을_보여_준다() throws Exception {
		mvc.perform(save("APPLIED")).andExpect(status().isCreated());
		gone(ID);
		mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(jsonPath("$.title").value("전산직 채용"));
		mvc.perform(save("OFFER")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("OFFER"));
		mvc.perform(get("/api/postings/live/" + ID)).andExpect(status().isOk())
				.andExpect(jsonPath("$.fromSavedCopy").value(true))
				.andExpect(jsonPath("$.scrapped").value(false))
				.andExpect(jsonPath("$.qualification").value("자격 글"));
		mvc.perform(get("/api/postings/live/" + ID).with(user("la-other"))).andExpect(status().isNotFound());
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(get("/api/postings/live/" + ID)).andExpect(status().isNotFound());
	}

	@Test void 남의_기록은_보이지도_바뀌지도_않는다() throws Exception {
		mvc.perform(save("APPLIED")).andExpect(status().isCreated());
		mvc.perform(get(PATH).with(user("la-other"))).andExpect(status().isNotFound());
		mvc.perform(delete(PATH).with(user("la-other")).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(get("/api/applications").param("includeLive", "true").with(user("la-other")))
				.andExpect(jsonPath("$.totalElements").value(0));
		mvc.perform(save("REJECTED").with(user("la-other"))).andExpect(status().isCreated());
		assertThat(db.queryForObject("SELECT status FROM live_application WHERE user_id=?", String.class, tester)).isEqualTo("APPLIED");
		assertThat(rows(other)).isEqualTo(1);
	}

	@Test void 비로그인은_읽기와_쓰기_모두_401이다() throws Exception {
		mvc.perform(get(PATH).with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(save("APPLIED").with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(delete(PATH).with(anonymous()).with(this::csrf)).andExpect(status().isUnauthorized());
		// 상세는 그대로 비회원에게 열려 있다
		mvc.perform(get("/api/postings/live/" + ID).with(anonymous())).andExpect(status().isOk());
	}

	@Test void 지원_현황은_두_종류를_합쳐_정렬하고_거르고_쪽을_나눈다() throws Exception {
		long first = registeredPosting("등록 첫째");
		long second = registeredPosting("등록 둘째");
		db.update("INSERT INTO application (user_id,posting_id,status,updated_at) VALUES (?,?,'APPLIED','2026-12-01 09:00:00')", tester, first);
		db.update("INSERT INTO application (user_id,posting_id,status,updated_at) VALUES (?,?,'PLANNED','2026-12-03 09:00:00')", tester, second);
		for (long[] row : new long[][] { { ID, 2 }, { ID + 1, 4 }, { ID + 2, 3 } }) {
			db.update("INSERT INTO live_application (user_id,live_posting_id,title,company,snapshot,status,updated_at) VALUES (?,?,?,'한국기관','{}',?,?)",
					tester, row[0], "실시간 " + row[1], row[0] == ID + 1 ? "PLANNED" : "APPLIED", "2026-12-0" + row[1] + " 09:00:00");
		}

		mvc.perform(get("/api/applications").param("includeLive", "true").param("size", "3"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(5))
				.andExpect(jsonPath("$.content[*].title").value(contains("실시간 4", "실시간 3", "등록 둘째")))
				.andExpect(jsonPath("$.content[0].livePostingId").value((int) ID + 1))
				.andExpect(jsonPath("$.content[0].postingId").value(nullValue()))
				.andExpect(jsonPath("$.content[2].postingId").value((int) second))
				.andExpect(jsonPath("$.content[2].livePostingId").doesNotExist());
		mvc.perform(get("/api/applications").param("includeLive", "true").param("size", "3").param("page", "1"))
				.andExpect(jsonPath("$.content[*].title").value(contains("실시간 2", "등록 첫째")));
		mvc.perform(get("/api/applications").param("includeLive", "true").param("status", "PLANNED"))
				.andExpect(jsonPath("$.totalElements").value(2))
				.andExpect(jsonPath("$.content[*].title").value(contains("실시간 4", "등록 둘째")));
		// includeLive 를 보내지 않는 옛 화면에는 전과 같이 등록 공고만 간다
		mvc.perform(get("/api/applications"))
				.andExpect(jsonPath("$.totalElements").value(2))
				.andExpect(jsonPath("$.content[*].title").value(contains("등록 둘째", "등록 첫째")));
	}

	@Test void 홈_저장_공고에_실시간_지원_상태와_메모가_보인다() throws Exception {
		mvc.perform(json(post("/api/live-scraps"), "{\"livePostingId\":" + ID + "}")).andExpect(status().isCreated());
		mvc.perform(get("/api/home")).andExpect(jsonPath("$.savedPostings[0].applicationStatus").value(nullValue()));
		mvc.perform(json(put(PATH), "{\"status\":\"INTERVIEW\",\"memo\":\"준비\"}")).andExpect(status().isCreated());
		mvc.perform(get("/api/home"))
				.andExpect(jsonPath("$.savedPostings[0].livePostingId").value((int) ID))
				.andExpect(jsonPath("$.savedPostings[0].applicationStatus").value("INTERVIEW"))
				.andExpect(jsonPath("$.savedPostings[0].applicationMemo").value("준비"));
	}

	@Test void 면접_일정은_내_기록이_있는_실시간_공고에만_연결되고_마감_일정_정리에_지워지지_않는다() throws Exception {
		String body = "{\"type\":\"INTERVIEW\",\"title\":\"전산직 면접\",\"scheduleDate\":\"2099-12-20\",\"livePostingId\":" + ID + "}";
		mvc.perform(json(post("/api/schedules"), body)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
		mvc.perform(save("INTERVIEW")).andExpect(status().isCreated());
		mvc.perform(json(post("/api/schedules"), body)).andExpect(status().isCreated())
				.andExpect(jsonPath("$.livePostingId").value((int) ID))
				.andExpect(jsonPath("$.postingId").value(nullValue()));
		mvc.perform(json(post("/api/schedules"), body).with(user("la-other"))).andExpect(status().isNotFound());

		mvc.perform(json(post("/api/live-scraps"), "{\"livePostingId\":" + ID + "}")).andExpect(status().isCreated());
		long scrapId = db.queryForObject("SELECT id FROM live_scrap WHERE user_id=?", Long.class, tester);
		mvc.perform(delete("/api/live-scraps/" + scrapId).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(db.queryForList("SELECT title FROM user_schedule WHERE user_id=? AND live_posting_id=?", String.class, tester, ID))
				.containsExactly("전산직 면접");
		// 지원 상태를 지워도 만든 일정은 남는다(등록 공고와 같다)
		mvc.perform(delete(PATH).with(this::csrf)).andExpect(status().isNoContent());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", Long.class, tester)).isEqualTo(1);
	}

	@Test void 일정에_공고_두_개를_함께_연결할_수_없다() throws Exception {
		long registered = registeredPosting("등록");
		mvc.perform(save("INTERVIEW")).andExpect(status().isCreated());
		mvc.perform(json(post("/api/schedules"), "{\"type\":\"ETC\",\"title\":\"둘\",\"scheduleDate\":\"2099-12-20\",\"postingId\":"
				+ registered + ",\"livePostingId\":" + ID + "}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	// 탈퇴는 READ_COMMITTED 라 테스트 트랜잭션도 같은 격리 수준이어야 한다.
	@Transactional(isolation = Isolation.READ_COMMITTED)
	@Test void 탈퇴하면_실시간_지원_상태도_지운다() throws Exception {
		mvc.perform(save("APPLIED")).andExpect(status().isCreated());
		mvc.perform(save("PLANNED").with(user("la-other"))).andExpect(status().isCreated());
		withdrawals.withdraw(tester, null, true);
		assertThat(rows(tester)).isZero();
		assertThat(rows(other)).isEqualTo(1);
	}

}
