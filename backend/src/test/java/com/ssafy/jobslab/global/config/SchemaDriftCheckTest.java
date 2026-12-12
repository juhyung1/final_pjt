package com.ssafy.jobslab.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class SchemaDriftCheckTest {

	@TempDir Path dir;
	JdbcTemplate db;
	ListAppender<ILoggingEvent> logs;
	Logger logger;

	@BeforeEach
	void setUp() throws Exception {
		db = new JdbcTemplate(new DriverManagerDataSource(
				"jdbc:h2:mem:drift-" + UUID.randomUUID() + ";MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", ""));
		db.execute("CREATE TABLE notification (id BIGINT PRIMARY KEY, message VARCHAR(10))");
		Files.writeString(dir.resolve("2026-12-06-a.sql"),
				"-- 주석\nCREATE TABLE notification (id BIGINT);\nALTER TABLE notification ADD COLUMN message VARCHAR(10), ADD COLUMN dedupe_key VARCHAR(10);");
		logger = (Logger) LoggerFactory.getLogger(SchemaDriftCheck.class);
		logs = new ListAppender<>();
		logs.start();
		logger.addAppender(logs);
	}

	@AfterEach
	void tearDown() { logger.detachAppender(logs); }

	private SchemaDriftCheck check(boolean enabled) {
		SchemaDriftCheck c = new SchemaDriftCheck(db, enabled, dir.toString());
		// H2에는 MySQL의 information_schema.statistics 가 없어 같은 의미의 INDEXES 로 바꾼다.
		c.indexQuery = "SELECT table_name, index_name FROM information_schema.indexes WHERE table_schema = SCHEMA()";
		return c;
	}

	private long warns() { return logs.list.stream().filter(e -> e.getLevel() == Level.WARN).count(); }

	@Test
	void 없는_칸_이름과_해결_안내를_경고한다() throws Exception {
		check(true).run(null);
		assertThat(logs.list).anyMatch(e -> e.getLevel() == Level.WARN
				&& e.getFormattedMessage().contains("notification.dedupe_key") && e.getFormattedMessage().contains("docker compose down -v"));
	}

	@Test
	void 모두_있으면_경고하지_않는다() throws Exception {
		db.execute("ALTER TABLE notification ADD COLUMN dedupe_key VARCHAR(10)");
		check(true).run(null);
		assertThat(warns()).isZero();
	}

	@Test
	void 없는_표도_경고한다() throws Exception {
		Files.writeString(dir.resolve("2026-12-07-b.sql"), "CREATE TABLE team (id BIGINT);");
		check(true).run(null);
		assertThat(logs.list).anyMatch(e -> e.getFormattedMessage().contains("표 team"));
	}

	@Test
	void schema_migrations에_없는_파일을_경고한다() throws Exception {
		db.execute("ALTER TABLE notification ADD COLUMN dedupe_key VARCHAR(10)");
		db.execute("CREATE TABLE schema_migrations (filename VARCHAR(255) PRIMARY KEY)");
		check(true).run(null);
		assertThat(logs.list).anyMatch(e -> e.getFormattedMessage().contains("2026-12-06-a.sql"));
	}

	@Test
	void 조회가_실패해도_예외를_밖으로_내지_않는다() {
		JdbcTemplate broken = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:nope;IFEXISTS=TRUE", "sa", ""));
		assertThatCode(() -> new SchemaDriftCheck(broken, true, dir.toString()).run(null)).doesNotThrowAnyException();
		assertThat(warns()).isEqualTo(1);
	}

	@Test
	void 꺼져_있으면_아무것도_하지_않는다() throws Exception {
		check(false).run(null);
		assertThat(logs.list).isEmpty();
	}

	@Test
	void 폴더가_없으면_조용히_건너뛴다() throws Exception {
		new SchemaDriftCheck(db, true, dir.resolve("none").toString()).run(null);
		assertThat(logs.list).isEmpty();
	}

	@Test
	void CREATE_TABLE에_선언된_칸도_검사한다() throws Exception {
		Files.writeString(dir.resolve("2026-12-07-c.sql"),
				"CREATE TABLE notification2 (id BIGINT AUTO_INCREMENT PRIMARY KEY, dedupe_key VARCHAR(100) NULL UNIQUE, amount DECIMAL(10,2), FOREIGN KEY (id) REFERENCES notification(id)) DEFAULT CHARSET=utf8mb4;");
		db.execute("CREATE TABLE notification2 (id BIGINT PRIMARY KEY, amount DECIMAL(10,2))");
		db.execute("ALTER TABLE notification ADD COLUMN dedupe_key VARCHAR(10)");
		check(true).run(null);
		assertThat(logs.list).anyMatch(e -> e.getFormattedMessage().contains("notification2.dedupe_key")
				&& !e.getFormattedMessage().contains("notification2.amount") && !e.getFormattedMessage().contains("notification2.foreign"));
	}

	@Test
	void 운영_schema_migrations가_있으면_볼륨_삭제를_안내하지_않는다() throws Exception {
		db.execute("CREATE TABLE schema_migrations (filename VARCHAR(255) PRIMARY KEY)");
		check(true).run(null);
		assertThat(logs.list).isNotEmpty().noneMatch(e -> e.getFormattedMessage().contains("down -v"));
	}

	@Test
	void 빠진_인덱스를_인덱스마다_경고한다() throws Exception {
		db.execute("ALTER TABLE notification ADD COLUMN dedupe_key VARCHAR(10)");
		db.execute("CREATE INDEX idx_have ON notification (message)");
		Files.writeString(dir.resolve("2026-12-08-d.sql"),
				"CREATE INDEX idx_have ON notification (message);\nCREATE UNIQUE INDEX `IDX_Gone` ON notification (dedupe_key);\nCREATE INDEX idx_gone2 ON notification (id, message);");
		check(true).run(null);
		assertThat(logs.list).filteredOn(e -> e.getLevel() == Level.WARN).hasSize(2)
				.allMatch(e -> e.getFormattedMessage().contains("notification.idx_gone") && e.getFormattedMessage().contains("docker compose down -v"));
	}

	@Test
	void 인덱스가_모두_있으면_경고하지_않고_표가_없으면_인덱스는_건너뛴다() throws Exception {
		db.execute("ALTER TABLE notification ADD COLUMN dedupe_key VARCHAR(10)");
		db.execute("CREATE INDEX idx_have ON notification (message)");
		Files.writeString(dir.resolve("2026-12-08-d.sql"),
				"CREATE INDEX idx_have ON notification (message);\nCREATE INDEX idx_x ON no_table (a);");
		check(true).run(null);
		assertThat(warns()).isZero();
	}

	@Test
	void 인덱스_이름을_대소문자_백틱_멀티라인_ALTER까지_읽는다() {
		Map<String, Set<String>> idx = new TreeMap<>();
		SchemaDriftCheck.parseIndexes("-- CREATE INDEX idx_comment ON t (a);\n"
				+ "create unique index if not exists `Idx_A`\n  on `Team` (a,\n b);\n"
				+ "ALTER TABLE team\n ADD UNIQUE KEY uk_b (b),\n ADD INDEX `idx_c` (c),\n ADD COLUMN d INT;\n"
				+ "ALTER TABLE team MODIFY COLUMN a INT; DROP INDEX idx_gone ON team;", idx);
		assertThat(idx).containsOnlyKeys("team");
		assertThat(idx.get("team")).isEqualTo(new HashSet<>(Set.of("idx_a", "uk_b", "idx_c")));
	}
}
