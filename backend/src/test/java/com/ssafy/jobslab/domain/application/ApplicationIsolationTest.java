package com.ssafy.jobslab.domain.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * JL19: 지원 상태는 S-20·S-21 에 표시만 하고 분석 점수·AI 브리핑·공유 화면에는 넣지 않는다. application 을 읽는 코드가 새로 생기면
 * 분석·AI 입력이 지원 상태 때문에 달라질 수 있으므로, 운영 코드(src/main)에서 application 테이블이나 이 기능의 클래스를 건드리는 파일을
 * 허용 목록으로 못 박는다 (GithubLinkIsolationTest 와 같은 방식).
 * 허용: 지원 상태 기능 자신(domain/application, mapper/application)과 보호 설정(SecurityConfig, GET 경로 하나), 그리고 탈퇴 때 행을 지울
 * WithdrawalService, 공고 삭제 안내를 구체적으로 바꿀 AdminPostingService(이인지 후속), 그리고 홈 저장 공고에 지원 상태·메모를 표시만 하는
 * HomeMapper.xml 한 파일(홈 화면 표시 전용, 점수·AI 입력에는 쓰지 않는다). 다른 곳(분석·AI·공유·팀 …)이 이 테이블이나 서비스를
 * 쓰면 이 테스트가 실패한다. 그때는 "지원 상태는 점수·AI 에 쓰지 않는다"는 결정을 먼저 다시 본다.
 * 테이블은 SQL 키워드 뒤에 application 이 오는 모양(FROM·JOIN·INTO·UPDATE·TABLE)으로 찾아서 spring.application.name 같은 설정은 걸리지 않는다.
 */
class ApplicationIsolationTest {

    static final Path MAIN = Path.of("src", "main");
    static final Pattern TABLE = Pattern.compile("\\b(from|join|into|update|table)\\s+(live_)?application\\b", Pattern.CASE_INSENSITIVE);
    static final List<String> CLASS_MARKERS = List.of("applicationservice", "applicationmapper", "applicationcontroller", "applicationdtos", "domain.application", "mapper/application", "mapper.application");
    static final List<String> ALLOWED = List.of(
            "src/main/java/com/ssafy/jobslab/domain/application/",
            "src/main/resources/mapper/application/",
            "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java",
            "src/main/java/com/ssafy/jobslab/domain/posting/service/AdminPostingService.java",
            "src/main/resources/mapper/home/HomeMapper.xml",
            // 아래 둘은 실시간 공공기관 공고의 지원 상태 표(live_application)만 본다(12/22). 점수·AI 입력에는 쓰지 않는다.
            "src/main/java/com/ssafy/jobslab/domain/posting/service/LiveScrapService.java", // 목록에서 빠진 공고 상세를 저장 사본으로 보여 준다
            "src/main/resources/mapper/schedule/ScheduleMapper.xml"); // 면접 일정에 연결할 번호가 내 기록인지 확인한다

    static String slash(Path path) { return path.toString().replace('\\', '/'); }

    static List<String> filesMentioningApplications() throws IOException {
        try (Stream<Path> walk = Files.walk(MAIN)) {
            return walk.filter(Files::isRegularFile).filter(p -> {
                String name = p.getFileName().toString();
                return name.endsWith(".java") || name.endsWith(".xml") || name.endsWith(".yml") || name.endsWith(".yaml") || name.endsWith(".sql") || name.endsWith(".properties");
            }).filter(p -> {
                try {
                    String text = Files.readString(p, StandardCharsets.UTF_8);
                    String lower = text.toLowerCase();
                    return TABLE.matcher(text).find() || CLASS_MARKERS.stream().anyMatch(lower::contains);
                } catch (IOException ex) { throw new IllegalStateException(ex); }
            }).map(ApplicationIsolationTest::slash).sorted().toList();
        }
    }

    @Test void 지원_상태_테이블을_건드리는_운영_코드는_지원_상태_기능과_허용_목록의_파일뿐이다() throws IOException {
        List<String> found = filesMentioningApplications();
        // 경로를 잘못 읽어 아무것도 못 찾고 통과하는 것을 막는다
        assertThat(found).contains("src/main/java/com/ssafy/jobslab/domain/application/service/ApplicationService.java",
                "src/main/resources/mapper/application/ApplicationMapper.xml");
        List<String> outside = found.stream().filter(f -> ALLOWED.stream().noneMatch(f::startsWith)).toList();
        assertThat(outside).as("분석·AI·공유 코드가 지원 상태를 읽으면 점수·브리핑이 지원 상태 때문에 달라질 수 있다").isEmpty();
    }

    @Test void 분석_AI_공유_코드_폴더는_지원_상태를_전혀_언급하지_않는다() throws IOException {
        List<String> found = filesMentioningApplications();
        // 홈은 저장 공고에 지원 상태·메모를 표시만 하므로 목록에서 뺐다(허용은 HomeMapper.xml 한 파일, 위 ALLOWED)
        for (String area : List.of("domain/analysis/", "domain/ai/", "domain/share/", "domain/experiment/", "domain/checkin/", "domain/experience/", "domain/team/",
                "mapper/analysis/", "mapper/ai/", "mapper/share/")) {
            assertThat(found.stream().filter(f -> f.contains(area)).toList()).as(area).isEmpty();
        }
    }

    @Test void 탐지_규칙은_설정_글자와_테이블_사용을_가른다() {
        assertThat(TABLE.matcher("SELECT 1 FROM application a WHERE a.id = 1").find()).isTrue();
        assertThat(TABLE.matcher("DELETE FROM application WHERE user_id=?").find()).isTrue();
        assertThat(TABLE.matcher("INSERT INTO application (user_id) VALUES (1)").find()).isTrue();
        assertThat(TABLE.matcher("spring:\n  application:\n    name: jobslab").find()).isFalse();
        assertThat(TABLE.matcher("from application_form").find()).isFalse();
        assertThat(TABLE.matcher("SELECT 1 FROM live_application l").find()).isTrue();
        assertThat(TABLE.matcher("DELETE FROM live_application WHERE user_id=?").find()).isTrue();
    }

}
