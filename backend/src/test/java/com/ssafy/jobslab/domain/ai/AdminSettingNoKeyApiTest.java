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

/** AI 키가 없는 서버: 스위치를 ON 으로 저장해도 챗봇은 열리지 않는다. */
@SpringBootTest(properties = { "app.ai.assistant-enabled=true", "app.ai.api-key=" })
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "setting-admin2", roles = "ADMIN")
class AdminSettingNoKeyApiTest {

	static final String PATH = "/api/admin/settings/assistant";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired AssistantSettingService settings;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES ('setting-admin2','x','운영','운영자2','ADMIN')");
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
	void 키가_없으면_스위치가_켜져_있어도_active는_false다() throws Exception {
		mvc.perform(put(PATH).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.enabled").value(true))
				.andExpect(jsonPath("$.keyConfigured").value(false))
				.andExpect(jsonPath("$.active").value(false));
		mvc.perform(get(PATH)).andExpect(jsonPath("$.keyConfigured").value(false)).andExpect(jsonPath("$.active").value(false));
		assertThat(settings.isEnabled()).isFalse();
	}

}
