package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "admin", roles = "ADMIN")
class AdminPostingApiTest {
	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	long admin;
	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('admin', 'x', 'admin', 'admin')");
		admin = db.queryForObject("SELECT id FROM users WHERE login_id='admin'", Long.class);
	}
	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token); request.addHeader("X-XSRF-TOKEN", token.getValue()); return request;
		} catch (Exception e) { throw new IllegalStateException(e); }
	}
	/** 필수 칸을 모두 채운 등록 본문의 앞부분(중괄호 제외). 마감일은 상시 채용으로 비운다. */
	static final String REQUIRED = "\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"body\":\"본문\",\"sourceUrl\":\"https://a.co/x\",\"alwaysOpen\":true";
	long posting() {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body) VALUES ('MANUAL','제목','회사',1,'ANY','본문')");
		db.update("UPDATE job_posting SET source_url='https://example.com/jobs/1', expires_at='2099-12-31' WHERE id=(SELECT MAX(id) FROM (SELECT id FROM job_posting) t)");
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}
	@Test void 생성_부분수정_삭제_및_입력검증() throws Exception {
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"evalSplit\":\"TUNE\",\"body\":\"원문\",\"sourceUrl\":\"https://a.co/x\",\"expiresAt\":\"2099-01-01\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.careerCondition").value("ANY"));
		long id = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"새 제목\",\"evalSplit\":null}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.title").value("새 제목"))
				.andExpect(jsonPath("$.body").value("원문")).andExpect(jsonPath("$.evalSplit").value("NONE"));
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"sourceUrl\":\"javascript:alert(1)\"}"))
				.andExpect(status().isBadRequest());
		mvc.perform(delete("/api/admin/postings/{id}", id).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(get("/api/admin/postings/{id}", id)).andExpect(status().isNotFound());
	}
	String split(long id) { return db.queryForObject("SELECT eval_split FROM job_posting WHERE id=?", String.class, id); }
	@Test void 공고_구분은_미지정이면_NONE으로_저장한다() throws Exception {
		// 생략·null·빈 문자열(화면 "미지정" 옛 값)은 NONE. eval_split 은 NOT NULL 기본 'NONE' (12/03 W0-08b)
		for (String body : new String[] { "", ",\"evalSplit\":null", ",\"evalSplit\":\"\"", ",\"evalSplit\":\"NONE\"" }) {
			mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
					.content("{" + REQUIRED + body + "}"))
					.andExpect(status().isCreated()).andExpect(jsonPath("$.evalSplit").value("NONE"));
			assertThat(split(db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class))).isEqualTo("NONE");
		}
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{" + REQUIRED + ",\"evalSplit\":\"none\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_POSTING"));
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{" + REQUIRED + ",\"evalSplit\":\"TEST\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_POSTING"));
	}
	@Test void 부분수정에서_공고_구분을_생략하면_그대로_두고_null이면_NONE() throws Exception {
		long id = posting();
		assertThat(split(id)).isEqualTo("NONE"); // 컬럼을 빼고 넣으면 DB 기본값
		db.update("UPDATE job_posting SET eval_split='EVAL' WHERE id=?", id);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"expiresAt\":\"2026-12-31\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.evalSplit").value("EVAL"));
		assertThat(split(id)).isEqualTo("EVAL");
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"evalSplit\":null}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.evalSplit").value("NONE"));
		assertThat(split(id)).isEqualTo("NONE");
	}
	@Test void 스크랩과_추출근거를_보호한다() throws Exception {
		long id = posting();
		db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot) VALUES (?,?,'제목','회사')", admin, id);
		mvc.perform(delete("/api/admin/postings/{id}", id).with(this::csrf))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_IN_USE"));
		db.update("INSERT INTO posting_requirement (posting_id,competency_id,requirement_type,quote) VALUES (?,1,'REQUIRED','본문')", id);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"body\":\"변경\"}"))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_HAS_REQUIREMENTS"));
		assertThat(db.queryForObject("SELECT body FROM job_posting WHERE id=?", String.class, id)).isEqualTo("본문");
	}
	@Test void 진행중_추출과_권한을_검사한다() throws Exception {
		long id = posting();
		db.update("INSERT INTO ai_job (owner_id,posting_id,feature,status,idempotency_key) VALUES (?,?,'EXTRACT','RUNNING','key')", admin, id);
		mvc.perform(get("/api/admin/postings")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].extractStatus").value("RUNNING"));
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"변경\"}"))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_EXTRACT_RUNNING"));
		mvc.perform(get("/api/admin/postings").with(user("member").roles("USER"))).andExpect(status().isForbidden());
	}
	ResultActions create(String json) throws Exception {
		return mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(json));
	}
	ResultActions patchJson(long id, String json) throws Exception {
		return mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(json));
	}
	@Test void 본문_원문링크_마감일을_비우면_칸_이름과_함께_400() throws Exception {
		String base = "\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,";
		create("{" + base + "\"sourceUrl\":\"https://a.co/x\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_POSTING")).andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
		create("{" + base + "\"body\":\"   \",\"sourceUrl\":\"https://a.co/x\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
		create("{" + base + "\"body\":\"본문\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("sourceUrl"));
		create("{" + base + "\"body\":\"본문\",\"sourceUrl\":\"ftp://a.co\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("sourceUrl"));
		create("{" + base + "\"body\":\"본문\",\"sourceUrl\":\"https://a.co/x\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		create("{" + base + "\"body\":\"본문\",\"sourceUrl\":\"https://a.co/x\",\"alwaysOpen\":false}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		// 빈 요청은 필수 칸 오류를 한 번에 모두 돌려준다
		create("{\"jobRoleId\":1}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.length()").value(5));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM job_posting", Long.class)).isZero();
	}
	@Test void 상시_채용은_마감일_없이_저장되고_expires_at이_NULL이다() throws Exception {
		create("{" + REQUIRED + "}").andExpect(status().isCreated()).andExpect(jsonPath("$.expiresAt").doesNotExist());
		long id = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		assertThat(db.queryForObject("SELECT expires_at FROM job_posting WHERE id=?", java.sql.Date.class, id)).isNull();
		create("{" + REQUIRED + ",\"expiresAt\":null}").andExpect(status().isCreated());
	}
	@Test void 상시_채용에_마감일을_같이_보내면_400() throws Exception {
		create("{" + REQUIRED + ",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		create("{" + REQUIRED + ",\"alwaysOpen\":\"yes\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("alwaysOpen"));
	}
	@Test void 게시일은_선택이고_마감일이_게시일보다_빠르면_400() throws Exception {
		String base = "{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"body\":\"본문\",\"sourceUrl\":\"https://a.co/x\",";
		create(base + "\"expiresAt\":\"2099-01-01\"}").andExpect(status().isCreated()).andExpect(jsonPath("$.publishedAt").doesNotExist());
		create(base + "\"publishedAt\":\"2099-01-02\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		create(base + "\"publishedAt\":\"2099-01-01\",\"expiresAt\":\"2099-01-01\"}").andExpect(status().isCreated());
	}
	@Test void 수정에서도_같은_규칙이고_보내지_않은_칸은_기존_값으로_판단한다() throws Exception {
		long id = posting(); // 본문·원문 링크 있음, 마감일 2099-12-31
		patchJson(id, "{\"body\":\"  \"}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
		patchJson(id, "{\"sourceUrl\":null}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("sourceUrl"));
		patchJson(id, "{\"expiresAt\":null}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		patchJson(id, "{\"alwaysOpen\":true,\"expiresAt\":\"2099-01-01\"}").andExpect(status().isBadRequest());
		patchJson(id, "{\"title\":\"새 제목\"}").andExpect(status().isOk()).andExpect(jsonPath("$.expiresAt").value("2099-12-31"));
		patchJson(id, "{\"alwaysOpen\":true}").andExpect(status().isOk()).andExpect(jsonPath("$.expiresAt").doesNotExist());
		// 마감일이 없는(상시) 공고는 마감일 칸을 보내지 않는 수정을 그대로 받는다
		patchJson(id, "{\"title\":\"또 새 제목\"}").andExpect(status().isOk());
		patchJson(id, "{\"alwaysOpen\":false}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors[0].field").value("expiresAt"));
		patchJson(id, "{\"alwaysOpen\":false,\"expiresAt\":\"2099-05-05\"}").andExpect(status().isOk()).andExpect(jsonPath("$.expiresAt").value("2099-05-05"));
	}
	@Test void 본문이나_원문링크가_빈_옛_공고는_수정할_때_채워야_한다() throws Exception {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('MANUAL','옛 공고','회사',1,'ANY')");
		long id = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		patchJson(id, "{\"title\":\"고침\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors.length()").value(2));
		patchJson(id, "{\"body\":\"본문\",\"sourceUrl\":\"https://a.co/x\"}").andExpect(status().isOk());
	}
	long insert(String title, String company, long role, String expires) {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body,expires_at) VALUES ('MANUAL',?,?,?,'ANY','본문',?)",
				title, company, role, expires);
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}
	@Test void 목록은_조건이_없으면_전체를_최신순으로_준다() throws Exception {
		long a = insert("가 공고", "알파", 1, null);
		long b = insert("나 공고", "베타", 1, "2000-01-01");
		mvc.perform(get("/api/admin/postings")).andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.content[0].id").value(b))
				.andExpect(jsonPath("$.content[1].id").value(a));
		mvc.perform(get("/api/admin/postings").param("keyword", "  ").param("deadlineStatus", ""))
				.andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
	}
	@Test void 목록_검색어는_제목과_회사에서_부분_일치한다() throws Exception {
		insert("백엔드 신입", "알파", 1, null);
		insert("프론트 신입", "베타소프트", 1, null);
		mvc.perform(get("/api/admin/postings").param("keyword", "백엔드")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("백엔드 신입"));
		mvc.perform(get("/api/admin/postings").param("keyword", " 베타 ")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].company").value("베타소프트"));
		mvc.perform(get("/api/admin/postings").param("keyword", "없는말")).andExpect(jsonPath("$.totalElements").value(0))
				.andExpect(jsonPath("$.content.length()").value(0));
	}
	@Test void 검색어의_퍼센트와_밑줄은_글자_그대로_찾는다() throws Exception {
		insert("100% 성장", "회사", 1, null);
		insert("a_b 팀", "회사", 1, null);
		insert("abc 팀", "회사", 1, null);
		insert("느낌표! 공고", "회사", 1, null);
		mvc.perform(get("/api/admin/postings").param("keyword", "%")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("100% 성장"));
		mvc.perform(get("/api/admin/postings").param("keyword", "a_b")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("a_b 팀"));
		mvc.perform(get("/api/admin/postings").param("keyword", "!")).andExpect(jsonPath("$.totalElements").value(1));
		mvc.perform(get("/api/admin/postings").param("keyword", "_")).andExpect(jsonPath("$.totalElements").value(1));
	}
	@Test void 목록은_직무와_마감_상태로_거른다() throws Exception {
		insert("진행", "회사", 1, "2099-01-01");
		insert("마감", "회사", 1, "2000-01-01");
		insert("상시", "회사", 1, null);
		insert("다른 직무", "회사", 2, "2099-01-01");
		mvc.perform(get("/api/admin/postings").param("jobRoleId", "2")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("다른 직무"));
		mvc.perform(get("/api/admin/postings").param("deadlineStatus", "OPEN")).andExpect(jsonPath("$.totalElements").value(2));
		mvc.perform(get("/api/admin/postings").param("deadlineStatus", "CLOSED")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("마감"));
		mvc.perform(get("/api/admin/postings").param("deadlineStatus", "ALWAYS")).andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].title").value("상시"));
		mvc.perform(get("/api/admin/postings").param("deadlineStatus", "OPEN").param("jobRoleId", "1"))
				.andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].title").value("진행"));
		mvc.perform(get("/api/admin/postings").param("deadlineStatus", "SOON")).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_FILTER"));
	}
	@Test void 모르는_추출_상태는_400이다() throws Exception {
		mvc.perform(get("/api/admin/postings").param("extractStatus", "SOON")).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_FILTER"));
	}
	@Test void 필터와_쪽_나누기가_함께_동작하고_전체_건수는_필터_기준이다() throws Exception {
		for (int i = 0; i < 5; i++) insert("검색 공고 " + i, "회사", 1, null);
		insert("다른 공고", "회사", 1, null);
		mvc.perform(get("/api/admin/postings").param("keyword", "검색").param("size", "2").param("page", "2"))
				.andExpect(jsonPath("$.totalElements").value(5)).andExpect(jsonPath("$.content.length()").value(1))
				.andExpect(jsonPath("$.page").value(2));
	}
}
