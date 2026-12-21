package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.service.AssistantSettingService;

/** 운영자 AI 챗봇 스위치(GET·PUT /api/admin/settings/assistant). 키가 있는 서버. 키가 없는 경우는 AdminSettingNoKeyApiTest. */
@SpringBootTest(properties = { "app.ai.assistant-enabled=true", "app.ai.api-key=test-key" })
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "setting-admin", roles = "ADMIN")
class AdminSettingApiTest {

	static final String PATH = "/api/admin/settings/assistant";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired AssistantSettingService settings;

	long admin;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES ('setting-admin','x','운영','운영자','ADMIN')");
		admin = db.queryForObject("SELECT id FROM users WHERE login_id='setting-admin'", Long.class);
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void 행이_없으면_기본은_꺼짐이다() throws Exception {
		mvc.perform(get(PATH)).andExpect(status().isOk())
				.andExpect(jsonPath("$.enabled").value(false))
				.andExpect(jsonPath("$.keyConfigured").value(true))
				.andExpect(jsonPath("$.active").value(false));
		assertThat(settings.isEnabled()).isFalse();
	}

	@Test
	void 운영자가_켜고_끄면_저장되고_수정자가_남는다() throws Exception {
		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.enabled").value(true))
				.andExpect(jsonPath("$.keyConfigured").value(true))
				.andExpect(jsonPath("$.active").value(true));
		assertThat(settings.isEnabled()).isTrue();
		assertThat(db.queryForObject("SELECT updated_by FROM app_setting WHERE setting_key='assistant.enabled'", Long.class)).isEqualTo(admin);
		mvc.perform(get(PATH)).andExpect(jsonPath("$.enabled").value(true));

		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false)).andExpect(jsonPath("$.active").value(false));
		assertThat(settings.isEnabled()).isFalse();
		assertThat(db.queryForObject("SELECT COUNT(*) FROM app_setting", Long.class)).isEqualTo(1);
	}

	@Test
	void enabled가_없거나_불리언이_아니면_400이고_저장하지_않는다() throws Exception {
		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_ENABLED"));
		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":\"yes\"}"))
				.andExpect(status().isBadRequest());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM app_setting", Long.class)).isZero();
	}

	@Test
	@WithMockUser(username = "plain-user", roles = "USER")
	void 일반_회원은_조회와_변경이_403이다() throws Exception {
		mvc.perform(get(PATH)).andExpect(status().isForbidden());
		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
				.andExpect(status().isForbidden());
		assertThat(db.queryForObject("SELECT COUNT(*) FROM app_setting", Long.class)).isZero();
	}

	@Test
	@WithMockUser(username = "mentor", roles = "MENTOR")
	void 멘토도_403이다() throws Exception {
		mvc.perform(get(PATH)).andExpect(status().isForbidden());
	}

}
