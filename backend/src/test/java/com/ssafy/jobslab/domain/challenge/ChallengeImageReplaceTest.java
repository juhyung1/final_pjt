package com.ssafy.jobslab.domain.challenge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.jayway.jsonpath.JsonPath;
import com.ssafy.jobslab.domain.challenge.mapper.ChallengeMapper;

/**
 * 챌린지 이미지 교체의 파일 정리. 옛 파일은 커밋 뒤에 지우므로 테스트 트랜잭션(@Transactional) 없이 실제로 커밋한다.
 */
@SpringBootTest(properties = "app.upload.dir=build/test-uploads-replace")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ChallengeImageReplaceTest {

	static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0 };
	static final byte[] WEBP = { 'R', 'I', 'F', 'F', 4, 0, 0, 0, 'W', 'E', 'B', 'P' };
	static final Path DIR = Path.of("build/test-uploads-replace", "challenges");
	static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@MockitoSpyBean
	ChallengeMapper mapper;

	long member;
	long challenge;

	@BeforeEach
	void setUp() {
		long admin = insertUser("image-admin", "ADMIN");
		member = insertUser("image-member", "USER");
		jdbc.update("INSERT INTO challenge (job_role_id, title, start_date, end_date, target_count, created_by)"
				+ " VALUES (1, '챌린지', ?, ?, 1, ?)", TODAY, TODAY, admin);
		challenge = jdbc.queryForObject("SELECT MAX(id) FROM challenge", Long.class);
		jdbc.update("INSERT INTO participation (challenge_id, user_id, status) VALUES (?, ?, 'JOINED')", challenge,
				member);
	}

	@AfterEach
	void tearDown() {
		jdbc.update("DELETE FROM participation WHERE challenge_id = ?", challenge);
		jdbc.update("DELETE FROM challenge WHERE id = ?", challenge);
		jdbc.update("DELETE FROM users WHERE login_id IN ('image-admin', 'image-member')");
	}

	@Test
	void 교체하면_새_이미지가_내려오고_옛_파일은_지워지며_참여는_남는다() throws Exception {
		// 이미지가 없던 챌린지에 처음 넣는다.
		String first = imageUrl(replace(PNG).andExpect(status().isOk()));
		assertThat(fileOf(first)).exists();

		String second = imageUrl(replace(WEBP).andExpect(status().isOk())
				.andExpect(jsonPath("$.title").value("챌린지")));
		assertThat(second).isNotEqualTo(first).endsWith(".webp");
		mockMvc.perform(get(second).with(user("image-member")))
				.andExpect(status().isOk())
				.andExpect(content().contentType("image/webp"))
				.andExpect(content().bytes(WEBP));
		mockMvc.perform(get(first).with(user("image-member"))).andExpect(status().isNotFound());
		assertThat(fileOf(first)).doesNotExist();

		mockMvc.perform(get("/api/challenges/{id}", challenge).with(user("image-member")))
				.andExpect(jsonPath("$.imageUrl").value(second))
				.andExpect(jsonPath("$.participation.progress.targetCount").value(1));
	}

	@Test
	void DB_갱신이_실패하면_새_파일을_지우고_옛_이미지를_남긴다() throws Exception {
		String first = imageUrl(replace(PNG).andExpect(status().isOk()));
		long files = fileCount();
		doThrow(new DataIntegrityViolationException("갱신 실패 흉내")).when(mapper)
				.updateChallengeImage(anyLong(), anyString());

		replace(WEBP).andExpect(status().isInternalServerError());

		assertThat(fileCount()).isEqualTo(files);
		assertThat(fileOf(first)).exists();
		mockMvc.perform(get(first).with(user("image-member")))
				.andExpect(status().isOk())
				.andExpect(content().contentType(MediaType.IMAGE_PNG));
	}

	ResultActions replace(byte[] bytes) throws Exception {
		var request = multipart(HttpMethod.PUT, "/api/challenges/{id}/image", challenge)
				.file(new MockMultipartFile("image", "a", "application/octet-stream", bytes));
		var cookie = mockMvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		return mockMvc.perform(request.cookie(cookie)
				.header("X-XSRF-TOKEN", cookie.getValue())
				.with(user("image-admin").roles("ADMIN")));
	}

	static String imageUrl(ResultActions result) throws Exception {
		return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.imageUrl");
	}

	static Path fileOf(String url) {
		return DIR.resolve(url.substring(url.lastIndexOf('/') + 1));
	}

	static long fileCount() throws Exception {
		try (var files = Files.list(DIR)) {
			return files.count();
		}
	}

	long insertUser(String loginId, String role) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES (?, 'x', ?, ?, ?)",
				loginId, loginId, loginId, role);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

}
