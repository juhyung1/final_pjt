package com.ssafy.jobslab.global.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * 서버가 뜰 때 DB 스키마가 코드보다 뒤처졌는지 확인하고 경고(WARN)만 남긴다. 시작을 막지도, DB를 바꾸지도 않는다(SELECT만 쓴다).
 * 오래된 Docker 볼륨의 로컬 DB에 나중에 추가된 칸이 없어 생기는 500을 빨리 알아채기 위한 것이다.
 *
 * 기준은 backend/migrations/*.sql 이다(이미지에는 /app/migrations 로 이미 들어 있어 따로 복사할 것이 없다).
 * CREATE TABLE 의 표 이름과 ADD COLUMN 의 칸 이름을 읽고, 뒤에 DROP 된 것은 뺀다. 폴더가 없으면 조용히 건너뛴다.
 * CREATE [UNIQUE] INDEX / ALTER TABLE ... ADD [UNIQUE] INDEX|KEY 의 인덱스 이름도 information_schema.statistics 와 비교한다.
 * 빠진 인덱스는 기능은 돌고 느려지기만 해 놓치기 쉬워서 인덱스마다 WARN 한 줄을 남긴다(표가 없으면 표 경고로 갈음한다).
 * schema_migrations 표가 있으면(운영) 폴더에는 있지만 기록에 없는 파일도 경고한다.
 */
@Component
public class SchemaDriftCheck implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(SchemaDriftCheck.class);
	static final String HINT = "재생성: docker compose down -v 또는 해당 migration SQL 실행";
	// 운영(schema_migrations 있음)에서는 볼륨을 지우라고 안내하지 않는다(DB가 사라진다).
	static final String PROD_HINT = "운영 DB는 볼륨을 지우지 말고 배포 migrate.sh 또는 해당 migration SQL 실행/백업 복구";
	private static final Set<String> CONSTRAINTS = Set.of("primary", "foreign", "unique", "key", "index", "constraint", "check", "fulltext", "spatial");

	private static final Pattern CREATE = Pattern.compile("CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?(\\w+)`?", Pattern.CASE_INSENSITIVE);
	private static final Pattern ALTER = Pattern.compile("ALTER\\s+TABLE\\s+`?(\\w+)`?", Pattern.CASE_INSENSITIVE);
	private static final Pattern ADD_COL = Pattern.compile("ADD\\s+COLUMN\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?(\\w+)`?", Pattern.CASE_INSENSITIVE);
	private static final Pattern DROP_COL = Pattern.compile("DROP\\s+COLUMN\\s+`?(\\w+)`?", Pattern.CASE_INSENSITIVE);
	private static final Pattern DROP_TABLE = Pattern.compile("DROP\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?`?(\\w+)`?", Pattern.CASE_INSENSITIVE);

	private static final Pattern CREATE_INDEX = Pattern.compile(
			"CREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?(\\w+)`?\\s+ON\\s+`?(\\w+)`?", Pattern.CASE_INSENSITIVE);
	private static final Pattern ADD_INDEX = Pattern.compile(
			"ADD\\s+(?:UNIQUE\\s+)?(?:INDEX|KEY)\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?(\\w+)`?", Pattern.CASE_INSENSITIVE);

	// 테스트의 H2에는 information_schema.statistics 가 없어 테스트에서만 바꿔 쓴다(운영은 MySQL 기본값).
	String indexQuery = "SELECT table_name, index_name FROM information_schema.statistics WHERE table_schema = SCHEMA()";

	private final JdbcTemplate db;
	private final boolean enabled;
	private final Path migrationsDir;

	public SchemaDriftCheck(JdbcTemplate db, @Value("${app.schema-check.enabled:true}") boolean enabled,
			@Value("${app.schema-check.migrations-dir:migrations}") String migrationsDir) {
		this.db = db;
		this.enabled = enabled;
		this.migrationsDir = Path.of(migrationsDir);
	}

	@Override
	public void run(ApplicationArguments args) {
		if (!enabled) return;
		try {
			check();
		} catch (Exception e) {
			log.warn("DB 스키마 점검을 건너뛴다(서버는 계속 뜬다): {}", e.toString());
		}
	}

	void check() throws IOException {
		if (!Files.isDirectory(migrationsDir)) return;
		List<Path> files;
		try (Stream<Path> s = Files.list(migrationsDir)) {
			files = s.filter(p -> p.getFileName().toString().endsWith(".sql")).sorted().toList();
		}
		if (files.isEmpty()) return;

		// 표 -> 칸 이름 집합. 표만 만든 경우 칸 집합은 비어 있다(표 존재만 확인).
		Map<String, Set<String>> expected = new TreeMap<>();
		for (Path f : files) parse(Files.readString(f, StandardCharsets.UTF_8), expected);

		Map<String, Set<String>> actual = new TreeMap<>();
		db.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = SCHEMA()", rs -> {
			actual.computeIfAbsent(rs.getString(1).toLowerCase(Locale.ROOT), k -> new HashSet<>())
					.add(rs.getString(2).toLowerCase(Locale.ROOT));
		});

		List<String> missing = new ArrayList<>();
		expected.forEach((table, cols) -> {
			Set<String> have = actual.get(table);
			if (have == null) {
				missing.add("표 " + table);
				return;
			}
			for (String c : cols) if (!have.contains(c)) missing.add("칸 " + table + "." + c);
		});
		if (!missing.isEmpty()) {
			log.warn("DB 스키마가 코드보다 뒤처져 있다. 없는 항목: {}. {}", String.join(", ", missing),
					actual.containsKey("schema_migrations") ? PROD_HINT : HINT);
		}

		checkIndexes(files, actual);

		if (actual.containsKey("schema_migrations")) {
			Set<String> recorded = new HashSet<>(db.queryForList("SELECT filename FROM schema_migrations", String.class));
			Set<String> unrecorded = new TreeSet<>();
			for (Path f : files) {
				String name = f.getFileName().toString();
				if (!recorded.contains(name)) unrecorded.add(name);
			}
			if (!unrecorded.isEmpty()) {
				log.warn("schema_migrations 에 기록되지 않은 migration 파일: {}. {}", String.join(", ", unrecorded), PROD_HINT);
			}
		}
	}

	/** 표 -> 인덱스 이름 비교. 없는 표는 위에서 이미 경고했으므로 건너뛴다. 인덱스마다 WARN 한 줄. */
	private void checkIndexes(List<Path> files, Map<String, Set<String>> actualColumns) throws IOException {
		Map<String, Set<String>> expected = new TreeMap<>();
		for (Path f : files) parseIndexes(Files.readString(f, StandardCharsets.UTF_8), expected);
		Map<String, Set<String>> actual = new TreeMap<>();
		db.query(indexQuery, rs -> {
			actual.computeIfAbsent(rs.getString(1).toLowerCase(Locale.ROOT), k -> new HashSet<>())
					.add(rs.getString(2).toLowerCase(Locale.ROOT));
		});
		String hint = actualColumns.containsKey("schema_migrations") ? PROD_HINT : HINT;
		expected.forEach((table, names) -> {
			if (!actualColumns.containsKey(table)) return;
			Set<String> have = actual.getOrDefault(table, Set.of());
			for (String n : names) if (!have.contains(n)) log.warn("DB 인덱스가 없다(기능은 동작하지만 느려질 수 있다): {}.{}. {}", table, n, hint);
		});
	}

	/** CREATE [UNIQUE] INDEX 이름 ON 표, ALTER TABLE 표 ADD [UNIQUE] INDEX|KEY 이름 에서 인덱스 이름만 읽는다. */
	static void parseIndexes(String sql, Map<String, Set<String>> expected) {
		String cleaned = sql.replaceAll("(?m)--.*$", "");
		for (String stmt : cleaned.split(";")) {
			Matcher c = CREATE_INDEX.matcher(stmt);
			if (c.find()) {
				expected.computeIfAbsent(c.group(2).toLowerCase(Locale.ROOT), k -> new HashSet<>()).add(c.group(1).toLowerCase(Locale.ROOT));
				continue;
			}
			Matcher a = ALTER.matcher(stmt);
			if (!a.find()) continue;
			Matcher add = ADD_INDEX.matcher(stmt);
			while (add.find()) expected.computeIfAbsent(a.group(1).toLowerCase(Locale.ROOT), k -> new HashSet<>()).add(add.group(1).toLowerCase(Locale.ROOT));
		}
	}

	static void parse(String sql, Map<String, Set<String>> expected) {
		String cleaned = sql.replaceAll("(?m)--.*$", "");
		for (String stmt : cleaned.split(";")) {
			Matcher c = CREATE.matcher(stmt);
			if (c.find()) {
				Set<String> cols = expected.computeIfAbsent(c.group(1).toLowerCase(Locale.ROOT), k -> new HashSet<>());
				cols.addAll(createColumns(stmt.substring(c.end())));
				continue;
			}
			Matcher d = DROP_TABLE.matcher(stmt);
			if (d.find()) {
				expected.remove(d.group(1).toLowerCase(Locale.ROOT));
				continue;
			}
			Matcher a = ALTER.matcher(stmt);
			if (!a.find()) continue;
			String table = a.group(1).toLowerCase(Locale.ROOT);
			Matcher add = ADD_COL.matcher(stmt);
			while (add.find()) expected.computeIfAbsent(table, k -> new HashSet<>()).add(add.group(1).toLowerCase(Locale.ROOT));
			Matcher drop = DROP_COL.matcher(stmt);
			while (drop.find()) {
				Set<String> cols = expected.get(table);
				if (cols != null) cols.remove(drop.group(1).toLowerCase(Locale.ROOT));
			}
		}
	}

	/** CREATE TABLE 괄호 안에서 최상위 쉼표로 나눠 제약이 아닌 항목의 첫 단어를 칸 이름으로 본다. */
	static Set<String> createColumns(String rest) {
		Set<String> cols = new HashSet<>();
		int start = rest.indexOf('(');
		if (start < 0) return cols;
		int depth = 0;
		StringBuilder cur = new StringBuilder();
		List<String> parts = new ArrayList<>();
		for (int i = start; i < rest.length(); i++) {
			char ch = rest.charAt(i);
			if (ch == '(') { if (depth++ == 0) continue; }
			else if (ch == ')') { if (--depth == 0) break; }
			else if (ch == ',' && depth == 1) { parts.add(cur.toString()); cur.setLength(0); continue; }
			cur.append(ch);
		}
		parts.add(cur.toString());
		for (String part : parts) {
			Matcher m = Pattern.compile("^\\s*`?(\\w+)`?").matcher(part);
			if (m.find() && !CONSTRAINTS.contains(m.group(1).toLowerCase(Locale.ROOT))) cols.add(m.group(1).toLowerCase(Locale.ROOT));
		}
		return cols;
	}
}
