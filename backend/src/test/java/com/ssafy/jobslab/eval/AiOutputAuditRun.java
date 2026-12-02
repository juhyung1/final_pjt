package com.ssafy.jobslab.eval;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.service.AiJobService;

/**
 * WT-04 실제 실행 (12/17). 평소 테스트에서는 건너뛴다. 개발 DB(MySQL, DB_URL 등 .env 값)에서 읽기만 하고
 * 보고서를 data/eval/ai_audit/report-날짜.md 에 쓴다. 테스트 트랜잭션이라 끝나면 되돌리고, 읽기 전용으로 연다.
 * <pre>
 * AI_AUDIT=true ./gradlew test --tests '*AiOutputAuditRun'   (DB_URL·DB_USERNAME·DB_PASSWORD 는 .env 에서)
 * </pre>
 */
@SpringBootTest(properties = "app.careernet.sync-on-startup=false")
@Transactional(readOnly = true)
@EnabledIfEnvironmentVariable(named = "AI_AUDIT", matches = "true")
class AiOutputAuditRun {

	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	AiJobService aiJobService;

	@Test
	void 개발_DB의_AI_결과를_검사해_보고서를_쓴다() throws Exception {
		AiOutputAudit.Report report = new AiOutputAudit(jdbc, aiJobService).run();
		Path out = Path.of("..", "data", "eval", "ai_audit", "report-" + LocalDate.now() + ".md");
		Files.createDirectories(out.getParent());
		Files.writeString(out, "# WT-04 AI 자동 검사 (" + LocalDate.now() + ")\n\n" + report.markdown());
		System.out.println("보고서: " + out.toAbsolutePath().normalize());
	}

}
