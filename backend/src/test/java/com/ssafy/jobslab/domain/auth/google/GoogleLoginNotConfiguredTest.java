package com.ssafy.jobslab.domain.auth.google;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** 키가 비어 있으면 서버는 뜨고, 구글 로그인 시작은 승인 화면 대신 "준비 중" 안내로 보낸다. */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
@TestPropertySource(properties = { "app.google.client-id=", "app.google.client-secret=", "app.google.redirect-uri=" })
class GoogleLoginNotConfiguredTest {
    @Autowired MockMvc mvc;

    @Test void 키가_없으면_로그인_화면의_안내로_보낸다() throws Exception {
        mvc.perform(get("/api/auth/google/start")).andExpect(status().isFound())
                .andExpect(redirectedUrl("/login?oauth=error&reason=NOT_CONFIGURED"));
    }
}
