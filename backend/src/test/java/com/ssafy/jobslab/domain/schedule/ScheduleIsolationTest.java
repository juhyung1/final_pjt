package com.ssafy.jobslab.domain.schedule;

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
 * JL20: 내 일정은 S-34 에만 보이고 분석 점수·AI 브리핑·공유·홈에는 넣지 않는다. user_schedule 을 읽는 코드가 새로 생기면
 * 분석·AI 입력이 일정 때문에 달라질 수 있으므로, 운영 코드(src/main)에서 user_schedule 테이블이나 이 기능의 클래스를 건드리는 파일을
 * 허용 목록으로 못 박는다 (ApplicationIsolationTest 와 같은 방식).
 * 허용: 일정 기능 자신(domain/schedule, mapper/schedule)과 탈퇴 때 행을 지우는 WithdrawalService. 다른 곳(분석·AI·공유·홈·팀 …)이
 * 이 테이블이나 서비스를 쓰면 이 테스트가 실패한다. 그때는 "일정은 점수·AI 에 쓰지 않는다"는 결정을 먼저 다시 본다.
 * 마감 D-1 알림(이인지)은 NotificationMapper.xml 로 일정 날짜를 읽으므로 그 파일 하나만 허용 목록에 있다(알림은 점수·AI 가 아니다).
 * 테이블은 SQL 키워드 뒤에 user_schedule 이 오는 모양(FROM·JOIN·INTO·UPDATE·TABLE)으로 찾는다.
 */
class ScheduleIsolationTest {

    static final Path MAIN = Path.of("src", "main");
    static final Pattern TABLE = Pattern.compile("\\b(from|join|into|update|table)\\s+user_schedule\\b", Pattern.CASE_INSENSITIVE);
    static final List<String> CLASS_MARKERS = List.of("scheduleservice", "schedulemapper", "schedulecontroller", "scheduledtos", "domain.schedule", "mapper/schedule", "mapper.schedule");
    static final List<String> ALLOWED = List.of(
            "src/main/java/com/ssafy/jobslab/domain/schedule/",
            "src/main/resources/mapper/schedule/",
            "src/main/resources/mapper/notification/NotificationMapper.xml", // 마감 D-1 알림이 일정 날짜만 읽는다(알림은 점수·AI 가 아니다)
            "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java",
            "src/main/java/com/ssafy/jobslab/domain/posting/ScrapController.java", // 스크랩이 마감일 일정을 넣고 뺀다(WT-07). 일정 규칙은 ScheduleService 가 맡고 점수·AI 와는 무관하다
            "src/main/java/com/ssafy/jobslab/domain/posting/service/AdminPostingService.java"); // 운영자가 마감일·제목·회사를 바꾸면 스크랩 일정을 맞춘다(WT-07). 일정을 읽지 않고 ScheduleService 에 값만 넘긴다

    static String slash(Path path) { return path.toString().replace('\\', '/'); }

    static List<String> filesMentioningSchedules() throws IOException {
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
            }).map(ScheduleIsolationTest::slash).sorted().toList();
        }
    }

    @Test void 일정_테이블을_건드리는_운영_코드는_일정_기능과_탈퇴_처리뿐이다() throws IOException {
        List<String> found = filesMentioningSchedules();
        // 경로를 잘못 읽어 아무것도 못 찾고 통과하는 것을 막는다
        assertThat(found).contains("src/main/java/com/ssafy/jobslab/domain/schedule/service/ScheduleService.java",
                "src/main/resources/mapper/schedule/ScheduleMapper.xml", "src/main/java/com/ssafy/jobslab/domain/auth/WithdrawalService.java");
        List<String> outside = found.stream().filter(f -> ALLOWED.stream().noneMatch(f::startsWith)).toList();
        assertThat(outside).as("분석·AI·공유 코드가 일정을 읽으면 점수·브리핑이 일정 때문에 달라질 수 있다").isEmpty();
    }

    @Test void 분석_AI_공유_홈_코드_폴더는_일정을_전혀_언급하지_않는다() throws IOException {
        List<String> found = filesMentioningSchedules();
        for (String area : List.of("domain/analysis/", "domain/ai/", "domain/share/", "domain/home/", "domain/experiment/", "domain/checkin/", "domain/experience/", "domain/team/",
                "domain/application/", "mapper/analysis/", "mapper/ai/", "mapper/share/", "mapper/home/", "mapper/application/")) {
            assertThat(found.stream().filter(f -> f.contains(area)).toList()).as(area).isEmpty();
        }
    }

    @Test void 탐지_규칙은_다른_이름과_테이블_사용을_가른다() {
        assertThat(TABLE.matcher("SELECT 1 FROM user_schedule s WHERE s.id = 1").find()).isTrue();
        assertThat(TABLE.matcher("DELETE FROM user_schedule WHERE user_id=?").find()).isTrue();
        assertThat(TABLE.matcher("INSERT INTO user_schedule (user_id) VALUES (1)").find()).isTrue();
        assertThat(TABLE.matcher("from user_schedule_x").find()).isFalse();
        assertThat(TABLE.matcher("@Scheduled(cron = \"0 0 * * *\")").find()).isFalse();
    }

}
