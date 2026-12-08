package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.ssafy.jobslab.global.client.ai.AiChatClient;

/** app.ai.recover-on-startup=true 면 서버가 뜰 때(컨텍스트가 만들어질 때) 정리가 한 번 돈다. */
@SpringBootTest(properties = "app.ai.recover-on-startup=true")
@ActiveProfiles("test")
@ExtendWith(OutputCaptureExtension.class)
class AiJobRecoveryStartupTest {

	@MockitoBean AiChatClient aiChatClient;

	@Test
	void 켜면_컨텍스트가_뜰_때_정리가_돌아_건수_로그를_남긴다(CapturedOutput output) {
		// 테스트 DB 는 다른 테스트와 같이 써서 남은 작업 수가 순서에 따라 다르다. 정리가 돌았는지만 본다
		assertThat(output.getOut()).containsPattern("재시작 정리: 멈춘 AI 작업 \\d+건을 FAILED 로 바꿨어요");
	}
}
