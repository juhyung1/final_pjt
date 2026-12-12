package com.ssafy.jobslab.global.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class HealthControllerTest {
    @Autowired MockMvc mvc;

    @Test void healthShowsStatusAndUnknownCommitByDefault() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.commit").value("unknown"));
    }

    @Test void commitIsShortenedToSevenChars() {
        var full = "0123456789abcdef0123456789abcdef01234567";
        assertEquals("0123456", new HealthController(full).health().get("commit"));
        assertEquals("abc1234", new HealthController("abc1234").health().get("commit"));
    }
}
